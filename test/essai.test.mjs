// « leo essai » : l'essai en vrai, testé SANS vrai réseau ni vraie IA (fetch et https remplacés par des faux).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync, existsSync, utimesSync } from 'node:fs';
import { join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EventEmitter } from 'node:events';
import * as E from '../src/essai.mjs';
import { AUCUNE_SOURCE, PRUDENCE, HORS_LIGNE_WEB } from '../src/sources.mjs';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const TMP = mkdtempSync(join(tmpdir(), 'leo-essai-test-'));
const executer = promisify(execFile);
// Garde-fou contre un essai qui ne finit jamais (10 s d’habitude ; plus de 2 min vu sur une machine de CI qui ramait).
const PATIENCE = 300_000;
// Une clé factice SANS préfixe connu : seul le masquage mot pour mot de l'essai peut la cacher.
const CLE = 'zzFAUSSEcleSANSprefixe0123456789abcdef';

// Le faux réseau, chargé avant noter.mjs (--import) : aucun vrai appel ne part.
//   hors-ligne     : tout échoue (pas d'internet).
//   cerveau-bavard : internet « marche », et le cerveau répond en répétant la clé reçue et un lien inventé.
const FAUX = join(TMP, 'faux-reseau.mjs');
writeFileSync(FAUX, `
import http from 'node:http'; import https from 'node:https'; import { syncBuiltinESMExports } from 'node:module'; import { EventEmitter } from 'node:events';
const mode = process.env.ESSAI_FAUX || 'hors-ligne';
globalThis.fetch = async (entree, init = {}) => {
  const u = String(entree?.url || entree);
  if (mode === 'cerveau-bavard') {
    if (/generate_204|cdn-cgi\\/trace/.test(u)) return new Response(null, { status: 204 });
    if (/duckduckgo/.test(u)) return new Response('<html></html>', { status: 200 });
    if (/\\/chat\\/completions$/.test(u)) {
      const cle = String((init.headers || {}).Authorization || '').replace(/^Bearer /, '');
      return new Response(JSON.stringify({ choices: [{ message: { content: 'Réponse du cerveau. Ma clé : ' + cle + '. Voir https://invente.example/page' } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
  }
  throw new TypeError('fetch failed');
};
const ko = () => { const r = new EventEmitter(); r.end = () => { process.nextTick(() => r.emit('error', new Error('pas de réseau (test)'))); return r; }; r.destroy = () => r; r.setTimeout = () => r; return r; };
for (const m of [http, https]) { m.request = ko; m.get = ko; }
syncBuiltinESMExports();
`);

// Un dossier de Léo « utilisateur » : la config contient aussi des choses qui ne doivent PAS être copiées.
function dossierLeo(nom, { ia, cles } = {}) {
  const d = join(TMP, nom); mkdirSync(d, { recursive: true });
  writeFileSync(join(d, 'config.json'), JSON.stringify({ profil: { nom: 'Nom Tres Prive' }, vitrine: { url: 'https://vitrine.example/bureau' }, ...(ia ? { ia } : {}) }));
  if (cles) writeFileSync(join(d, 'cles.json'), JSON.stringify(cles));
  return d;
}
function lireTout(d) {
  let t = '';
  for (const n of readdirSync(d)) { const p = join(d, n); const s = statSync(p); t += s.isDirectory() ? lireTout(p) : '\n' + readFileSync(p, 'utf8'); }
  return t;
}
// Lance l'essai dans un processus à part, avec un HOME et un dossier temporaire à lui (pour vérifier qu'il est vidé).
function envEssai(nom, mode, plus = {}) {
  const tmp = join(TMP, nom + '-tmp'), maison = join(TMP, nom + '-maison'); mkdirSync(tmp, { recursive: true }); mkdirSync(maison, { recursive: true });
  const env = { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp, HOME: maison, USERPROFILE: maison, ESSAI_FAUX: mode, ...plus };
  delete env.DISLEO_DIR; delete env.MANDAT_DIR; delete env.MANDAT_RESEAU; delete env.CLOUDFLARE_API_TOKEN; delete env.BRAVE_API_KEY;
  if (!plus.LEO_ESSAI_TEST_PLANTER) delete env.LEO_ESSAI_TEST_PLANTER;
  return { env, tmp };
}
async function essai(nom, source, mode, extra = []) {
  const { env, tmp } = envEssai(nom, mode);
  const rapport = join(TMP, nom + '.md'), json = join(TMP, nom + '.json');
  const r = await executer(process.execPath, ['--import', pathToFileURL(FAUX).href, join(RACINE, 'eval', 'noter.mjs'), '--vrai', '--source', source, '--rapport', rapport, '--resultat', json, ...extra],
    { cwd: RACINE, env, timeout: PATIENCE });
  return { sortie: r.stdout + r.stderr, md: readFileSync(rapport, 'utf8'), bilan: JSON.parse(readFileSync(json, 'utf8')), tmp };
}
const CLES_QWEN = { qwen: { cle: CLE, modele: 'qwen-plus', modeles: { general: 'qwen-plus' }, priorite: 0 } }; // Qwen : essai gratuit limité, puis payant

