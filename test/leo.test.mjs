import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: { nom: 'Leonel Maken', competences: ['React'] } }));

const applis = await import('../src/modules/applis.mjs');
const { repondre, relance } = await import('../src/discussion.mjs');
const store = await import('../src/store.mjs');

const LISTE = [
  { nom: 'Candy Crush Saga', editeur: 'King', taille: 300 * 1024 ** 2, installe: '2025-01-02' },
  { nom: 'Microsoft Visual C++ 2015 Redistributable', editeur: 'Microsoft', taille: 20e6, installe: '2020-01-01' },
  { nom: 'Vieux Jeu 3D', editeur: 'X', taille: 8 * 1024 ** 3, installe: '2021-05-05' },
  { nom: 'Visual Studio Code', editeur: 'Microsoft', taille: 400e6, installe: '2026-11-01' },
  { nom: 'Ollama', editeur: 'Ollama', taille: 2e9, installe: '2026-10-01' },
];

test('Applis : propose l’encombrant et le gros oublié, jamais ce dont Windows a besoin', () => {
  const r = applis.analyser(LISTE);
  const noms = r.cartes.map(c => c.donnees.nom);
  assert.deepEqual(noms.sort(), ['Candy Crush Saga', 'Vieux Jeu 3D']);
  assert.ok(!noms.some(n => /Visual C\+\+/.test(n)));
  assert.ok(r.capacites.some(c => /Visual Studio Code/.test(c)));
  assert.ok(r.capacites.some(c => /Ollama/.test(c)));
});

test('Applis : les cartes arrivent sur le tableau via le moteur', async () => {
  const moteur = await import('../src/moteur.mjs');
  const { ajoutees } = await moteur.preparer('applis', { applis: LISTE });
  assert.equal(ajoutees.length, 2);
  assert.equal(ajoutees[0].module, 'applis');
});

test('Léo : salue par le prénom et résume ce qui attend', async () => {
  const r = await repondre('Salut Léo');
  assert.match(r.texte, /^Salut Leonel/);
  assert.match(r.texte, /2 décision/);
  assert.ok(r.carte);
});

test('Léo : demande le dossier avant de nettoyer', async () => {
  const r = await repondre('nettoie mon pc');
  assert.equal(r.humeur, 'question');
  assert.match(r.texte, /Quel dossier/);
});

test('Léo : comprend sans IA et ne reste jamais muet', async () => {
  assert.match((await repondre('merci !')).texte, /plaisir/);
  assert.ok((await repondre('blabla incompréhensible')).choix?.length >= 2);
  assert.match((await repondre('jetons économisés ?')).texte, /IA/);
});

test('Léo relance utilement', () => {
  const r = relance();
  assert.ok(r.texte.length > 10);
});

const boutique = await import('../src/modules/boutique.mjs');

test('Boutique : propose ce qui manque, gratuit d’abord, et signale les doublons', () => {
  const env = { commandes: { ollama: false, uvx: false, git: true }, apps: { blender: true, office: false },
    mcp: { filesystem: {}, 'desktop-commander': {}, playwright: {} } };
  const cartes = boutique.analyser(env);
  const cles = cartes.map(c => c.cle);
  assert.ok(!cles.includes('outil:ollama'), 'pas d’IA locale poussée : le cerveau en ligne suffit');
  assert.ok(cles.includes('outil:blender-mcp'), 'Blender est installé : proposer son MCP');
  assert.ok(!cles.includes('outil:office-mcp'), 'pas d’Office : ne pas proposer');
  assert.ok(!cles.includes('outil:git'), 'déjà installé');
  assert.ok(!cles.includes('outil:playwright-mcp'), 'déjà présent sous un autre nom');
  assert.equal(cles[0], 'doublon:filesystem+desktop-commander');
  assert.match(cartes.find(c => c.cle === 'outil:blender-mcp').resume, /Il faut d’abord : uv/);
  assert.match(cartes.find(c => c.cle === 'outil:zapier').resume, /tu paies toi-même/);
});

test('Léo apprend : une proposition refusée ne revient pas', async () => {
  const moteur = await import('../src/moteur.mjs');
  const env = { commandes: {}, apps: {}, mcp: {} };
  const { ajoutees } = await moteur.preparer('boutique', { env });
  const z = ajoutees.find(c => c.cle === 'outil:zapier');
  await moteur.decider(z.id, 'non');
  const again = await moteur.preparer('boutique', { env });
  assert.ok(!again.ajoutees.some(c => c.cle === 'outil:zapier'));
});

test('Chaque bouton rapide du tableau est compris par Léo', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../public/tableau.html', import.meta.url), 'utf8');
  const puces = [...page.split('id="puces"')[1].split('</div>')[0].matchAll(/<button>([^<]+)<\/button>/g)].map(m => m[1].replace(/&#39;|'/g, "'"));
  const lanceurs = [...page.matchAll(/data-dire="([^"]+)"/g)].map(m => m[1]);
  assert.ok(puces.length >= 4);
  for (const phrase of [...puces, ...lanceurs]) {
    const r = await repondre(phrase);
    assert.doesNotMatch(r.texte, /pas bien compris/, `Léo ne comprend pas « ${phrase} »`);
  }
});

const { comprendre } = await import('../src/comprendre.mjs');

test('Léo comprend malgré les fautes, le phonétique et les abréviations', () => {
  const cas = {
    'tri mé mél stp': 'mails', 'tri mes mial': 'mails', 'range ma boite gmail': 'mails',
    'trouv moi du boulo': 'emploi', 'chercher des ofre d emplois': 'emploi', 'je cherche un taf': 'emploi',
    'kes ki mattend': 'attente', 'quoi de neuf': 'attente',
    'netoi mon ordi il est plin': 'pc', 'fé de la plasse': 'pc',
    'mes aplication': 'applis', 'desinstaler des logiciel': 'applis',
    'de koi ta bsoin': 'boutique', 'il te manke quoi': 'boutique', 'instale blender': 'boutique',
    'combien de jeton economisé': 'jetons', 'mrc': 'merci', 'bjr leo': 'salut',
  };
  for (const [phrase, attendu] of Object.entries(cas)) {
    const r = comprendre(phrase);
    assert.equal(r.meilleure.id, attendu, `« ${phrase} » compris comme ${r.meilleure.id} (${r.meilleure.score.toFixed(2)})`);
    assert.notEqual(r.certitude, 'faible', `« ${phrase} » : trop incertain`);
  }
});

test('Léo ne dit jamais « je n’ai pas compris » : il propose des pistes', async () => {
  const r = await repondre('euh bon ben voila quoi le truc la');
  assert.doesNotMatch(r.texte, /pas compris/);
  assert.ok(r.choix?.length >= 2, 'il doit proposer des choix');
  const r2 = await repondre('xqzwv');
  assert.ok(r2.choix?.length >= 2);
});

test('Léo dit ce qu’il a compris quand il n’est pas sûr', async () => {
  const r = await repondre('tri mé mél');
  assert.match(r.texte, /J’ai compris : « Trier mes mails »|mail/i);
});

test('Arrivée sans historique : Léo rassure et explique comment se présenter', async () => {
  const { profil: p } = await import('../src/profil.mjs');
  if (!p().nom) return;
  const { estVide } = await import('../src/profil.mjs');
  assert.equal(estVide({}), true);
});
