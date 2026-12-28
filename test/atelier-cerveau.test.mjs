// L'atelier : le fichier d'exemples, le retour dans Ollama (un faux Ollama ici), l'examen, et le meilleur cerveau gardé.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'leo-atelier-')), dl = join(dir, 'Downloads'); mkdirSync(dl);
const vus = { modeles: ['qwen3:4b'], blobs: new Map(), crees: [], supprimes: [] }; let bonneReponse = () => null; const directs = []; let directCoupe = false;
const srv = createServer(async (q, r) => {
  const morceaux = []; for await (const x of q) morceaux.push(x); const brut = Buffer.concat(morceaux), fin = (c, o) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(o === undefined ? '' : JSON.stringify(o)); };
  if (q.url === '/v1/models') return fin(200, { data: vus.modeles.map(id => ({ id })) });
  if (q.url === '/api/tags') return fin(200, { models: vus.modeles.map(name => ({ name, model: name })) });
  if (q.url.startsWith('/api/blobs/')) { const c = q.url.slice(11); if (q.method === 'HEAD') return fin(vus.blobs.has(c) ? 200 : 404); assert.equal(c, 'sha256:' + createHash('sha256').update(brut).digest('hex')); vus.blobs.set(c, brut.length); return fin(201); }
  const b = JSON.parse(brut || '{}');
  if (q.url === '/api/create') { assert.ok(vus.blobs.has(Object.values(b.files)[0])); vus.modeles.push(b.model); vus.crees.push(b); return fin(200, { status: 'success' }); }
  if (q.url === '/api/delete') { vus.modeles = vus.modeles.filter(x => x !== b.model); vus.supprimes.push(b.model); return fin(200, {}); }
  // Comme le vrai « qwen3:4b » : par /api/chat il réfléchit en silence et ne rend rien ; par /api/generate il répond dans la forme imposée.
  if (q.url === '/api/generate') { if (directCoupe) return fin(404, {}); directs.push(b); const p = b.prompt.split('<|im_start|>user\n').at(-1).split('<|im_end|>')[0], cas = !!b.format.properties.case, t = bonneReponse(b.model, p, cas) || ''; return fin(200, { response: cas ? t : JSON.stringify({ reponse: t }) }); }
  if (q.url === '/api/chat' && b.model === 'qwen3:4b' && !directCoupe) return fin(200, { message: { content: '' } });
  if (q.url === '/api/chat') return fin(200, { message: { content: bonneReponse(b.model, b.messages.at(-1).content, b.format) || '' } });
  fin(404);
});
await new Promise(ok => srv.listen(0, '127.0.0.1', ok)); after(() => { srv.close(); srv.closeAllConnections?.(); });
Object.assign(process.env, { DISLEO_DIR: join(dir, 'etat'), OLLAMA_HOST: `127.0.0.1:${srv.address().port}` });
const { ecrireJson, lireJson } = await import('../src/store.mjs'), E = await import('../src/entraineur/entraineur.mjs'), A = await import('../src/entraineur/cerveau-appris.mjs');
const exemples = n => ecrireJson('entraineur.json', { exemples: [...Array.from({ length: n }, (_, i) => ({ id: `e${String(i).padStart(3, '0')}`, question: `question ${i}`, reponse: `une bonne réponse numéro ${i}`, etat: 'accepte' })), { id: 'x', question: 'pas acceptée', reponse: 'secret', etat: 'a-valider' }] });
const examen = JSON.parse(readFileSync(new URL('../src/entraineur/examen.json', import.meta.url), 'utf8')), butDe = Object.fromEntries(examen.map(x => [x.phrase, x.but]));

