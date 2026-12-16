# Installateur de Dis Léo : un double-clic, et Léo est prêt.
# - installe Léo dans ton dossier utilisateur (pas besoin d'être administrateur)
# - télécharge Node.js tout seul s'il n'est pas sur le PC
# - crée les raccourcis (Bureau, menu Démarrer), lance Léo au démarrage de Windows
# - l'ajoute dans « Applications installées » pour pouvoir le désinstaller proprement
# Relancer l'installateur = mettre Léo à jour. Tes réglages et sa mémoire (~/.disleo) sont toujours gardés.
param(
  [string]$Source = (Join-Path $PSScriptRoot 'app'),
  [string]$Dossier = (Join-Path $env:LOCALAPPDATA 'DisLeo'),
  [switch]$SansRaccourcis,
  [switch]$SansDemarrage,
  [switch]$SansLancer,
  [switch]$Silencieux,
  # Pour les tests : un zip de Node déjà présent, utilisé à la place du téléchargement. Il passe la même
  # vérification (empreinte SHA-256 publiée par nodejs.org) : un fichier qui ne correspond pas est refusé.
  [string]$ArchiveNode
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
Add-Type -AssemblyName System.Windows.Forms
function Dire($t) { Write-Host "  $t" -ForegroundColor Gray }
function Etape($n, $t) { Write-Host ""; Write-Host " [$n/5] $t" -ForegroundColor Green }
function Message($t, $titre = 'Dis Léo', $icone = 'Information') { if (-not $Silencieux) { [void][Windows.Forms.MessageBox]::Show($t, $titre, 'OK', $icone) } }

# Chemin complet, sans « \ » final (sauf pour la racine d'un disque, « C:\ », gardée telle quelle).
function CheminPlein([string]$c) {
  $p = [IO.Path]::GetFullPath($c); $r = [IO.Path]::GetPathRoot($p)
  if ($p.Length -gt $r.Length) { $p = $p.TrimEnd('\') }
  return $p
}
# Garde-fou : jamais la racine d'un disque, un dossier personnel ou système (ni un dossier qui les contient),
# ni un dossier qui contient les données de Léo (.disleo, .mandat). Rend la raison du refus, ou rien.
function Test-DossierInterdit([string]$plein) {
  if ($plein -eq [IO.Path]::GetPathRoot($plein)) { return "la racine d'un disque" }
  foreach ($p in @($env:USERPROFILE, $env:LOCALAPPDATA, $env:APPDATA, $env:SystemRoot, $env:windir, $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:ProgramData)) {
    if (-not $p) { continue }
    $q = CheminPlein $p
    if ($plein -eq $q -or $q.StartsWith($plein + '\', [StringComparison]::OrdinalIgnoreCase)) { return "un dossier personnel ou système ($q)" }
  }
  foreach ($d in @('.disleo', '.mandat')) { if (Test-Path -LiteralPath (Join-Path $plein $d)) { return "un dossier qui contient $d (les données de Léo)" } }
  return $null
}
# On n'installe que dans un dossier nommé « DisLeo », un dossier neuf ou vide, ou un dossier qui contient déjà Léo.
function Test-DossierAccepte([string]$plein) {
  if ((Split-Path -Leaf $plein) -eq 'DisLeo') { return $true }
  if (-not (Test-Path -LiteralPath $plein)) { return $true }
  if (Test-Path -LiteralPath (Join-Path $plein 'leo.vbs') -PathType Leaf) { return $true }
  if ((Test-Path -LiteralPath $plein -PathType Container) -and -not (Get-ChildItem -LiteralPath $plein -Force | Select-Object -First 1)) { return $true }
  return $false
}
function Est-Lien([string]$p) {
  $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
  return [bool]($i -and ($i.Attributes -band [IO.FileAttributes]::ReparsePoint))
}
# Supprime sans jamais suivre une jonction ou un lien : on retire le lien lui-même, jamais ce qu'il vise.
# (Remove-Item -Recurse de Windows PowerShell 5.1 peut entrer dans une jonction et vider sa cible.)
function Supprimer-SansSuivre([string]$p) {
  $i = Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue
  if (-not $i) { return }
  try {
    if ($i.Attributes -band [IO.FileAttributes]::ReparsePoint) {
      if ($i.PSIsContainer) { [IO.Directory]::Delete($i.FullName, $false) } else { [IO.File]::Delete($i.FullName) }
    } elseif ($i.PSIsContainer) {
      foreach ($e in @(Get-ChildItem -LiteralPath $i.FullName -Force -ErrorAction SilentlyContinue)) { Supprimer-SansSuivre $e.FullName }
      [IO.Directory]::Delete($i.FullName, $false)
    } else {
      $i.Attributes = 'Normal'
      [IO.File]::Delete($i.FullName)
    }
  } catch {}
}

Write-Host ""
Write-Host "  Dis Léo — il prépare, tu décides, il fait." -ForegroundColor White
Write-Host "  Installation en cours, ne ferme pas cette fenêtre." -ForegroundColor DarkGray

try {
  # Le dossier d'installation : vérifié avant tout (la désinstallation supprimera ce dossier en entier).
  $Dossier = CheminPlein $Dossier
  $interdit = Test-DossierInterdit $Dossier
  if ($interdit) { throw "Par prudence, je n'installe pas Léo dans $Dossier : c'est $interdit. Choisis un dossier nommé « DisLeo » ou un dossier vide." }
  if (-not (Test-DossierAccepte $Dossier)) { throw "Par prudence, je n'installe pas Léo dans $Dossier : ce dossier n'est pas vide et ne contient pas Léo. Choisis un dossier nommé « DisLeo » ou un dossier vide." }
  if (Est-Lien $Dossier) { throw "Par prudence, je n'installe pas Léo dans $Dossier : c'est un lien (jonction) vers un autre dossier." }
  if (-not (Test-Path (Join-Path $Source 'bin\leo.mjs'))) { throw "Je ne trouve pas les fichiers de Léo à côté de l'installateur ($Source)." }

  # 1. Node.js : celui du PC s'il est assez récent, sinon une copie privée pour Léo
  Etape 1 'Je vérifie le moteur de Léo (Node.js)…'
  $node = $null
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { try { $v = (& $cmd.Source -v) -replace '^v', ''; if ([int]($v.Split('.')[0]) -ge 22) { $node = $cmd.Source; Dire "Node.js $v est déjà sur ton PC." } } catch {} }
  $prive = Join-Path $Dossier 'node\node.exe'
  if (-not $node -and (Test-Path $prive)) { $node = $prive; Dire 'Le moteur de Léo est déjà installé.' }
  if (-not $node) {
    Dire 'Il manque Node.js : je le télécharge pour Léo (environ 30 Mo, une seule fois)…'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
    $versions = Invoke-RestMethod 'https://nodejs.org/dist/index.json' -TimeoutSec 60
    $choix = $versions | Where-Object { $_.lts -and $_.version -match '^v2[2-9]\.' -and $_.files -contains "win-$arch-zip" } | Select-Object -First 1
    if (-not $choix) { throw "Impossible de trouver Node.js sur nodejs.org. Vérifie ta connexion internet, puis relance l'installateur." }
    $nom = "node-$($choix.version)-win-$arch"
    $base = "https://nodejs.org/dist/$($choix.version)"
    $zip = Join-Path $env:TEMP "$nom.zip"
    $sommes = Join-Path $env:TEMP "disleo-shasums-$PID.txt"
    Remove-Item $zip, $sommes -Force -ErrorAction SilentlyContinue
    if ($ArchiveNode) { Copy-Item -LiteralPath $ArchiveNode -Destination $zip -Force }
    else { Invoke-WebRequest "$base/$nom.zip" -OutFile $zip -TimeoutSec 900 -UseBasicParsing }

    # On vérifie que le fichier est bien celui publié par nodejs.org (son empreinte SHA-256).
    Dire 'Je vérifie que le fichier téléchargé est intact…'
    $attendu = $null
    try {
      Invoke-WebRequest "$base/SHASUMS256.txt" -OutFile $sommes -TimeoutSec 60 -UseBasicParsing
      foreach ($ligne in (Get-Content $sommes)) {
        $morceaux = @($ligne.Trim() -split '\s+')
        if ($morceaux.Count -eq 2 -and $morceaux[1] -ceq "$nom.zip" -and $morceaux[0] -match '^[0-9a-fA-F]{64}$') { $attendu = $morceaux[0].ToLower(); break }
      }
    } catch { $attendu = $null }
    Remove-Item $sommes -Force -ErrorAction SilentlyContinue
    if (-not $attendu) {
      Remove-Item $zip -Force -ErrorAction SilentlyContinue
      throw "Je n'ai pas pu vérifier Node.js : son empreinte est introuvable sur nodejs.org. Par prudence, je ne l'installe pas. Vérifie ta connexion internet, puis relance l'installateur."
    }
    $obtenu = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
    if ($obtenu -ne $attendu) {
      Remove-Item $zip -Force -ErrorAction SilentlyContinue
      throw "Le fichier Node.js téléchargé n'est pas celui publié par nodejs.org (abîmé ou modifié en route). Par prudence, je l'ai supprimé et je ne l'installe pas. Relance l'installateur."
    }
    Dire "Fichier vérifié : il correspond à l'empreinte publiée sur nodejs.org (il n'a pas été abîmé en route)."

    $tmp = Join-Path $env:TEMP "disleo-node-$PID"
    Expand-Archive $zip $tmp -Force
    New-Item -ItemType Directory -Force (Join-Path $Dossier 'node') | Out-Null
    Copy-Item (Join-Path $tmp "$nom\*") (Join-Path $Dossier 'node') -Recurse -Force
    Remove-Item $zip, $tmp -Recurse -Force -ErrorAction SilentlyContinue
    $node = $prive
    Dire "Moteur installé ($($choix.version))."
  }

  # 2. Les fichiers de Léo (une mise à jour arrête d'abord le Léo installé)
  Etape 2 'Je copie Léo sur ton PC…'
  $app = Join-Path $Dossier 'app'
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like "*$app*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 500
  if (Test-Path -LiteralPath $app) {
    Supprimer-SansSuivre $app   # une jonction « app » : seul le lien est retiré
    if (Test-Path -LiteralPath $app) { throw "Je n'ai pas pu remplacer l'ancienne version de Léo ($app). Ferme Léo, puis relance l'installateur." }
  }
  New-Item -ItemType Directory -Force $app | Out-Null
  Copy-Item (Join-Path $Source '*') $app -Recurse -Force
  Copy-Item (Join-Path $PSScriptRoot 'desinstaller.ps1') $Dossier -Force
  Dire "Installé dans $Dossier"

  # Le lanceur : ouvre Léo sans fenêtre noire. « demarrage » = au démarrage de Windows, sans ouvrir le navigateur.
  $vbs = @"
Set sh = CreateObject("WScript.Shell")
Set env = sh.Environment("Process")
If WScript.Arguments.Count > 0 Then
  env("MANDAT_SANS_NAVIGATEUR") = "1"
Else
  env("MANDAT_OUVRIR") = "1"
End If
sh.CurrentDirectory = "$app"
sh.Run Chr(34) & "$node" & Chr(34) & " " & Chr(34) & "$app\bin\leo.mjs" & Chr(34) & " tableau", 0, False
"@
  [IO.File]::WriteAllText((Join-Path $Dossier 'leo.vbs'), $vbs, [Text.Encoding]::Default)
  $icone = Join-Path $app 'public\icone.ico'

  # 3. Raccourcis
  Etape 3 'Je crée les raccourcis…'
  if (-not $SansRaccourcis) {
    $ws = New-Object -ComObject WScript.Shell
    foreach ($lieu in @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('Programs')) ''))) {
      $l = $ws.CreateShortcut((Join-Path $lieu 'Dis Léo.lnk'))
      $l.TargetPath = "$env:SystemRoot\System32\wscript.exe"
      $l.Arguments = '"' + (Join-Path $Dossier 'leo.vbs') + '"'
      $l.WorkingDirectory = $app; $l.IconLocation = $icone; $l.Description = 'Léo prépare. Tu décides. Il fait.'
      $l.Save()
    }
    Dire 'Raccourcis « Dis Léo » sur le Bureau et dans le menu Démarrer.'
  } else { Dire '(raccourcis non créés)' }

  # 4. Démarrage avec Windows + « Applications installées »
  Etape 4 'Je prépare le démarrage automatique et la désinstallation…'
  if (-not $SansDemarrage) {
    Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'DisLeo' -Value ("`"$env:SystemRoot\System32\wscript.exe`" `"" + (Join-Path $Dossier 'leo.vbs') + "`" demarrage")
    Dire 'Léo se lancera discrètement au démarrage de Windows (pour tes routines).'
  }
  if (-not $SansRaccourcis) {
    $cle = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DisLeo'
    New-Item $cle -Force | Out-Null
    $version = (Get-Content (Join-Path $app 'package.json') -Raw | ConvertFrom-Json).version
    $taille = [int]((Get-ChildItem $Dossier -Recurse -File | Measure-Object Length -Sum).Sum / 1KB)
    $valeurs = @{ DisplayName = 'Dis Léo'; DisplayVersion = $version; Publisher = 'Leonel Maken'; DisplayIcon = $icone; InstallLocation = $Dossier
      UninstallString = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $Dossier 'desinstaller.ps1')`"" }
    foreach ($k in $valeurs.Keys) { Set-ItemProperty $cle -Name $k -Value $valeurs[$k] }
    Set-ItemProperty $cle -Name NoModify -Value 1 -Type DWord; Set-ItemProperty $cle -Name NoRepair -Value 1 -Type DWord; Set-ItemProperty $cle -Name EstimatedSize -Value $taille -Type DWord
    Dire 'Léo apparaît dans Paramètres > Applications (pour le désinstaller un jour).'
  }

  # 5. On lance Léo
  Etape 5 'Je réveille Léo…'
  if (-not $SansLancer) { Start-Process "$env:SystemRoot\System32\wscript.exe" -ArgumentList ('"' + (Join-Path $Dossier 'leo.vbs') + '"') }
  Write-Host ""
  Write-Host "  C'est prêt ! Léo s'ouvre dans ton navigateur." -ForegroundColor Green
  Message "C'est prêt !`n`nLéo s'ouvre dans ton navigateur. Il va te guider pour la suite.`nPour le retrouver : l'icône « Dis Léo » sur ton Bureau."
} catch {
  Write-Host ""
  Write-Host "  Oups : $($_.Exception.Message)" -ForegroundColor Red
  Message "L'installation n'a pas pu se terminer :`n$($_.Exception.Message)`n`nRelance l'installateur. Si ça recommence, envoie-moi ce message." 'Dis Léo' 'Warning'
  exit 1
}
