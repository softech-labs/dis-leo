// « vérifie mes cerveaux » voyait Ollama éteint alors que « ollama list » répondait, et reproposait
// « Démarre Ollama » en boucle (essai réel du 23 déc., Windows, OpenRouter et NVIDIA branchés).
// Le réseau et les commandes du PC sont simulés : rien n'est lancé pour de vrai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const BASE = mkdtempSync(join(tmpdir(), 'leo-verif-'));
const DIR = join(BASE, 'etat');
mkdirSync(DIR, { recursive: true });
process.env.DISLEO_DIR = DIR; process.env.MANDAT_DIR = DIR;
process.env.LOCALAPPDATA = join(BASE, 'appdata'); // pas de LM Studio ni de Jan « installés »
delete process.env.OLLAMA_HOST;

const regler = (priorite = 'en-ligne') => {
  writeFileSync(join(DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', priorite } }));
  writeFileSync(join(DIR, 'cles.json'), JSON.stringify({ openrouter: { cle: 'sk-or-test', modele: 'google/gemma-4-31b-it:free', priorite: 0 } }));
};
regler();

const V = await import('../src/verif.mjs');
const I = await import('../src/ia.mjs');

// Ollama simulé : etat = 'allume' | 'vide' | 'eteint' ; delai = temps de réponse en ms.
const ollama = { etat: 'allume', delai: 0, port: '11434', allumerApresList: false };
const vrai = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u === `http://127.0.0.1:${ollama.port}/v1/models`) {
    if (ollama.etat === 'eteint') throw new TypeError('fetch failed');
    if (ollama.delai) await new Promise((ok, ko) => { const t = setTimeout(ok, ollama.delai); opts.signal?.addEventListener('abort', () => { clearTimeout(t); ko(new Error('trop lent')); }); });
    return new Response(JSON.stringify({ data: ollama.etat === 'vide' ? [] : [{ id: 'qwen3:4b' }] }));
  }
  if (u.startsWith('https://openrouter.ai/')) return new Response(JSON.stringify({ data: [] }));
  throw new TypeError('fetch failed'); // tout le reste : rien n'écoute
};
process.on('exit', () => { globalThis.fetch = vrai; });

// Commandes du PC simulées : seul Ollama est installé.
const SORTIE_LIST = 'NAME        ID              SIZE      MODIFIED\nqwen3:4b    abc123def456    2.5 GB    2 hours ago\n';
const pc = ({ listOk = true } = {}) => ({
  existe: async cmd => cmd === 'ollama',
  lancer: async (cmd, args) => {
    if (cmd === 'ollama' && args[0] === 'list') {
      if (listOk && ollama.allumerApresList) ollama.etat = 'allume'; // l'appli Ollama vient de démarrer
      return listOk ? { ok: true, sortie: SORTIE_LIST } : { ok: false, sortie: 'Error: could not connect to ollama app, is it running?' };
    }
    return { ok: false, sortie: '' };
  },
});
const remettre = () => { Object.assign(ollama, { etat: 'allume', delai: 0, port: '11434', allumerApresList: false }); delete process.env.OLLAMA_HOST; regler(); };

test('cerveau en ligne en premier : Ollama allumé est quand même vu, sans « Démarre Ollama »', async () => {
  remettre();
  const r = await V.verifier(pc());
  assert.match(r.texte, /Ollama sur ton PC — ✅ allumé · modèle : qwen3:4b/);
  assert.doesNotMatch(r.texte, /éteint/);
  assert.ok(!r.actions.includes('Démarre Ollama'));
  assert.match(r.texte, /Pour discuter, j’utilise d’abord : OpenRouter .*secours/);
});

test('priorité « sur mon PC » : Léo discute avec Ollama', async () => {
  remettre(); regler('local');
  const r = await V.verifier(pc());
  assert.match(r.texte, /Pour discuter, j’utilise d’abord : Ollama · qwen3:4b \(sur ton PC/);
  const m = await I.cerveau();
  assert.equal(m.nom, 'Ollama');
});

test('un vieux « éteint » gardé en mémoire ne cache pas Ollama, et la discussion le voit tout de suite après', async () => {
  remettre(); regler('local');
  ollama.etat = 'eteint';
  assert.equal(await I.moteurLocal({ force: true }), null); // gardé 60 s
  ollama.etat = 'allume';
  const r = await V.verifier(pc());
  assert.match(r.texte, /Ollama sur ton PC — ✅ allumé/);
  const m = await I.moteurLocal(); // sans forcer : la vérif a rafraîchi la mémoire
  assert.equal(m?.nom, 'Ollama');
});

test('Ollama lent au premier appel (plus de 700 ms) : il est vu quand même', async () => {
  remettre(); ollama.delai = 1200;
  const r = await V.verifier(pc());
  assert.match(r.texte, /Ollama sur ton PC — ✅ allumé/);
  assert.ok(!r.actions.includes('Démarre Ollama'));
});

test('« ollama list » répond mais Léo ne joint pas le serveur : il le dit et ne boucle pas sur « Démarre Ollama »', async () => {
  remettre(); ollama.etat = 'eteint';
  const r = await V.verifier(pc());
  assert.ok(!r.actions.includes('Démarre Ollama'));
  assert.match(r.texte, /« ollama list » répond · modèles : qwen3:4b\), mais je ne le joins pas à http:\/\/127\.0\.0\.1:11434/);
  assert.doesNotMatch(r.texte, /installé mais éteint/);
});