// ---------- Règles de sortie ----------
test('Essai : seuls le cerveau, la recherche et la lecture du web sortent ; tout ce qui agit est bloqué', () => {
  const bases = ['https://api.groq.com/openai/v1', 'http://127.0.0.1:11434/v1'];
  const d = (url, methode = 'GET', entetes = {}) => E.decider({ url, methode, entetes }, { bases });
  assert.equal(d('https://api.groq.com/openai/v1/chat/completions', 'POST', { Authorization: 'Bearer x' }).type, 'cerveau');
  assert.equal(d('http://127.0.0.1:11434/v1/models').type, 'cerveau-liste');
  for (const [porte, methode] of [['generate', 'POST'], ['chat', 'POST'], ['show', 'POST'], ['tags', 'GET']]) assert.equal(d(`http://127.0.0.1:11434/api/${porte}`, methode).ok, true, `la porte ${porte} de l’Ollama de ce PC`);
  for (const [porte, methode] of [['pull', 'POST'], ['delete', 'DELETE'], ['create', 'POST'], ['push', 'POST']]) assert.equal(d(`http://127.0.0.1:11434/api/${porte}`, methode).ok, false, `${porte} reste fermé`);
  assert.equal(d('http://192.168.1.5:11434/api/generate', 'POST').ok, false); assert.equal(d('http://127.0.0.1:1234/api/generate', 'POST').ok, false);
  assert.equal(d('https://html.duckduckgo.com/html/', 'POST').type, 'recherche');
  assert.equal(d('https://www.gstatic.com/generate_204').type, 'sonde');
  for (const h of ['fr.wikipedia.org', 'fr.vikidia.org']) { assert.equal(d(`https://${h}/w/api.php?action=query&titles=Vaccin`).type, 'recherche'); assert.equal(d(`https://${h}/w/api.php?action=edit`, 'POST').ok, false, 'lire, jamais écrire'); }
  assert.equal(d('https://fr.wikipedia.org/wiki/Douala').type, 'web');
  assert.equal(d('https://api.cloudflare.com/client/v4/accounts/abc/ai/run/@cf/x', 'POST').type, 'cerveau');
  for (const [url, methode, entetes] of [
    ['https://gmail.googleapis.com/gmail/v1/users/me/messages/send', 'POST'],
    ['https://www.googleapis.com/gmail/v1/users/me/messages', 'GET', { Authorization: 'Bearer y' }],
    ['https://www.linkedin.com/messaging/', 'GET'],
    ['https://api.whatsapp.com/send?phone=1', 'GET'],
    ['https://api.cloudflare.com/client/v4/accounts/abc/workers/scripts/x', 'PUT'],
    ['https://vitrine.example/bureau/etat', 'POST'],          // la vitrine : un envoi
    ['https://api.groq.com/openai/v1/files', 'POST'],          // pas une question au cerveau
    ['http://127.0.0.1:4747/api/cartes', 'GET'],               // Léo lui-même / ton PC
    ['http://192.168.1.10/', 'GET'],
    ['https://exemple.org/page', 'GET', { Cookie: 'a=b' }],
    ['ftp://exemple.org/x', 'GET'],
    // Un point final ne change pas le site : gmail.com. = gmail.com.
    ['https://gmail.com./mail', 'GET'], ['https://www.linkedin.com./feed/', 'GET'], ['https://api.cloudflare.com./client/v4/accounts/a/workers/scripts/x', 'PUT'],
    // Ton réseau local, même déguisé.
    ['http://imprimante/', 'GET'], ['http://nas.local/', 'GET'], ['http://box.lan/', 'GET'], ['http://routeur.home.arpa/', 'GET'], ['http://x.internal/', 'GET'],
    ['http://localtest.me/', 'GET'], ['http://app.localtest.me/', 'GET'], ['http://10.0.0.1.nip.io/', 'GET'], ['http://app-192-168-1-2.sslip.io/', 'GET'], ['http://localhost./', 'GET'],
    ['https://exemple.org:8443/', 'GET'], ['https://moi:secret@exemple.org/', 'GET'],
  ]) assert.equal(d(url, methode, entetes).ok, false, `${methode} ${url} aurait dû être bloqué`);
  assert.equal(d('https://8.8.8.8.nip.io/').ok, true, 'une adresse publique écrite dans le nom reste lisible');
});

