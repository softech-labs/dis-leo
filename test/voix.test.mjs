// Séance 22 : « Ma voix » avec VoiceStudio (serveur MCP Streamable HTTP sur 127.0.0.1).
// Aucun vrai réseau : un faux fetch, ou un faux serveur VoiceStudio lancé ici sur 127.0.0.1 (port 0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-voix-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.HOME, { recursive: true });
mkdirSync(process.env.DISLEO_DIR, { recursive: true });

const V = await import('../src/voix.mjs');
const S = await import('../src/store.mjs');
const J = await import('../src/journal.mjs');
const P = await import('../src/propositions.mjs');
const { router } = await import('../src/api-parametres.mjs');

const regler = voix => { const c = S.lireJson('config.json', {}) || {}; if (voix === undefined) delete c.voix; else c.voix = voix; S.ecrireJson('config.json', c); };

// Un petit son WAV (44 octets d'en-tête + un peu de silence) et un petit Ogg.
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4, 1), Buffer.from('WAVEfmt '), Buffer.alloc(40)]);
const OGG = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(40, 2)]);

// Le faux VoiceStudio : répond à un message JSON-RPC.
function repondre(msg, { son = { type: 'audio', data: WAV.toString('base64'), mimeType: 'audio/wav' }, voix } = {}) {
  if (msg.method === 'initialize') return { protocolVersion: V.PROTOCOLE, capabilities: { tools: {} }, serverInfo: { name: 'faux' } };
  if (msg.method !== 'tools/call') return null;
  const n = msg.params?.name;
  if (n === 'check_health') return { content: [{ type: 'text', text: '{"status":"ok"}' }] };
  if (n === 'list_voices') return voix ?? { structuredContent: { voices: [{ profile_id: 'moi', name: 'Ma voix' }, { id: 'p2', label: 'Seconde' }] } };
  if (n === 'generate_speech') return Array.isArray(son) ? { content: son } : son?.content || son?.structuredContent ? son : { content: [son] };
  return { isError: true, content: [{ type: 'text', text: 'outil inconnu' }] };
}

// Un faux fetch : note chaque appel et répond comme VoiceStudio (en JSON par défaut).
function fauxFetch(options = {}) {
  const appels = [];
  const f = async (url, init) => {
    const msg = JSON.parse(init.body);
    appels.push({ url, init, msg });
    if (options.avant) { const r = await options.avant(msg, init); if (r) return r; }
    if (msg.id === undefined) return new Response(null, { status: 202 });
    const result = repondre(msg, options);
    const entetes = { 'content-type': 'application/json' };
    if (msg.method === 'initialize') entetes['mcp-session-id'] = 'session-42';
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }), { status: 200, headers: entetes });
  };
  f.appels = appels;
  return f;
}

