#!/bin/sh
# Installer Dis Léo sur macOS ou Linux, en une commande :
#   curl -fsSL https://raw.githubusercontent.com/ORGANISATION/dis-leo/main/install.sh | sh
# Désinstaller (tes réglages et la mémoire de Léo, dans ~/.disleo, sont gardés) :
#   curl -fsSL https://raw.githubusercontent.com/ORGANISATION/dis-leo/main/install.sh | sh -s -- --desinstaller
#
# Ce que fait ce script :
# - vérifie que Node.js 22 ou plus est là (il ne l'installe pas lui-même) ;
# - télécharge la dernière version du code (branche main) depuis GitHub ;
# - la copie dans ${XDG_DATA_HOME:-~/.local/share}/disleo/app (seul ce dossier est remplacé) ;
# - crée la commande « leo » dans ~/.local/bin.
# Pas de sudo, pas de démarrage automatique, aucun fichier du shell modifié. ~/.disleo n'est jamais touché.
#
# Variables facultatives (surtout pour les tests) :
#   DISLEO_ARCHIVE  chemin d'une archive .tar.gz locale à utiliser au lieu de GitHub
#   DISLEO_DOSSIER  dossier qui reçoit « disleo/app » (par défaut : ${XDG_DATA_HOME:-~/.local/share})
#   DISLEO_BIN      dossier de la commande « leo » (par défaut : ~/.local/bin)
set -eu

# Le dépôt GitHub de Dis Léo (une seule constante, à changer ici si le dépôt change de nom).
DEPOT="ORGANISATION/dis-leo"

MARQUE="disleo-lanceur"   # repère écrit dans la commande « leo » : on ne remplace ou supprime qu'elle
TMP=""
NOUVEAU=""

dire() { printf '  %s\n' "$*"; }
echec() { printf '\n  Oups : %s\n\n' "$*" >&2; exit 1; }

nettoyer() {
  if [ -n "$TMP" ] && [ -d "$TMP" ]; then rm -rf -- "$TMP"; fi
  if [ -n "$NOUVEAU" ] && [ -d "$NOUVEAU" ]; then rm -rf -- "$NOUVEAU"; fi
}