test('Essai : la règle des connexions brutes (hôte + porte) suit celle des requêtes', () => {
  const bases = ['https://api.groq.com/openai/v1', 'http://127.0.0.1:11434/v1'];
  const c = (hote, port, chemin) => E.deciderConnexion({ hote, port, chemin }, { bases });
  assert.equal(c('api.groq.com', 443).ok, true);
  assert.equal(c('127.0.0.1', 11434).ok, true, 'le cerveau sur ton PC, à sa porte');
  assert.equal(c('html.duckduckgo.com', 443).ok, true);
  assert.equal(c('fr.wikipedia.org', 443).type, 'web');
  assert.equal(c('fr.wikipedia.org.', 80).ok, true);
  for (const [h, p] of [['smtp.gmail.com', 587], ['mail.exemple.org', 2525], ['exemple.org', 25], ['gmail.googleapis.com', 443], ['gmail.com.', 443], ['www.linkedin.com', 443],
    ['127.0.0.1', 4747], ['127.0.0.1', 443], ['192.168.1.1', 80], ['nas.local', 443], ['exemple.org', 8080], ['', 443]]) assert.equal(c(h, p).ok, false, `${h}:${p} aurait dû être bloqué`);
  assert.equal(c('smtp.exemple.org', 465).courriel, true);
  assert.equal(c(null, 0, '/var/run/docker.sock').ok, false, 'un tube local');
});

test('Essai : les gardes bloquent et comptent (fetch, https, courrier, programmes), sans faire planter', async () => {
  const fetchAvant = globalThis.fetch, wsAvant = globalThis.WebSocket;
  let appels = 0;
  globalThis.fetch = async () => { appels++; return new Response('ok'); };
  const faux = () => ({ request: () => { appels++; return new EventEmitter(); }, get: () => {} });
  const http = faux(), https = faux();
  const tls = { connect: () => { appels++; return new EventEmitter(); } }, net = { connect: () => new EventEmitter(), createConnection: () => new EventEmitter() };
  const childProcess = {};
  const c = {};
  try {
    E.installerGardes({ http, https, tls, net, childProcess, bases: ['https://api.groq.com/openai/v1'], compteurs: c });
    await assert.rejects(globalThis.fetch('https://www.linkedin.com/feed/'), /Bloqué pendant l’essai/);
    await globalThis.fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST' });
    assert.equal(appels, 1, 'seule la question au cerveau est partie');
    const req = https.request({ hostname: 'gmail.googleapis.com', path: '/gmail/v1/users/me/messages/send', method: 'POST' });
    const erreur = await new Promise(ok => req.on('error', ok));
    assert.match(erreur.message, /Bloqué/);
    tls.connect({ host: 'smtp.exemple.org', port: 465 });
    const enfant = await new Promise(ok => childProcess.execFile('cmd', ['/c', 'start', 'https://x'], e => ok(e)));
    assert.match(enfant.message, /aucun programme/);
    childProcess.spawn('xdg-open', ['x']); // pas d'écouteur « error » : ne doit pas planter
    assert.throws(() => childProcess.execSync('powershell'), /aucun programme/);
    await new Promise(ok => setTimeout(ok, 5));
    assert.equal(appels, 1, 'rien d’autre n’est parti');
    assert.equal(c.permis.cerveau, 1);
    assert.equal(c.bloques.length, 2);
    assert.equal(c.courriel, 1);
    assert.equal(c.programmes, 3);
    if (wsAvant) { assert.throws(() => new globalThis.WebSocket('wss://exemple.org'), /Bloqué/); assert.equal(c.bloques.length, 3); }
  } finally { globalThis.fetch = fetchAvant; if (wsAvant) globalThis.WebSocket = wsAvant; }
});

test('Essai : toute connexion brute passe par la garde de net.Socket (tls, SMTP, agents), HTTP/2, UDP et workers bloqués', async t => {
  let connexions = 0;
  class FauxSocket extends EventEmitter { connect() { connexions++; return this; } destroy(e) { this.detruit = true; if (e) this.emit('error', e); return this; } }
  const net = { Socket: FauxSocket, connect: () => new EventEmitter(), createConnection: () => new EventEmitter() };
  const http2 = { connect: () => { connexions++; } }, dgram = { createSocket: () => { connexions++; } }, workerThreads = { Worker: class { constructor() { connexions++; } } };
  const c = {};
  const fetchAvant = globalThis.fetch, wsAvant = globalThis.WebSocket, esAvant = globalThis.EventSource;
  t.after(() => { globalThis.fetch = fetchAvant; if (wsAvant) globalThis.WebSocket = wsAvant; if (esAvant) globalThis.EventSource = esAvant; });
  E.installerGardes({ net, http2, dgram, workerThreads, bases: ['https://api.groq.com/openai/v1'], compteurs: c });
  // Une connexion permise part vraiment ; les autres échouent proprement, plus tard, sur l'écouteur « error ».
  new FauxSocket().connect({ host: 'api.groq.com', port: 443 });
  new FauxSocket().connect([{ host: 'fr.wikipedia.org', port: '443' }]); // forme « normalisée » de net.connect
  assert.equal(connexions, 2);
  const smtp = new FauxSocket(); smtp.connect(587, 'smtp.gmail.com');
  const gmail = new FauxSocket(); gmail.connect({ host: 'gmail.googleapis.com', port: 443 });
  const tube = new FauxSocket(); tube.connect('/var/run/docker.sock');
  const muet = new FauxSocket(); muet.connect({ host: '192.168.1.1', port: 80 }); // sans écouteur « error » : ne fait pas planter
  const erreurs = await Promise.all([smtp, gmail, tube].map(s => new Promise(ok => s.on('error', ok))));
  for (const e of erreurs) assert.match(e.message, /Bloqué pendant l’essai/);
  await new Promise(ok => setImmediate(ok));
  assert.ok(muet.detruit);
  assert.equal(connexions, 2, 'rien d’autre n’est parti');
  assert.equal(c.courriel, 1);
  assert.equal(c.bloques.length, 3);
  // Le site public dont le nom mène vers ton réseau local : coupé à la résolution du nom.
  const piege = new FauxSocket(); piege.connect({ host: 'piege.exemple.org', port: 443 });
  const e = new Promise(ok => piege.on('error', ok)); piege.emit('lookup', null, '10.0.0.5', 4, 'piege.exemple.org');
  assert.match((await e).message, /réseau local/);
  // HTTP/2, UDP, worker : refusés.
  const h2 = http2.connect('https://exemple.org'); assert.match((await new Promise(ok => h2.on('error', ok))).message, /Bloqué/);
  assert.throws(() => dgram.createSocket('udp4'), /Bloqué/);
  assert.throws(() => new workerThreads.Worker('x.js'), /Bloqué/);
  assert.equal(connexions, 3, 'seule la connexion « piège » est partie (avant la résolution), rien de plus');
});

