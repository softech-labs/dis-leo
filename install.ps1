# Installer Dis Leo sous Windows en une commande (Windows PowerShell 5.1 ou plus recent) :
#   irm https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.ps1 | iex
# Sur un Windows ancien (erreur TLS / SSL), la meme ligne precedee de l'activation de TLS 1.2 :
#   [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072; irm https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.ps1 | iex
#
# Attention : cette commande lance le code de la branche main tel quel, sans empreinte. Pour le lire avant :
# telecharge install.ps1, lis-le, puis lance : powershell -ExecutionPolicy Bypass -File install.ps1
#
# Ce que fait ce script :
# - telecharge la derniere version du code de Leo (branche main) depuis GitHub, dans un dossier temporaire ;
# - lance l'installateur habituel (installateur/installer.ps1) : il installe Leo dans ton dossier utilisateur,
#   telecharge Node.js s'il manque (et verifie son empreinte), cree les raccourcis ;
# - efface le dossier temporaire.
# Pas besoin d'etre administrateur. Tes reglages et la memoire de Leo (~/.disleo) sont toujours gardes.
#
# Ce fichier reste en ASCII pur (les accents sont fabriques avec [char]) : ainsi "irm | iex" marche
# quel que soit l'encodage que PowerShell devine. Il n'utilise ni "exit" ni "iex" : la fenetre reste ouverte.
#
# Variables facultatives, RESERVEES AUX TESTS :
#   DISLEO_ARCHIVE         chemin d'un zip local du code, utilise au lieu de GitHub
#   DISLEO_DOSSIER         dossier d'installation (par defaut : %LOCALAPPDATA%\DisLeo)
#                          (refuse sauf s'il s'appelle DisLeo, s'il est neuf ou vide, ou s'il contient deja Leo)
#   DISLEO_SANS_LANCEMENT  = 1 : ni raccourcis, ni demarrage automatique, ni lancement, ni fenetre
& {
  # Le depot GitHub de Dis Leo (une seule constante, a changer ici si le depot change de nom).
  $Depot = 'softech-labs/dis-leo'

  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  $e = [char]0xE9; $ag = [char]0xE0   # e accent aigu, a accent grave
  $leo = "L${e}o"
  function Dire($t) { Write-Host "  $t" -ForegroundColor Gray }

  Write-Host ""
  Write-Host "  Dis $leo - il pr${e}pare, tu d${e}cides, il fait." -ForegroundColor White

  $tmp = $null
  # L'installateur tourne dans la meme console et change son encodage (UTF-8) : on remet celui de l'utilisateur a la fin.
  $encodage = $null
  try { $encodage = [Console]::OutputEncoding } catch {}
  try {
    if ($PSVersionTable.PSVersion.Major -lt 5) { throw "Il faut Windows PowerShell 5.1 ou plus r${e}cent." }
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('disleo-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    $zip = Join-Path $tmp 'disleo.zip'

    # 1. Le code de Leo : une archive locale (tests) ou la derniere version sur GitHub.
    if ($env:DISLEO_ARCHIVE) {
      if (-not (Test-Path -LiteralPath $env:DISLEO_ARCHIVE -PathType Leaf)) { throw "Archive introuvable : $env:DISLEO_ARCHIVE" }
      Dire "J'utilise l'archive locale $env:DISLEO_ARCHIVE"
      Copy-Item -LiteralPath $env:DISLEO_ARCHIVE -Destination $zip
    } else {
      Dire "Je t${e}l${e}charge la derni$([char]0xE8)re version de $leo depuis GitHub..."
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
      $url = "https://codeload.github.com/$Depot/zip/refs/heads/main"
      try { Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing -TimeoutSec 600 }
      catch { throw "Le t${e}l${e}chargement n'a pas march${e} ($($_.Exception.Message)). V${e}rifie ta connexion internet, puis relance la commande." }
    }

    # 2. On decompresse et on trouve le dossier de Leo (celui qui contient package.json et l'installateur).
    Dire "Je d${e}compresse..."
    $extrait = Join-Path $tmp 'x'
    Expand-Archive -LiteralPath $zip -DestinationPath $extrait -Force
    $candidats = @(Get-Item -LiteralPath $extrait) + @(Get-ChildItem -LiteralPath $extrait -Directory)
    $racines = @($candidats | Where-Object {
        (Test-Path -LiteralPath (Join-Path $_.FullName 'package.json') -PathType Leaf) -and
        (Test-Path -LiteralPath (Join-Path $_.FullName 'installateur\installer.ps1') -PathType Leaf) })
    if ($racines.Count -ne 1) { throw "L'archive t${e}l${e}charg${e}e ne ressemble pas ${ag} $leo. Relance la commande." }
    $source = $racines[0].FullName

    # 3. L'installateur habituel, dans un processus PowerShell a part (sans profil), dans cette meme console.
    # Appel direct avec & (et non Start-Process) : & met chaque argument entre guillemets comme il faut
    # (Start-Process de PowerShell 5.1 colle -ArgumentList avec des espaces, sans guillemets : un nom
    # d'utilisateur avec un espace, comme "Jean Paul", casserait la commande) ; la sortie reste dans
    # cette fenetre ; $LASTEXITCODE donne le code de sortie de l'installateur (exit 1 en cas d'echec).
    $powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    if (-not (Test-Path -LiteralPath $powershell)) { $powershell = 'powershell.exe' }
    $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $source 'installateur\installer.ps1'), '-Source', $source)
    if ($env:DISLEO_DOSSIER) { $arguments += @('-Dossier', $env:DISLEO_DOSSIER) }
    if ($env:DISLEO_SANS_LANCEMENT -eq '1') { $arguments += @('-SansRaccourcis', '-SansDemarrage', '-SansLancer', '-Silencieux') }
    $ErrorActionPreference = 'Continue'
    & $powershell @arguments
    $code = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($code -ne 0) { throw "L'installation ne s'est pas termin${e}e (code $code). Relance la commande." }
    # La commande leo marche tout de suite dans CETTE fenetre (l'installateur a tourne dans un autre processus).
    $dossierLeo = if ($env:DISLEO_DOSSIER) { $env:DISLEO_DOSSIER } else { Join-Path $env:LOCALAPPDATA 'DisLeo' }
    $binLeo = Join-Path $dossierLeo 'bin'
    if ((Test-Path -LiteralPath (Join-Path $binLeo 'leo.cmd')) -and -not (@($env:Path -split ';') | Where-Object { $_.TrimEnd('\') -ieq $binLeo.TrimEnd('\') })) { $env:Path = $env:Path.TrimEnd(';') + ';' + $binLeo }
  } catch {
    Write-Host ""
    Write-Host "  Oups : $($_.Exception.Message)" -ForegroundColor Red
  } finally {
    if ($encodage) { try { [Console]::OutputEncoding = $encodage } catch {} }
    if ($tmp -and (Test-Path -LiteralPath $tmp)) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  }
}
