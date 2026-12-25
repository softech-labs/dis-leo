// Séance 8 : le journal des erreurs (local, masqué, jamais bloquant).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, homedir, userInfo } from 'node:os';
import { spawnSync } from 'node:child_process';

const DOSSIER = mkdtempSync(join(tmpdir(), 'disleo-journal-'));
process.env.DISLEO_DIR = DOSSIER;
process.env.MANDAT_RESEAU = 'bonne';
const J = await import('../src/journal.mjs');
const FICHIER = join(DOSSIER, 'erreurs.json');
// Les écritures sont groupées : on vide d'abord ce qui attend, puis on efface le fichier.
const vider = () => { J.ecrireJournalMaintenant(); try { rmSync(FICHIER, { recursive: true, force: true }); } catch {} };
// Écrire le fichier « à la main » (comme un autre programme) après avoir vidé ce qui attend.
const brut = contenu => { J.ecrireJournalMaintenant(); writeFileSync(FICHIER, contenu); };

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
  brut(JSON.stringify(l));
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
  brut('{ pas du json');
  assert.doesNotThrow(() => J.noterErreur('serveur', new Error('après fichier cassé')));
  assert.equal(J.erreurs()[0].message, 'après fichier cassé');
  // erreurs.json qui n'est pas une liste.
  brut('{"a":1}');
  assert.doesNotThrow(() => J.noterErreur('serveur', new Error('après objet')));
  assert.equal(J.erreurs().length, 1);
  // erreurs.json est un dossier : l'écriture échoue, sans exception.
  vider(); mkdirSync(FICHIER);
  assert.doesNotThrow(() => J.noterErreur('serveur', new Error('impossible')));
  assert.equal(J.ecrireJournalMaintenant(), false);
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
  try { assert.doesNotThrow(() => J.noterErreur('serveur', new Error('lecture seule'))); assert.equal(J.ecrireJournalMaintenant(), false); }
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
    // Une erreur prévue (carte introuvable) répond 400 mais n'encombre pas le journal.
    const e = await appel(url, '/api/decider/inconnue', { method: 'POST', headers: { 'x-mandat': jeton } });
    assert.equal(e.status, 400);
    assert.match(e.json.erreur, /invalide|introuvable/);
    assert.equal(J.erreurs().length, 0);
  } finally { srv.close(); }
});

test('Journal : seules les vraies pannes sont notées (estPanne)', () => {
  for (const m of ['Projet introuvable.', 'Nom invalide.', 'Cette discussion n’existe plus.']) assert.equal(J.estPanne(new Error(m)), false, m);
  assert.equal(J.estPanne(Object.assign(new Error('Ta boîte mail n’est pas encore branchée.'), { code: 'NON_BRANCHE' })), false);
  assert.equal(J.estPanne(new TypeError('x is not a function')), true);
  assert.equal(J.estPanne(new SyntaxError('JSON')), true);
  assert.equal(J.estPanne(Object.assign(new Error('open'), { code: 'ENOENT' })), true);
  assert.equal(J.estPanne('texte'), true);
  assert.equal(J.estPanne(undefined), true);
  assert.equal(J.estPanne(Object.assign(new TypeError('prévue'), { attendue: true })), false);
  assert.equal(J.estPanne(Object.assign(new Error('forcée'), { attendue: false })), true);
});

test('Journal : masquage des autres secrets (faux secrets)', () => {
  const cas = {
    url: ['https://leo:MotDePasseFaux9@exemple.test/chemin', /MotDePasseFaux9|leo:/, /exemple\.test\/chemin/],
    google: ['AIzaSyFAUX_fauxFAUX-faux1234567890', /AIzaSyFAUX/],
    github: ['ghp_FAUXfauxFAUXfaux1234 gho_FAUXfauxFAUX5678 github_pat_11FAUX_fauxfauxfauxfaux', /ghp_FAUX|gho_FAUX|github_pat_11FAUX/],
    hf: ['hf_FAUXfauxFAUXfaux1234', /hf_FAUX/],
    slack: ['xoxb-1111-2222-FAUXfaux xoxp-3333-FAUXfaux', /xox[bp]-\d/],
    jwt: ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYXV4In0.ZmF1eFNpZ25hdHVyZQ', /eyJhbGci|ZmF1eFNpZ25hdHVyZQ/],
    entetes: ['x-api-key: FauxCle111\napi-key: FauxCle222\nauthorization: FauxCle333', /FauxCle\d/],
    cle: ['key=FauxCle444 key="FauxCle555" {"key": "FauxCle666"} key=\'FauxCle777\'', /FauxCle\d/],
  };
  for (const [nom, [texte, interdit, garde]] of Object.entries(cas)) {
    const t = J.nettoyer(texte);
    assert.doesNotMatch(t, interdit, nom + ' : ' + t);
    if (garde) assert.match(t, garde, nom + ' garde l’hôte');
  }
});

