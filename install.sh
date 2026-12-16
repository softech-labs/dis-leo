#!/bin/sh
# Installer Dis Léo sur macOS ou Linux, en une commande :
#   curl -fsSL https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.sh | sh
# Désinstaller (tes réglages et la mémoire de Léo, dans ~/.disleo, sont gardés) :
#   curl -fsSL https://raw.githubusercontent.com/softech-labs/dis-leo/main/install.sh | sh -s -- --desinstaller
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
#   DISLEO_DOSSIER  dossier complet (commence par /) qui reçoit « disleo/app » (par défaut : ${XDG_DATA_HOME:-~/.local/share})
#   DISLEO_BIN      dossier complet de la commande « leo » (par défaut : ~/.local/bin)
#   DISLEO_ROOT_OK  = 1 : accepte de tourner en root (déconseillé : Léo s'installe pour ton utilisateur, sans sudo)
set -eu

# Le dépôt GitHub de Dis Léo (une seule constante, à changer ici si le dépôt change de nom).
DEPOT="softech-labs/dis-leo"

# 2e ligne exacte de la commande « leo » écrite par ce script : on ne remplace ou supprime que celle-là.
MARQUE="disleo-lanceur"
LIGNE_MARQUE="# $MARQUE : commande « leo » de Dis Léo, créée par install.sh (retirée par install.sh --desinstaller)."
DL=""
APP=""
TMP=""
NOUVEAU=""   # dossier provisoire …/disleo/.app-nouveau-XXXXXX (la nouvelle version, avant sa mise en place)
ANCIEN=""    # dossier provisoire …/disleo/.app-ancien-XXXXXX (l'ancienne version, gardée jusqu'à la fin)

dire() { printf '  %s\n' "$*"; }
echec() { printf '\n  Oups : %s\n\n' "$*" >&2; exit 1; }

# Vrai si le chemin est bien « $DL/app », « $DL/.app-nouveau-… » ou « $DL/.app-ancien-… » :
# chemin complet et propre (sans // ni . ni ..), dans le dossier « …/disleo » de Léo.
chemin_sur() {
  case $1 in
    *//* | */./* | */../* | */. | */..) return 1 ;;
  esac
  case ${1%/*} in
    /*/disleo) ;;
    *) return 1 ;;
  esac
  [ -n "${DL:-}" ] && [ "${1%/*}" = "$DL" ] || return 1
  case ${1##*/} in
    app | .app-nouveau-?* | .app-ancien-?*) return 0 ;;
  esac
  return 1
}

# Garde-fou : on ne supprime ou ne déplace un dossier que si chemin_sur l'accepte.
garde() {
  chemin_sur "$1" || echec "Chemin inattendu « $1 » : par prudence, je ne supprime rien."
}

existe() { [ -e "$1" ] || [ -L "$1" ]; }

nettoyer() {
  # Coupure (Ctrl-C, erreur) entre la mise de côté de l'ancienne version et la mise en place de la nouvelle :
  # l'ancienne est remise à sa place. Si c'est impossible, elle est gardée et on dit où.
  if [ -n "$ANCIEN" ] && chemin_sur "$ANCIEN" && [ -d "$ANCIEN" ] && [ ! -L "$ANCIEN" ]; then
    if existe "$ANCIEN/app" && ! existe "$APP"; then
      if mv -- "$ANCIEN/app" "$APP" 2>/dev/null; then
        printf "  L'installation ne s'est pas terminée : l'ancienne version de Léo est remise en place, elle marche comme avant.\n" >&2
      fi
    fi
    if existe "$ANCIEN/app" && ! existe "$APP"; then
      printf "  L'ancienne version de Léo est gardée dans %s\n" "$ANCIEN" >&2
    else
      rm -rf -- "$ANCIEN"
    fi
  fi
  if [ -n "$NOUVEAU" ] && chemin_sur "$NOUVEAU" && [ -d "$NOUVEAU" ] && [ ! -L "$NOUVEAU" ]; then rm -rf -- "$NOUVEAU"; fi
  if [ -n "$TMP" ] && [ -d "$TMP" ]; then rm -rf -- "$TMP"; fi
}

# Met un texte entre apostrophes pour le shell (un chemin avec espaces ou guillemets reste intact).
entre_apostrophes() {
  printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"
}

# Vrai si le fichier est une commande « leo » créée par ce script : un vrai fichier (jamais un lien)
# dont la 2e ligne est exactement LIGNE_MARQUE.
est_notre_lanceur() {
  [ -f "$1" ] && [ ! -L "$1" ] && [ "$(sed -n 2p "$1" 2>/dev/null)" = "$LIGNE_MARQUE" ]
}

