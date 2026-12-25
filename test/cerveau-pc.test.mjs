// « Pourquoi il ne répond pas directement avec Ollama ? » (essai réel du 24 déc., Windows, OpenRouter et NVIDIA branchés) :
// un Ollama fermé, lent ou occupé devenait « aucun cerveau n'est allumé », et Léo proposait d'envoyer le document en ligne.
// Ici, Ollama est un vrai petit serveur sur ce PC (vrais délais, vraie porte fermée). Aucun vrai programme n'est lancé.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync } from 'node:fs';
import { join, dirname, win32 } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), 'documents'), TMP = mkdtempSync(join(tmpdir(), 'leo-pc-')), ETAT = join(TMP, 'etat'), MAISON = join(TMP, 'maison');
for (const d of [join(ETAT, 'pieces'), join(MAISON, 'Documents')]) mkdirSync(d, { recursive: true });
Object.assign(process.env, { DISLEO_DIR: ETAT, MANDAT_DIR: ETAT, HOME: MAISON, USERPROFILE: MAISON, MANDAT_RESEAU: 'bonne', LOCALAPPDATA: join(TMP, 'appdata') });

// ---------- Le faux Ollama : delai (ms) avant de donner sa liste ; muet = /api/show ne répond pas ----------
const o = { delai: 0, muet: false, modeles: ['qwen3:4b'], demandes: [], repondre: d => `185 000 FCFA [${d.split('<<<PASSAGE ').slice(1).findIndex(p => /185 000/.test(p)) + 1}].` };
let serveur = null, port = 0;
const dormir = ms => new Promise(ok => setTimeout(ok, ms));
async function allumer() {
  serveur = createServer(async (q, r) => {
    let corps = ''; for await (const x of q) corps += x; corps = corps ? JSON.parse(corps) : null;
    const dire = x => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify(x)); };
    o.demandes.push(q.url);
    if (q.url === '/v1/models') { await dormir(o.delai); return dire({ data: o.modeles.map(id => ({ id })) }); }
    if (q.url === '/api/tags') return o.sansTags ? r.writeHead(404).end() : dire({ models: o.modeles.map(name => ({ name, model: name })) });
    if (q.url === '/api/show') { if (o.muet) return; return dire({ capabilities: ['completion'] }); }
    if (q.url === '/v1/chat/completions') return dire({ choices: [{ message: { content: o.repondre(corps.messages.map(m => m.content).join('\n')) } }] });
    r.writeHead(404).end();
  });
  await new Promise(ok => serveur.listen(port, '127.0.0.1', ok)); port = serveur.address().port;
}
const eteindre = async () => { if (!serveur) return; const s = serveur; serveur = null; s.closeAllConnections(); await new Promise(ok => s.close(ok)); };
await allumer(); process.env.OLLAMA_HOST = `127.0.0.1:${port}`;
after(eteindre);

