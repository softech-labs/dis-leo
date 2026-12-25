// Nettoyage des anciens secrets : avant la séance 7, Léo gardait en clair dans son dossier de données
// les mots de passe, codes, numéros de carte et IBAN tapés dans la discussion.
// Cette commande les cache avec masquerSecrets (le même filtre qu'à l'entrée), mais SEULEMENT dans les fichiers
// qui gardent ce que tu as tapé ou ce que Léo a répondu. Tous les autres fichiers ne sont jamais touchés.
// Elle ne supprime jamais rien : chaque fichier modifié est d'abord copié dans un dossier de sauvegarde privé.
import { readFileSync, writeFileSync, renameSync, readdirSync, lstatSync, mkdirSync, existsSync, accessSync, chmodSync,
  openSync, writeSync, fsyncSync, closeSync, unlinkSync, constants } from 'node:fs';
import { join, dirname } from 'node:path';
import { dossier as dossierLeo } from './store.mjs';
import { masquerSecrets } from './memoire.mjs';

// Liste autorisée : les seuls fichiers du dossier principal qui gardent tes messages ou les réponses de Léo.
export const FICHIERS_DISCUSSION = [
  'claude-missions.json', // missions confiées à l'équipe Claude (consigne + compte rendu)
  'conversations.json',   // échanges « moi / Léo » (memoire.mjs)
  'deja-dit.json',        // mémoire « déjà dit » de discussion.mjs (constante MEMOIRE)
  'lecons.json',          // carnet de leçons dictées ou corrigées
  'pages-vues.json',      // pages lues par l'extension, avec leur résumé
  'papiers-retenus.json', // ce que tu as choisi de retenir de tes documents
  'souvenirs.json',       // souvenirs gardés par l'extension
];
// Les discussions (sessions.mjs) : un seul niveau, sessions/<id>.json et sessions/index.json.
export const DOSSIER_SESSIONS = 'sessions';
export const PREFIXE_SAUVEGARDE = 'sauvegarde-avant-nettoyage-';
export const MSG_LEO_OUVERT = 'le fichier a changé pendant le nettoyage : Léo semble ouvert, ferme-le et relance';
const SANS_LIEN = constants.O_NOFOLLOW ?? 0; // n'ouvre jamais un lien symbolique (si le système le permet)

// Applique le masque à chaque chaîne (pas aux clés d'objet). Renvoie { valeur, n } (n = chaînes modifiées).
function masquerTout(v) {
  if (typeof v === 'string') { const m = masquerSecrets(v); return { valeur: m, n: m !== v ? 1 : 0 }; }
  if (Array.isArray(v)) { let n = 0; const valeur = v.map(x => { const r = masquerTout(x); n += r.n; return r.valeur; }); return { valeur, n }; }
  if (v && typeof v === 'object') {
    let n = 0; const valeur = {};
    for (const [k, x] of Object.entries(v)) { const r = masquerTout(x); n += r.n; valeur[k] = r.valeur; }
    return { valeur, n };
  }
  return { valeur: v, n: 0 };
}

// Garde la même mise en forme que le fichier d'origine (compact, 1 ou 2 espaces…).
function retrait(texte) {
  if (!texte.includes('\n')) return 0;
  const m = /\n([ \t]+)\S/.exec(texte);
  return m ? (m[1].startsWith('\t') ? '\t' : m[1].length) : 2;
}

// Vrai seulement pour un vrai fichier ou un vrai dossier : un lien symbolique n'est jamais suivi.
const infos = p => { try { return lstatSync(p); } catch { return null; } };
const estFichier = p => !!infos(p)?.isFile();

// Liste les fichiers à examiner (chemins relatifs) : la liste autorisée, puis les .json de sessions/ (un niveau).
function fichiersAExaminer(d) {
  const liste = FICHIERS_DISCUSSION.filter(nom => estFichier(join(d, nom)));
  if (infos(join(d, DOSSIER_SESSIONS))?.isDirectory()) {
    let noms = []; try { noms = readdirSync(join(d, DOSSIER_SESSIONS)); } catch {}
    for (const nom of noms.sort()) {
      const rel = join(DOSSIER_SESSIONS, nom);
      if (nom.endsWith('.json') && estFichier(join(d, rel))) liste.push(rel);
    }
  }
  return liste;
}

// Lit un fichier sans suivre de lien symbolique.
function lireOctets(chemin) {
  const fd = openSync(chemin, constants.O_RDONLY | SANS_LIEN);
  try { return readFileSync(fd); } finally { closeSync(fd); }
}

