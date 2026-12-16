# Désinstaller Dis Léo proprement. Tes réglages et la mémoire de Léo (~/.disleo, et l'ancien ~/.mandat s'il existe encore) sont gardés si tu le veux.
# -Silencieux : aucune question ni fenêtre (pour les tests automatiques). Tes réglages et la mémoire de Léo sont alors TOUJOURS gardés.
param([switch]$Silencieux)
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
$Dossier = $PSScriptRoot
# Prudence : on ne touche à rien si ce dossier ne ressemble pas à une installation de Léo.
if (-not $Dossier -or -not ((Test-Path -LiteralPath (Join-Path $Dossier 'leo.vbs')) -or (Test-Path -LiteralPath (Join-Path $Dossier 'app')))) {
  Write-Host "  Je ne trouve pas Dis Léo dans ce dossier : je ne supprime rien."
  if (-not $Silencieux) { [void][Windows.Forms.MessageBox]::Show("Je ne trouve pas Dis Léo dans ce dossier : je ne supprime rien.", 'Dis Léo', 'OK', 'Warning') }
  exit 1
}
if (-not $Silencieux) {
  $r = [Windows.Forms.MessageBox]::Show("Désinstaller Dis Léo ?", 'Dis Léo', 'YesNo', 'Question')
  if ($r -ne 'Yes') { exit 0 }
}
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.ExecutablePath -like "$Dossier*" -or $_.CommandLine -like "*$Dossier*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Get-CimInstance Win32_Process -Filter "Name='wscript.exe'" | Where-Object { $_.CommandLine -like "*$Dossier*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Remove-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'DisLeo'
Remove-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DisLeo' -Recurse -Force
foreach ($lieu in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) { Remove-Item (Join-Path $lieu 'Dis Léo.lnk') -Force }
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
Remove-Item -LiteralPath $Dossier -Recurse -Force
if (-not $Silencieux) { [void][Windows.Forms.MessageBox]::Show("Dis Léo est désinstallé. À bientôt !", 'Dis Léo', 'OK', 'Information') }