absolu() { case $1 in /*) return 0 ;; esac; return 1; }

# Retire toutes les barres « / » de fin (« / » seul devient vide).
sans_barre_finale() {
  v=$1
  while :; do
    case $v in */) v=${v%/} ;; *) break ;; esac
  done
  printf '%s' "$v"
}

verifier_root() {
  uid=$(id -u 2>/dev/null || echo '')
  if [ "$uid" = 0 ] && [ "${DISLEO_ROOT_OK:-}" != 1 ]; then
    echec "Tu lances cette commande en administrateur (root, ou avec sudo). Léo s'installe pour ton utilisateur, sans sudo : relance-la sans sudo, depuis ton compte habituel. (Pour vraiment l'installer pour root : DISLEO_ROOT_OK=1.)"
  fi
}

preparer_chemins() {
  [ -n "${HOME:-}" ] || echec "Je ne trouve pas ton dossier personnel (la variable HOME est vide)."
  if [ -n "${DISLEO_DOSSIER:-}" ]; then
    BASE=$DISLEO_DOSSIER
  elif [ -n "${XDG_DATA_HOME:-}" ] && absolu "$XDG_DATA_HOME"; then
    BASE=$XDG_DATA_HOME
  else
    BASE=$HOME/.local/share
  fi
  absolu "$BASE" || echec "Le dossier d'installation doit être un chemin complet, qui commence par « / » (reçu : « $BASE »)."
  BASE=$(sans_barre_finale "$BASE")
  [ -n "$BASE" ] || echec "Je n'installe pas Léo à la racine du disque (« / ») : choisis un autre dossier, par exemple DISLEO_DOSSIER=\"\$HOME/.local/share\"."
  DL="$BASE/disleo"
  APP="$DL/app"
  BIN=${DISLEO_BIN:-$HOME/.local/bin}
  absolu "$BIN" || echec "Le dossier de la commande « leo » (DISLEO_BIN) doit être un chemin complet, qui commence par « / » (reçu : « $BIN »)."
  BIN=$(sans_barre_finale "$BIN")
  [ -n "$BIN" ] || echec "Je ne mets pas la commande « leo » à la racine du disque (« / ») : choisis un autre dossier pour DISLEO_BIN."
  LANCEUR="$BIN/leo"
  garde "$APP"
  verifier_dossier_leo
}

# Le dossier « …/disleo » doit être un vrai dossier (ou absent) : jamais un lien symbolique, qui ferait
# remplacer ou supprimer des fichiers ailleurs que prévu.
verifier_dossier_leo() {
  if [ -L "$DL" ]; then
    echec "$DL est un lien symbolique : par prudence, je ne touche à rien. Remplace-le par un vrai dossier, ou choisis un autre dossier avec DISLEO_DOSSIER."
  fi
  if [ -e "$DL" ] && [ ! -d "$DL" ]; then
    echec "$DL existe mais ce n'est pas un dossier : par prudence, je ne touche à rien."
  fi
}

# Restes d'une installation coupée (.app-nouveau-*, .app-ancien-*) : s'il n'y a plus d'app,
# l'ancienne version est remise en place ; le reste est supprimé (avec le garde-fou).
nettoyer_restes() {
  [ -d "$DL" ] || return 0
  for reste in "$DL"/.app-ancien-* "$DL"/.app-nouveau-*; do
    if [ ! -d "$reste" ] || [ -L "$reste" ]; then continue; fi
    garde "$reste"
    case ${reste##*/} in
      .app-ancien-*)
        if ! existe "$APP" && [ -d "$reste/app" ] && [ ! -L "$reste/app" ]; then
          mv -- "$reste/app" "$APP" || echec "Je n'ai pas pu remettre en place la version gardée dans $reste."
          dire "J'ai remis en place la version de Léo d'une installation coupée."
        fi
        ;;
    esac
    rm -rf -- "$reste"
  done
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
    wget -q --https-only -O "$archive" "$url" ||
      echec "Le téléchargement n'a pas marché (il faut un wget qui connaît --https-only, ou curl). Vérifie ta connexion internet, puis relance cette commande."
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
  if existe "$LANCEUR"; then
    if ! est_notre_lanceur "$LANCEUR"; then
      dire "Une autre commande « leo » existe déjà dans $BIN : je n'y touche pas."
      dire "Pour lancer Léo : node $(entre_apostrophes "$APP/bin/leo.mjs") tableau"
      return 1
    fi
  fi
  provisoire=""
  # Le fichier provisoire est créé par mktemp (nom unique, jamais un lien existant), puis renommé d'un coup.
  if mkdir -p -- "$BIN" && provisoire=$(mktemp "$BIN/.leo-nouveau-XXXXXX" 2>/dev/null) && [ -n "$provisoire" ] && {
    printf '#!/bin/sh\n'
    printf '%s\n' "$LIGNE_MARQUE"
    printf 'exec node %s "$@"\n' "$(entre_apostrophes "$APP/bin/leo.mjs")"
  } >"$provisoire" && chmod 755 "$provisoire" && mv -f -- "$provisoire" "$LANCEUR"; then
    return 0
  fi
  if [ -n "$provisoire" ]; then rm -f -- "$provisoire" 2>/dev/null || true; fi
  dire "Je n'ai pas pu créer la commande « leo » dans $BIN."
  dire "Pour lancer Léo : node $(entre_apostrophes "$APP/bin/leo.mjs") tableau"
  return 1
}