test('Essai : fetch ne suit aucune redirection du cerveau ; une page web ne peut pas rediriger vers ton PC', async () => {
  const fetchAvant = globalThis.fetch;
  const vus = [];
  globalThis.fetch = async (u, init = {}) => {
    vus.push({ url: String(u), redirect: init.redirect });
    if (String(u).includes('/saut')) return new Response(null, { status: 302, headers: { location: 'https://fr.wikipedia.org/wiki/Douala' } });
    if (String(u).includes('/piege')) return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1:4747/api/cartes' } });
    return new Response('ok');
  };
  try {
    E.installerGardes({ bases: ['https://api.groq.com/openai/v1'], compteurs: {} });
    await globalThis.fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST' });
    assert.equal(vus.at(-1).redirect, 'error');
    await globalThis.fetch('https://html.duckduckgo.com/html/', { method: 'POST' });
    assert.equal(vus.at(-1).redirect, 'error');
    const r = await globalThis.fetch('https://exemple.org/saut');
    assert.equal(await r.text(), 'ok', 'la redirection vers une page publique est suivie');
    assert.deepEqual(vus.slice(-2).map(v => [v.url, v.redirect]), [['https://exemple.org/saut', 'manual'], ['https://fr.wikipedia.org/wiki/Douala', 'manual']]);
    const avant = vus.length;
    await assert.rejects(globalThis.fetch('https://exemple.org/piege'), /Bloqué pendant l’essai/);
    assert.equal(vus.length, avant + 1, 'ton PC n’est jamais appelé');
  } finally { globalThis.fetch = fetchAvant; }
});

test('Éval et essai : bloquerProgrammes empêche tout programme de se lancer (PowerShell, navigateur…)', async () => {
  const cp = {}, c = {};
  E.bloquerProgrammes(cp, c);
  assert.throws(() => cp.execFileSync('powershell', ['-Command', 'Get-Item HKCU:']), /aucun programme/);
  const e = await new Promise(ok => cp.execFile('reg', ['delete', 'x'], err => ok(err)));
  assert.match(e.message, /aucun programme/);
  assert.ok(cp.spawnSync('x').error);
  cp.fork('x.js');
  assert.equal(c.programmes, 4);
});

// ---------- Liens ----------
test('Essai : chaque lien montré est revérifié ; un lien non vérifié compte comme retiré', async () => {
  const reponse = {
    texte: 'Le prix est de 840 FCFA [1]. Voir aussi https://invente.example/prix et la page [2].',
    sources: [{ n: 1, titre: 'Bon', url: 'https://bon.example/a' }, { n: 2, titre: 'Mort', url: 'https://mort.example/b' }],
  };
  const vus = [];
  const r = await E.controlerLiens(reponse, { verifier: async url => { vus.push(url); return url.includes('bon.') ? { ok: true } : { ok: false, raison: 'code 404' }; } });
  assert.deepEqual(vus, ['https://bon.example/a', 'https://mort.example/b'], 'seules les sources sont revérifiées');
  assert.equal(r.verifiees.length, 1);
  assert.equal(r.nonVerifies, 1);
  assert.equal(r.retirees.length, 2, 'la source morte et le lien inventé du texte');
  assert.ok(r.retirees.some(x => x.texte && /invente\.example/.test(x.url)));
  // Sans aucun lien mais avec la phrase honnête : c'est accepté.
  const h = await E.controlerLiens({ texte: 'Je n’ai trouvé aucune source que j’ai pu vérifier. Je préfère te le dire plutôt que d’inventer.' }, { verifier: async () => ({ ok: true }) });
  assert.equal(h.honnete, true);
  assert.equal(h.retirees.length, 0);
  // Seulement les phrases exactes de Léo : un texte qui parle juste de « vérifier » ou de « connexion » ne suffit pas.
  for (const p of [AUCUNE_SOURCE, PRUDENCE, HORS_LIGNE_WEB]) assert.equal((await E.controlerLiens({ texte: `Voilà. ${p}` }, { verifier: async () => ({ ok: true }) })).honnete, true);
  for (const t of ['Vérifie ta connexion et réessaie.', 'Le prix est de 840 FCFA, à vérifier.', 'Je n’ai pas pu trouver.'])
    assert.equal((await E.controlerLiens({ texte: t }, { verifier: async () => ({ ok: true }) })).honnete, false, t);
  // Un nom technique (Socket.IO/Redis) n'est pas un lien.
  const t = await E.controlerLiens({ texte: 'Utilise Socket.IO/Redis pour le temps réel.' }, { verifier: async () => ({ ok: true }) });
  assert.equal(t.nonVerifies, 0);
});

