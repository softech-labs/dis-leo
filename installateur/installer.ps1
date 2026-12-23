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

# Les garde-fous du dossier d'installation (CheminPlein, Test-DossierInterdit, Est-Lien, Supprimer-SansSuivre).
$gardeFous = Join-Path $PSScriptRoot 'garde-fous.ps1'
if (-not (Test-Path -LiteralPath $gardeFous -PathType Leaf)) {
  Write-Host "  Oups : il manque garde-fous.ps1 à côté de l'installateur ($PSScriptRoot). Par prudence, je n'installe rien." -ForegroundColor Red
  Message "Il manque le fichier garde-fous.ps1 à côté de l'installateur : par prudence, je n'installe rien." 'Dis Léo' 'Warning'
  exit 1
}
. $gardeFous

# On n'installe que dans un dossier nommé « DisLeo », un dossier neuf ou vide, ou un dossier qui contient déjà Léo.
function Test-DossierAccepte([string]$plein) {
  if ((Split-Path -Leaf $plein) -eq 'DisLeo') { return $true }
  if (-not (Test-Path -LiteralPath $plein)) { return $true }
  if (Test-Path -LiteralPath (Join-Path $plein 'leo.vbs') -PathType Leaf) { return $true }
  if ((Test-Path -LiteralPath $plein -PathType Container) -and -not (Get-ChildItem -LiteralPath $plein -Force | Select-Object -First 1)) { return $true }
  return $false
}

# Le Léo qui tourne déjà, et lui seul (une liste fermée de cas, jamais un autre programme) :
# - un node.exe du Node privé de Léo (<Dossier>\node\) ;
# - un node.exe dont le script lancé est dans <Dossier>\app\ (raccourci, démarrage de Windows, ou commande « leo »,
#   qui passe par bin\..\app) : le chemin est résolu par GetFullPath, un dossier seulement cité en argument ne compte pas ;
# - le node.exe qui écoute sur le port de Léo ET dont la page a le titre « Dis Léo » (une ancienne copie lancée d'ailleurs).
function Est-Dans([string]$chemin, [string]$dossier) {
  if (-not $chemin) { return $false }
  $c = $chemin.Trim('"')
  try { if (-not [IO.Path]::IsPathRooted($c)) { return $false }; $plein = [IO.Path]::GetFullPath($c) } catch { return $false }
  return $plein.StartsWith($dossier.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)
}
function Script-DeNode([string]$ligne) {
  # Le premier argument qui n'est pas une option, après node.exe lui-même.
  $morceaux = @([regex]::Matches([string]$ligne, '"([^"]*)"|(\S+)') | ForEach-Object { if ($_.Groups[1].Success) { $_.Groups[1].Value } else { $_.Groups[2].Value } })
  for ($i = 1; $i -lt $morceaux.Count; $i++) { if (-not $morceaux[$i].StartsWith('-')) { return $morceaux[$i] } }
  return $null
}
function Est-LeoDuDossier($p, [string]$dossier) {
  return (Est-Dans $p.ExecutablePath (Join-Path $dossier 'node')) -or (Est-Dans (Script-DeNode $p.CommandLine) (Join-Path $dossier 'app'))
}
function Leo-SurLePort([int]$port) {
  # RawContent : toujours du texte (Content est un tableau d'octets si la page ne dit pas son type).
  try { return [bool]((Invoke-WebRequest -Uri "http://127.0.0.1:$port/" -UseBasicParsing -TimeoutSec 2).RawContent -match '<title>Dis L(é|Ã©|&eacute;)o</title>') } catch { return $false }
}
function Arreter-Leo([string]$dossier, [int]$port = 4747) {
  # D'abord la question au port (lente), puis la liste des programmes, arrêtés aussitôt.
  $ecoute = @()
  try { $ecoute = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique) } catch {}
  if ($ecoute.Count -and -not (Leo-SurLePort $port)) { $ecoute = @() }
  $nodes = @()
  try { $nodes = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue) } catch {}
  $ids = @()
  foreach ($p in $nodes) {
    if ((Est-LeoDuDossier $p $dossier) -or ($ecoute -contains $p.ProcessId)) { $ids += [int]$p.ProcessId }
  }
  $ids = @($ids | Select-Object -Unique)
  foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
  foreach ($id in $ids) { try { Wait-Process -Id $id -Timeout 10 -ErrorAction SilentlyContinue } catch {} }
  return $ids.Count
}

Write-Host ""
Write-Host "  Dis Léo — il prépare, tu décides, il fait." -ForegroundColor White
Write-Host "  Installation en cours, ne ferme pas cette fenêtre." -ForegroundColor DarkGray