test('Journal : dossier personnel Windows en forme courte et USERPROFILE', () => {
  const nom = userInfo().username;
  const court = `C:\\Users\\${nom.slice(0, 6).toUpperCase()}~1\\AppData\\Local\\Temp\\a.txt`;
  assert.equal(J.nettoyer(court), '~\\AppData\\Local\\Temp\\a.txt');
  const avant = process.env.USERPROFILE;
  process.env.USERPROFILE = 'D:\\Profils\\Quelquun';
  try { assert.equal(J.nettoyer('D:\\Profils\\Quelquun\\doc.txt'), '~\\doc.txt'); }
  finally { if (avant === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = avant; }
});

test('Journal : 1000 erreurs en rafale → nb = 1000 et très peu d’écritures', async () => {
  vider();
  const avant = J.nbEcritures(), debut = Date.now();
  // Une écriture par seconde au plus (PAUSE_MS) : sur une machine de CI qui rame, la rafale elle-même dure plusieurs secondes.
  const auPlus = n => n + Math.floor((Date.now() - debut) / 1000);
  for (let i = 0; i < 1000; i++) J.noterErreur('rafale', new Error('toujours la même'));
  assert.equal(J.erreurs()[0].nb, 1000, 'erreurs() renvoie la copie à jour');
  assert.ok(J.nbEcritures() - avant <= auPlus(2), `écritures : ${J.nbEcritures() - avant}`);
  await new Promise(r => setTimeout(r, 1200)); // l'écriture groupée passe
  assert.equal(JSON.parse(readFileSync(FICHIER, 'utf8'))[0].nb, 1000);
  assert.ok(J.nbEcritures() - avant <= auPlus(2));
});

test('Journal : erreurs() coupe à 200 et ignore un fichier de plus de 1 Mo', () => {
  vider();
  const q = '2026-01-01T00:00:00.000Z';
  brut(JSON.stringify(Array.from({ length: 300 }, (_, i) => ({ id: 'x' + i, quand: q, source: 's', message: 'n° ' + i, nb: 1, derniere: q }))));
  assert.equal(J.erreurs().length, 200);
  brut(JSON.stringify([{ id: 'g', quand: q, source: 's', message: 'x'.repeat(J.MAX_OCTETS + 10), nb: 1, derniere: q }]));
  assert.deepEqual(J.erreurs(), []);
  assert.ok(existsSync(FICHIER), 'rien n’est supprimé');
  J.noterErreur('s', new Error('après le gros fichier'));
  J.ecrireJournalMaintenant();
  const l = JSON.parse(readFileSync(FICHIER, 'utf8'));
  assert.deepEqual(l.map(e => e.message), ['après le gros fichier'], 'remplacé à la prochaine écriture');
});

test('Journal : réseau → estErreurReseau', () => {
  assert.equal(J.estErreurReseau(new TypeError('fetch failed')), true);
  assert.equal(J.estErreurReseau(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } })), true);
  assert.equal(J.estErreurReseau(Object.assign(new Error('x'), { code: 'ECONNREFUSED' })), true);
  assert.equal(J.estErreurReseau(Object.assign(new Error('x'), { code: 'ETIMEDOUT' })), true);
  assert.equal(J.estErreurReseau(Object.assign(new Error('annulé'), { name: 'AbortError' })), true);
  assert.equal(J.estErreurReseau(new Error('Clé refusée')), false);
});

test('Journal : l’IA hors réseau note « Pas de connexion à l’IA (réseau) »', () => {
  const src = readFileSync(new URL('../src/ia.mjs', import.meta.url), 'utf8');
  assert.match(src, /Pas de connexion à l’IA \(réseau\)/);
  assert.equal((src.match(/noterErreur\('ia', pourJournal\(e\)/g) || []).length, 2);
});

test('Journal : texteRaison donne un message lisible', () => {
  assert.equal(J.texteRaison(undefined), 'raison inconnue');
  assert.equal(J.texteRaison(null), 'raison inconnue');
  assert.equal(J.texteRaison('oups'), 'oups');
  assert.equal(J.texteRaison({ a: 1 }), '{"a":1}');
  assert.equal(J.texteRaison(new Error('boum')), 'boum');
  const c = {}; c.c = c; assert.equal(typeof J.texteRaison(c), 'string');
});

function lancer(code) {
  const d = mkdtempSync(join(tmpdir(), 'disleo-proc-'));
  const url = new URL('../src/journal.mjs', import.meta.url).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const J = await import(${JSON.stringify(url)}); J.brancherProcessus(); ${code}`], { env: { ...process.env, DISLEO_DIR: d }, encoding: 'utf8' });
  let l = []; try { l = JSON.parse(readFileSync(join(d, 'erreurs.json'), 'utf8')); } catch {}
  rmSync(d, { recursive: true, force: true });
  return { ...r, l };
}

test('Processus : promesse rejetée sans raison → Léo reste vivant, ligne courte sur stderr', () => {
  const r = lancer(`Promise.reject(undefined); Promise.reject('mot de passe : FauxMdp1 ' + process.env.DISLEO_DIR); setTimeout(() => { console.log('vivant'); }, 50);`);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /vivant/);
  assert.match(r.stderr, /^Léo : erreur notée dans le journal : raison inconnue$/m);
  assert.doesNotMatch(r.stderr, /FauxMdp1/);
  assert.ok(!r.stderr.includes(tmpdir() + '/disleo-proc-'), 'chemin masqué');
  assert.equal(r.l.length, 2);
  for (const e of r.l) assert.doesNotMatch(e.pile || '', /journal\.mjs/);
  assert.ok(r.l.some(e => e.message === 'raison inconnue'));
});

test('Processus : exception non rattrapée → écrite tout de suite, Léo s’arrête', () => {
  const r = lancer(`for (let i = 0; i < 5; i++) J.noterErreur('x', new Error('avant ' + i)); setTimeout(() => { throw new Error('boum final'); }, 10);`);
  assert.equal(r.status, 1);
  assert.ok(r.l.some(e => e.message === 'boum final' && e.source === 'processus'));
  assert.equal(r.l.filter(e => e.source === 'x').length, 5, 'les erreurs en attente sont écrites aussi');
});