# Remplace l'app sans jamais rester sans rien : la nouvelle version est d'abord copiée à côté,
# l'ancienne est mise de côté, la nouvelle prend sa place, puis seulement l'ancienne est supprimée.
mettre_en_place() {
  mkdir -p -- "$DL"
  verifier_dossier_leo
  nettoyer_restes
  NOUVEAU=$(mktemp -d "$DL/.app-nouveau-XXXXXX") || echec "Je n'ai pas pu créer de dossier provisoire dans $DL."
  garde "$NOUVEAU"
  cp -R -- "$SOURCE" "$NOUVEAU/app" || echec "Je n'ai pas pu copier Léo dans $DL (place sur le disque ?). Rien n'est changé."
  if existe "$APP"; then
    garde "$APP"
    ANCIEN=$(mktemp -d "$DL/.app-ancien-XXXXXX") || echec "Je n'ai pas pu créer de dossier provisoire dans $DL. Rien n'est changé."
    garde "$ANCIEN"
    mv -- "$APP" "$ANCIEN/app" || echec "Je n'ai pas pu mettre l'ancienne version de côté. Rien n'est changé."
  fi
  # Un seul chemin d'échec : le nettoyage (trap nettoyer) remet l'ancienne version en place et le dit.
  mv -- "$NOUVEAU/app" "$APP" || echec "Je n'ai pas pu mettre la nouvelle version en place."
  rmdir -- "$NOUVEAU" 2>/dev/null || true
  NOUVEAU=""
  if [ -n "$ANCIEN" ]; then
    garde "$ANCIEN"
    rm -rf -- "$ANCIEN"
    ANCIEN=""
  fi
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
  mettre_en_place

  lanceur_ok=1
  ecrire_lanceur || lanceur_ok=0

  version=$(node -p 'require(process.argv[1]).version' "$APP/package.json" 2>/dev/null || echo '?')
  printf '\n'
  dire "C'est prêt : Dis Léo $version est installé."
  dire "Tes réglages et la mémoire de Léo restent dans ~/.disleo (par défaut)."
  if [ "$lanceur_ok" -eq 1 ]; then
    dire "Pour démarrer : leo tableau"
    case ":${PATH:-}:" in
      *":$BIN:"*) ;;
      *)
        dire "Le dossier $BIN n'est pas dans ton PATH. Ajoute cette ligne à ~/.bashrc (ou ~/.zshrc sur Mac),"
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
  nettoyer_restes   # restes d'une installation coupée
  garde "$APP"
  if existe "$APP"; then
    rm -rf -- "$APP"
    dire "Léo est retiré de $APP"
  else
    dire "Léo n'est pas installé dans $APP"
  fi
  if est_notre_lanceur "$LANCEUR"; then
    rm -f -- "$LANCEUR"
    dire "Commande « leo » retirée de $BIN"
  elif existe "$LANCEUR"; then
    dire "La commande « leo » de $BIN n'a pas été créée par ce script : je n'y touche pas."
  fi
  rmdir -- "$DL" 2>/dev/null || true   # seulement s'il est vide
  dire "Tes réglages et la mémoire de Léo sont gardés dans ~/.disleo (par défaut) : supprime ce dossier toi-même si tu n'en veux plus."
}

principal() {
  action=installer
  for option in "$@"; do
    case $option in
      --desinstaller | --désinstaller) action=desinstaller ;;
      -h | --aide | --help)
        dire "Installer Dis Léo :    sh install.sh"
        dire "Désinstaller Dis Léo : sh install.sh --desinstaller"
        dire "Sans télécharger le script avant :"
        dire "  curl -fsSL https://raw.githubusercontent.com/$DEPOT/main/install.sh | sh"
        dire "  curl -fsSL https://raw.githubusercontent.com/$DEPOT/main/install.sh | sh -s -- --desinstaller"
        return 0
        ;;
      *) echec "Option inconnue : $option (options possibles : --desinstaller, --aide)" ;;
    esac
  done
  trap nettoyer EXIT
  trap 'exit 1' HUP INT TERM
  printf '\n'
  dire "Dis Léo — il prépare, tu décides, il fait."
  verifier_root
  preparer_chemins
  "$action"
}

# Tout est dans des fonctions : si le téléchargement de ce script est coupé en route, rien ne s'exécute à moitié.
principal "$@"
