# Fabrique dist\DisLeo-Setup.exe : un seul fichier à envoyer, double-clic et Léo s'installe.
# Utilise IExpress (fourni avec Windows) : aucun outil à installer. Contenu = la dernière version enregistrée dans git.
$ErrorActionPreference = 'Stop'
$racine = Split-Path $PSScriptRoot -Parent
$dist = Join-Path $racine 'dist'; $pkg = Join-Path $dist 'paquet'
if (Test-Path $pkg) { Remove-Item $pkg -Recurse -Force }
New-Item -ItemType Directory -Force $pkg | Out-Null
Push-Location $racine
git archive --format=zip -o (Join-Path $pkg 'app.zip') HEAD
$version = (Get-Content (Join-Path $racine 'package.json') -Raw | ConvertFrom-Json).version
Pop-Location
Copy-Item (Join-Path $PSScriptRoot 'installer.ps1'), (Join-Path $PSScriptRoot 'desinstaller.ps1'), (Join-Path $PSScriptRoot 'garde-fous.ps1') $pkg
Set-Content (Join-Path $pkg 'lancer.cmd') -Encoding Ascii -Value @'
@echo off
title Installation de Dis Leo
powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Force '%~dp0app.zip' '%~dp0app'"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0installer.ps1" -Source "%~dp0app"
'@
$sortie = Join-Path $dist 'DisLeo-Setup.exe'
$sed = @"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=0
HideExtractAnimation=1
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=
DisplayLicense=
FinishMessage=
TargetName=$sortie
FriendlyName=Dis Leo $version
AppLaunched=cmd /c lancer.cmd
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
SourceFiles=SourceFiles
[Strings]
FILE0="app.zip"
FILE1="installer.ps1"
FILE2="desinstaller.ps1"
FILE3="lancer.cmd"
FILE4="garde-fous.ps1"
[SourceFiles]
SourceFiles0=$pkg\
[SourceFiles0]
%FILE0%=
%FILE1%=
%FILE2%=
%FILE3%=
%FILE4%=
"@
$fichierSed = Join-Path $dist 'disleo.sed'
Set-Content $fichierSed $sed -Encoding Ascii
if (Test-Path $sortie) { Remove-Item $sortie -Force }
Remove-Item (Join-Path $dist '~*') -Force -ErrorAction SilentlyContinue
Push-Location $dist
$p = Start-Process "$env:SystemRoot\System32\iexpress.exe" -ArgumentList '/N', '/Q', $fichierSed -PassThru
# IExpress rend parfois la main avant d'avoir fini : on attend le fichier (2 minutes max).
for ($i = 0; $i -lt 120 -and -not ((Test-Path $sortie) -and $p.HasExited); $i++) { Start-Sleep 1 }
Pop-Location
if (-not (Test-Path $sortie)) { throw 'IExpress n a pas produit le fichier. Relance : npm run installateur' }
Write-Host "Prêt : $sortie ($([math]::Round((Get-Item $sortie).Length / 1MB, 2)) Mo)"
