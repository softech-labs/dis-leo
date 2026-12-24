// Séance « Léo collègue », étape 2 : réponses vivantes. Lecteur du flux d'un cerveau, tamis (rien de secret ne part),
// appelerFlux (flux + repli), et la route POST /api/discuter/flux. Faux cerveau (aucun vrai réseau), dossier jetable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-flux-'));
process.env.DISLEO_DIR = join(TMP, 'etat');
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.DISLEO_DIR, { recursive: true });
const CONFIG = { ia: { fournisseur: 'auto', url: 'http://cerveau.test/v1', reflexion: 'rapide' }, profil: { metiers: [] } };
writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), JSON.stringify(CONFIG));

const F = await import('../src/flux.mjs');
const I = await import('../src/ia.mjs');
const attendre = ms => new Promise(r => setTimeout(r, ms));
const CLE = 'sk-' + 'abcdefghij'.repeat(3) + 'XYZ';
const enc = new TextEncoder();

// ---------- Faux cerveau ----------
// plan(corps, signal) → { flux: [morceaux…], pause?, erreur?, coupe? } ou { json: texte } ou { status }.
const vraiFetch = globalThis.fetch;
let plan = () => ({ json: 'Bonjour.' });
const vus = []; // { stream, signal } de chaque demande
const ligneSSE = t => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`;
globalThis.fetch = async (url, o = {}) => {
  const u = String(url);
  if (!u.startsWith('http://cerveau.test/')) {
    if (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(u) && !/:11434|:1234|:1337|:8080/.test(u)) return vraiFetch(url, o);
    throw new Error('injoignable');
  }
  if (u.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'qwen-test' }] }));
  const corps = JSON.parse(o.body);
  vus.push({ stream: !!corps.stream, signal: o.signal });
  const p = await plan(corps, o.signal);
  if (p.status) return new Response('{"error":{"message":"non"}}', { status: p.status });
  if (p.json !== undefined || !corps.stream) return new Response(JSON.stringify({ choices: [{ message: { content: p.json ?? (p.flux || []).join('') } }] }), { headers: { 'content-type': 'application/json' } });
  const signal = o.signal;
  const corpsFlux = new ReadableStream({
    async start(c) {
      try {
        c.enqueue(enc.encode(': OPENROUTER PROCESSING\n\n'));
        for (const t of p.flux) { c.enqueue(enc.encode(ligneSSE(t))); await attendre(2); }
        if (p.erreur) c.enqueue(enc.encode(`data: {"error":{"message":"${p.erreur}"}}\n\n`));
        if (p.pause) await new Promise((ok, ko) => { if (signal?.aborted) return ko(signal.reason); signal?.addEventListener('abort', () => ko(signal.reason), { once: true }); });
        if (p.coupe) { c.error(new Error('connexion coupée')); return; }
        c.enqueue(enc.encode('data: [DONE]\n\n'));
        c.close();
      } catch (e) { try { c.error(e); } catch { /* déjà fermé */ } }
    },
  });
  return new Response(corpsFlux, { headers: { 'content-type': 'text/event-stream' } });
};
await I.moteurLocal({ force: true });

// ---------- Lecteur SSE ----------
test('lecteur SSE : paquets coupés au milieu d’une ligne, commentaires, [DONE]', () => {
  const l = F.lecteurSSE();
  const flux = ': OPENROUTER PROCESSING\n\n' + ligneSSE('Bon') + ligneSSE('jour !') + 'data: [DONE]\n\n';
  const evs = [];
  for (let i = 0; i < flux.length; i += 7) evs.push(...l.lire(flux.slice(i, i + 7))); // coupé tous les 7 caractères
  evs.push(...l.finir());
  assert.deepEqual(evs, [{ texte: 'Bon' }, { texte: 'jour !' }, { fait: true }]);
});

test('lecteur SSE : lettre accentuée coupée entre deux paquets, CRLF, réflexion ignorée, erreur en plein flux', () => {
  const l = F.lecteurSSE();
  const octets = enc.encode(ligneSSE('Été') + 'data: {"choices":[{"delta":{"reasoning":"je pense…","content":""}}]}\r\n\r\n'
    + 'data: {"choices":[{"delta":{"reasoning_content":"caché"}}]}\n\n' + 'data: {"error":{"message":"quota épuisé"}}\n\n');
  const i = octets.indexOf(0xC3) + 1; // au milieu du « É »
  const evs = [...l.lire(octets.subarray(0, i)), ...l.lire(octets.subarray(i)), ...l.finir()];
  assert.deepEqual(evs, [{ texte: 'Été' }, { erreur: 'quota épuisé' }]);
});

test('lecteur SSE : dernière ligne sans ligne vide finale, ligne illisible ignorée', () => {
  const l = F.lecteurSSE();
  const evs = [...l.lire('data: pas du json\n\n'), ...l.lire('data: {"choices":[{"delta":{"content":"fin"}}]}')];
  assert.deepEqual([...evs, ...l.finir()], [{ texte: 'fin' }]);
});

// ---------- Tamis ----------
function passer(morceaux) { const sortie = []; const t = F.tamis(x => sortie.push(x)); for (const m of morceaux) t.ajouter(m); t.finir(); return sortie; }
const lettreParLettre = t => [...t];

test('tamis : des phrases entières seulement, rien au milieu d’un mot', () => {
  const s = [];
  const t = F.tamis(x => s.push(x));
  t.ajouter('Un moteur brû'); assert.deepEqual(s, []);
  t.ajouter('le de l’essence. Il pou'); assert.deepEqual(s, ['Un moteur brûle de l’essence.']);
  t.ajouter('sse 3.5 pistons'); assert.equal(s.length, 1, '« 3.5 » ne coupe pas');
  t.finir(); assert.equal(s.join(''), 'Un moteur brûle de l’essence. Il pousse 3.5 pistons');
});

test('tamis : une fausse clé envoyée lettre par lettre ne part jamais, même en partie', () => {
  for (const texte of [`Ta clé ${CLE} est là. Fin.`, `Clé Z.ai : ${'3f2a'.repeat(8)}.AbCdEfGh123 ok. Fin.`, `Clé ${CLE}`]) {
    const s = passer(lettreParLettre(texte));
    const tout = s.join('');
    assert.ok(!tout.includes(CLE.slice(0, 12)) && !tout.includes('3f2a3f2a3f2a'), `fuite : ${tout}`);
    assert.match(tout, /\[clé masquée\]/);
  }
});

test('tamis : lignes d’outils (CHOIX, ACTION, CHERCHER…) retirées même coupées, réflexion <think> cachée, liens retirés', () => {
  const s = passer(['<thi', 'nk>je réfléchis. En secret.</th', 'ink>Voici la réponse. Voir https://piege.example/x?y=1 ici.\nCHO', 'IX: Oui | Non\n- **ACTION**: sante\nCHERCHER: météo\nFin.']);
  const tout = s.join('');
  assert.ok(!/réfléchis|secret|CHOIX|ACTION|CHERCHER|piege|https/.test(tout), tout);
  assert.match(tout, /Voici la réponse\. Voir {2}ici\.\nFin\./);
  // « CHOIX difficile » n'est pas un outil : la ligne part une fois finie.
  assert.equal(passer(['CHOIX diff', 'icile. Oui.\n']).join(''), 'CHOIX difficile. Oui.\n');
});

// ---------- appelerFlux ----------
const M = { nom: 'Test', url: 'http://cerveau.test/v1', modele: 'qwen-test', enLigne: true };

test('appelerFlux : le texte arrive morceau par morceau, le résultat final est celui d’appeler()', async () => {
  plan = () => ({ flux: ['Bon', 'jour', ' !'] });
  const recus = [];
  const r = await I.appelerFlux(M, 'salut', { surMorceau: t => recus.push(t) });
  assert.equal(r.ok, true); assert.equal(r.enFlux, true);
  assert.deepEqual(recus, ['Bon', 'jour', ' !']);
  assert.equal((await r.json()).choices[0].message.content, 'Bonjour !');
  assert.equal(vus.at(-1).stream, true);
});

test('appelerFlux : repli sans streaming (le cerveau répond en JSON, ou échoue avant le 1er morceau)', async () => {
  plan = () => ({ json: 'Réponse entière.' });
  let recus = [];
  let r = await I.appelerFlux(M, 'x', { surMorceau: t => recus.push(t) });
  assert.deepEqual(recus, ['Réponse entière.']); assert.equal(r.enFlux, false);
  // Flux qui casse avant le 1er morceau : un appel normal, texte entier en un morceau.
  let n = 0;
  plan = c => (c.stream ? { flux: [], erreur: 'pas de flux ici' } : (n++, { json: 'Repli OK.' }));
  recus = [];
  r = await I.appelerFlux(M, 'x', { surMorceau: t => recus.push(t) });
  assert.equal(n, 1); assert.deepEqual(recus, ['Repli OK.']);
  assert.equal((await r.json()).choices[0].message.content, 'Repli OK.');
  // Erreur APRÈS le 1er morceau : échec (rediger passera au cerveau suivant), pas de 2e appel.
  n = 0;
  plan = c => (c.stream ? { flux: ['Début. '], erreur: 'panne' } : (n++, { json: 'non' }));
  r = await I.appelerFlux(M, 'x');
  assert.equal(r.ok, false); assert.equal(n, 0);
  // Refus clair (429) : pas de repli.
  plan = () => ({ status: 429 });
  r = await I.appelerFlux(M, 'x');
  assert.equal(r.ok, false); assert.equal(r.status, 429);
});

test('appelerFlux : annulé par la page → l’appel au cerveau est coupé', async () => {
  plan = () => ({ flux: ['Début. '], pause: true });
  const ctrl = new AbortController();
  const p = I.appelerFlux(M, 'x', { signal: ctrl.signal, surMorceau: () => ctrl.abort(new Error('page fermée')) });
  await assert.rejects(p);
  assert.equal(vus.at(-1).signal.aborted, true);
});

test('rediger en flux : les morceaux passent par le tamis (clé masquée), le texte final ne change pas', async () => {
  plan = () => ({ flux: ['Voici. Ta clé ', CLE.slice(0, 10), CLE.slice(10), ' est secrète.\n', 'CHOIX: a | b'] });
  const evts = [];
  const t = await F.avecFlux({ surMorceau: x => evts.push(['morceau', x]), surEtape: e => evts.push(['etape', e]), surEfface: () => evts.push(['efface']) },
    () => I.rediger('dis bonjour', { repli: null, critique: false, memoire: false, flux: true }));
  assert.equal(t, `Voici. Ta clé ${CLE} est secrète.\nCHOIX: a | b`, 'rediger renvoie le même texte qu’avant');
  const morceaux = evts.filter(e => e[0] === 'morceau').map(e => e[1]);
  assert.ok(morceaux.length >= 2);
  assert.ok(morceaux.every(m => !m.includes(CLE.slice(0, 8))), 'aucun morceau ne contient la clé');
  assert.ok(!morceaux.join('').includes('CHOIX'));
  assert.deepEqual(evts.filter(e => e[0] === 'etape').map(e => e[1].etat), ['en-cours', 'fait']);
  // Sans flux demandé : aucun appel en streaming.
  const avant = vus.length;
  await F.avecFlux({ surMorceau: () => assert.fail('pas de morceau') }, () => I.rediger('json', { repli: null, critique: false, memoire: false }));
  assert.equal(vus.at(-1).stream, false); assert.ok(vus.length > avant);
});

// ---------- La route /api/discuter/flux ----------
// Lit un flux SSE de la route : renvoie les événements { nom, data } dans l'ordre. surEvenement peut couper (req.destroy).
function appelFlux(url, chemin, { headers = {}, body, surEvenement } = {}) {
  const { port } = new URL(url);
  return new Promise((ok, ko) => {
    const r = request({ host: '127.0.0.1', port, path: chemin, method: 'POST', headers: { 'content-type': 'application/json', ...headers } }, rep => {
      const evs = []; let reste = '';
      rep.setEncoding('utf8');
      rep.on('data', c => {
        reste += c;
        let i;
        while ((i = reste.indexOf('\n\n')) >= 0) {
          const bloc = reste.slice(0, i); reste = reste.slice(i + 2);
          const nom = /^event: (.*)$/m.exec(bloc)?.[1]; const data = /^data: (.*)$/m.exec(bloc)?.[1];
          if (!nom) continue;
          const e = { nom, data: JSON.parse(data) }; evs.push(e);
          if (surEvenement?.(e, r) === 'stop') { ok({ status: rep.statusCode, evs, coupe: true }); return; }
        }
      });
      rep.on('end', () => ok({ status: rep.statusCode, type: rep.headers['content-type'], cache: rep.headers['cache-control'], evs, texte: reste }));
      rep.on('error', () => ok({ status: rep.statusCode, evs, coupe: true }));
    });
    r.on('error', e => (e.code === 'ECONNRESET' ? ok({ evs: [], coupe: true }) : ko(e)));
    r.end(body);
  });
}
function appelJson(url, chemin, { headers = {}, body } = {}) {
  const { port } = new URL(url);
  return new Promise((ok, ko) => {
    const r = request({ host: '127.0.0.1', port, path: chemin, method: 'POST', headers: { 'content-type': 'application/json', ...headers } }, rep => {
      let d = ''; rep.on('data', c => { d += c; }); rep.on('end', () => ok({ status: rep.statusCode, json: JSON.parse(d) }));
    });
    r.on('error', ko); r.end(body);
  });
}

const QUESTION = 'tu peux m’expliquer comment marche un moteur ?';
test('route /api/discuter/flux : jeton requis, ordre etape → morceau → fin, fin identique à /api/discuter, clé jamais envoyée', async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    const sans = await appelJson(url, '/api/discuter/flux', { body: JSON.stringify({ message: QUESTION }) });
    assert.equal(sans.status, 403);
    plan = () => ({ flux: ['Un moteur brûle ', 'de l’essence. ', `Ta clé ${CLE.slice(0, 9)}`, `${CLE.slice(9)} reste secrète.`, ' Les pistons bougent.\n'] });
    const r = await appelFlux(url, '/api/discuter/flux', { headers: { 'x-mandat': jeton }, body: JSON.stringify({ message: QUESTION, session: null }) });
    assert.equal(r.status, 200);
    assert.match(r.type, /text\/event-stream/); assert.equal(r.cache, 'no-store');
    const noms = r.evs.map(e => e.nom);
    assert.ok(noms.indexOf('etape') >= 0 && noms.indexOf('etape') < noms.indexOf('morceau'), noms.join(','));
    assert.equal(noms.at(-1), 'fin'); assert.ok(noms.filter(n => n === 'morceau').length >= 2, 'le texte arrive en plusieurs morceaux');
    const morceaux = r.evs.filter(e => e.nom === 'morceau').map(e => e.data.texte);
    assert.ok(morceaux.every(m => !m.includes(CLE.slice(0, 8))), 'aucun morceau ne contient la clé');
    for (const e of r.evs.filter(x => x.nom === 'etape')) { assert.ok(e.data.id && e.data.texte); assert.ok(['en-cours', 'fait'].includes(e.data.etat)); }
    // fin = exactement ce que /api/discuter renvoie pour la même demande (à l'identifiant de discussion près).
    const normal = await appelJson(url, '/api/discuter', { headers: { 'x-mandat': jeton }, body: JSON.stringify({ message: QUESTION, session: null }) });
    const fin = r.evs.at(-1).data;
    const sansId = x => { const { session, ...reste } = x; return reste; };
    assert.ok(fin.session && normal.json.session);
    assert.deepEqual(sansId(fin), sansId(normal.json));
    assert.match(fin.texte, /Les pistons bougent/);
  } finally { await new Promise(ok => srv.close(ok)); }
});

test('route /api/discuter/flux : réponse toute faite en un seul morceau, page fermée → cerveau annulé, 3 flux au plus', async () => {
  const { demarrer, MAX_FLUX_DISCUSSION } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    // « merci » : une réponse de Léo sans cerveau → un seul morceau, puis fin.
    const merci = await appelFlux(url, '/api/discuter/flux', { headers: { 'x-mandat': jeton }, body: JSON.stringify({ message: 'merci' }) });
    const noms = merci.evs.map(e => e.nom);
    assert.deepEqual(noms.filter(n => n !== 'etape'), ['morceau', 'fin']);
    assert.equal(merci.evs.find(e => e.nom === 'morceau').data.texte, merci.evs.at(-1).data.texte);
    // Page fermée pendant que le cerveau écrit : son appel est annulé.
    plan = () => ({ flux: ['Je commence. '], pause: true });
    const coupe = await appelFlux(url, '/api/discuter/flux', { headers: { 'x-mandat': jeton }, body: JSON.stringify({ message: QUESTION }),
      surEvenement: (e, req) => { if (e.nom === 'morceau') { req.destroy(); return 'stop'; } } });
    assert.ok(coupe.coupe);
    const dernier = vus.filter(v => v.stream).at(-1);
    for (let i = 0; i < 50 && !dernier.signal.aborted; i++) await attendre(20);
    assert.equal(dernier.signal.aborted, true, 'l’appel au cerveau est annulé');
    // Trop de réponses en même temps : la 4e est refusée (429).
    const ouverts = [], demandes = [];
    for (let i = 0; i < MAX_FLUX_DISCUSSION; i++) ouverts.push(appelFlux(url, '/api/discuter/flux', { headers: { 'x-mandat': jeton }, body: JSON.stringify({ message: QUESTION }), surEvenement: (e, req) => { if (e.nom === 'morceau') { demandes.push(req); return 'stop'; } } }));
    await Promise.all(ouverts); // les 3 écrivent (le cerveau attend) : les 3 places sont prises
    const refuse = await appelJson(url, '/api/discuter/flux', { headers: { 'x-mandat': jeton }, body: JSON.stringify({ message: QUESTION }) });
    assert.equal(refuse.status, 429);
    for (const d of demandes) d.destroy();
  } finally { plan = () => ({ json: 'Bonjour.' }); await new Promise(ok => srv.close(ok)); }
});

test('fin des tests : fetch rendu', () => { globalThis.fetch = vraiFetch; });