// Le reste du réseau n'existe pas : un cerveau en ligne est branché, et tout ce qui part vers lui est noté.
const partis = [], vrai = globalThis.fetch;
globalThis.fetch = (url, x) => { if (String(url).startsWith(`http://127.0.0.1:${port}/`)) return vrai(url, x); if (/^https:/.test(url)) partis.push({ url: String(url), corps: String(x?.body || '') }); return Promise.reject(new TypeError('fetch failed')); };
const regler = (ia = {}) => { writeFileSync(join(ETAT, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', ...ia } })); writeFileSync(join(ETAT, 'cles.json'), JSON.stringify({ openrouter: { cle: 'sk-or-v1-faux', modele: 'google/gemma-4-31b-it:free', priorite: 0 } })); };
regler();
const I = await import('../src/ia.mjs'), P = await import('../src/cerveau-pc.mjs'), D = await import('../src/discussion.mjs'), S = await import('../src/sessions.mjs'), R = await import('../src/documents/repondre.mjs');

// Oublier ce que Léo a vu avant (comme un Léo qui vient de démarrer) : une porte fermée, puis un autre modèle réglé.
async function neuf({ allume = true, ...x } = {}) {
  Object.assign(o, { delai: 0, muet: false, sansTags: false, modeles: ['qwen3:4b'] }); await eteindre(); regler({ modele: `oubli-${Math.random()}` }); await I.moteurLocal({ force: true });
  regler(x.ia); if (allume) await allumer(); partis.length = 0; o.demandes = [];
}
let n = 0;
const joindre = nom => { const id = `piece${String(++n).padStart(7, '0')}`, chemin = join(ETAT, 'pieces', `${id}-${nom}`); copyFileSync(join(DOCS, nom), chemin); let l = {}; try { l = JSON.parse(readFileSync(join(ETAT, 'pieces.json'), 'utf8')); } catch { /* premier */ } l[id] = { id, nom, type: 'pdf', taille: 1000, chemin, session: '', quand: new Date().toISOString() }; writeFileSync(join(ETAT, 'pieces.json'), JSON.stringify(l)); return id; };
const document = () => partis.filter(p => /185|loyer/i.test(p.corps));
const demander = (cerveauDuPc, x = {}) => R.repondreDocuments({ refs: [{ chemin: join(DOCS, 'contrat.pdf'), nom: 'contrat.pdf' }], question: 'Quel est le loyer ?', destinations: async () => ['OpenRouter'], cerveauDuPc, ...x });

test('Ollama met 3 secondes à répondre : Léo répond avec lui, et ne propose rien en ligne', async () => {
  await neuf(); o.delai = 3000;
  const session = S.creer().id, r = await D.repondre('Quel est le loyer ?', { session, pieces: [joindre('contrat.pdf')] });
  assert.equal(r.texte, '185 000 FCFA (page 2).'); assert.equal(r.lecture.ou, 'pc'); assert.equal(r.formulaire, undefined); assert.deepEqual(document(), []);
});

test('Une porte fermée est reconnue comme « fermé », jamais comme « lent », et vite (Windows compris)', async t => {
  await neuf({ allume: false }); const debut = Date.now();
  assert.equal(await I.moteurLocal({ force: true }), null); const ms = Date.now() - debut;
  t.diagnostic(`porte fermée reconnue en ${ms} ms (${process.platform})`);
  assert.equal(I.etatOllama(), 'ferme'); assert.ok(ms < 7000, `${ms} ms`);
});

test('Un « fermé » gardé en mémoire n’empêche pas de voir Ollama qu’on vient d’ouvrir', async () => {
  await neuf({ allume: false }); assert.equal(await I.moteurLocal({ force: true }), null);
  await allumer(); assert.equal(await I.moteurLocal(), null, 'la mémoire courte dit encore non');
  assert.equal((await P.cerveauDuPc()).local?.modele, 'qwen3:4b');
});

test('Ollama occupé à écrire (sa liste ne vient plus) : c’est toujours lui, on ne l’oublie pas', async () => {
  await neuf(); assert.equal((await I.moteurLocal({ force: true })).nom, 'Ollama');
  o.delai = 1500; const m = await I.moteurLocal({ force: true, attente: 300 });
  assert.equal(m?.modele, 'qwen3:4b'); assert.equal(I.etatOllama(), 'lent');
  await eteindre(); assert.equal(await I.moteurLocal({ force: true }), null, 'fermé pour de vrai : oublié');
});

test('Cerveaux en ligne en premier : le chat n’attend pas Ollama', async () => {
  await neuf({ ia: { priorite: 'en-ligne' } }); o.delai = 3000;
  // Montre avancée de 20 s : le « fermé » gardé 15 s par neuf() est oublié, sinon Ollama ne serait jamais interrogé ici, même par erreur.
  const montre = Date.now; Date.now = () => montre() + 20_000;
  try { assert.equal((await I.cerveau()).nom, 'OpenRouter'); } finally { Date.now = montre; }
  assert.deepEqual(o.demandes, [], 'Ollama n’est même pas interrogé');
});

test('/api/show muet : sa liste suffit pour savoir que le modèle est ici ; sans liste, « occupé », et rien ne lui est donné', async () => {
  await neuf(); o.muet = true;
  assert.equal((await P.cerveauDuPc()).local?.surPlace, true);
  assert.equal(await P.ouTourne({ nom: 'Ollama', url: 'http://127.0.0.1:1/v1', modele: 'x', surPlace: true }), 'ferme', 'porte fermée : sa vieille liste ne compte plus');
  assert.equal(await P.ouTourne({ nom: 'LM Studio', url: 'http://127.0.0.1:1/v1' }), 'ici');
});

test('Ollama installé mais fermé : Léo l’ouvre, puis répond et le dit', async () => {
  await neuf({ allume: false }); const lances = [];
  const outils = { chemin: () => 'C:\\Ollama\\ollama.exe', executer: async (exe, args) => { lances.push([exe, ...args]); await dormir(300); await allumer(); return true; } };
  const r = await demander(x => P.cerveauDuPc({ ...x, outils }));
  assert.deepEqual(lances, [['C:\\Ollama\\ollama.exe', 'list']]);
  assert.match(r.texte, /^185 000 FCFA \(page 2\)\./); assert.match(r.texte, /je l’ai ouvert sur ton PC/); assert.equal(r.lecture.ou, 'pc'); assert.deepEqual(document(), []);
});

test('Ollama ne s’ouvre pas : un essai par minute, sauf si tu le demandes', async () => {
  await neuf({ allume: false }); let fois = 0; const outils = { chemin: () => 'ollama', executer: async () => { fois++; return false; } }, x = { outils, delai: 200, pas: 20 };
  assert.equal(await P.reveillerOllama({ ...x, force: true }), 'ferme'); assert.equal(await P.reveillerOllama(x), 'ferme'); assert.equal(fois, 1);
  assert.equal(await P.reveillerOllama({ ...x, force: true }), 'ferme'); assert.equal(fois, 2);
  assert.equal(await P.reveillerOllama({ outils: { ...outils, chemin: () => null } }), 'absent');
  const h = process.env.OLLAMA_HOST; process.env.OLLAMA_HOST = 'serveur.exemple.org:11434';
  try { assert.equal(await P.reveillerOllama({ ...x, force: true }), 'absent'); assert.equal(fois, 2, 'un Ollama d’une autre machine : la commande n’est pas lancée'); } finally { process.env.OLLAMA_HOST = h; }
});

test('Pendant les tests, aucun vrai programme n’est jamais ouvert', async () => { assert.equal(await P.reveillerOllama({ force: true }), 'absent'); });

test('Chaque souci a sa phrase, et « Réessaie avec mon PC » vient avant l’envoi en ligne', async () => {
  regler();
  for (const [souci, re] of [['ferme', /installé, mais il est fermé\. Je n’ai pas réussi à l’ouvrir/], ['lent', /ouvert, mais il est trop occupé.*Attends un peu/], ['sans-modele', /aucun modèle/]]) {
    const r = await demander(async () => ({ local: null, souci, ouvert: false }));
    assert.match(r.texte, re); assert.doesNotMatch(r.texte, /Aucun cerveau n’est allumé/); assert.deepEqual(r.formulaire.choix.map(c => c.label), ['Réessaie avec mon PC', 'Oui, envoie à OpenRouter', 'Non, garde-le sur mon PC']);
  }
  const absent = await demander(async () => ({ local: null, souci: 'absent', ouvert: false }));
  assert.match(absent.texte, /Aucun cerveau n’est allumé sur ton PC/); assert.equal(absent.formulaire.choix.length, 2);
  assert.match((await demander(async () => ({ local: null, souci: 'cloud', ouvert: false }))).texte, /tourne en ligne, pas sur ton PC/);
});

test('Léo n’ouvre pas Ollama si tu préfères les cerveaux en ligne, ou si tu leur as déjà dit oui', async () => {
  const vus = [], pc = async x => { vus.push(x.reveiller); return { local: null, souci: 'ferme', ouvert: false }; }, muet = { rediger: async () => null };
  regler(); await demander(pc); await demander(pc, { ...muet, accord: () => ({ texte: ['OpenRouter'] }) }); await demander(pc, { ...muet, accord: () => ({ pc: true }) });
  regler({ priorite: 'en-ligne' }); const r = await demander(pc); assert.match(r.texte, /Tu as choisi un cerveau en ligne/); await demander(pc, { ...muet, reessaie: true });
  assert.deepEqual(vus, [true, false, true, false, true]); regler();
});

test('« Réessaie avec mon PC » reprend la même question sur le PC, même après un oui en ligne', async () => {
  await neuf({ allume: false }); const session = S.creer().id, r = await D.repondre('Quel est le loyer ?', { session, pieces: [joindre('contrat.pdf')] });
  assert.ok(r.formulaire); await D.repondre(r.formulaire.choix.find(c => /oui, en ligne/.test(c.valeur)).valeur, { session }); // le service est injoignable
  await allumer(); partis.length = 0;
  const e = await D.repondre('Réessaie avec mon PC', { session }); assert.equal(e.texte, '185 000 FCFA (page 2).'); assert.equal(e.lecture.ou, 'pc'); assert.deepEqual(document(), []);
});

test('Le cerveau du PC est allumé mais ne finit pas : Léo le dit, et propose de réessayer', async () => {
  await neuf(); const r = await demander(async () => ({ local: { nom: 'Ollama', url: 'http://127.0.0.1:1/v1', modele: 'qwen3:4b' }, souci: null, ouvert: false }), { rediger: async () => null });
  assert.match(r.texte, /est allumé, mais il n’a pas fini sa réponse/); assert.equal(r.formulaire.choix[0].valeur, 'Réessaie avec mon PC');
});

test('Un document gardé sur le PC laisse plus de temps au cerveau ; un cerveau en ligne garde le délai normal', async () => {
  await neuf(); Object.assign(I.FLUX_PATIENT, { premier: 1500 }); // plus court que d'habitude : on voit bien qui s'applique
  const lent = createServer(() => {}); await new Promise(ok => lent.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${lent.address().port}/v1`, f = globalThis.fetch; globalThis.fetch = vrai;
  try {
    const debut = Date.now(), r = await I.avecPatience(() => I.appelerFlux({ url, modele: 'qwen3:4b' }, 'x')); assert.equal(r.status, 504); assert.ok(Date.now() - debut < 10_000);
    const ctrl = new AbortController(); setTimeout(() => ctrl.abort(new Error('test')), 2500);
    await assert.rejects(I.avecPatience(() => I.appelerFlux({ url, modele: 'x', enLigne: true }, 'x', { signal: ctrl.signal })), /test/);
  } finally { globalThis.fetch = f; I.FLUX_PATIENT.premier = 290_000; lent.closeAllConnections(); lent.close(); }
});

test('Où est Ollama : le chemin complet, jamais un « ollama » du dossier courant', () => {
  const env = { LOCALAPPDATA: 'C:\\Users\\Léo\\AppData\\Local', PATH: 'C:\\Windows;D:\\outils', PATHEXT: '.EXE;.CMD' }, habituel = win32.join(env.LOCALAPPDATA, 'Programs', 'Ollama', 'ollama.exe'), o = existe => P.cheminOllama({ env, plateforme: 'win32', maison: 'C:\\Users\\Léo', existe });
  assert.equal(o(f => f === habituel), habituel); assert.equal(o(f => f.toLowerCase() === 'd:\\outils\\ollama.exe').toLowerCase(), 'd:\\outils\\ollama.exe');
  assert.equal(o(() => false), null); assert.equal(o(f => /^ollama/i.test(f)), null); assert.equal(o(f => /\.cmd$/i.test(f)), null);
});

test('OLLAMA_HOST : ce PC ou une autre machine', () => {
  for (const h of ['', undefined, '0.0.0.0', ':11500', 'localhost:11500', 'http://127.0.0.1:11434', '[::1]:11434']) assert.equal(I.ollamaSurCePc(h), true, String(h));
  for (const h of ['serveur.exemple.org:11434', 'http://192.168.1.20:11434', 'https://ollama.com']) assert.equal(I.ollamaSurCePc(h), false, h);
});

// ---------- Points trouvés par la relecture ----------
test('Ollama vu il y a un instant, puis fermé : Léo s’en rend compte et l’ouvre', async () => {
  await neuf(); assert.ok(await I.moteurLocal({ force: true })); await eteindre(); let fois = 0;
  const x = await P.cerveauDuPc({ outils: { chemin: () => 'ollama', executer: async () => { fois++; await allumer(); return true; } } });
  assert.equal(fois, 1); assert.equal(x.ouvert, true); assert.equal(x.local?.modele, 'qwen3:4b');
});

test('Une vieille recherche lente n’efface pas ce qu’une recherche plus récente a trouvé', async () => {
  await neuf({ allume: false }); const f = globalThis.fetch; let lente = true;
  globalThis.fetch = async (u, x) => { if (lente && String(u).endsWith('/v1/models')) { await dormir(400); throw new TypeError('fetch failed'); } return f(u, x); };
  try { const vieille = I.moteurLocal({ force: true }); lente = false; await allumer(); assert.ok(await I.moteurLocal({ force: true })); await vieille; assert.equal((await I.moteurLocal())?.modele, 'qwen3:4b'); assert.equal(I.etatOllama(), 'ok'); } finally { globalThis.fetch = f; }
});

test('Le document va au modèle vérifié, jamais à un autre choisi entre-temps', async () => {
  await neuf(); const vus = []; o.repondre = () => 'x'; const f = globalThis.fetch;
  globalThis.fetch = (u, x) => { if (String(u).endsWith('/chat/completions')) vus.push(JSON.parse(x.body).model); return f(u, x); };
  try { await demander(async () => { o.modeles = ['qwen-perso', 'qwen3:4b']; return { local: { nom: 'Ollama', url: `http://127.0.0.1:${port}/v1`, modele: 'qwen3:4b', modeles: ['qwen3:4b'] }, souci: null, ouvert: false }; }); await I.moteurLocal({ force: true }); }
  finally { globalThis.fetch = f; }
  assert.ok(vus.length); assert.deepEqual([...new Set(vus)], ['qwen3:4b']);
});

test('« Réessaie avec mon PC » n’envoie pas une photo en ligne, même après un oui ; une photo profite d’Ollama rouvert', async () => {
  regler(); const chez = [], photo = { refs: [{ chemin: join(DOCS, 'photo.jpg'), nom: 'photo.jpg' }], question: 'décris cette photo', accord: () => ({ image: ['OpenRouter'] }) };
  let ouvert = false; const voir = { cerveauLocalQuiVoit: async () => (ouvert ? { nom: 'Ollama', modele: 'qwen3.5:4b' } : null), cerveauEnLigneQuiVoit: async () => ({ nom: 'OpenRouter', enLigne: true }), regarder: async m => { chez.push(m.nom); return 'Une maison.'; } };
  await demander(async () => ({ local: null, souci: 'ferme', ouvert: false }), { ...photo, voir, reessaie: true }); assert.deepEqual(chez, []);
  await demander(async () => { ouvert = true; return { local: null, souci: null, ouvert: true }; }, { ...photo, voir, reessaie: true }); assert.deepEqual(chez, ['Ollama']);
});

test('LM Studio lent : « occupé », pas « absent »', async () => {
  await neuf({ allume: false }); const f = globalThis.fetch;
  globalThis.fetch = (u, x) => (String(u).startsWith('http://127.0.0.1:1234/') ? new Promise((ok, ko) => { const t = setTimeout(ko, 5000); x.signal.addEventListener('abort', () => { clearTimeout(t); ko(x.signal.reason); }); }) : f(u, x));
  try { await I.moteurLocal({ force: true, attente: 200 }); assert.equal(I.autreOccupe(), 'LM Studio'); } finally { globalThis.fetch = f; await I.moteurLocal({ force: true }); }
  assert.equal(I.autreOccupe(), null);
  const r = await demander(async () => ({ local: null, souci: 'lent', nom: 'LM Studio', ouvert: false })); assert.match(r.texte, /LM Studio est ouvert, mais il est trop occupé/);
});

test('Ollama réglé à la main dans la config garde les contrôles d’Ollama (modèles « cloud »)', async () => {
  await neuf({ ia: { url: `http://localhost:${port}/v1`, nom: 'mon moteur' } }); o.modeles = ['gpt-oss:120b-cloud'];
  assert.equal((await I.moteurLocal({ force: true })).nuage, true); assert.equal((await P.cerveauDuPc()).souci, 'cloud');
});

test('« Arrêter » avant l’ouverture : rien n’est lancé ; un document sur le PC laisse la page attendre plus longtemps', async () => {
  const F = await import('../src/flux.mjs'); await neuf({ allume: false }); let fois = 0; const outils = { chemin: () => 'ollama', executer: async () => { fois++; return false; } }, c = new AbortController(); c.abort();
  await assert.rejects(F.avecFlux({ signal: c.signal }, () => P.reveillerOllama({ outils, force: true }))); assert.equal(fois, 0);
  let patience = 0; await F.avecFlux({ surPatience: () => { patience++; } }, () => demander(async () => ({ local: { nom: 'Ollama', url: 'http://127.0.0.1:1/v1', modele: 'x' }, souci: null, ouvert: false }), { rediger: async () => null })); assert.equal(patience, 1);
});

// ---------- Allumé tout seul quand tu ouvres Léo, et visible ----------
test('Ouvrir la page de Léo allume Ollama ; le voyant suit : éteint, s’allume, allumé', async () => {
  await neuf({ allume: false }); const outils = { chemin: () => 'ollama', executer: async () => { await dormir(300); await allumer(); return true; } };
  assert.equal((await P.etatDuPc({ outils })).etat, 'ferme', 'regarder n’allume rien');
  assert.equal((await P.etatDuPc({ outils, ouvrir: 'auto' })).etat, 'ouverture'); assert.equal((await P.etatDuPc({ outils })).etat, 'ouverture');
  await P.reveillerOllama({ outils }); const e = await P.etatDuPc({ outils }); assert.equal(e.etat, 'allume'); assert.equal(e.modele, 'qwen3:4b');
});

test('Le réglage « Non », ou les cerveaux en ligne en premier : la page n’allume rien, un clic si', async () => {
  for (const ia of [{ ouvrirOllama: false }, { priorite: 'en-ligne' }]) {
    await neuf({ allume: false, ia }); let fois = 0; const outils = { chemin: () => 'ollama', executer: async () => { fois++; await allumer(); return true; } };
    const e = await P.etatDuPc({ outils, ouvrir: 'auto' }); assert.equal(e.etat, 'ferme'); assert.equal(e.auto, false); assert.equal(fois, 0);
    assert.equal((await P.etatDuPc({ outils, ouvrir: 'demande' })).etat, 'ouverture'); await P.reveillerOllama({ outils }); assert.equal(fois, 1);
  }
  await neuf({ allume: false }); assert.equal((await P.etatDuPc({ outils: { chemin: () => null }, ouvrir: 'auto' })).etat, 'absent');
});

test('Pour de vrai : un « ollama » installé au bon endroit est lancé, son appli reste ouverte, et Léo ne l’attend pas', { timeout: 60_000 }, async t => {
  // Un faux Ollama : une copie de Node nommée ollama(.exe). « ollama list » exécute donc le fichier « list » du dossier personnel,
  // qui ouvre un serveur en arrière-plan (comme « ollama app.exe ») et se termine.
  await neuf({ allume: false }); const win = process.platform === 'win32', rep = win ? join(process.env.LOCALAPPDATA, 'Programs', 'Ollama') : join(TMP, 'bin'); mkdirSync(rep, { recursive: true });
  const exe = join(rep, win ? 'ollama.exe' : 'ollama'); copyFileSync(process.execPath, exe); if (!win) (await import('node:fs')).chmodSync(exe, 0o755);
  const appli = join(TMP, 'appli.cjs'); writeFileSync(appli, `require('http').createServer((q,r)=>{r.setHeader('Content-Type','application/json');if(q.url==='/fin'){r.end('{}');setTimeout(()=>process.exit(),50);return}r.end(JSON.stringify({data:[{id:'qwen3:4b'}],models:[{name:'qwen3:4b'}]}))}).listen(${port},'127.0.0.1');setTimeout(()=>process.exit(),40000)`);
  writeFileSync(join(MAISON, 'list'), `const p=require('path');if(!String(process.env.PATH).split(p.delimiter).some(d=>p.resolve(d).toLowerCase()===p.dirname(process.execPath).toLowerCase()))process.exit(1);require('child_process').spawn(${JSON.stringify(process.execPath)},[${JSON.stringify(appli)}],{detached:true,stdio:'inherit',windowsHide:true}).unref()`);
  const env = { PATH: process.env.PATH, ctx: process.env.NODE_TEST_CONTEXT }; if (!win) process.env.PATH = `${rep}:${env.PATH}`; /* Windows : son dossier n'est PAS dans le PATH de Léo, il doit l'ajouter */ delete process.env.NODE_TEST_CONTEXT; const debut = Date.now();
  try {
    assert.equal(P.cheminOllama().toLowerCase(), exe.toLowerCase());
    assert.equal(await P.reveillerOllama({ force: true }), 'allume'); const ms = Date.now() - debut; t.diagnostic(`ouvert en ${ms} ms (${process.platform})`); assert.ok(ms < 14_000, `${ms} ms`);
    assert.equal((await P.cerveauDuPc()).local?.modele, 'qwen3:4b');
  } finally { if (env.ctx) process.env.NODE_TEST_CONTEXT = env.ctx; process.env.PATH = env.PATH; await vrai(`http://127.0.0.1:${port}/fin`).catch(() => {}); }
});

test('Le dossier d’Ollama est ajouté au PATH de la commande, quel que soit le nom de la variable (Path sous Windows)', () => {
  const e = P.envOllama(join(TMP, 'Ollama', 'ollama.exe'), { Path: 'ancien', X: '1' }, ';'); assert.deepEqual(e, { Path: `${join(TMP, 'Ollama')};ancien`, X: '1' });
});