// Le faux serveur VoiceStudio sur 127.0.0.1 (port 0), en JSON ou en flux SSE.
async function fauxServeur({ sse = false, son } = {}) {
  const vus = [];
  const srv = createServer((req, res) => {
    let d = '';
    req.on('data', c => { d += c; });
    req.on('end', () => {
      const msg = JSON.parse(d);
      vus.push({ url: req.url, entetes: req.headers, msg });
      if (msg.id === undefined) { res.writeHead(202); return res.end(); }
      const result = repondre(msg, { son });
      const ent = msg.method === 'initialize' ? { 'Mcp-Session-Id': 'sess-abc' } : {};
      if (!sse) { res.writeHead(200, { ...ent, 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result })); }
      res.writeHead(200, { ...ent, 'Content-Type': 'text/event-stream' });
      // Un message sans rapport et un autre id d'abord : seul le bon id compte.
      res.write(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress', params: { progress: 1 } })}\n\n`);
      res.write(`data: ${JSON.stringify({ jsonrpc: '2.0', id: 999, result: { content: [] } })}\n\n`);
      res.end(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result })}\n\n`);
    });
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  return { srv, port: srv.address().port, vus };
}

const sons = () => { try { return readdirSync(V.dossierVoix(), { withFileTypes: true }).filter(e => e.isFile() && /^leo-.*\.(wav|ogg)$/.test(e.name)).map(e => e.name); } catch { return []; } };

test('Désactivé par défaut : aucun appel, phrase simple', async () => {
  regler(undefined);
  assert.deepEqual(V.reglagesVoix(), { active: false, profil: '', port: 3900 });
  const f = fauxFetch();
  const r = await V.lire('Bonjour', { fetch: f });
  assert.deepEqual(r, { ok: false, message: 'Active d’abord « Ma voix » dans les réglages.' });
  assert.equal(f.appels.length, 0, 'rien n’est appelé tant que « Ma voix » est coupée');
});

test('Hôte toujours 127.0.0.1, port invalide → 3900, en-têtes et session MCP', async () => {
  assert.equal(V.adresse(4000), 'http://127.0.0.1:4000/mcp/');
  for (const p of [80, 0, 70000, '12ab', 'evil.com', 4000.5, null, undefined, -1, '1023']) assert.equal(V.portValide(p), 3900, String(p));
  assert.equal(V.portValide('4500'), 4500);
  regler({ active: true, hote: 'evil.com', url: 'http://evil.com/mcp/', port: 'evil.com:80' });
  const f = fauxFetch();
  const r = await V.lire('Bonjour Awa', { fetch: f });
  assert.equal(r.ok, true, r.message);
  assert.ok(f.appels.length >= 3);
  for (const a of f.appels) {
    assert.equal(a.url, 'http://127.0.0.1:3900/mcp/', 'jamais un autre hôte');
    assert.equal(a.init.redirect, 'error', 'aucune redirection suivie');
    assert.equal(a.init.method, 'POST');
    assert.equal(a.init.headers['X-OmniVoice-Client-Id'], 'dis-leo');
    assert.equal(a.init.headers.Accept, 'application/json, text/event-stream');
  }
  const [init, notif, appel] = f.appels;
  assert.equal(init.msg.method, 'initialize');
  assert.equal(init.msg.params.protocolVersion, '2025-06-18');
  assert.equal(init.msg.params.clientInfo.name, 'Dis Léo');
  assert.equal(init.init.headers['Mcp-Session-Id'], undefined);
  assert.equal(notif.msg.method, 'notifications/initialized');
  assert.equal(notif.init.headers['Mcp-Session-Id'], 'session-42', 'la session renvoyée est réutilisée');
  assert.equal(appel.msg.params.name, 'generate_speech');
  assert.deepEqual(appel.msg.params.arguments, { text: 'Bonjour Awa', language: 'fr', format: 'wav' });
  assert.ok(!f.appels.some(a => a.msg.params?.name === 'clone_voice'), 'Léo ne clone jamais ta voix');
  // Avec un profil réglé : profile_id est envoyé.
  regler({ active: true, profil: 'moi', port: 4100 });
  const g = fauxFetch();
  await V.lire('Salut', { fetch: g });
  assert.equal(g.appels.at(-1).msg.params.arguments.profile_id, 'moi');
  assert.equal(g.appels.at(-1).url, 'http://127.0.0.1:4100/mcp/');
});

test('Faux serveur VoiceStudio en JSON : état disponible, voix, son WAV rangé dans pieces/voix', async () => {
  const { srv, port, vus } = await fauxServeur();
  try {
    regler({ active: true, port });
    const e = await V.etat();
    assert.equal(e.disponible, true);
    assert.equal(e.message, '');
    assert.deepEqual(e.voix, [{ id: 'moi', nom: 'Ma voix' }, { id: 'p2', nom: 'Seconde' }]);
    assert.equal(e.port, port); assert.equal(e.active, true);
    const r = await V.lire('Bonjour, je suis Léo.');
    assert.equal(r.ok, true, r.message);
    assert.equal(r.format, 'wav');
    assert.ok(r.chemin.startsWith(join(process.env.DISLEO_DIR, 'pieces', 'voix')));
    assert.match(r.chemin, /leo-\d+-[0-9a-f]{8}\.wav$/);
    assert.deepEqual(readFileSync(r.chemin), WAV);
    assert.ok(vus.every(x => x.url === '/mcp/'));
    assert.ok(vus.every(x => x.entetes['x-omnivoice-client-id'] === 'dis-leo'));
    assert.ok(vus.filter(x => x.msg.method !== 'initialize').every(x => x.entetes['mcp-session-id'] === 'sess-abc'));
  } finally { srv.close(); }
});

test('Faux serveur en flux SSE : le message au bon id est gardé, son Ogg accepté', async () => {
  const { srv, port } = await fauxServeur({ sse: true, son: { type: 'resource', resource: { uri: 'voix://x', mimeType: 'audio/ogg', blob: OGG.toString('base64') } } });
  try {
    regler({ active: true, port });
    assert.equal((await V.etat()).disponible, true);
    const r = await V.lire('Un texte lu en Ogg');
    assert.equal(r.ok, true, r.message);
    assert.equal(r.format, 'ogg');
    assert.match(r.chemin, /\.ogg$/);
    assert.deepEqual(readFileSync(r.chemin), OGG);
  } finally { srv.close(); }
});

test('VoiceStudio fermé : disponible false et phrase simple', async () => {
  // Un port fermé à coup sûr : ouvert puis refermé.
  const s = createServer(); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); const port = s.address().port; await new Promise(ok => s.close(ok));
  regler({ active: true, port });
  const e = await V.etat();
  assert.equal(e.disponible, false);
  assert.deepEqual(e.voix, []);
  assert.equal(e.message, 'VoiceStudio n’est pas ouvert sur ton PC.');
  const r = await V.lire('Bonjour');
  assert.deepEqual(r, { ok: false, message: 'VoiceStudio n’est pas ouvert sur ton PC.' });
});

test('Octets non audio refusés, extension fixée par les octets (jamais par le serveur)', async () => {
  regler({ active: true });
  const avant = sons().length;
  const pasSon = Buffer.from('ceci n’est pas un son, juste du texte qui ment').toString('base64');
  for (const son of [
    { type: 'audio', data: pasSon, mimeType: 'audio/wav' },
    { type: 'resource', resource: { blob: pasSon, mimeType: 'audio/ogg' } },
    { type: 'audio', data: 'pas du base64 !!!', mimeType: 'audio/wav' },
  ]) {
    const r = await V.lire('Bonjour', { fetch: fauxFetch({ son }) });
    assert.deepEqual(r, { ok: false, message: V.MESSAGES.pasDeSon });
  }
  // Le serveur dit « audio/wav » mais envoie un Ogg : fichier .ogg.
  const r = await V.lire('Bonjour', { fetch: fauxFetch({ son: { type: 'audio', data: OGG.toString('base64'), mimeType: 'audio/wav' } }) });
  assert.equal(r.format, 'ogg'); assert.match(r.chemin, /\.ogg$/);
  assert.equal(sons().length, avant + 1);
  // Erreur d'outil (isError) : phrase fixe, rien du serveur.
  const e = await V.lire('Bonjour', { fetch: fauxFetch({ son: { isError: true, content: [{ type: 'text', text: 'ERREUR INTERNE sk-abcdefghijklmnop /home/x' }] } }) });
  assert.deepEqual(e, { ok: false, message: V.MESSAGES.refuse });
});

test('Un chemin de fichier renvoyé par le serveur est ignoré', async () => {
  regler({ active: true });
  const vrai = join(TMP, 'son-du-serveur.wav'); writeFileSync(vrai, WAV);
  for (const son of [
    [{ type: 'text', text: JSON.stringify({ file_path: vrai, path: vrai, url: 'file://' + vrai }) }],
    [{ type: 'resource', resource: { uri: 'file://' + vrai, mimeType: 'audio/wav' } }],
    [{ type: 'resource_link', uri: 'file://' + vrai, name: 'son' }],
    { structuredContent: { output_path: vrai, audio_path: vrai } },
  ]) {
    const r = await V.lire('Bonjour', { fetch: fauxFetch({ son }) });
    assert.deepEqual(r, { ok: false, message: V.MESSAGES.pasDeSon }, JSON.stringify(son));
  }
  // Mais le son inclus en base64 dans un texte JSON est accepté (format non documenté : lecture défensive).
  const ok = await V.lire('Bonjour', { fetch: fauxFetch({ son: [{ type: 'text', text: JSON.stringify({ audio_base64: WAV.toString('base64'), file_path: '/etc/passwd' }) }] }) });
  assert.equal(ok.ok, true);
});

test('Rotation : seuls les 20 sons les plus récents restent, les autres fichiers ne sont pas touchés', async () => {
  regler({ active: true });
  const d = V.dossierVoix(); mkdirSync(d, { recursive: true });
  writeFileSync(join(d, 'autre.wav'), 'x'); writeFileSync(join(d, 'leo-notes.txt'), 'x'); mkdirSync(join(d, 'leo-dossier.wav'), { recursive: true });
  // Un vieux son posé à la main : il doit partir le premier.
  const vieux = join(d, 'leo-1-aaaaaaaa.wav'); writeFileSync(vieux, WAV); utimesSync(vieux, new Date(2000, 0, 1), new Date(2000, 0, 1));
  const f = fauxFetch();
  let dernier;
  for (let i = 0; i < 25; i++) dernier = await V.lire('Son numéro ' + i, { fetch: f });
  assert.equal(sons().length, 20);
  assert.ok(!existsSync(vieux), 'le plus ancien est parti');
  assert.ok(existsSync(dernier.chemin), 'le plus récent reste');
  for (const n of ['autre.wav', 'leo-notes.txt', 'leo-dossier.wav']) assert.ok(existsSync(join(d, n)), `${n} n’est pas touché`);
});

test('Texte vide ou trop long refusé (2000 caractères au plus)', async () => {
  regler({ active: true });
  const f = fauxFetch();
  assert.deepEqual(await V.lire('   ', { fetch: f }), { ok: false, message: V.MESSAGES.vide });
  assert.deepEqual(await V.lire(undefined, { fetch: f }), { ok: false, message: V.MESSAGES.vide });
  assert.deepEqual(await V.lire({ texte: 'x' }, { fetch: f }), { ok: false, message: V.MESSAGES.vide });
  assert.deepEqual(await V.lire('a'.repeat(2001), { fetch: f }), { ok: false, message: V.MESSAGES.long });
  assert.equal(f.appels.length, 0);
  assert.equal((await V.lire('é'.repeat(2000), { fetch: f })).ok, true, '2000 caractères pile : accepté');
});

test('Réponse trop grosse refusée (annoncée ou en flux)', async () => {
  regler({ active: true });
  const annoncee = fauxFetch({ avant: async msg => msg.params?.name === 'generate_speech' ? new Response('{}', { headers: { 'content-type': 'application/json', 'content-length': String(V.MAX_OCTETS + 1) } }) : null });
  assert.deepEqual(await V.lire('Bonjour', { fetch: annoncee }), { ok: false, message: V.MESSAGES.gros });
  const morceau = new Uint8Array(1024 * 1024).fill(32); let envoyes = 0;
  const flux = fauxFetch({ avant: async msg => msg.params?.name === 'generate_speech' ? new Response(new ReadableStream({ pull(c) { if (envoyes++ > 40) c.close(); else c.enqueue(morceau); } }), { headers: { 'content-type': 'application/json' } }) : null });
  assert.deepEqual(await V.lire('Bonjour', { fetch: flux }), { ok: false, message: V.MESSAGES.gros });
  assert.ok(envoyes <= 33, 'la lecture s’arrête dès que la limite est dépassée');
});

test('Délai dépassé → phrase simple', async () => {
  regler({ active: true });
  // AbortSignal.timeout ne retient pas le processus : un minuteur garde le test en vie le temps du délai.
  const lent = (url, init) => new Promise((ok, ko) => { const garde = setTimeout(() => {}, 5000); init.signal.addEventListener('abort', () => { clearTimeout(garde); ko(init.signal.reason); }); });
  assert.deepEqual(await V.lire('Bonjour', { fetch: lent, delais: { sante: 30, synthese: 30 } }), { ok: false, message: V.MESSAGES.lent });
  const e = await V.etat({ fetch: lent, delais: { sante: 30, synthese: 30 } });
  assert.equal(e.disponible, false); assert.equal(e.message, V.MESSAGES.lent);
  assert.equal(V.DELAIS.sante, 2000); assert.equal(V.DELAIS.synthese, 120000);
});

test('Le texte lu n’apparaît jamais dans le journal ni dans la console', async () => {
  regler({ active: true });
  const SECRET = 'Mon code de porte est 4242 et je pars demain';
  const sortie = []; const orig = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(orig)) console[k] = (...a) => sortie.push(a.map(String).join(' '));
  try {
    await V.lire(SECRET, { fetch: fauxFetch() });
    await V.lire(SECRET, { fetch: fauxFetch({ son: { type: 'audio', data: 'zzzz' } }) });
    await V.lire(SECRET, { fetch: async () => { throw new Error('boum ' + SECRET); } });
    await V.lire(SECRET, { fetch: async () => { throw new TypeError(SECRET); } });
  } finally { Object.assign(console, orig); }
  assert.ok(!sortie.join('\n').includes('4242'), 'rien dans la console');
  assert.ok(!JSON.stringify(J.erreurs()).includes('4242'), 'rien dans le journal des erreurs');
  assert.ok(!JSON.stringify(J.erreurs()).includes(WAV.toString('base64').slice(0, 20)), 'pas de son dans le journal');
});

test('/api/reglages : « voix » en liste blanche (champs inconnus ignorés)', async () => {
  regler(undefined);
  const appel = async (method, chemin, corps = {}) => { let sortie = null; await router({ method }, new URL('http://x/api/' + chemin), (code, data) => { sortie = { code, data }; return true; }, async () => corps); return sortie; };
  let r = await appel('POST', 'reglages', { voix: { active: true, profil: 'Ma voix 1', port: 4000, hote: 'evil.com', url: 'http://evil.com', cle: 'sk-abc' } });
  assert.equal(r.code, 200);
  assert.deepEqual(S.lireJson('config.json', {}).voix, { active: true, profil: 'Ma voix 1', port: 4000 });
  // Valeurs invalides : ignorées, l'ancien réglage reste.
  r = await appel('POST', 'reglages', { voix: { active: 'oui', profil: '<script>alert(1)</script>', port: 80 } });
  assert.deepEqual(S.lireJson('config.json', {}).voix, { active: true, profil: 'Ma voix 1', port: 4000 });
  for (const port of [65536, 1023, '4000', 4000.5]) { await appel('POST', 'reglages', { voix: { port } }); assert.equal(S.lireJson('config.json', {}).voix.port, 4000, String(port)); }
  await appel('POST', 'reglages', { voix: { profil: 'x'.repeat(121) } });
  assert.equal(S.lireJson('config.json', {}).voix.profil, 'Ma voix 1');
  await appel('POST', 'reglages', { voix: { active: false, profil: '' } });
  assert.deepEqual(S.lireJson('config.json', {}).voix, { active: false, profil: '', port: 4000 });
  await appel('POST', 'reglages', { voix: 'n’importe quoi' });
  assert.deepEqual(S.lireJson('config.json', {}).voix, { active: false, profil: '', port: 4000 });
  // POST /api/voix/lire : toujours 200, ok false si coupé ; corps illisible → ok false aussi.
  r = await appel('POST', 'voix/lire', { texte: 'Bonjour' });
  assert.deepEqual(r, { code: 200, data: { ok: false, message: V.MESSAGES.inactif } });
  let s2 = null; await router({ method: 'POST' }, new URL('http://x/api/voix/lire'), (code, data) => { s2 = { code, data }; return true; }, async () => { throw new SyntaxError('JSON'); });
  assert.equal(s2.code, 200); assert.equal(s2.data.ok, false);
});

test('Routes /api/voix : exigent le jeton x-mandat', async () => {
  const s = createServer(); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); const ferme = s.address().port; await new Promise(ok => s.close(ok));
  regler({ active: false, port: ferme });
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  const appel = (chemin, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, ko) => {
    const r = request(url + chemin, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers } }, res => { let d = ''; res.on('data', c => { d += c; }); res.on('end', () => ok({ status: res.statusCode, json: d ? JSON.parse(d) : null })); });
    r.on('error', ko); if (body) r.write(JSON.stringify(body)); r.end();
  });
  try {
    assert.equal((await appel('/api/voix')).status, 403);
    assert.equal((await appel('/api/voix', { headers: { 'x-mandat': 'mauvais' } })).status, 403);
    assert.equal((await appel('/api/voix/lire', { method: 'POST', body: { texte: 'x' } })).status, 403);
    const e = await appel('/api/voix', { headers: { 'x-mandat': jeton } });
    assert.equal(e.status, 200);
    assert.deepEqual(Object.keys(e.json).sort(), ['active', 'disponible', 'message', 'port', 'profil', 'voix']);
    assert.equal(e.json.disponible, false); assert.equal(e.json.port, ferme);
    const l = await appel('/api/voix/lire', { method: 'POST', headers: { 'x-mandat': jeton }, body: { texte: 'Bonjour' } });
    assert.deepEqual(l, { status: 200, json: { ok: false, message: V.MESSAGES.inactif } });
  } finally { srv.close(); }
});

test('Registre : VoiceStudio proposable (lien, AGPL-3.0) et « lire avec ma voix » mène à lui', () => {
  assert.equal(P.outilPour('lire avec ma voix'), 'voicestudio');
  assert.equal(P.outilPour('lire à voix haute une page web'), 'voicestudio');
  assert.equal(P.outilPour('une voix clonée pour les vidéos'), 'voicestudio');
  assert.equal(P.outilPour('parler avec ma voix'), 'voicestudio');
  assert.equal(P.outilPour('un navigateur pour remplir le formulaire'), 'playwright-mcp', 'les autres règles ne bougent pas');
  const v = P.verifier({ outil: 'voicestudio' });
  assert.equal(v.ok, true, v.raison);
  assert.equal(v.outil.licence, 'AGPL-3.0');
  assert.equal(v.outil.type, 'lien');
  assert.equal(v.outil.prix, 'gratuit');
  assert.match(v.outil.details, /Microsoft Store/);
  assert.match(v.outil.details, /non commercial/);
  assert.ok(P.registre().some(x => x.id === 'voicestudio'));
});