// Modifiable ? (fichier et dossier inscriptibles ; un fichier sans aucun droit d'écriture est en lecture seule)
function modifiable(chemin) {
  try {
    if (!(lstatSync(chemin).mode & 0o222)) return false;
    accessSync(chemin, constants.W_OK);
    accessSync(dirname(chemin), constants.W_OK);
    return true;
  } catch { return false; }
}

const deux = n => String(n).padStart(2, '0');
const horodatage = t => `${t.getFullYear()}-${deux(t.getMonth() + 1)}-${deux(t.getDate())}-${deux(t.getHours())}${deux(t.getMinutes())}`;
function nomSauvegarde(d, t) {
  const base = PREFIXE_SAUVEGARDE + horodatage(t);
  let nom = base; for (let i = 2; existsSync(join(d, nom)); i++) nom = `${base}-${i}`;
  return join(d, nom);
}

// Copie privée de l'original (dossiers 0o700, fichier 0o600), vérifiée octet pour octet.
function sauvegarder(sauvegarde, rel, octets) {
  mkdirSync(sauvegarde, { recursive: true, mode: 0o700 });
  const copie = join(sauvegarde, rel);
  mkdirSync(dirname(copie), { recursive: true, mode: 0o700 });
  writeFileSync(copie, octets, { flag: 'wx', mode: 0o600 });
  try { chmodSync(copie, 0o600); } catch {}
  if (!readFileSync(copie).equals(octets)) throw new Error('copie incomplète');
}

// Écriture sûre : .tmp propre au nettoyage, fsync, puis vérifie que le fichier n'a pas bougé avant de le remplacer.
export function remplacer(chemin, texte, octetsDepart) {
  const tmp = `${chemin}.nettoyage-${process.pid}.tmp`;
  try {
    const mode = lstatSync(chemin).mode & 0o777;
    const fd = openSync(tmp, 'wx', mode);
    try { writeSync(fd, texte); fsyncSync(fd); } finally { closeSync(fd); }
    if (!estFichier(chemin) || !lireOctets(chemin).equals(octetsDepart)) throw Object.assign(new Error(MSG_LEO_OUVERT), { change: true });
    renameSync(tmp, chemin);
  } catch (e) {
    try { unlinkSync(tmp); } catch {}
    throw e;
  }
}

// Aperçu (appliquer=false) : n'écrit rien. Appliquer : sauvegarde d'abord, puis écrit la version nettoyée.
// Renvoie { fichiers: [{ fichier, nbChainesModifiees }], illisibles: [fichier], erreurs: [{ fichier, erreur }], sauvegarde }.
export function nettoyerSecrets({ dossier = dossierLeo(), appliquer = false, maintenant = new Date() } = {}) {
  const fichiers = [], illisibles = [], erreurs = [];
  let sauvegarde = null;
  for (const rel of fichiersAExaminer(dossier)) {
    const chemin = join(dossier, rel);
    let octets, texte, donnees;
    try { octets = lireOctets(chemin); texte = octets.toString('utf8'); donnees = JSON.parse(texte); } catch { illisibles.push(rel); continue; }
    const { valeur, n } = masquerTout(donnees);
    if (!n) continue;
    if (!appliquer) { fichiers.push({ fichier: rel, nbChainesModifiees: n }); continue; }
    // 0) Fichier en lecture seule : on le signale, sans créer de sauvegarde pour lui.
    if (!modifiable(chemin)) { erreurs.push({ fichier: rel, erreur: 'pas modifiable (lecture seule)' }); continue; }
    // 1) Copie de l'original. Si elle échoue, on n'écrit pas ce fichier.
    try {
      const cible = sauvegarde ?? nomSauvegarde(dossier, maintenant);
      try { sauvegarder(cible, rel, octets); } finally { if (existsSync(cible)) sauvegarde = cible; }
    } catch (e) { erreurs.push({ fichier: rel, erreur: 'sauvegarde impossible : ' + raison(e) }); continue; }
    // 2) Écriture sûre de la version nettoyée.
    try {
      remplacer(chemin, JSON.stringify(valeur, null, retrait(texte)), octets);
      fichiers.push({ fichier: rel, nbChainesModifiees: n });
    } catch (e) { erreurs.push({ fichier: rel, erreur: e.change ? e.message : 'écriture impossible : ' + raison(e) }); }
  }
  return { fichiers, illisibles, erreurs, sauvegarde };
}

// Une phrase simple à la place d'un code d'erreur brut (EPERM, EACCES…).
function raison(e) {
  if (e.code === 'EPERM' || e.code === 'EBUSY') return 'fichier occupé, ferme Léo et relance';
  if (e.code === 'EACCES') return 'pas le droit d’écrire ce fichier';
  if (e.code === 'ENOSPC') return 'disque plein';
  return e.code || e.message;
}