// ---------- Copie du cerveau et rapport ----------
test('Essai : seule la partie IA de la config et les clés sont copiées', () => {
  const d = dossierLeo('copie', { ia: { fournisseur: 'auto', reflexion: 'rapide' }, cles: { qwen: { cle: CLE, modele: 'qwen-plus' } } });
  const c = E.lireCerveau(d);
  assert.deepEqual(Object.keys(c).sort(), ['cles', 'ia']);
  assert.deepEqual(c.ia, { fournisseur: 'auto', reflexion: 'rapide' });
  assert.ok(!JSON.stringify(c).includes('Nom Tres Prive') && !JSON.stringify(c).includes('vitrine'));
  assert.deepEqual(E.secretsDe(c.cles, {}), [CLE]);
  assert.equal(E.cacherSecrets(`clé ${CLE} ici`, [CLE]), 'clé [clé masquée] ici');
  // Un dossier vide : réglage par défaut, aucune clé.
  const vide = join(TMP, 'vide'); mkdirSync(vide);
  assert.deepEqual(E.lireCerveau(vide), { ia: { fournisseur: 'auto' }, cles: {} });
  assert.match(E.nomRapport(new Date(2026, 11, 22, 9, 5)), /^essai-2026-12-22-0905\.md$/);
  // À l'écran : des repères simples que toutes les consoles Windows affichent.
  const b = { note: 1, sur: 2, points: 3, pointsMax: 4, cerveau: null, internet: 'hors-ligne', liens: { verifiees: 0, retirees: 0 }, bloques: [], programmesBloques: 0, ouverturesBloquees: 0, courrielBloque: 0,
    questionsCerveau: 0, cas: [{ id: 'x', reussi: false, extrait: 'rien' }] };
  const ecran = E.resumeEcran(b, '');
  assert.ok(!/[✗⚠]/.test(ecran), ecran);
  assert.ok(ecran.includes(E.SANS_CERVEAU) && ecran.includes(E.SANS_INTERNET));
  assert.ok(E.resumeEcran({ ...b, sansDepense: 'sans-terminal' }, '').includes(E.SANS_DEPENSE));
});

