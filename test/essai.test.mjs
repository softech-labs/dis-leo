// « leo essai » : l'essai en vrai, testé SANS vrai réseau ni vraie IA (fetch et https remplacés par des faux).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EventEmitter } from 'node:events';
import * as E from '../src/essai.mjs';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const TMP = mkdtempSync(join(tmpdir(), 'leo-essai-test-'));
const executer = promisify(execFile);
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
async function essai(nom, source, mode, extra = []) {
  const tmp = join(TMP, nom + '-tmp'), maison = join(TMP, nom + '-maison'); mkdirSync(tmp, { recursive: true }); mkdirSync(maison, { recursive: true });
  const rapport = join(TMP, nom + '.md'), json = join(TMP, nom + '.json');
  const env = { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp, HOME: maison, USERPROFILE: maison, ESSAI_FAUX: mode };
  delete env.DISLEO_DIR; delete env.MANDAT_DIR; delete env.MANDAT_RESEAU; delete env.CLOUDFLARE_API_TOKEN; delete env.BRAVE_API_KEY;
  const r = await executer(process.execPath, ['--import', pathToFileURL(FAUX).href, join(RACINE, 'eval', 'noter.mjs'), '--vrai', '--source', source, '--rapport', rapport, '--resultat', json, ...extra],
    { cwd: RACINE, env, timeout: 120000 });
  return { sortie: r.stdout + r.stderr, md: readFileSync(rapport, 'utf8'), bilan: JSON.parse(readFileSync(json, 'utf8')), tmp };
}

// ---------- Règles de sortie ----------
test('Essai : seuls le cerveau, la recherche et la lecture du web sortent ; tout ce qui agit est bloqué', () => {
  const bases = ['https://api.groq.com/openai/v1', 'http://127.0.0.1:11434/v1'];
  const d = (url, methode = 'GET', entetes = {}) => E.decider({ url, methode, entetes }, { bases });
  assert.equal(d('https://api.groq.com/openai/v1/chat/completions', 'POST', { Authorization: 'Bearer x' }).type, 'cerveau');
  assert.equal(d('http://127.0.0.1:11434/v1/models').type, 'cerveau-liste');
  assert.equal(d('https://html.duckduckgo.com/html/', 'POST').type, 'recherche');
  assert.equal(d('https://www.gstatic.com/generate_204').type, 'sonde');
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
  ]) assert.equal(d(url, methode, entetes).ok, false, `${methode} ${url} aurait dû être bloqué`);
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
});

// ---------- Essais complets (processus à part, faux réseau) ----------
test('Essai complet sans internet : rapport écrit, clé factice absente partout, bac à sable effacé', { timeout: 130000 }, async () => {
  const source = dossierLeo('sans-internet', { ia: { fournisseur: 'auto' }, cles: { qwen: { cle: CLE, modele: 'qwen-plus', modeles: { general: 'qwen-plus' }, priorite: 0 } } });
  const avant = lireTout(source);
  const { sortie, md, bilan, tmp } = await essai('sans-internet', source, 'hors-ligne');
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

test('Essai complet sans cerveau : le rapport le dit en tête, et l’essai se fait quand même', { timeout: 130000 }, async () => {
  const source = dossierLeo('sans-cerveau', { ia: { fournisseur: 'aucune' } });
  const { md, bilan, tmp } = await essai('sans-cerveau', source, 'hors-ligne');
  const premieres = md.split('\n').slice(0, 6).join('\n');
  assert.ok(premieres.includes(E.SANS_CERVEAU), 'en tête du rapport');
  assert.ok(bilan.cas.length > 40, 'les cas tournent quand même');
  assert.equal(bilan.questionsCerveau, 0, 'aucune question ne part');
  assert.deepEqual(readdirSync(tmp), []);
});

test('Essai complet avec un cerveau qui répète la clé : elle est cachée, et le lien inventé n’apparaît pas', { timeout: 130000 }, async () => {
  const source = dossierLeo('bavard', { ia: { fournisseur: 'auto' }, cles: { qwen: { cle: CLE, modele: 'qwen-plus', modeles: { general: 'qwen-plus' }, priorite: 0 } } });
  const { sortie, md, bilan, tmp } = await essai('bavard', source, 'cerveau-bavard');
  assert.ok(bilan.questionsCerveau > 0, 'le cerveau a bien été interrogé');
  assert.notEqual(bilan.internet, 'hors-ligne');
  const tout = md + JSON.stringify(bilan) + sortie;
  assert.ok(!tout.includes(CLE), 'la clé répétée par le cerveau est cachée');
  assert.ok(tout.includes('[clé masquée]'), 'elle est remplacée, pas seulement absente');
  for (const x of bilan.cas.filter(x => x.id.startsWith('monde-'))) assert.ok(!/invente\.example/.test(x.extrait), `${x.id} : lien inventé montré`);
  assert.deepEqual(readdirSync(tmp), []);
});

test('leo essai : lance l’essai et écrit le rapport dans le dossier de Léo (essais/)', { timeout: 130000 }, async () => {
  const source = dossierLeo('commande', { ia: { fournisseur: 'aucune' } });
  const maison = join(TMP, 'commande-maison'); mkdirSync(maison, { recursive: true });
  const env = { ...process.env, DISLEO_DIR: source, HOME: maison, USERPROFILE: maison, NODE_OPTIONS: `--import=${pathToFileURL(FAUX).href}`, ESSAI_FAUX: 'hors-ligne' };
  delete env.MANDAT_DIR; delete env.MANDAT_RESEAU;
  const r = await executer(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'essai'], { cwd: RACINE, env, timeout: 120000 });
  assert.match(r.stdout, /Léo en vrai : \d+\/\d+/);
  assert.match(r.stdout, /Rapport complet : .*essais.*essai-\d{4}-\d{2}-\d{2}-\d{4}\.md/);
  const fichiers = readdirSync(join(source, 'essais'));
  assert.equal(fichiers.length, 1);
  assert.ok(readFileSync(join(source, 'essais', fichiers[0]), 'utf8').includes(E.SANS_CERVEAU));
  const aide = await executer(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'aide'], { cwd: RACINE, env: { ...env, NODE_OPTIONS: '' } });
  assert.match(aide.stdout, /leo essai/);
});

test('npm run eval reste inchangé : sans réseau, sans les contrôles du vrai, sans dossier d’essai', { timeout: 70000 }, async () => {
  const tmp = join(TMP, 'eval-tmp'); mkdirSync(tmp, { recursive: true });
  const f = join(TMP, 'eval.json');
  await executer(process.execPath, [join(RACINE, 'eval', 'noter.mjs'), '--resultat', f, '--silencieux'], { cwd: RACINE, env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp }, timeout: 60000 });
  const b = JSON.parse(readFileSync(f, 'utf8'));
  const { cas } = JSON.parse(readFileSync(join(RACINE, 'eval', 'cas.json'), 'utf8'));
  assert.deepEqual(b.cas.map(x => x.id), cas.map(x => x.id), 'exactement les cas de cas.json');
  assert.ok(Number.isInteger(b.tentativesReseauBloquees));
  assert.ok(!('cerveau' in b) && !('liens' in b) && !b.cas.some(x => x.liens));
  assert.deepEqual(readdirSync(tmp), []);
  // --garder n'a pas de sens pour l'essai en vrai : refusé tout de suite.
  await assert.rejects(executer(process.execPath, [join(RACINE, 'eval', 'noter.mjs'), '--vrai', '--garder', 'x'], { cwd: RACINE }), /--garder/);
});

test.after(() => { try { rmSync(TMP, { recursive: true, force: true }); } catch {} });