# Garde-fou : on ne supprime un dossier que s'il s'appelle bien « …/disleo/app », avec un chemin complet et propre.
garde() {
  case $1 in
    /*/disleo/app) ;;
    *) echec "Chemin inattendu « $1 » : par prudence, je ne supprime rien." ;;
  esac
  case $1 in
    *//* | */./* | */../*) echec "Chemin inattendu « $1 » : par prudence, je ne supprime rien." ;;
  esac
}

# Met un texte entre apostrophes pour le shell (un chemin avec espaces ou guillemets reste intact).
entre_apostrophes() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"
}

# Vrai si le fichier est une commande « leo » créée par ce script (jamais un lien, jamais celle d'un autre).
est_notre_lanceur() {
  [ -f "$1" ] && [ ! -L "$1" ] && grep -q "$MARQUE" "$1" 2>/dev/null
}

preparer_chemins() {
  [ -n "${HOME:-}" ] || echec "Je ne trouve pas ton dossier personnel (la variable HOME est vide)."
  BASE="${DISLEO_DOSSIER:-${XDG_DATA_HOME:-$HOME/.local/share}}"
  BASE="${BASE%/}"
  [ -n "$BASE" ] || echec "Dossier d'installation vide : par prudence, je ne fais rien."
  APP="$BASE/disleo/app"
  BIN="${DISLEO_BIN:-$HOME/.local/bin}"
  BIN="${BIN%/}"
  [ -n "$BIN" ] || echec "Dossier de la commande « leo » vide : par prudence, je ne fais rien."
  LANCEUR="$BIN/leo"
  garde "$APP"
}

verifier_node() {
  command -v node >/dev/null 2>&1 || echec "Node.js est introuvable. Installe Node 22 ou plus depuis nodejs.org, puis relance cette commande."
  majeur=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)
  case $majeur in '' | *[!0-9]*) majeur=0 ;; esac
  [ "$majeur" -ge 22 ] || echec "Léo a besoin de Node 22 ou plus (tu as : $(node -v 2>/dev/null || echo inconnu)). Installe Node 22 ou plus depuis nodejs.org, puis relance cette commande."
}

telecharger() {
  archive="$TMP/disleo.tar.gz"
  if [ -n "${DISLEO_ARCHIVE:-}" ]; then
    [ -f "$DISLEO_ARCHIVE" ] || echec "Archive introuvable : $DISLEO_ARCHIVE"
    dire "J'utilise l'archive locale $DISLEO_ARCHIVE"
    cp -- "$DISLEO_ARCHIVE" "$archive"
    return 0
  fi
  url="https://codeload.github.com/$DEPOT/tar.gz/refs/heads/main"
  dire "Je télécharge la dernière version de Léo depuis GitHub…"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --proto '=https' --tlsv1.2 --retry 2 -o "$archive" "$url" ||
      echec "Le téléchargement n'a pas marché. Vérifie ta connexion internet, puis relance cette commande."
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O "$archive" "$url" ||
      echec "Le téléchargement n'a pas marché. Vérifie ta connexion internet, puis relance cette commande."
  else
    echec "Il me faut curl ou wget pour télécharger Léo. Installe l'un des deux, puis relance cette commande."
  fi
}

# Trouve le dossier extrait qui contient Léo (package.json et bin/leo.mjs).
trouver_source() {
  SOURCE=""
  for d in "$TMP/x" "$TMP/x"/*; do
    if [ -d "$d" ] && [ -f "$d/package.json" ] && [ -f "$d/bin/leo.mjs" ]; then
      [ -z "$SOURCE" ] || echec "L'archive téléchargée ne ressemble pas à Léo (plusieurs dossiers possibles)."
      SOURCE="$d"
    fi
  done
  [ -n "$SOURCE" ] || echec "L'archive téléchargée ne ressemble pas à Léo (package.json ou bin/leo.mjs manquant)."
}

ecrire_lanceur() {
  if [ -e "$LANCEUR" ] || [ -L "$LANCEUR" ]; then
    if ! est_notre_lanceur "$LANCEUR"; then
      dire "Une autre commande « leo » existe déjà dans $BIN : je n'y touche pas."
      dire "Pour lancer Léo : node $(entre_apostrophes "$APP/bin/leo.mjs") tableau"
      return 1
    fi
  fi
  provisoire="$BIN/.leo-nouveau-$$"
  if mkdir -p -- "$BIN" && {
    printf '#!/bin/sh\n'
    printf '# %s : commande « leo » de Dis Léo, créée par install.sh (retirée par install.sh --desinstaller).\n' "$MARQUE"
    printf 'exec node %s "$@"\n' "$(entre_apostrophes "$APP/bin/leo.mjs")"
  } >"$provisoire" && chmod 755 "$provisoire" && mv -f -- "$provisoire" "$LANCEUR"; then
    return 0
  fi
  rm -f -- "$provisoire" 2>/dev/null || true
  dire "Je n'ai pas pu créer la commande « leo » dans $BIN."
  dire "Pour lancer Léo : node $(entre_apostrophes "$APP/bin/leo.mjs") tableau"
  return 1
}

installer() {
  verifier_node
  command -v tar >/dev/null 2>&1 || echec "Il me faut la commande tar pour décompresser Léo. Installe-la, puis relance cette commande."

  TMP=$(mktemp -d 2>/dev/null || mktemp -d -t disleo)
  [ -n "$TMP" ] && [ -d "$TMP" ] || echec "Je n'ai pas pu créer de dossier temporaire."
  telecharger

  dire "Je décompresse…"
  mkdir -- "$TMP/x"
  tar -xzf "$TMP/disleo.tar.gz" -C "$TMP/x" || echec "L'archive est abîmée. Relance cette commande."
  trouver_source

  dire "J'installe Léo dans $APP"
  mkdir -p -- "$BASE/disleo"
  NOUVEAU="$BASE/disleo/.app-nouveau-$$"
  cp -R -- "$SOURCE" "$NOUVEAU"
  garde "$APP"
  if [ -e "$APP" ] || [ -L "$APP" ]; then rm -rf -- "$APP"; fi
  mv -- "$NOUVEAU" "$APP"
  NOUVEAU=""

  lanceur_ok=1
  ecrire_lanceur || lanceur_ok=0

  version=$(node -p 'require(process.argv[1]).version' "$APP/package.json" 2>/dev/null || echo '?')
  printf '\n'
  dire "C'est prêt : Dis Léo $version est installé."
  dire "Tes réglages et la mémoire de Léo restent dans ~/.disleo."
  if [ "$lanceur_ok" -eq 1 ]; then
    dire "Pour démarrer : leo tableau"
    case ":${PATH:-}:" in
      *":$BIN:"*) ;;
      *)
        dire "Le dossier $BIN n'est pas dans ton PATH. Ajoute cette ligne à ~/.profile (ou ~/.zshrc sur Mac),"
        dire "puis ouvre un nouveau terminal :"
        if [ -z "${DISLEO_BIN:-}" ]; then
          # shellcheck disable=SC2016 # la ligne est à copier telle quelle, $HOME et $PATH compris
          dire '  export PATH="$HOME/.local/bin:$PATH"'
        else
          # shellcheck disable=SC2016
          dire "  export PATH=$(entre_apostrophes "$BIN")"':"$PATH"'
        fi
        dire "En attendant : $(entre_apostrophes "$LANCEUR") tableau"
        ;;
    esac
  fi
  dire "Pour le retirer un jour :"
  dire "  curl -fsSL https://raw.githubusercontent.com/$DEPOT/main/install.sh | sh -s -- --desinstaller"
  printf '\n'
}

desinstaller() {
  garde "$APP"
  if [ -e "$APP" ] || [ -L "$APP" ]; then
    rm -rf -- "$APP"
    dire "Léo est retiré de $APP"
  else
    dire "Léo n'est pas installé dans $APP"
  fi
  if est_notre_lanceur "$LANCEUR"; then
    rm -f -- "$LANCEUR"
    dire "Commande « leo » retirée de $BIN"
  elif [ -e "$LANCEUR" ] || [ -L "$LANCEUR" ]; then
    dire "La commande « leo » de $BIN n'a pas été créée par ce script : je n'y touche pas."
  fi
  rmdir -- "$BASE/disleo" 2>/dev/null || true   # seulement s'il est vide
  dire "Tes réglages et la mémoire de Léo sont gardés dans ~/.disleo (supprime ce dossier toi-même si tu n'en veux plus)."
}

principal() {
  action=installer
  for option in "$@"; do
    case $option in
      --desinstaller | --désinstaller) action=desinstaller ;;
      -h | --aide | --help)
        dire "Installer Dis Léo :    sh install.sh"
        dire "Désinstaller Dis Léo : sh install.sh --desinstaller"
        return 0
        ;;
      *) echec "Option inconnue : $option (options possibles : --desinstaller, --aide)" ;;
    esac
  done
  trap nettoyer EXIT
  trap 'exit 1' HUP INT TERM
  printf '\n'
  dire "Dis Léo — il prépare, tu décides, il fait."
  preparer_chemins
  "$action"
}

# Tout est dans des fonctions : si le téléchargement de ce script est coupé en route, rien ne s'exécute à moitié.
principal "$@"