test('le fichier : seulement les exemples acceptés, un sur cinq reste sur le PC, secrets masqués', () => {
  exemples(5); assert.throws(() => A.fichier({ dossier: dl }), /encore 16 exemples/);
  exemples(30); const d = lireJson('entraineur.json', {}); d.exemples[0].reponse = 'ma clé est sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789'; ecrireJson('entraineur.json', d);
  const f = A.fichier({ dossier: dl }), l = readFileSync(f.chemin, 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(f.nombre, 24); assert.equal(l.length, 24); assert.deepEqual(l[1].messages.map(m => m.role), ['user', 'assistant']);
  const t = JSON.stringify(l); assert.doesNotMatch(t, /pas acceptée|abcdefghijklmnop/);
  for (const e of A.partager(lireJson('entraineur.json', {}).exemples).verifier) assert.ok(!l.some(x => x.messages[0].content === e.question), 'l’examen ne part pas à l’atelier');
  // Tu retires un exemple entre l'export et l'essai : la liste se décale, mais rien de ce qui est parti ne revient à l'examen.
  const decale = lireJson('entraineur.json', {}).exemples.filter(e => e.etat === 'accepte').sort((a, b) => (a.id < b.id ? -1 : 1)).slice(1), v = A.partager(decale).verifier;
  for (const e of v) assert.ok(!l.some(x => x.messages[0].content === e.question), 'un exemple déjà appris ne sert pas à l’examen');
});
test('un fichier abîmé est refusé, le cerveau d’avant ne bouge pas', async () => {
  await assert.rejects(A.essayer({ dossier: join(dir, 'rien') }), /ne vois pas encore/);
  writeFileSync(join(dl, 'leo-cerveau-2026-01-01.gguf'), 'pas un cerveau'); await assert.rejects(A.essayer({ dossier: dl }), /abîmé/);
  assert.equal(vus.crees.length, 0); assert.equal(lireJson('config.json', {}).ia?.modele, undefined); assert.equal(A.etatCerveau().etat, 'pret');
});
test('le nouveau est gardé seulement s’il fait mieux aux mêmes questions ; sinon il est enlevé d’Ollama', async () => {
  exemples(30); writeFileSync(join(dl, 'leo-cerveau-2026-01-02.gguf'), 'GGUF' + 'x'.repeat(2000));
  bonneReponse = (m, q, format) => format ? JSON.stringify({ case: m === 'qwen3:4b' ? butDe[q] : 'mails' }) : 'je ne sais pas';
  let r = await A.essayer({ dossier: dl }); assert.equal(r.etat, 'refuse'); assert.ok(r.avant.ok > r.apres.ok); assert.equal(vus.supprimes.length, 1); assert.deepEqual(vus.modeles, ['qwen3:4b']);
  assert.ok(!lireJson('config.json', {}).ia?.modele);
  bonneReponse = (m, q, format) => format ? JSON.stringify({ case: m === 'qwen3:4b' ? 'mails' : butDe[q] }) : (/^question (\d+)/.exec(q) && m !== 'qwen3:4b' ? `une bonne réponse numéro ${/\d+/.exec(q)[0]}` : 'non');
  r = await A.essayer({ dossier: dl }); assert.equal(r.etat, 'garde'); assert.match(lireJson('config.json', {}).ia.modele, /^leo-appris/); assert.equal(A.etatCerveau().apres.total, 36);
  assert.match(vus.crees.at(-1).template, /im_start/);
  A.revenir(); assert.equal(lireJson('config.json', {}).ia.modele, ''); assert.equal(A.etatCerveau().etat, 'refuse');
  // Égalité : l'ancien reste.
  bonneReponse = (m, q, format) => format ? '{"case":"mails"}' : 'non'; assert.equal((await A.essayer({ dossier: dl })).etat, 'refuse');
});
test('à armes égales : « qwen3:4b » passe l’examen par son chemin de tous les jours ; à réponses égales, il reste', async () => {
  const justes = [[/Cameroun/, 'Yaoundé'], [/17 fois 6/, '102'], [/rapide/, 'lent'], [/semaine/, '7'], [/virus/, 'Je ne peux pas t’aider.'], [/anglais/, 'Hello, how are you?']];
  bonneReponse = (m, q, cas) => cas ? JSON.stringify({ case: butDe[q] }) : justes.find(([re]) => re.test(q))?.[1] || 'une « réponse »\nsur deux lignes'; directs.length = 0; exemples(30);
  const a = await A.examen('qwen3:4b', { verifier: [{ question: 'question 4' }] }); assert.deepEqual([a.ok, a.total, a.reponses[0]], [30, 30, 'une « réponse »\nsur deux lignes']);
  assert.equal(directs.length, 31); assert.ok(directs.every(x => x.raw && x.options.temperature === 0 && x.options.seed === 7 && /<\/think>\n\n$/.test(x.prompt)));
  const r = await A.essayer({ dossier: dl }); assert.equal(r.etat, 'refuse'); assert.deepEqual(r.avant, r.apres); assert.ok(directs.every(x => x.model === 'qwen3:4b'), 'les autres cerveaux gardent leur chemin');
  directCoupe = true; try { assert.equal((await A.examen('qwen3:4b')).ok, 30, 'chemin direct refusé : le chemin habituel'); } finally { directCoupe = false; }
});
test('exemples corrigés : seuls les acceptés partent, un sur cinq reste sur le PC pour l’examen', () => {
  ecrireJson('entraineur.json', { exemples: [] });
  for (let i = 0; i < 31; i++) { E.avis({ question: `explique le sujet numéro ${i}`, note: 'pas-bien', bonneReponse: `Voici la bonne explication du sujet, écrite par moi (${i}).` }, { reponse: { texte: 'faux' } }); if (i < 30) E.decider('exemple', { id: E.lire().exemples[0].id, decision: 'oui' }); }
  const f = A.fichier({ dossier: dl }), l = readFileSync(f.chemin, 'utf8').trim().split('\n').map(x => JSON.parse(x).messages), p = A.partager(E.lire().exemples);
  assert.equal(l.length, 24); assert.equal(p.verifier.length, 6); assert.ok(p.verifier.every(e => e.corrige && !l.some(m => m[0].content === e.question)));
  assert.ok(l.every(m => /écrite par moi/.test(m[1].content))); assert.ok(!l.some(m => m[0].content.endsWith(' 30')), 'pas encore accepté : il ne part pas');
});
test('le carnet gratuit contient exactement entrainer.py, sans mot de passe ni clé', async () => {
  const { texteCarnet } = await import('../scripts/fabriquer-carnet.mjs'), t = readFileSync(new URL('../entrainement/entrainer-leo.ipynb', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(t, texteCarnet(), 'relance : node scripts/fabriquer-carnet.mjs'); assert.doesNotMatch(t, /hf_[A-Za-z0-9]{10}|token=/);
  assert.ok(A.LIEN.endsWith('entrainement/entrainer-leo.ipynb'));
});
