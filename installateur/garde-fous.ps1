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

# La commande « leo » dans un terminal : le dossier <Dossier>\bin dans le PATH de l'utilisateur (jamais celui du système).
# On lit et réécrit la valeur brute du registre (type ExpandString) pour garder intactes les entrées comme %USERPROFILE%.
function Lire-CheminUtilisateur { [string](Get-Item 'HKCU:\Environment').GetValue('Path', '', 'DoNotExpandEnvironmentNames') }
function Ecrire-CheminUtilisateur([string[]]$entrees) {
  $valeur = (@($entrees) | Where-Object { $_ }) -join ';'
  if ($valeur) { Set-ItemProperty 'HKCU:\Environment' -Name Path -Value $valeur -Type ExpandString }
  else { Remove-ItemProperty 'HKCU:\Environment' -Name Path -ErrorAction SilentlyContinue }
  # Prévient Windows que le PATH a changé (les nouvelles fenêtres de terminal le verront).
  [Environment]::SetEnvironmentVariable('DISLEO_CHEMIN_MAJ', '1', 'User'); [Environment]::SetEnvironmentVariable('DISLEO_CHEMIN_MAJ', $null, 'User')
}
function Meme-Entree([string]$a, [string]$b) { return ($a.Trim().TrimEnd('\') -ieq $b.Trim().TrimEnd('\')) }
function Ajouter-CheminUtilisateur([string]$d) {
  $entrees = @((Lire-CheminUtilisateur) -split ';' | Where-Object { $_ })
  if ($entrees | Where-Object { Meme-Entree $_ $d }) { return $false }
  Ecrire-CheminUtilisateur (@($entrees) + $d); return $true
}
function Retirer-CheminUtilisateur([string]$d) {
  $entrees = @((Lire-CheminUtilisateur) -split ';' | Where-Object { $_ })
  $reste = @($entrees | Where-Object { -not (Meme-Entree $_ $d) })
  if ($reste.Count -eq $entrees.Count) { return $false }
  Ecrire-CheminUtilisateur $reste; return $true
}
