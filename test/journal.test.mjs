// Séance 8 : le journal des erreurs (local, masqué, jamais bloquant).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';

const DOSSIER = mkdtempSync(join(tmpdir(), 'disleo-journal-'));
process.env.DISLEO_DIR = DOSSIER;
process.env.MANDAT_RESEAU = 'bonne';
const J = await import('../src/journal.mjs');
const FICHIER = join(DOSSIER, 'erreurs.json');
const vider = () => { try { rmSync(FICHIER, { recursive: true, force: true }); } catch {} };

test('Journal : la même erreur est comptée (nb) au lieu d’être doublée', () => {
  vider();
  J.noterErreur('module:mails', new Error('Boîte injoignable'));
  J.noterErreur('module:mails', new Error('Boîte injoignable'));
  J.noterErreur('module:mails', new Error('Boîte injoignable'));
  J.noterErreur('ia', new Error('Boîte injoignable')); // autre source : autre ligne
  const l = J.erreurs();
  assert.equal(l.length, 2);
  const mails = l.find(e => e.source === 'module:mails');
  assert.equal(mails.nb, 3);
  assert.ok(mails.id && mails.quand && mails.derniere);
  assert.ok(mails.derniere >= mails.quand);
  assert.ok(mails.pile.split('\n').length <= 3);
  assert.match(mails.pile, /^at /);
});

test('Journal : 200 erreurs au plus, on garde les plus récentes', () => {
  vider();
  // On écrit 250 erreurs directement (dates croissantes) puis une de plus par noterErreur.
  const base = Date.parse('2026-01-01T00:00:00Z');
  const l = Array.from({ length: 250 }, (_, i) => { const q = new Date(base + i * 1000).toISOString(); return { id: 'x' + i, quand: q, source: 'test', message: 'n° ' + i, pile: '', nb: 1, derniere: q }; });
  writeFileSync(FICHIER, JSON.stringify(l));
  J.noterErreur('test', new Error('la toute dernière'));
  const r = J.erreurs();
  assert.equal(r.length, J.MAX_ERREURS);
  assert.equal(r.length, 200);
  assert.equal(r[0].message, 'la toute dernière');
  assert.ok(r.some(e => e.message === 'n° 249'));
  assert.ok(!r.some(e => e.message === 'n° 0'), 'les plus anciennes partent');
});

