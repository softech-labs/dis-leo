# Garde-fous partagés par installer.ps1 et desinstaller.ps1 (chargés avec « . ») : le dossier d'installation
# est borné et une suppression ne suit jamais une jonction. Un seul exemplaire, pour qu'ils restent identiques.
# installer.ps1 copie ce fichier à côté de desinstaller.ps1, dans le dossier d'installation.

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