test('Ollama vient de démarrer pendant la vérif : le second regard le voit', async () => {
  remettre(); ollama.etat = 'eteint'; ollama.allumerApresList = true;
  const r = await V.verifier(pc());
  assert.match(r.texte, /Ollama sur ton PC — ✅ allumé · modèle : qwen3:4b/);
  assert.ok(!r.actions.includes('Démarre Ollama'));
});

test('Ollama vraiment éteint (« ollama list » échoue) : on propose de le démarrer', async () => {
  remettre(); ollama.etat = 'eteint';
  const r = await V.verifier(pc({ listOk: false }));
  assert.match(r.texte, /• Ollama — installé mais éteint/);
  assert.deepEqual(r.actions, ['Démarre Ollama']);
});

test('Ollama allumé sans modèle : on dit comment en télécharger un, sans « Démarre Ollama »', async () => {
  remettre(); ollama.etat = 'vide';
  const r = await V.verifier(pc());
  assert.match(r.texte, /Ollama sur ton PC — ✅ allumé · aucun modèle téléchargé \(dans un terminal : ollama pull qwen3:4b\)/);
  assert.ok(!r.actions.includes('Démarre Ollama'));
});

test('OLLAMA_HOST : Léo suit le port choisi pour Ollama', async () => {
  remettre(); ollama.port = '11500'; process.env.OLLAMA_HOST = '0.0.0.0:11500';
  try {
    const vus = await I.moteursLocaux({ attente: 1000 });
    assert.equal(vus.find(m => m.nom === 'Ollama')?.url, 'http://127.0.0.1:11500/v1');
    const r = await V.verifier(pc());
    assert.match(r.texte, /Ollama sur ton PC — ✅ allumé/);
  } finally { remettre(); }
});

test('adresseOllama : les formes courantes de OLLAMA_HOST', () => {
  assert.equal(I.adresseOllama(undefined), 'http://127.0.0.1:11434/v1');
  assert.equal(I.adresseOllama(''), 'http://127.0.0.1:11434/v1');
  assert.equal(I.adresseOllama('0.0.0.0'), 'http://127.0.0.1:11434/v1');
  assert.equal(I.adresseOllama(':11500'), 'http://127.0.0.1:11500/v1');
  assert.equal(I.adresseOllama('127.0.0.1:11435'), 'http://127.0.0.1:11435/v1');
  assert.equal(I.adresseOllama('http://localhost:11500'), 'http://127.0.0.1:11500/v1');
  assert.equal(I.adresseOllama('[::]:11600'), 'http://127.0.0.1:11600/v1');
  // Une adresse hors du PC n'est pas un cerveau « sur ton PC » : on garde celle par défaut.
  assert.equal(I.adresseOllama('serveur.exemple.org:11434'), 'http://127.0.0.1:11434/v1');
  assert.equal(I.adresseOllama('n importe quoi ::'), 'http://127.0.0.1:11434/v1');
});

// Demande de l'utilisateur (23 déc.) : « Ollama est sur mon PC, mettons-le en première ligne ».
test('en ligne en premier et Ollama allumé : la vérif propose « Mets Ollama en premier »', async () => {
  remettre();
  const r = await V.verifier(pc());
  assert.ok(r.actions.includes('Mets Ollama en premier'));
  regler('local');
  const r2 = await V.verifier(pc());
  assert.ok(!r2.actions.some(a => /en premier/.test(a)));
});

test('« Mets Ollama en premier » dans la discussion : Ollama passe devant, les cerveaux en ligne restent en secours', async () => {
  remettre();
  const { readFileSync } = await import('node:fs');
  const D = await import('../src/discussion.mjs');
  const r = await D.repondre('Mets Ollama en premier', { nouvelle: true, sansCartes: true });
  assert.match(r.texte, /Ollama · qwen3:4b passe en premier/);
  assert.match(r.texte, /OpenRouter/);
  assert.equal(JSON.parse(readFileSync(join(DIR, 'config.json'), 'utf8')).ia.priorite, 'local');
  assert.equal((await I.cerveau()).nom, 'Ollama');
});

test('« mets mon cerveau local en premier » alors qu’Ollama est éteint : c’est noté, et Léo dit comment l’allumer', async () => {
  remettre(); ollama.etat = 'eteint';
  const D = await import('../src/discussion.mjs');
  const r = await D.repondre('mets mon cerveau local en premier', { nouvelle: true, sansCartes: true });
  assert.match(r.texte, /passera en premier/);
  assert.match(r.texte, /démarre Ollama/);
  remettre(); await I.moteurLocal({ force: true });
});

test('Paramètres : l’ordre affiché suit la priorité, et le cerveau du PC a son bouton « Mettre en premier »', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../public/tableau.html', import.meta.url), 'utf8');
  assert.match(html, /d\.reflexion\.priorite==='en-ligne'\?\[\.\.\.lig,\.\.\.loc\]:\[\.\.\.loc,\.\.\.lig\]/);
  assert.match(html, /x\.local\?\{priorite:'local'\}/);
});