test('Journal : mot de passe, Bearer, clés et dossier personnel sont masqués', () => {
  vider();
  const maison = homedir();
  const e = new Error(`Connexion refusée mot de passe : Zebre#2026! Authorization: Bearer abc.DEF-123_xyz ${join(maison, 'Documents', 'secret.txt')} sk-or-v1-abcdef1234567890 https://x.test/v1?key=AIzaSyFAUSSE123&x=1 ${'a1'.repeat(20)}`);
  e.stack = `Error: ${e.message}\n    at lire (${join(DOSSIER, 'module.mjs')}:1:1)\n    at suite (${join(maison, 'projet', 'b.mjs')}:2:2)\n    at c (c.mjs:3:3)\n    at d (d.mjs:4:4)`;
  J.noterErreur('serveur', e, { details: { route: '/mcp/' + 'f'.repeat(48) + '?j=' + 'b'.repeat(48) } });
  const [x] = J.erreurs();
  const tout = JSON.stringify(x);
  assert.doesNotMatch(tout, /Zebre#2026/);
  assert.doesNotMatch(tout, /abc\.DEF-123_xyz/);
  assert.doesNotMatch(tout, /sk-or-v1-abcdef/);
  assert.doesNotMatch(tout, /AIzaSyFAUSSE123/);
  assert.doesNotMatch(tout, /(a1){16}/);
  assert.doesNotMatch(tout, /f{32}|b{32}/);
  if (maison.length > 1) assert.ok(!tout.includes(maison), 'le dossier personnel devient ~');
  assert.ok(!tout.includes(DOSSIER), 'le dossier de Léo devient ~');
  assert.match(x.message, /~/);
  assert.match(x.message, /Bearer \[clé masquée\]/);
  assert.equal(x.pile.split('\n').length, 3);
  assert.ok(x.message.length <= 500);
});

test('Journal : un très long message est coupé à 500 caractères', () => {
  vider();
  J.noterErreur('ia', new Error('x '.repeat(2000)));
  assert.ok(J.erreurs()[0].message.length <= 500);
});

test('Journal : noterErreur ne lance jamais (fichier cassé, dossier bloqué, valeurs bizarres)', () => {
  vider();
  // erreurs.json cassé : on repart d'une liste propre.
  writeFileSync(FICHIER, '{ pas du json');
  assert.doesNotThrow(() => J.noterErreur('serveur', new Error('après fichier cassé')));
  assert.equal(J.erreurs()[0].message, 'après fichier cassé');
  // erreurs.json qui n'est pas une liste.
  writeFileSync(FICHIER, '{"a":1}');
  assert.doesNotThrow(() => J.noterErreur('serveur', new Error('après objet')));
  assert.equal(J.erreurs().length, 1);
  // erreurs.json est un dossier : l'écriture échoue, sans exception.
  vider(); mkdirSync(FICHIER);
  assert.doesNotThrow(() => assert.equal(J.noterErreur('serveur', new Error('impossible')), false));
  rmSync(FICHIER, { recursive: true, force: true });
  // Le dossier de Léo est impossible à créer (un fichier est sur le chemin).
  const bloque = join(DOSSIER, 'un-fichier');
  writeFileSync(bloque, 'x');
  process.env.DISLEO_DIR = join(bloque, 'sous-dossier');
  try {
    assert.doesNotThrow(() => J.noterErreur('serveur', new Error('dossier bloqué')));
    assert.deepEqual(J.erreurs(), []);
  } finally { process.env.DISLEO_DIR = DOSSIER; }
  // Valeurs bizarres à la place d'une erreur.
  for (const v of [undefined, null, 'texte simple', 42, { message: 'objet' }, Object.create(null)]) assert.doesNotThrow(() => J.noterErreur(undefined, v, { details: { a: { b: 1 } } }));
});

test('Journal : noterErreur ne lance pas non plus en lecture seule (hors administrateur)', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, async () => {
  const { chmodSync } = await import('node:fs');
  const ro = mkdtempSync(join(tmpdir(), 'disleo-ro-'));
  chmodSync(ro, 0o500);
  process.env.DISLEO_DIR = ro;
  try { assert.equal(J.noterErreur('serveur', new Error('lecture seule')), false); }
  finally { process.env.DISLEO_DIR = DOSSIER; chmodSync(ro, 0o700); }
});

test('Journal : erreurs() la plus récente d’abord, viderErreurs() renvoie le nombre retiré', async () => {
  vider();
  J.noterErreur('a', new Error('première'));
  await new Promise(r => setTimeout(r, 5));
  J.noterErreur('b', new Error('deuxième'));
  assert.deepEqual(J.erreurs().map(e => e.message), ['deuxième', 'première']);
  await new Promise(r => setTimeout(r, 5));
  J.noterErreur('a', new Error('première')); // revient : remonte en tête
  assert.equal(J.erreurs()[0].message, 'première');
  assert.equal(J.viderErreurs(), 2);
  assert.deepEqual(J.erreurs(), []);
  assert.equal(J.viderErreurs(), 0);
  assert.ok(existsSync(FICHIER));
  assert.deepEqual(JSON.parse(readFileSync(FICHIER, 'utf8')), []);
});

function appel(url, chemin, { method = 'GET', headers = {} } = {}) {
  const { port } = new URL(url);
  return new Promise((ok, ko) => {
    const r = request({ host: '127.0.0.1', port, path: chemin, method, headers: { host: '127.0.0.1', ...headers } }, rep => {
      let d = ''; rep.on('data', c => { d += c; }); rep.on('end', () => ok({ status: rep.statusCode, json: (() => { try { return JSON.parse(d); } catch { return null; } })() }));
    });
    r.on('error', ko); r.end();
  });
}

test('API : /api/erreurs exige le jeton x-mandat ; le vidage seulement en POST', async () => {
  vider();
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    J.noterErreur('serveur', new Error('pour l’API'));
    J.noterErreur('ia', new Error('autre'));
    // Sans jeton : refusé, rien n'est vidé.
    assert.equal((await appel(url, '/api/erreurs')).status, 403);
    assert.equal((await appel(url, '/api/erreurs/vider', { method: 'POST' })).status, 403);
    assert.equal((await appel(url, '/api/erreurs/vider', { method: 'POST', headers: { 'x-mandat': 'mauvais' } })).status, 403);
    assert.equal(J.erreurs().length, 2);
    // Avec jeton.
    const g = await appel(url, '/api/erreurs', { headers: { 'x-mandat': jeton } });
    assert.equal(g.status, 200);
    assert.equal(g.json.total, 2);
    assert.equal(g.json.erreurs.length, 2);
    // Un GET sur /vider ne vide rien.
    await appel(url, '/api/erreurs/vider', { headers: { 'x-mandat': jeton } });
    assert.equal(J.erreurs().length, 2);
    const p = await appel(url, '/api/erreurs/vider', { method: 'POST', headers: { 'x-mandat': jeton } });
    assert.equal(p.status, 200);
    assert.deepEqual(p.json, { retirees: 2 });
    assert.equal(J.erreurs().length, 0);
    // Une erreur du serveur (carte introuvable) arrive dans le journal, sans la requête de l'utilisateur.
    const e = await appel(url, '/api/decider/inconnue', { method: 'POST', headers: { 'x-mandat': jeton } });
    assert.equal(e.status, 400);
    const [x] = J.erreurs();
    assert.equal(x.source, 'serveur');
    assert.equal(x.details.route, '/api/decider/inconnue');
  } finally { srv.close(); }
});