$leoArrete = 0
$vieux = $null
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
  $leoArrete = Arreter-Leo $Dossier
  if ($leoArrete) { Dire 'Léo tournait : je l''ai arrêté le temps de la mise à jour.' }
  # Les restes d'une mise à jour précédente (un fichier qui résistait) : retirés maintenant.
  foreach ($v in @(Get-ChildItem -LiteralPath $Dossier -Filter 'app.ancien-*' -Force -ErrorAction SilentlyContinue)) { Supprimer-SansSuivre $v.FullName }
  if (Test-Path -LiteralPath $app) {
    # On déplace l'ancienne version d'un coup : si un fichier est encore ouvert, rien ne bouge et Léo reste intact.
    # Elle est gardée à côté jusqu'à ce que la nouvelle soit copiée (en cas d'échec, on la remet en place).
    $cible = Join-Path $Dossier ('app.ancien-' + [DateTime]::Now.ToString('yyyyMMddHHmmss'))
    $raison = ''
    for ($essai = 0; $essai -lt 20 -and -not $vieux; $essai++) {
      try { [IO.Directory]::Move($app, $cible); $vieux = $cible } catch { $raison = $_.Exception.Message; Start-Sleep -Milliseconds 500 }
    }
    if (-not $vieux) { throw "Un programme garde encore un fichier de Léo ouvert ($app), souvent un terminal ou un éditeur ouvert dans ce dossier. Ferme-le, puis relance l'installateur. L'ancienne version de Léo est restée intacte. (Détail : $raison)" }
  }
  New-Item -ItemType Directory -Force $app | Out-Null
  Copy-Item (Join-Path $Source '*') $app -Recurse -Force
  Copy-Item (Join-Path $PSScriptRoot 'desinstaller.ps1'), $gardeFous $Dossier -Force   # garde-fous.ps1 : chargé par desinstaller.ps1
  if ($vieux) {
    # La nouvelle version est en place : l'ancienne part (une jonction « app » : seul le lien est retiré).
    # Un fichier qui résiste (antivirus) partira à la prochaine mise à jour.
    for ($essai = 0; $essai -lt 3 -and (Test-Path -LiteralPath $vieux); $essai++) { Supprimer-SansSuivre $vieux; if (Test-Path -LiteralPath $vieux) { Start-Sleep -Milliseconds 500 } }
    $vieux = $null
  }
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

  # La commande « leo » dans PowerShell ou cmd (ex. « leo vitrine jeton ») : un petit leo.cmd, ajouté au PATH de l'utilisateur.
  # Il ne contient que des chemins relatifs à lui-même (%~dp0) : rien à réécrire si ton nom d'utilisateur a des accents.
  $binLeo = Join-Path $Dossier 'bin'
  New-Item -ItemType Directory -Force $binLeo | Out-Null
  # Sans le Node de Léo, on prend node.exe trouvé dans le PATH seulement (jamais un « node » du dossier courant).
  $cmdLeo = "@echo off`r`nsetlocal`r`nset `"LEO_NODE=%~dp0..\node\node.exe`"`r`nif not exist `"%LEO_NODE%`" for %%I in (node.exe) do set `"LEO_NODE=%%~`$PATH:I`"`r`nif not defined LEO_NODE (echo Node.js introuvable : relance l'installateur de Dis Leo. & exit /b 1)`r`n`"%LEO_NODE%`" `"%~dp0..\app\bin\leo.mjs`" %*`r`nexit /b %ERRORLEVEL%`r`n"
  [IO.File]::WriteAllText((Join-Path $binLeo 'leo.cmd'), $cmdLeo, [Text.Encoding]::ASCII)
  try {
    if (Ajouter-CheminUtilisateur $binLeo) { Dire "Commande « leo » ajoutée : ouvre une NOUVELLE fenêtre PowerShell pour t'en servir." }
    else { Dire 'Commande « leo » prête dans tout nouveau terminal.' }
  } catch {
    Dire "Je n'ai pas pu ajouter la commande « leo » à ton PATH (réglage bloqué sur ce PC). Tu peux la lancer ainsi : & `"$binLeo\leo.cmd`""
  }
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
  # La copie a échoué après le déplacement : on remet l'ancienne version en place.
  if ($vieux -and (Test-Path -LiteralPath $vieux)) {
    try {
      $app = Join-Path $Dossier 'app'
      if (Test-Path -LiteralPath $app) { Supprimer-SansSuivre $app }
      if (-not (Test-Path -LiteralPath $app)) { [IO.Directory]::Move($vieux, $app) }
    } catch {}
  }
  # On avait arrêté Léo pour la mise à jour : on le relance.
  if ($leoArrete -and -not $SansLancer -and (Test-Path -LiteralPath (Join-Path $Dossier 'leo.vbs')) -and (Test-Path -LiteralPath (Join-Path $Dossier 'app\bin\leo.mjs'))) {
    Start-Process "$env:SystemRoot\System32\wscript.exe" -ArgumentList ('"' + (Join-Path $Dossier 'leo.vbs') + '"') -ErrorAction SilentlyContinue
  }
  Message "L'installation n'a pas pu se terminer :`n$($_.Exception.Message)`n`nRelance l'installateur. Si ça recommence, envoie-moi ce message." 'Dis Léo' 'Warning'
  exit 1
}
