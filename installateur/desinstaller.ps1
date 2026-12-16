# Désinstaller Dis Léo proprement. Tes réglages et la mémoire de Léo (~/.disleo, et l'ancien ~/.mandat s'il existe encore) sont gardés si tu le veux.
# -Silencieux : aucune question ni fenêtre (pour les tests automatiques). Tes réglages et la mémoire de Léo sont alors TOUJOURS gardés.
# Code de sortie : 0 si Léo est désinstallé (ou si tu as répondu non), 1 si rien n'a été supprimé ou s'il reste des fichiers.
param([switch]$Silencieux)
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
function Avertir($t) {
  Write-Host "  $t"
  if (-not $Silencieux) { [void][Windows.Forms.MessageBox]::Show($t, 'Dis Léo', 'OK', 'Warning') }
}

# Mêmes garde-fous que l'installateur (installer.ps1).
function CheminPlein([string]$c) {
  $p = [IO.Path]::GetFullPath($c); $r = [IO.Path]::GetPathRoot($p)
  if ($p.Length -gt $r.Length) { $p = $p.TrimEnd('\') }
  return $p
}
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

# Prudence : on ne touche à rien si ce dossier ne ressemble pas à une installation de Léo
# (il faut leo.vbs ET app\package.json) ou si c'est un dossier personnel ou système.
$Dossier = $null
try { if ($PSScriptRoot) { $Dossier = CheminPlein $PSScriptRoot } } catch { $Dossier = $null }
$interdit = $null
if ($Dossier) { $interdit = Test-DossierInterdit $Dossier }
if (-not $Dossier -or $interdit -or
    -not (Test-Path -LiteralPath (Join-Path $Dossier 'leo.vbs') -PathType Leaf) -or
    -not (Test-Path -LiteralPath (Join-Path $Dossier 'app\package.json') -PathType Leaf)) {
  Avertir "Je ne trouve pas Dis Léo dans ce dossier ($Dossier) : par prudence, je ne supprime rien."
  exit 1
}
if (-not $Silencieux) {
  $r = [Windows.Forms.MessageBox]::Show("Désinstaller Dis Léo ?", 'Dis Léo', 'YesNo', 'Question')
  if ($r -ne 'Yes') { exit 0 }
}

# Les programmes de Léo lancés depuis CE dossier (et seulement eux).
$sous = [Management.Automation.WildcardPattern]::Escape($Dossier) + '\*'   # « $Dossier\* » : jamais un dossier voisin qui commence pareil
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.ExecutablePath -like $sous -or $_.CommandLine -like "*$sous" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Get-CimInstance Win32_Process -Filter "Name='wscript.exe'" | Where-Object { $_.CommandLine -like "*$sous" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }

# Démarrage automatique, « Applications installées » et raccourcis : retirés seulement s'ils visent ce dossier.
$vbs = Join-Path $Dossier 'leo.vbs'
function Vise-CeDossier([string]$texte) { return [bool]($texte -and $texte.IndexOf($vbs, [StringComparison]::OrdinalIgnoreCase) -ge 0) }
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
if (Vise-CeDossier ((Get-ItemProperty $run -Name 'DisLeo' -ErrorAction SilentlyContinue).DisLeo)) { Remove-ItemProperty $run -Name 'DisLeo' }
$cle = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DisLeo'
$lieuInstalle = (Get-ItemProperty $cle -ErrorAction SilentlyContinue).InstallLocation
$memeDossier = $false
try { if ($lieuInstalle) { $memeDossier = ((CheminPlein $lieuInstalle) -eq $Dossier) } } catch { $memeDossier = $false }
if ($memeDossier) { Remove-Item $cle -Recurse -Force }
$ws = New-Object -ComObject WScript.Shell
foreach ($lieu in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  $lnk = Join-Path $lieu 'Dis Léo.lnk'
  if ($ws -and (Test-Path -LiteralPath $lnk -PathType Leaf) -and (Vise-CeDossier ($ws.CreateShortcut($lnk).Arguments))) { Remove-Item -LiteralPath $lnk -Force }
}

$donnees = @()
if ($env:USERPROFILE) {  # sans dossier utilisateur connu, on ne propose de supprimer aucune donnée
  $donnees = @(
    (Join-Path $env:USERPROFILE '.disleo'),
    (Join-Path $env:USERPROFILE '.mandat')  # ancien nom, s'il n'a pas encore été renommé
  ) | Where-Object { Test-Path $_ -PathType Container }
}
if ($donnees -and -not $Silencieux) {  # en mode silencieux, on ne supprime JAMAIS tes données
  $g = [Windows.Forms.MessageBox]::Show("Garder tes réglages et la mémoire de Léo ?`n(Oui : si tu le réinstalles, il se souviendra de toi.)", 'Dis Léo', 'YesNo', 'Question')
  if ($g -eq 'No') { foreach ($d in $donnees) { Remove-Item $d -Recurse -Force } }
}
Start-Sleep -Milliseconds 800
if (Est-Lien $Dossier) {
  # Le dossier de Léo est lui-même une jonction : on retire seulement le lien, jamais le dossier qu'il vise.
  try { [IO.Directory]::Delete($Dossier, $false) } catch {}
} else {
  Supprimer-SansSuivre $Dossier
}
if (Test-Path -LiteralPath $Dossier) {
  Avertir "Je n'ai pas pu supprimer tout le dossier $Dossier (un fichier est peut-être encore ouvert). Ferme Léo, puis relance la désinstallation, ou supprime ce dossier toi-même."
  exit 1
}
if (-not $Silencieux) { [void][Windows.Forms.MessageBox]::Show("Dis Léo est désinstallé. À bientôt !", 'Dis Léo', 'OK', 'Information') }
exit 0
