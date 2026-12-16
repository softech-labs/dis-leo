// Le dépôt est public : aucun nom ni réglage personnel écrit en dur. Le prénom vient du profil (config).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const TMP = mkdtempSync(join(tmpdir(), 'leo-anon-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const CONFIG = join(process.env.MANDAT_DIR, 'config.json');
const ecrireProfil = profil => writeFileSync(CONFIG, JSON.stringify({ ia: { fournisseur: 'aucune' }, profil }));
const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));

// ---------- Noms privés interdits ----------
// Le test est public : on n'y écrit pas les noms eux-mêmes, seulement leur empreinte sha256
// (mot en minuscules, sans accents). Pour en ajouter un : node -e "console.log(require('crypto').createHash('sha256').update('mot').digest('hex'))"
const INTERDITS = new Set([
  '4067f8ba5b8a8e083b81688409819238300f7ac0b74b3b4371ed3ebae9a418fe',
  '79977926027f5a94c1b737b624352f5d19e1c85d77eceb7215eca75e6e8ff3aa',
  'a73856eea70e623b220e84c988fcce8ec1a211f59e11ad16e85b742eb38f2d0c',
  'bf0bdca561fab5dd48b606a54506ed8a979262babb60758f975fda9b75d81a04',
]);
// Les mots collés (un nom suivi d'un autre, sans espace) doivent aussi être pris : on vérifie chaque morceau
// de 4 à 16 lettres de chaque mot, pas seulement le mot entier. Un nom interdit plus long demande d'élargir LONGUEUR_MAX.
const LONGUEUR_MIN = 4, LONGUEUR_MAX = 16;
const empreinte = m => createHash('sha256').update(m).digest('hex');
const sansAccents = t => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const mots = t => sansAccents(t).match(/[\p{L}\p{N}]+/gu) || [];
const cache = new Map();
function motInterdit(mot) {
  if (cache.has(mot)) return cache.get(mot);
  let trouve = false;
  for (let n = LONGUEUR_MIN; n <= Math.min(LONGUEUR_MAX, mot.length) && !trouve; n++)
    for (let i = 0; i + n <= mot.length; i++) if (INTERDITS.has(empreinte(mot.slice(i, i + n)))) { trouve = true; break; }
  cache.set(mot, trouve);
  return trouve;
}
const contientNomPrive = t => mots(String(t)).some(motInterdit);

const L = await import('../src/modules/linkedin.mjs');
const contact = { nom: 'Paul Martin', contexte: 'sous-traitance', prochaineAction: 'avez-vous avancé ?' };

test('Le détecteur de noms privés marche (mot seul, accents, majuscules, mots collés), sans faux positif', () => {
  assert.equal(INTERDITS.size, 4);
  for (const h of INTERDITS) assert.match(h, /^[0-9a-f]{64}$/);
  // Mot de contrôle : son empreinte est ajoutée le temps du test, pour vérifier la découpe sans écrire de vrai nom.
  INTERDITS.add(empreinte('zorglub')); cache.clear();
  try {
    for (const t of ['zorglub', 'Signé ZORGLUB.', 'zörglüb', 'monsitezorglub.com', 'x_zorglub_y']) assert.ok(contientNomPrive(t), t);
    assert.ok(!contientNomPrive('zorglu b et Paul Martin, Awa Ndiaye'));
  } finally { INTERDITS.delete(empreinte('zorglub')); cache.clear(); }
});

test('Relance LinkedIn : signée avec le prénom du profil', () => {
  ecrireProfil({ nom: 'Awa Ndiaye' });
  const t = L.gabaritRelance(contact);
  assert.match(t, /^Bonjour Paul,/);
  assert.match(t, /Bonne journée,\nAwa$/);
});

