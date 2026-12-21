// Séance 20 : tests du service Cloudflare de la vitrine (vitrine/worker.mjs) avec une fausse base D1.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { DELAI_FERME_MS, SQL_ENREGISTRER, route } from '../vitrine/worker.mjs';
import { MAX_OCTETS, SERVICES_PUBLICS, MAX_POSTES_PAR_SERVICE, POSTES_PUBLICS, valider } from '../vitrine/schema.mjs';

const JETON = 'j'.repeat(20) + 'ABCDEFGHIJKLMNOP0123456789'; // 46 caractères, pour les tests seulement
const BASE = 'https://bureau-softech.exemple.workers.dev';

// Une fausse base D1 : une seule ligne, et elle comprend nos deux requêtes.
function fausseBase(ligne = null) {
  const db = {
    ligne,
    prepare(sql) {
      return {
        bind(...args) { this.args = args; return this; },
        async first() {
          assert.match(sql, /^SELECT resume, recu FROM vitrine WHERE id = 1$/);
          return db.ligne ? { ...db.ligne } : null;
        },
        async run() {
          assert.equal(sql, SQL_ENREGISTRER);
          const [resume, recu, seuil] = this.args;
          if (db.ligne && db.ligne.recu > seuil) return { success: true, meta: { changes: 0 } };
          db.ligne = { resume, recu };
          return { success: true, meta: { changes: 1 } };
        },
      };
    },
  };
  return db;
}

const ctx = { waitUntil() {} };
// Sans 2e argument : le bon jeton. Avec un 2e argument (même undefined) : ce jeton-là.
const env = (db = fausseBase(), ...jeton) => ({ DB: db, JETON_VITRINE: jeton.length ? jeton[0] : JETON });
const appel = (chemin, init, e) => worker.fetch(new Request(BASE + chemin, init), e, ctx);

const RESUME = { v: 1, leo: 'travail', services: [
  { id: 'dev', postes: [{ poste: 'Développeur moteur (Node.js)', etat: 'travail' }, { poste: 'Testeuse qualité', etat: 'reunion' }] },
  { id: 'commercial', postes: [{ poste: 'Chargé de prospects', etat: 'repos' }] },
] };

const poster = (corps, e, entetes = {}, chemin = '/bureau/etat') => appel(chemin, {
  method: 'POST',
  headers: { authorization: `Bearer ${JETON}`, 'content-type': 'application/json', ...entetes },
  body: typeof corps === 'string' ? corps : JSON.stringify(corps),
}, e);

function verifierSecurite(r) {
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
}

afterEach(() => { delete globalThis.caches; });

// ---------- Routes ----------

test('route : préfixe /bureau ou racine, slash final ignoré', () => {
  assert.equal(route('/bureau'), '/');
  assert.equal(route('/bureau/'), '/');
  assert.equal(route('/'), '/');
  assert.equal(route('/bureau/etat.json'), '/etat.json');
  assert.equal(route('/etat.json'), '/etat.json');
  assert.equal(route('/bureau/etat'), '/etat');
  assert.equal(route('/bureaux'), '/bureaux');
});

test('page : 200, CSP stricte avec le même nonce sur script et style', async () => {
  for (const chemin of ['/bureau', '/bureau/', '/']) {
    const r = await appel(chemin, {}, env());
    assert.equal(r.status, 200);
    verifierSecurite(r);
    assert.match(r.headers.get('content-type'), /^text\/html/);
    const politique = r.headers.get('content-security-policy');
    const nonce = /script-src 'nonce-([A-Za-z0-9_-]+)'/.exec(politique)[1];
    assert.ok(nonce.length >= 16);
    for (const morceau of ["default-src 'none'", `style-src 'nonce-${nonce}'`, "connect-src 'self'", "img-src 'self' data:",
      "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"]) assert.ok(politique.includes(morceau), morceau);
    const html = await r.text();
    assert.ok(html.includes(`<script nonce="${nonce}">`));
    assert.ok(html.includes(`<style nonce="${nonce}">`));
    assert.equal((html.match(/<script/g) || []).length, 1, 'un seul script');
    assert.equal((html.match(/<style/g) || []).length, 1, 'un seul style');
  }
});