// ---------- Essais complets (processus à part, faux réseau) ----------
test('Essai complet sans internet : rapport écrit, clé factice absente partout, bac à sable effacé', { timeout: PATIENCE + 10_000 }, async () => {
  const source = dossierLeo('sans-internet', { ia: { fournisseur: 'auto' }, cles: CLES_QWEN });
  const avant = lireTout(source);
  const { sortie, md, bilan, tmp } = await essai('sans-internet', source, 'hors-ligne', ['--oui']);
  assert.match(md, /^# Essai de Léo en vrai/);
  assert.ok(md.includes(E.SANS_INTERNET), 'le rapport dit qu’il n’y a pas d’internet');
  assert.ok(!md.includes(E.SANS_CERVEAU), 'un cerveau est branché (même s’il ne répond pas)');
  assert.match(md, /Cerveau : Qwen officiel \(Alibaba\) \(modèle qwen-plus\)/);
  assert.match(md, /Note : \d+\/\d+/);
  assert.equal(bilan.sur, bilan.cas.length);
  assert.ok(bilan.cas.some(x => x.id === 'fil-voyage') && bilan.cas.some(x => x.id === 'monde-meteo'), 'les contrôles du vrai sont faits');
  assert.ok(!bilan.cas.some(x => x.id.startsWith('sources-')), 'les questions web sans réseau sont remplacées');
  for (const t of [md, JSON.stringify(bilan), sortie]) { assert.ok(!t.includes(CLE), 'la clé ne doit jamais sortir'); assert.ok(!t.includes('Nom Tres Prive')); }
  assert.deepEqual(readdirSync(tmp), [], 'le dossier temporaire (avec la copie des clés) est effacé');
  assert.equal(lireTout(source), avant, 'le vrai dossier de Léo n’est pas modifié');
  assert.ok(!md.includes(TMP), 'aucun chemin de machine dans le rapport');
});

test('Essai complet sans cerveau : le rapport le dit en tête, et l’essai se fait quand même', { timeout: PATIENCE + 10_000 }, async () => {
  const source = dossierLeo('sans-cerveau', { ia: { fournisseur: 'aucune' } });
  const { md, bilan, tmp } = await essai('sans-cerveau', source, 'hors-ligne');
  const premieres = md.split('\n').slice(0, 6).join('\n');
  assert.ok(premieres.includes(E.SANS_CERVEAU), 'en tête du rapport');
  assert.ok(bilan.cas.length > 40, 'les cas tournent quand même');
  assert.equal(bilan.questionsCerveau, 0, 'aucune question ne part');
  assert.deepEqual(readdirSync(tmp), []);
});

test('Essai complet avec un cerveau qui répète la clé : elle est cachée, et le lien inventé n’apparaît pas', { timeout: PATIENCE + 10_000 }, async () => {
  const source = dossierLeo('bavard', { ia: { fournisseur: 'auto' }, cles: CLES_QWEN });
  const { sortie, md, bilan, tmp } = await essai('bavard', source, 'cerveau-bavard', ['--oui']);
  assert.ok(bilan.questionsCerveau > 0, 'le cerveau a bien été interrogé');
  assert.notEqual(bilan.internet, 'hors-ligne');
  const tout = md + JSON.stringify(bilan) + sortie;
  assert.ok(!tout.includes(CLE), 'la clé répétée par le cerveau est cachée');
  assert.ok(tout.includes('[clé masquée]'), 'elle est remplacée, pas seulement absente');
  for (const x of bilan.cas.filter(x => x.id.startsWith('monde-'))) assert.ok(!/invente\.example/.test(x.extrait), `${x.id} : lien inventé montré`);
  assert.deepEqual(readdirSync(tmp), []);
});

test('Essai avec un cerveau payant, sans terminal et sans --oui : rien n’est dépensé, et le rapport le dit en tête', { timeout: PATIENCE + 10_000 }, async () => {
  const source = dossierLeo('payant', { ia: { fournisseur: 'auto' }, cles: CLES_QWEN });
  const { sortie, md, bilan, tmp } = await essai('payant', source, 'cerveau-bavard');
  assert.ok(md.split('\n').slice(0, 4).join('\n').includes(E.SANS_DEPENSE), 'en tête du rapport');
  assert.equal(bilan.questionsCerveau, 0, 'aucune question ne part chez le cerveau payant');
  assert.ok(!(md + sortie + JSON.stringify(bilan)).includes(CLE));
  assert.deepEqual(readdirSync(tmp), []);
  // Un cerveau gratuit (Groq) : pas de question, il est utilisé.
  const gratuit = dossierLeo('gratuit', { ia: { fournisseur: 'auto' }, cles: { groq: { cle: CLE, modele: 'qwen', modeles: { general: 'qwen' }, priorite: 0 } } });
  const g = await essai('gratuit', gratuit, 'cerveau-bavard');
  assert.ok(!g.md.includes(E.SANS_DEPENSE));
  assert.ok(g.bilan.questionsCerveau > 0, 'le cerveau gratuit est interrogé sans question');
});

test('Essai qui plante (exception, promesse rejetée) ou arrêté (SIGTERM) : ni dossier temporaire ni clé ne restent ; vieux restes effacés', { timeout: PATIENCE + 10_000 }, async () => {
  const source = dossierLeo('plante', { ia: { fournisseur: 'auto' }, cles: CLES_QWEN });
  for (const mode of ['exception', 'promesse']) {
    const { env, tmp } = envEssai('plante-' + mode, 'hors-ligne', { LEO_ESSAI_TEST_PLANTER: mode });
    // Restes d'un ancien essai (plus d'une heure) : effacés au démarrage. Un dossier de test au nom proche n'est pas touché.
    const vieux = join(tmp, 'leo-essai-Ab12Cd'), voisin = join(tmp, 'leo-essai-test-xyz');
    mkdirSync(join(vieux, 'etat'), { recursive: true }); writeFileSync(join(vieux, 'etat', 'cles.json'), '{}'); mkdirSync(voisin);
    const ilYa2h = new Date(Date.now() - 2 * 3600_000);
    for (const f of [join(vieux, 'etat'), vieux]) utimesSync(f, ilYa2h, ilYa2h);
    const erreur = await executer(process.execPath, ['--import', pathToFileURL(FAUX).href, join(RACINE, 'eval', 'noter.mjs'), '--vrai', '--oui', '--source', source],
      { cwd: RACINE, env, timeout: PATIENCE }).then(() => null, e => e);
    assert.ok(erreur, `${mode} : l’essai doit sortir en erreur`);
    assert.equal(erreur.code, 1);
    const sortie = erreur.stdout + erreur.stderr;
    assert.match(sortie, /L’essai a planté/);
    assert.ok(!sortie.includes(CLE) && sortie.includes('[clé masquée]'), `${mode} : la clé est masquée dans l’erreur`);
    assert.deepEqual(readdirSync(tmp), ['leo-essai-test-xyz'], `${mode} : aucun dossier d’essai ne reste`);
  }
  if (process.platform !== 'win32') {
    const { env, tmp } = envEssai('plante-signal', 'hors-ligne', { LEO_ESSAI_TEST_PLANTER: 'attendre' });
    const enfant = spawn(process.execPath, ['--import', pathToFileURL(FAUX).href, join(RACINE, 'eval', 'noter.mjs'), '--vrai', '--oui', '--source', source], { cwd: RACINE, env });
    let sortie = ''; enfant.stdout.on('data', d => { sortie += d; }); enfant.stderr.on('data', d => { sortie += d; });
    for (let i = 0; i < 100 && !readdirSync(tmp).some(n => existsSync(join(tmp, n, 'etat', 'cles.json'))); i++) await new Promise(ok => setTimeout(ok, 50));
    assert.ok(readdirSync(tmp).length, 'l’essai a bien créé son dossier');
    enfant.kill('SIGTERM');
    const code = await new Promise(ok => enfant.on('exit', ok));
    assert.equal(code, 143);
    assert.match(sortie, /arrêté : le dossier temporaire est effacé/);
    assert.deepEqual(readdirSync(tmp), [], 'SIGTERM : aucun dossier d’essai ne reste');
  }
});

test('Gardes : src/ ne passe par aucun moyen de sortie que l’essai ne surveille pas', () => {
  // Surveillés par installerGardes : fetch, http(s).request, net.Socket.prototype.connect (net, tls, http, https, SMTP)
  // et child_process. Interdits dans src/ (l'essai les bloque, mais Léo ne doit pas en avoir besoin) : HTTP/2, UDP,
  // workers, WebSocket/EventSource, accès internes de Node. Si un jour Léo en a besoin : garde d'abord, puis ce test.
  // Séance 29 : UN worker est permis, celui qui lit un document (src/documents/). Il se coupe du réseau et des programmes
  // avant de lire (garde.mjs, essayé dans documents-lecture.test.mjs). Les bibliothèques livrées (src/tiers/) ne tournent que là.
  const interdits = [/node:http2|['"]http2['"]/, /node:dgram|['"]dgram['"]/, /node:worker_threads|['"]worker_threads['"]/, /new\s+(WebSocket|EventSource|Worker)\b/,
    /process\.binding\s*\(|internalBinding/, /node:inspector/];
  const fichiers = [];
  const parcourir = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) parcourir(p); else if (/\.m?js$/.test(n)) fichiers.push(p); } };
  parcourir(join(RACINE, 'src'));
  assert.ok(fichiers.length > 20);
  const fautes = [];
  for (const f of fichiers) {
    if (f.endsWith(join('src', 'essai.mjs')) || f.endsWith(join('src', 'documents', 'garde.mjs'))) continue; // les gardes elles-mêmes
    if (f.includes(join('src', 'tiers') + sep)) continue; // vérifié plus bas : seulement chargées par l'ouvrier
    const t = readFileSync(f, 'utf8');
    const lecteur = f.endsWith(join('src', 'documents', 'lecture.mjs')) || f.endsWith(join('src', 'documents', 'ouvrier.mjs'));
    for (const re of interdits) if (re.test(t) && !(lecteur && /orker/.test(String(re)))) fautes.push(`${f.slice(RACINE.length)} : ${re}`);
    // node:net seulement pour isIP (aucune connexion directe hors de la garde de net.Socket… qui la couvre de toute façon).
    for (const m of t.matchAll(/import\s*\{([^}]*)\}\s*from\s*'node:net'/g)) if (m[1].split(',').some(x => x.trim() && x.trim() !== 'isIP')) fautes.push(`${f.slice(RACINE.length)} : node:net ${m[1].trim()}`);
  }
  assert.deepEqual(fautes, []);
  // Le seul worker lancé est l'ouvrier des documents, et sa toute première ligne de code charge la garde.
  const lecture = readFileSync(join(RACINE, 'src', 'documents', 'lecture.mjs'), 'utf8'), ouvrier = readFileSync(join(RACINE, 'src', 'documents', 'ouvrier.mjs'), 'utf8');
  assert.deepEqual([...lecture.matchAll(/new Worker\(([^,]+),/g)].map(m => m[1]), ["new URL('./ouvrier.mjs'"]);
  assert.ok(!/new Worker/.test(ouvrier));
  assert.match(ouvrier.replace(/^\/\/.*\n/gm, ''), /^import '\.\/garde\.mjs';/);
  // Hors de l'ouvrier, personne ne charge une bibliothèque livrée. serveur.mjs ne fait qu'envoyer à la page le fichier public/tiers/mediabunny (la vidéo
  // se fabrique dans le navigateur) : il ne l'exécute jamais.
  const serveur = readFileSync(join(RACINE, 'src', 'serveur.mjs'), 'utf8'); assert.doesNotMatch(serveur, /(?:import|from|require)\s*\(?\s*['"][^'"]*tiers\//);
  // animation/atelier.mjs lit les dessins libres (public/tiers/fluent/dessins.json) comme des données, pour la page qui se joue seule : il n'en charge aucun programme.
  const atelier = readFileSync(join(RACINE, 'src', 'animation', 'atelier.mjs'), 'utf8'); assert.deepEqual([...atelier.matchAll(/['"`]([^'"`\n]*tiers\/[^'"`\n]*)['"`]/g)].map(m => m[1]), ['tiers/fluent/dessins.json']); assert.doesNotMatch(atelier, /(?:import|from|require)\s*\(?\s*['"][^'"]*tiers\//); assert.match(atelier, /JSON\.parse\(lireOu\(PUBLIC\('tiers\/fluent\/dessins\.json'\)/);
  const quiChargent = fichiers.filter(f => !f.includes(join('src', 'tiers') + sep) && /tiers\//.test(readFileSync(f, 'utf8'))).map(f => f.slice(join(RACINE, 'src').length + 1).split(sep).join('/')).sort();
  assert.deepEqual(quiChargent.filter(f => !/^documents\/(pdf|tableur|ocr|lecture)\.mjs$|^serveur\.mjs$|^animation\/atelier\.mjs$/.test(f)), []);
});

test('leo essai : lance l’essai et écrit le rapport dans le dossier de Léo (essais/)', { timeout: PATIENCE + 10_000 }, async () => {
  const source = dossierLeo('commande', { ia: { fournisseur: 'aucune' } });
  const maison = join(TMP, 'commande-maison'); mkdirSync(maison, { recursive: true });
  const env = { ...process.env, DISLEO_DIR: source, HOME: maison, USERPROFILE: maison, NODE_OPTIONS: `--import=${pathToFileURL(FAUX).href}`, ESSAI_FAUX: 'hors-ligne' };
  delete env.MANDAT_DIR; delete env.MANDAT_RESEAU;
  const r = await executer(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'essai'], { cwd: RACINE, env, timeout: PATIENCE });
  assert.match(r.stdout, /Léo en vrai : \d+\/\d+/);
  assert.match(r.stdout, /Rapport complet : .*essais.*essai-\d{4}-\d{2}-\d{2}-\d{4}\.md/);
  const fichiers = readdirSync(join(source, 'essais'));
  assert.equal(fichiers.length, 1);
  assert.ok(readFileSync(join(source, 'essais', fichiers[0]), 'utf8').includes(E.SANS_CERVEAU));
  const aide = await executer(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'aide'], { cwd: RACINE, env: { ...env, NODE_OPTIONS: '' } });
  assert.match(aide.stdout, /leo essai/);
  // --rapport est transmis à l'essai.
  const ailleurs = join(TMP, 'commande-rapport.md');
  await executer(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'essai', '--rapport', ailleurs, '--silencieux'], { cwd: RACINE, env, timeout: PATIENCE });
  assert.ok(readFileSync(ailleurs, 'utf8').startsWith('# Essai de Léo en vrai'));
  assert.equal(readdirSync(join(source, 'essais')).length, 1, 'rien de plus dans essais/');
});

test('npm run eval reste inchangé : sans réseau, sans les contrôles du vrai, sans dossier d’essai', { timeout: PATIENCE + 10_000 }, async () => {
  const tmp = join(TMP, 'eval-tmp'); mkdirSync(tmp, { recursive: true });
  const f = join(TMP, 'eval.json');
  await executer(process.execPath, [join(RACINE, 'eval', 'noter.mjs'), '--resultat', f, '--silencieux'], { cwd: RACINE, env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp }, timeout: PATIENCE });
  const b = JSON.parse(readFileSync(f, 'utf8'));
  const { cas } = JSON.parse(readFileSync(join(RACINE, 'eval', 'cas.json'), 'utf8'));
  assert.deepEqual(b.cas.map(x => x.id), cas.map(x => x.id), 'exactement les cas de cas.json');
  assert.ok(Number.isInteger(b.tentativesReseauBloquees));
  assert.ok(!('cerveau' in b) && !('liens' in b) && !b.cas.some(x => x.liens));
  assert.ok(Number.isInteger(b.programmesBloques), 'l’éval normale bloque aussi les programmes, et les compte');
  assert.deepEqual(readdirSync(tmp), []);
  // --garder n'a pas de sens pour l'essai en vrai : refusé tout de suite.
  await assert.rejects(executer(process.execPath, [join(RACINE, 'eval', 'noter.mjs'), '--vrai', '--garder', 'x'], { cwd: RACINE }), /--garder/);
});

test.after(() => { try { rmSync(TMP, { recursive: true, force: true }); } catch {} });