test('Relance LinkedIn : sans nom dans le profil, ni nom inventé ni « undefined »', async () => {
  ecrireProfil({ nom: '' });
  const t = L.gabaritRelance(contact);
  assert.match(t, /Bonne journée,$/);
  const propre = x => { assert.doesNotMatch(x, /undefined|null/i); assert.ok(!contientNomPrive(x), 'nom privé trouvé'); };
  propre(t);
  ecrireProfil({});
  propre(L.gabaritRelance(contact));
  propre(await L.brouillonRelance(contact));
});

test('Profil LinkedIn : « Sélection » générique, le site seulement s’il est rempli', () => {
  const sel = p => L.conseilsProfil(p).find(c => c.cle === 'linkedin:profil:selection');
  const vide = sel({});
  assert.equal(vide.donnees.copie, '');
  assert.doesNotMatch(JSON.stringify(vide), /undefined/i);
  assert.ok(!contientNomPrive(JSON.stringify(vide)), 'nom privé trouvé');
  assert.equal(sel({ site: 'https://exemple.com' }).donnees.copie, 'https://exemple.com');
});

// ---------- Tout le dépôt suivi par git ----------
// Fichiers non vérifiés, avec la raison :
const AUTORISES = [
  'LICENSE',          // copyright de l'auteur, voulu
  'NOTICE',           // copyright de l'auteur, voulu
  'package.json',     // champ « author », voulu
  'installateur/',    // l'éditeur affiché par Windows, voulu
  'AGENTS.md',        // consignes de l'équipe d'agents : décision du mainteneur (séance 12)
  'CLAUDE.md',        // idem
  '.claude/',         // idem
];
const autorise = rel => AUTORISES.some(a => a.endsWith('/') ? rel.startsWith(a) : rel === a);

function fichiersDuDepot() {
  try {
    const sortie = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: RACINE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return [...new Set(sortie.split('\0').filter(Boolean))];
  } catch {
    // Sans git (copie installée) : on parcourt le dossier, sans node_modules ni .git.
    const l = [];
    const parcourir = d => { for (const n of readdirSync(d)) { if (['node_modules', '.git', 'dist'].includes(n)) continue; const f = join(d, n); if (statSync(f).isDirectory()) parcourir(f); else l.push(relative(RACINE, f).split(sep).join('/')); } };
    parcourir(RACINE);
    return l;
  }
}

test('Aucun nom privé écrit en dur dans les fichiers du dépôt (hors liste autorisée)', () => {
  const fichiers = fichiersDuDepot().filter(rel => !autorise(rel) && existsSync(join(RACINE, rel)));
  assert.ok(fichiers.length > 50, `trop peu de fichiers vérifiés (${fichiers.length})`);
  for (const n of ['README.md', 'README.en.md', 'CONTRIBUTING.md', 'SECURITY.md', 'src/serveur.mjs']) assert.ok(fichiers.includes(n), `${n} n'est pas vérifié`);
  const fautes = [];
  for (const rel of fichiers) {
    const brut = readFileSync(join(RACINE, rel));
    if (brut.includes(0)) continue; // fichier binaire (image, police…)
    brut.toString('utf8').split('\n').forEach((ligne, i) => { if (contientNomPrive(ligne)) fautes.push(`${rel}:${i + 1} : nom privé trouvé`); });
  }
  assert.deepEqual(fautes, []);
});

test('Prénom du profil nettoyé : espaces, longueur, élision', async () => {
  const P = await import('../src/profil.mjs');
  assert.equal(P.nomUtilisateur({ nom: '  Awa \n  Ndiaye ' }), 'Awa Ndiaye');
  assert.equal(P.prenomUtilisateur({ nom: 'Awa  Ndiaye' }), 'Awa');
  assert.equal(P.prenomUtilisateur({}), '');
  assert.ok(P.nomUtilisateur({ nom: 'x'.repeat(500) }).length <= 80);
  assert.equal(P.avecDe('Awa'), 'd’Awa');
  assert.equal(P.avecDe('Hugo'), 'd’Hugo');
  assert.equal(P.avecDe('Yannick'), 'de Yannick');
  assert.equal(P.avecDe('Paul'), 'de Paul');
});
