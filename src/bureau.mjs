// Journal du bureau : ce que font les agents, ligne par ligne, dans ~/.disleo/bureau.jsonl (rien ne sort du PC).
// Une ligne = un événement (une mission commence, un agent finit une étape, un collègue relit…).
// Règles :
//  - on AJOUTE une ligne à la fin, on ne réécrit jamais les lignes anciennes ;
//  - la liste des événements est fermée (QUOI) : tout le reste est refusé ;
//  - les textes passent par nettoyer() (clés, mots de passe et chemins masqués) ;
//  - le journal ne casse jamais une mission : toute erreur est avalée.
// Le tableau suit le bureau « en direct » grâce à abonner() (voir la route /api/bureau/flux).
import { appendFileSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { dossier, remplacer } from './store.mjs';
import { nettoyer } from './journal.mjs';

const FICHIER = 'bureau.jsonl';
const ANCIEN = 'bureau-ancien.jsonl';

// Les seuls événements acceptés.
export const QUOI = Object.freeze(['mission-debut', 'etape-debut', 'etape-fait', 'etape-echec', 'manque', 'revue', 'correction',
  'mission-fin', 'embauche', 'depart', 'responsable', 'claude-debut', 'claude-agent-debut', 'claude-agent-fin', 'claude-fin', 'fiche-ouverte', 'fiche-fermee', 'garde-fou',
  'reunion-debut', 'tour-de-table', 'question', 'reunion-reponse', 'reunion-fin',
  'outil-propose', 'outil-ecarte', 'outil-reponse']);
const QUOI_OK = new Set(QUOI);

// Réglages (modifiables par les tests) : au-delà de maxOctets, le fichier part en bureau-ancien.jsonl.
export const reglages = { maxOctets: 2 * 1024 * 1024 };
const MAX_TEXTE = 200;
const MAX_LIRE = 200;
const QUEUE_OCTETS = 512 * 1024; // pour lire, on ne regarde que la fin du fichier

// Le numéro de la dernière ligne, retrouvé au premier appel. On retient aussi la taille du fichier après notre
// dernière écriture : si elle a changé sans nous (un autre Léo a écrit), on relit le dernier numéro.
const etat = { dossier: null, n: 0, taille: -1 };
const abonnes = new Set();

// Lit la fin d'un fichier (ou tout le fichier s'il est petit). Renvoie les lignes complètes.
function queue(chemin, octets = QUEUE_OCTETS) {
  let fd;
  try {
    const taille = statSync(chemin).size;
    if (!taille) return [];
    const debut = Math.max(0, taille - octets);
    const tampon = Buffer.alloc(taille - debut);
    fd = openSync(chemin, 'r');
    readSync(fd, tampon, 0, tampon.length, debut);
    const lignes = tampon.toString('utf8').split('\n');
    if (debut > 0) lignes.shift(); // la première ligne est coupée : on l'ignore
    return lignes.filter(l => l.trim());
  } catch { return []; }
  finally { if (fd !== undefined) try { closeSync(fd); } catch { /* déjà fermé */ } }
}

// Les lignes lisibles d'un fichier (les lignes cassées sont ignorées).
function lignesDe(chemin, octets) {
  const out = [];
  for (const l of queue(chemin, octets)) {
    try { const o = JSON.parse(l); if (o && typeof o === 'object' && Number.isInteger(o.n)) out.push(o); } catch { /* ligne illisible */ }
  }
  return out;
}

// Plus grand numéro trouvé à la fin du fichier (ou de l'ancien, juste après une rotation).
function dernierNumero(d) {
  for (const nom of [FICHIER, ANCIEN]) {
    const l = lignesDe(join(d, nom), 64 * 1024);
    if (l.length) return Math.max(...l.map(x => x.n));
  }
  return 0;
}

// Le dernier octet du fichier n'est pas un retour à la ligne : la dernière ligne a été coupée.
function finSansRetour(chemin, taille) {
  let fd;
  try { fd = openSync(chemin, 'r'); const b = Buffer.alloc(1); readSync(fd, b, 0, 1, taille - 1); return b[0] !== 0x0a; }
  catch { return false; }
  finally { if (fd !== undefined) try { closeSync(fd); } catch { /* déjà fermé */ } }
}

// Limite connue : deux Léo qui écrivent au même instant dans le même dossier peuvent donner deux fois
// le même numéro (pas de verrou de fichier). Un seul Léo tourne par PC, ce cas ne se présente pas en pratique.
function prepare() {
  const d = dossier();
  if (d !== etat.dossier) Object.assign(etat, { dossier: d, n: 0, taille: -1 });
  return d;
}

// Un texte court et propre (ou undefined si vide).
const borne = (v, max) => {
  if (v === undefined || v === null || v === '') return undefined;
  const t = nettoyer(String(v)).replace(/[\r\n]+/g, ' ').trim();
  if (!t) return undefined;
  const c = Array.from(t); // par caractères entiers : un emoji n'est jamais coupé en deux
  return c.length > max ? c.slice(0, max - 1).join('') + '…' : t;
};

// Ajoute un événement. Renvoie la ligne écrite, ou null (événement refusé ou écriture impossible).
export function noter({ qui, nom, quoi, mission, etape, statut, texte } = {}) {
  try {
    if (!QUOI_OK.has(quoi)) return null;
    const d = prepare();
    const chemin = join(d, FICHIER);
    // Rotation : un fichier trop gros part en « ancien » (l'ancien précédent est remplacé), on repart à neuf.
    let taille = 0; try { taille = statSync(chemin).size; } catch { /* pas encore de fichier */ }
    if (taille !== etat.taille) etat.n = Math.max(etat.n, dernierNumero(d));
    // Lu par un autre au même instant (Windows refuse) : on écrit à la suite, et on rangera la prochaine fois.
    if (taille > reglages.maxOctets) try { remplacer(chemin, join(d, ANCIEN), { essais: 4 }); taille = 0; } catch { /* la prochaine fois */ }
    const ligne = { n: etat.n + 1, t: new Date().toISOString(), qui: borne(qui, 80), nom: borne(nom, 80), quoi,
      mission: borne(mission, 80), etape: Number.isInteger(etape) ? etape : borne(etape, 120), statut: borne(statut, 40), texte: borne(texte, MAX_TEXTE) };
    for (const k of Object.keys(ligne)) if (ligne[k] === undefined) delete ligne[k];
    // Fin de fichier abîmée (ligne coupée par un arrêt brutal) : on repart sur une ligne neuve.
    const coupee = taille > 0 && finSansRetour(chemin, taille);
    const texteLigne = (coupee ? '\n' : '') + JSON.stringify(ligne) + '\n';
    appendFileSync(chemin, texteLigne);
    etat.n = ligne.n; // le numéro n'avance que si la ligne est bien écrite
    etat.taille = taille + Buffer.byteLength(texteLigne);
    for (const fn of abonnes) { try { fn(ligne); } catch { /* un abonné en panne ne gêne pas les autres */ } }
    return ligne;
  } catch {
    return null; // disque plein, dossier bloqué… : la mission continue sans journal
  }
}

// Les dernières lignes dont le numéro dépasse « depuis » (n lignes au plus, 200 maximum), dans l'ordre.
export function lire({ depuis = 0, n = 50 } = {}) {
  try {
    const d = prepare();
    const max = Math.min(MAX_LIRE, Math.max(1, Math.floor(Number(n)) || 50));
    const apres = Number(depuis) || 0;
    let l = lignesDe(join(d, FICHIER)).filter(x => x.n > apres);
    // Juste après une rotation, le fichier neuf est court : on complète avec la fin de l'ancien.
    const premier = l.length ? l[0].n : Infinity;
    if (l.length < max && premier > apres + 1) {
      const avant = lignesDe(join(d, ANCIEN)).filter(x => x.n > apres && x.n < premier);
      l = [...avant, ...l];
    }
    return l.slice(-max);
  } catch { return []; }
}

// S'abonner aux nouvelles lignes. Renvoie la fonction pour se désabonner.
export function abonner(fn) {
  if (typeof fn !== 'function') return () => {};
  abonnes.add(fn);
  return () => { abonnes.delete(fn); };
}