test('page : nonce différent à chaque réponse', async () => {
  const a = (await appel('/bureau', {}, env())).headers.get('content-security-policy');
  const b = (await appel('/bureau', {}, env())).headers.get('content-security-policy');
  assert.notEqual(a, b);
});

test('page : textes, pièces, aucune ressource externe, pas de innerHTML, pas de couleur interdite', async () => {
  const html = await (await appel('/bureau', {}, env())).text();
  assert.ok(html.includes('<h1>Bureau Softech</h1>'));
  assert.ok(html.includes('<p class="intro">Les agents IA au travail, en direct. Cette page montre, elle ne commande rien.</p>'), 'sans prénom configuré');
  assert.ok(html.includes('Léo, chef de cabinet'));
  for (const nom of ['Direction de projet', 'Service commercial', 'Développement', 'Recherche et veille', 'Communication et studio',
    'Administration et finances', 'Qualité et sécurité', 'Juridique', 'Conseillers IA']) assert.ok(html.includes(nom), nom);
  assert.doesNotMatch(html, /https?:\/\//i, 'aucune adresse externe');
  assert.doesNotMatch(html, /\/\/[a-z0-9-]+\.[a-z]/i, 'aucune adresse sans protocole');
  assert.doesNotMatch(html, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
  assert.doesNotMatch(html, /purple|violet|yellow|magenta|fuchsia|gold/i);
  assert.doesNotMatch(html, /#(7c3aed|8b5cf6|a855f7|ffeb3b|ffff00|ff0\b|ff00ff|f0f)/i);
  assert.doesNotMatch(html, /@import|url\(/i);
  assert.doesNotMatch(html, /\sstyle="/, 'pas d’attribut style (bloqué par la CSP)');
  assert.ok(html.includes('role="status"') && html.includes('aria-live="polite"'));
  assert.ok(html.includes('prefers-reduced-motion'));
  assert.ok(html.includes('visibilitychange') && html.includes('document.hidden'));
  assert.ok(html.includes("'/etat.json'"));
  assert.ok(html.includes('En réunion'));
});

// Fait tourner le script de la page dans un faux navigateur (vm) : faux DOM, faux fetch, faux minuteur.
async function navigateur(reponses) {
  const { runInNewContext } = await import('node:vm');
  const { page, TEXTE_INJOIGNABLE } = await import('../vitrine/page.mjs');
  const html = page('n0nce');
  const code = /<script nonce="n0nce">([\s\S]*)<\/script>/.exec(html)[1];
  const elements = {};
  const fauxEl = () => ({ textContent: '', className: '', enfants: [], setAttribute() {}, appendChild(e) { this.enfants.push(e); }, replaceChildren(...e) { this.enfants = e; } });
  const document = {
    hidden: false,
    getElementById: id => (elements[id] ||= fauxEl()),
    createElement: () => fauxEl(),
    addEventListener() {},
  };
  elements.bandeau = { ...fauxEl(), textContent: 'Chargement…', className: 'bandeau ferme' };
  const minuteurs = [], adresses = [];
  const fetch = async adresse => {
    adresses.push(adresse);
    const r = reponses.shift();
    if (r instanceof Error) throw r;
    return { ok: true, json: async () => r };
  };
  runInNewContext(code, { document, fetch, location: { pathname: '/bureau/' }, Intl, Date, isFinite, Error,
    setTimeout: (f, ms) => { minuteurs.push({ f, ms }); return minuteurs.length; }, clearTimeout() {} });
  const attendre = () => new Promise(r => setImmediate(r));
  await attendre();
  return { bandeau: elements.bandeau, minuteurs, adresses, TEXTE_INJOIGNABLE, attendre,
    async suivant() { minuteurs.at(-1).f(); await attendre(); } };
}

test('page : 3 lectures ratées de suite → « Vitrine injoignable pour le moment », retour normal au premier succès', async () => {
  const ouvert = { v: 1, ouvert: true, derniereActivite: null, leo: 'travail', services: [] };
  const panne = new Error('réseau');
  const nav = await navigateur([panne, panne, panne, ouvert, panne, { v: 99 }, panne, ouvert]);
  const { bandeau } = nav;
  assert.equal(nav.adresses[0], '/bureau/etat.json');
  assert.equal(bandeau.textContent, 'Chargement…', '1 échec : rien ne change');
  assert.equal(nav.minuteurs.at(-1).ms, 20000, 'relecture au rythme du cache (DUREE_CACHE_S)');
  await nav.suivant();
  assert.equal(bandeau.textContent, 'Chargement…', '2 échecs : rien ne change');
  await nav.suivant();
  assert.equal(bandeau.textContent, nav.TEXTE_INJOIGNABLE, '3 échecs de suite');
  assert.equal(bandeau.textContent, 'Vitrine injoignable pour le moment');
  await nav.suivant();
  assert.equal(bandeau.textContent, 'Bureau ouvert', 'premier succès : bandeau normal');
  assert.equal(bandeau.className, 'bandeau ouvert');
  await nav.suivant(); await nav.suivant();
  assert.equal(bandeau.textContent, 'Bureau ouvert', '2 échecs (dont une réponse mal formée) : rien ne change');
  await nav.suivant();
  assert.equal(bandeau.textContent, 'Vitrine injoignable pour le moment', 'une réponse mal formée compte comme un échec');
  assert.equal(bandeau.className, 'bandeau ferme');
  await nav.suivant();
  assert.equal(bandeau.textContent, 'Bureau ouvert');
});

test('page : les limites du script viennent de schema.mjs (pas de valeur en dur)', async () => {
  const { page } = await import('../vitrine/page.mjs');
  const { VERSION, MAX_POSTES_PAR_SERVICE: MAX, DUREE_CACHE_S } = await import('../vitrine/schema.mjs');
  const html = page('n');
  assert.ok(html.includes(`var VERSION = ${VERSION};`));
  assert.ok(html.includes(`var MAX_POSTES = ${MAX};`));
  assert.ok(html.includes(`var DELAI = ${DUREE_CACHE_S * 1000};`));
  const source = readFileSync(new URL('../vitrine/page.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /d\.v !== 1|slice\(0, 30\)|DELAI = 20000/, 'aucune valeur en dur dans le code du script');
});

test('prénom : vient de la configuration, nettoyé et échappé', async () => {
  const intro = async prenom => /<p class="intro">([^<]*)<\/p>/.exec(await (await appel('/bureau', {}, { ...env(), PRENOM_VITRINE: prenom })).text())[1];
  assert.equal(await intro('Paul'), 'Les agents IA de Paul au travail, en direct. Cette page montre, elle ne commande rien.');
  assert.equal(await intro('  Awa  '), 'Les agents IA d’Awa au travail, en direct. Cette page montre, elle ne commande rien.');
  assert.equal(await intro('Jean-Luc'), 'Les agents IA de Jean-Luc au travail, en direct. Cette page montre, elle ne commande rien.');
  for (const mauvais of ['<script>', 'Paul<b>', 'x'.repeat(60), '0wned', '', 42, undefined]) {
    assert.equal(await intro(mauvais), 'Les agents IA au travail, en direct. Cette page montre, elle ne commande rien.', String(mauvais));
  }
});

test('404 et 405 avec Allow', async () => {
  assert.equal((await appel('/ailleurs', {}, env())).status, 404);
  assert.equal((await appel('/bureau/admin', {}, env())).status, 404);
  const a = await appel('/bureau/etat', {}, env());
  assert.equal(a.status, 405);
  assert.equal(a.headers.get('allow'), 'POST');
  verifierSecurite(a);
  const b = await appel('/bureau/etat.json', { method: 'POST', body: '{}' }, env());
  assert.equal(b.status, 405);
  assert.equal(b.headers.get('allow'), 'GET, HEAD');
  const c = await appel('/bureau', { method: 'DELETE' }, env());
  assert.equal(c.status, 405);
  const d = await appel('/bureau/etat', { method: 'OPTIONS' }, env());
  assert.equal(d.status, 405);
  assert.equal(d.headers.get('access-control-allow-origin'), null);
});

// ---------- Lecture ----------

test('etat.json vide quand la base n’a aucune ligne', async () => {
  const r = await appel('/bureau/etat.json', {}, env());
  assert.equal(r.status, 200);
  verifierSecurite(r);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=20');
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual(await r.json(), { v: 1, ouvert: false, derniereActivite: null, leo: 'repos', services: [] });
});

test('etat.json ouvert : le résumé tel quel, heure arrondie à la minute', async () => {
  const recu = Date.now() - 30_000;
  const db = fausseBase({ resume: JSON.stringify(RESUME), recu });
  const d = await (await appel('/etat.json', {}, env(db))).json();
  assert.equal(d.ouvert, true);
  assert.equal(d.leo, 'travail');
  assert.deepEqual(d.services, RESUME.services);
  assert.equal(d.derniereActivite, new Date(Math.floor(recu / 60000) * 60000).toISOString());
  assert.match(d.derniereActivite, /:00\.000Z$/);
});

test('etat.json fermé après 5 min : postes visibles mais tous au repos', async () => {
  const recu = Date.now() - DELAI_FERME_MS - 1000;
  const db = fausseBase({ resume: JSON.stringify(RESUME), recu });
  const d = await (await appel('/bureau/etat.json?x=1', {}, env(db))).json();
  assert.equal(d.ouvert, false);
  assert.equal(d.leo, 'repos');
  assert.equal(d.services.length, 2);
  assert.equal(d.services[0].postes.length, 2);
  assert.ok(d.services.every(s => s.postes.every(p => p.etat === 'repos')));
  assert.equal(d.services[0].postes[0].poste, 'Développeur moteur (Node.js)');
  assert.match(d.derniereActivite, /:00\.000Z$/);
});

test('donnée corrompue en base → réponse vide', async () => {
  const vide = { v: 1, ouvert: false, derniereActivite: null, leo: 'repos', services: [] };
  const lignes = [
    { resume: '{pas du json', recu: Date.now() },
    { resume: JSON.stringify({ ...RESUME, secret: 'x' }), recu: Date.now() },
    { resume: JSON.stringify({ v: 1, leo: 'repos', services: [{ id: 'dev', postes: [{ poste: 'Facture client Dupont', etat: 'travail' }] }] }), recu: Date.now() },
    { resume: JSON.stringify(RESUME), recu: 'hier' },
    { resume: null, recu: Date.now() },
    // Heure de réception absurde : non entière, négative, trop grande pour une date, vide.
    { resume: JSON.stringify(RESUME), recu: Date.now() + 0.5 },
    { resume: JSON.stringify(RESUME), recu: -1 },
    { resume: JSON.stringify(RESUME), recu: 8.64e15 + 1 },
    { resume: JSON.stringify(RESUME), recu: 1e300 },
    { resume: JSON.stringify(RESUME), recu: Infinity },
    { resume: JSON.stringify(RESUME), recu: null },
    { resume: JSON.stringify(RESUME), recu: '' },
    { resume: JSON.stringify(RESUME), recu: true },
  ];
  for (const ligne of lignes) {
    const r = await appel('/bureau/etat.json', {}, env(fausseBase(ligne)));
    assert.equal(r.status, 200, `pas de 503 pour recu = ${ligne.recu}`);
    assert.deepEqual(await r.json(), vide);
  }
});

test('base en panne → 503 sans détail', async () => {
  const db = { prepare() { return { async first() { throw new Error('D1 cassée : chemin secret'); } }; } };
  const r = await appel('/bureau/etat.json', {}, env(db));
  assert.equal(r.status, 503);
  assert.doesNotMatch(await r.text(), /chemin secret/);
});

// ---------- Dépôt ----------

test('POST OK → 204, puis visible en GET (racine et /bureau)', async () => {
  const db = fausseBase();
  const r = await poster(RESUME, env(db));
  assert.equal(r.status, 204);
  verifierSecurite(r);
  assert.equal(r.headers.get('access-control-allow-origin'), null, 'pas de CORS sur le dépôt');
  assert.ok(Math.abs(db.ligne.recu - Date.now()) < 5000, 'heure notée par le serveur');
  for (const chemin of ['/bureau/etat.json', '/etat.json']) {
    const d = await (await appel(chemin, {}, env(db))).json();
    assert.equal(d.ouvert, true);
    assert.deepEqual(d.services, RESUME.services);
  }
});

test('POST à la racine (/etat) marche aussi', async () => {
  const r = await poster(RESUME, env(), {}, '/etat');
  assert.equal(r.status, 204);
});

test('POST sans jeton, mauvais jeton, mauvaise longueur, mauvais schéma → 401', async () => {
  const cas = [
    undefined,
    `Bearer ${JETON.slice(0, -1)}x`,
    `Bearer ${JETON}x`,
    `Bearer ${JETON.slice(0, 10)}`,
    JETON,
    `bearer ${JETON}`,
    `Basic ${JETON}`,
    `Bearer  ${JETON}`,
  ];
  for (const auth of cas) {
    const db = fausseBase();
    const entetes = { 'content-type': 'application/json' };
    if (auth !== undefined) entetes.authorization = auth;
    const r = await appel('/bureau/etat', { method: 'POST', headers: entetes, body: JSON.stringify(RESUME) }, env(db));
    assert.equal(r.status, 401, String(auth));
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    assert.equal(db.ligne, null, 'rien écrit');
  }
});

test('POST quand le secret est absent ou trop court → 503', async () => {
  for (const jeton of [undefined, '', 'court', 'x'.repeat(31)]) {
    const r = await poster(RESUME, env(fausseBase(), jeton));
    assert.equal(r.status, 503);
  }
  assert.equal((await poster(RESUME, env(fausseBase(), 'x'.repeat(32)), { authorization: `Bearer ${'x'.repeat(32)}` })).status, 204);
});

test('POST : secret collé avec des espaces ou un retour à la ligne → nettoyé avant contrôle', async () => {
  // Le bon jeton entouré d'espaces : le PC (jeton sans espaces) est accepté.
  assert.equal((await poster(RESUME, env(fausseBase(), `  ${JETON}\n`))).status, 204);
  assert.equal((await poster(RESUME, env(fausseBase(), `\t${JETON}\r\n`))).status, 204);
  // Les espaces ne comptent pas dans la longueur : 31 caractères + espaces → toujours trop court.
  for (const jeton of ['   ', ' ' + 'x'.repeat(31) + '  \n']) {
    assert.equal((await poster(RESUME, env(fausseBase(), jeton), { authorization: `Bearer ${jeton.trim()}` })).status, 503, JSON.stringify(jeton));
  }
});

test('POST : le plus gros résumé possible (9 services × 30 postes aux noms les plus longs) passe', async () => {
  const octets = t => new TextEncoder().encode(t).byteLength;
  const plusLong = [...POSTES_PUBLICS].sort((a, b) => octets(b) - octets(a))[0];
  const max = { v: 1, leo: 'reunion', services: SERVICES_PUBLICS.map(id => ({ id,
    postes: Array.from({ length: MAX_POSTES_PAR_SERVICE }, () => ({ poste: plusLong, etat: 'reunion' })) })) };
  assert.ok(valider(max).ok);
  const taille = octets(JSON.stringify(max));
  assert.ok(taille > 8 * 1024, `le pire cas dépasse l’ancienne limite de 8 Ko (${taille} octets)`);
  assert.ok(taille <= MAX_OCTETS, `${taille} octets ≤ ${MAX_OCTETS}`);
  assert.equal(MAX_OCTETS, 20 * 1024);
  assert.equal((await poster(max, env(fausseBase()))).status, 204);
});

test('POST mauvais content-type → 415', async () => {
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', '']) {
    const r = await poster(RESUME, env(), { 'content-type': type });
    assert.equal(r.status, 415, type);
  }
  assert.equal((await poster(RESUME, env(), { 'content-type': 'application/json; charset=utf-8' })).status, 204);
});

test('POST trop gros → 413 (annoncé ou non par Content-Length)', async () => {
  const gros = JSON.stringify({ ...RESUME, bourrage: 'a'.repeat(MAX_OCTETS) });
  assert.equal((await poster(gros, env())).status, 413);
  // Flux sans Content-Length : on coupe en lisant.
  const morceau = new TextEncoder().encode('a'.repeat(1024));
  const nb = Math.ceil(MAX_OCTETS / 1024) * 2; // deux fois la limite
  let n = 0;
  const flux = new ReadableStream({ pull(c) { if (n++ < nb) c.enqueue(morceau); else c.close(); } });
  const db = fausseBase();
  const r = await appel('/bureau/etat', {
    method: 'POST', body: flux, duplex: 'half',
    headers: { authorization: `Bearer ${JETON}`, 'content-type': 'application/json' },
  }, env(db));
  assert.equal(r.status, 413);
  assert.ok(n < nb, 'lecture arrêtée avant la fin');
  assert.equal(db.ligne, null);
});

test('POST champ en trop, texte libre, version fausse, JSON cassé → 400 sans écho', async () => {
  const cas = [
    { ...RESUME, note: 'Facture client Dupont' },
    { v: 1, leo: 'travail', services: [{ id: 'dev', postes: [{ poste: 'Facture client Dupont', etat: 'travail' }] }] },
    { v: 1, leo: 'travail', services: [{ id: 'Dupont', postes: [] }] },
    { v: 1, leo: 'Facture client Dupont', services: [] },
    { v: 2, leo: 'travail', services: [] },
    '{"v":1,"leo":"Facture client Dupont"',
    '"Facture client Dupont"',
    'null',
    '',
  ];
  for (const corps of cas) {
    const db = fausseBase();
    const r = await poster(corps, env(db));
    assert.equal(r.status, 400, JSON.stringify(corps));
    const texte = await r.text();
    assert.doesNotMatch(texte, /Dupont|Facture/);
    for (const [, v] of r.headers) assert.doesNotMatch(v, /Dupont|Facture/);
    assert.equal(db.ligne, null);
  }
  const r = await poster({ v: 2, leo: 'travail', services: [] }, env());
  assert.equal((await r.json()).raison, 'version');
});

test('POST UTF-8 invalide → 400', async () => {
  const r = await appel('/bureau/etat', {
    method: 'POST', body: new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]),
    headers: { authorization: `Bearer ${JETON}`, 'content-type': 'application/json' },
  }, env());
  assert.equal(r.status, 400);
});

test('POST trop rapproché (moins de 10 s) → 429, rien ne change', async () => {
  const db = fausseBase();
  assert.equal((await poster(RESUME, env(db))).status, 204);
  const avant = { ...db.ligne };
  const r = await poster({ v: 1, leo: 'repos', services: [] }, env(db));
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '10');
  assert.deepEqual(db.ligne, avant);
  // 11 s plus tard, c'est permis.
  db.ligne.recu -= 11_000;
  assert.equal((await poster({ v: 1, leo: 'repos', services: [] }, env(db))).status, 204);
});

// ---------- Cache ----------

test('cache Cloudflare : etat.json servi depuis le cache, effacé après un dépôt', async () => {
  const garde = new Map();
  const cle = r => new URL(typeof r === 'string' ? r : r.url).toString();
  globalThis.caches = { default: {
    async match(r) { const x = garde.get(cle(r)); return x ? x.clone() : undefined; },
    async put(r, rep) { garde.set(cle(r), rep.clone()); },
    async delete(r) { return garde.delete(cle(r)); },
  } };
  const attentes = [];
  const ctxCache = { waitUntil(p) { attentes.push(p); } };
  const db = fausseBase({ resume: JSON.stringify(RESUME), recu: Date.now() - 60_000 });
  let lectures = 0;
  const prepare = db.prepare.bind(db);
  db.prepare = sql => { if (sql.startsWith('SELECT')) lectures++; return prepare(sql); };
  const e = env(db);
  const lire = async chemin => worker.fetch(new Request(BASE + chemin), e, ctxCache);

  await (await lire('/bureau/etat.json?a=1')).json();
  await Promise.all(attentes);
  assert.equal(lectures, 1);
  assert.ok(garde.has(BASE + '/bureau/etat.json'), 'clé sans « ?… »');
  const d = await (await lire('/bureau/etat.json?b=2')).json();
  assert.equal(lectures, 1, 'pas de relecture de la base');
  assert.equal(d.leo, 'travail');

  db.ligne.recu -= 20_000; // assez vieux pour accepter un nouveau dépôt
  const r = await worker.fetch(new Request(BASE + '/bureau/etat', {
    method: 'POST', body: JSON.stringify({ v: 1, leo: 'reunion', services: [] }),
    headers: { authorization: `Bearer ${JETON}`, 'content-type': 'application/json' },
  }), e, ctxCache);
  assert.equal(r.status, 204);
  await Promise.all(attentes);
  assert.equal(garde.has(BASE + '/bureau/etat.json'), false, 'cache effacé');
  const d2 = await (await lire('/bureau/etat.json')).json();
  assert.equal(lectures, 2);
  assert.equal(d2.leo, 'reunion');
});

// ---------- Fichiers de configuration ----------

test('wrangler.toml.exemple : aucun identifiant réel ni jeton', () => {
  const toml = readFileSync(new URL('../vitrine/wrangler.toml.exemple', import.meta.url), 'utf8');
  assert.doesNotMatch(toml, /[0-9a-f]{32}/i, 'pas d’identifiant hexadécimal');
  assert.doesNotMatch(toml, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, 'pas d’UUID');
  assert.doesNotMatch(toml, /JETON_VITRINE\s*=|token|secret\s*=/i, 'pas de jeton en clair');
  assert.doesNotMatch(toml, /[A-Za-z0-9_-]{32,}/, 'pas de longue chaîne qui ressemblerait à un secret');
  assert.match(toml, /database_id = "A_REMPLACER"/);
  assert.match(toml, /^name = "bureau-softech"$/m);
  assert.match(toml, /^main = "worker\.mjs"$/m);
  assert.match(toml, /binding = "DB"/);
  assert.match(toml, /^#\s+\{ pattern = "ton-domaine\.example\/bureau\*"/m, 'route seulement en commentaire');
  assert.doesNotMatch(toml, /^routes\s*=/m);
  // « routes » doit rester AVANT la première section [..] (sinon TOML la range dans cette section).
  assert.ok(toml.indexOf('# routes = [') < toml.indexOf('\n['), 'routes avant les sections');
  assert.match(toml, /^PRENOM_VITRINE = ""$/m, 'prénom vide dans le modèle');
});

test('.gitignore protège le vrai wrangler.toml', () => {
  const gi = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.match(gi, /^vitrine\/wrangler\.toml$/m);
  assert.match(gi, /^vitrine\/\.wrangler\/$/m);
  assert.match(gi, /^vitrine\/\.dev\.vars$/m, 'les secrets locaux de wrangler ne partent jamais');
  assert.match(gi, /^\.dev\.vars\*$/m);
});

test('schema.sql : une table d’une seule ligne', () => {
  const sql = readFileSync(new URL('../vitrine/schema.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS vitrine \(id INTEGER PRIMARY KEY CHECK \(id = 1\), resume TEXT NOT NULL, recu INTEGER NOT NULL\);/);
});
