# Seulement pour les essais sur GitHub : installe le vrai Ollama (installateur officiel, signature verifiee) et un modele.
param([string]$modele = 'qwen3:4b')
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$f = Join-Path $env:RUNNER_TEMP 'OllamaSetup.exe'
curl.exe -fsSL --retry 3 -o $f https://ollama.com/download/OllamaSetup.exe
if ($LASTEXITCODE -ne 0) { throw 'Telechargement en echec.' }
$s = Get-AuthenticodeSignature $f
if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'Ollama') { throw "Signature : $($s.Status) $($s.SignerCertificate.Subject)" }
# Pas de -Wait : il attendrait aussi l appli Ollama, que l installateur ouvre a la fin.
$p = Start-Process $f -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -PassThru
if (-not $p.WaitForExit(300000)) { throw 'Installateur bloque.' }
$o = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
# L installateur ouvre l appli : on attend qu elle reponde avant de telecharger le modele.
$pret = $false
for ($i = 1; $i -le 90 -and -not $pret; $i++) { Start-Sleep 1; try { $pret = (Invoke-WebRequest 'http://127.0.0.1:11434/api/version' -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch {} }
Write-Host "Ollama repond apres $i s : $pret"
$ErrorActionPreference = 'Continue'
if (-not $pret) { $s = Start-Process $o -ArgumentList 'serve' -WindowStyle Hidden -PassThru; Start-Sleep 10 }
cmd /c "`"$o`" pull $modele >nul 2>&1"
cmd /c "`"$o`" list 2>&1"
exit $LASTEXITCODE
