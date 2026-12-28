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

// ---------- Corrections (testeur, sécurité, relecteur) ----------
test('tamis : un mot de passe dont le libellé est déjà parti est masqué quand même (ligne longue, « : » en fin de ligne)', () => {
  // Ligne de plus de 1500 caractères qui finit par le libellé, puis la valeur dans le morceau suivant.
  let tout = passer(['mot '.repeat(400) + 'mon mot de passe: ', 'Hunter2Zq!x ensuite du texte. ']).join('');
  assert.ok(!tout.includes('Hunter2Zq!x'), tout.slice(-80));
  assert.match(tout, /mon mot de passe: \[masqué\] ensuite du texte\./);
  // Libellé seul sur sa ligne, valeur sur la ligne suivante.
  tout = passer(['mot de passe :\n', ' Hunter2!x', ' et la suite. ']).join('');
  assert.ok(!tout.includes('Hunter2!x'), tout);
  // Même chose lettre par lettre.
  tout = passer(lettreParLettre('Voici. mot de passe :\n Hunter2!x et la suite. Fin.')).join('');
  assert.ok(!tout.includes('Hunter2!x'), tout);
  // On ne coupe jamais juste après « : » ni juste après un mot-clé.
  const s = [];
  const t = F.tamis(x => s.push(x));
  t.ajouter('mot '.repeat(400) + 'voici mon iban ');
  assert.ok(!s.join('').endsWith('iban '), 'la ligne ne part pas juste après le mot-clé');
});

test('tamis : « </think> » seul (qwen3, deepseek-r1) → tout ce qui précède est jeté, même déjà envoyé (efface)', () => {
  const s = []; let efface = 0;
  const t = F.tamis(x => s.push(x), { effacer: () => { efface++; s.length = 0; } });
  for (const m of ['Je réfléchis longuement. Encore un peu. ', '</th', 'ink>Voici la réponse. ', 'Fin.']) t.ajouter(m);
  t.finir();
  assert.equal(efface, 1);
  assert.equal(s.join('').trim(), 'Voici la réponse. Fin.');
  // Texte final : sansPensee enlève la réflexion, avec ou sans <think>, et un <think> jamais fermé.
  assert.equal(F.sansPensee('caché</think>Réponse.'), 'Réponse.');
  assert.equal(F.sansPensee('<think>a</think>B<think>c</think>D'), 'BD');
  assert.equal(F.sansPensee('Réponse.<think>pas fini'), 'Réponse.');
});

test('tamis : un lien markdown devient son texte seul ; jamais de morceau vide ou d’espaces seules', () => {
  assert.equal(passer(['Voir [la page](https://exemple.org/a?b=1) ici. Fin.']).join(''), 'Voir la page ici. Fin.');
  assert.equal(passer(['Lien [ici](www.exemple.org). Fin.']).join(''), 'Lien ici. Fin.');
  const s = passer(['Un. ', '\n', '\n', 'Deux. ', ' ', '  ']);
  assert.ok(s.every(m => m.trim()), JSON.stringify(s));
  assert.equal(s.join(''), 'Un. \n\nDeux.');
});

test('une seule liste de mots d’outils (flux.mjs) ; consigne : format du bloc graphique, sans chiffre inventé', async () => {
  const { readFileSync } = await import('node:fs');
  assert.deepEqual([...F.MOTS_OUTILS], ['CHOIX', 'MONTRER', 'CHERCHER', 'VALABLE', 'FICHE', 'ACTION', ...Object.keys(F.OUTILS_TRADUITS)]);
  const src = readFileSync(new URL('../src/reflexion.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /CHOIX\|MONTRER\|CHERCHER\|FICHE\|ACTION/, 'reflexion.mjs ne recopie pas la liste');
  const R = await import('../src/reflexion.mjs');
  const c = R.consigne({ message: 'compare les prix' });
  assert.ok(c.includes('```graphique {"type":"barres"|"courbe"|"anneau","titre":"…","unite":"…","valeurs":[{"nom":"…","valeur":12}]}```'), 'format du bloc graphique');
  assert.match(c, /3 à 12 valeurs/); assert.match(c, /N’invente jamais de chiffre/);
});

test('rediger en flux : cerveau coupé en plein flux → réessai sans flux du même cerveau, efface puis texte en un morceau', async () => {
  let normaux = 0;
  plan = c => (c.stream ? { flux: ['Début de réponse. '], erreur: 'panne' } : (normaux++, { json: 'Texte complet. Fin.' }));
  const evts = [];
  const t = await F.avecFlux({ surMorceau: x => evts.push(['morceau', x]), surEtape: e => evts.push(['etape', e.texte]), surEfface: () => evts.push(['efface']) },
    () => I.rediger('dis bonjour', { repli: null, critique: false, memoire: false, flux: true }));
  assert.equal(t, 'Texte complet. Fin.');
  assert.equal(normaux, 1, 'un seul réessai sans flux');
  const sansEtapes = evts.filter(e => e[0] !== 'etape');
  assert.deepEqual(sansEtapes, [['morceau', 'Début de réponse.'], ['efface'], ['morceau', 'Texte complet. Fin.']]);
  assert.ok(evts.some(e => e[0] === 'etape' && e[1] === 'J’écris la réponse…'), 'message d’étape sans nom de moteur');
  // Réessai vide : rien n'est envoyé (pas de morceau vide), et on passe au repli.
  plan = c => (c.stream ? { flux: ['Début. '], erreur: 'panne' } : { json: '   ' });
  const e2 = [];
  const t2 = await F.avecFlux({ surMorceau: x => e2.push(x), surEfface: () => e2.push('<efface>') },
    () => I.rediger('x', { repli: 'repli', critique: false, memoire: false, flux: true }));
  assert.equal(t2, 'repli');
  assert.ok(e2.every(x => String(x).trim()), JSON.stringify(e2));
  plan = () => ({ json: 'Bonjour.' });
});

test('rediger : « </think> » seul en flux → la page efface la réflexion, le texte final ne la garde pas', async () => {
  plan = () => ({ flux: ['Je dois répondre poliment. ', 'Bon. ', '</think>', 'Bonjour à toi. '] });
  const evts = [];
  const t = await F.avecFlux({ surMorceau: x => evts.push(['morceau', x]), surEfface: () => evts.push(['efface']) },
    () => I.rediger('dis bonjour', { repli: null, critique: false, memoire: false, flux: true }));
  assert.equal(t, 'Bonjour à toi.');
  const i = evts.findIndex(e => e[0] === 'efface');
  assert.ok(i > 0, JSON.stringify(evts));
  assert.equal(evts.slice(i + 1).map(e => e[1]).join('').trim(), 'Bonjour à toi.');
  plan = () => ({ json: 'Bonjour.' });
});

test('Arrêter pendant le flux : AbortError avant toute règle, aucune carte, la discussion garde « (réponse arrêtée) »', async () => {
  const { repondre, REPONSE_ARRETEE } = await import('../src/discussion.mjs');
  const { cartes } = await import('../src/store.mjs');
  const S = await import('../src/sessions.mjs');
  const MSG = 'envoie un message whatsapp à Paul demain à 9h pour lui dire bonjour';
  const avant = cartes().length;
  plan = () => ({ flux: ['Je prépare ton message. '], pause: true });
  const ctrl = new AbortController();
  const morceaux = [];
  const p = repondre(MSG, { nouvelle: true, flux: { signal: ctrl.signal, surEtape: () => {}, surEfface: () => {},
    surMorceau: t => { morceaux.push(t); ctrl.abort(new Error('Arrêter')); } } });
  await assert.rejects(p, e => e.name === 'AbortError' && e.arret === true);
  assert.ok(morceaux.length >= 1, 'le flux avait commencé');
  assert.equal(cartes().length, avant, 'aucune carte créée');
  assert.equal(vus.at(-1).signal.aborted, true, 'l’appel au cerveau est coupé');
  const msgs = S.lireSession(S.courante()).messages;
  assert.deepEqual(msgs.slice(-2).map(m => [m.qui, m.texte]), [['moi', MSG], ['lion', REPONSE_ARRETEE]]);
  // Déjà arrêtée avant de commencer : rien ne tourne, même pas une réponse toute faite (« merci »).
  const fini = new AbortController(); fini.abort();
  await assert.rejects(repondre('merci', { flux: { signal: fini.signal } }), e => e.arret === true);
  plan = () => ({ json: 'Bonjour.' });
});

test('serveur : argsDiscuter (une seule copie) ; message d’erreur masqué', async () => {
  const { argsDiscuter, messageErreur } = await import('../src/serveur.mjs');
  const [m, o] = argsDiscuter({ message: 'x'.repeat(9000), session: null });
  assert.equal(m.length, 8000); assert.equal(o.nouvelle, true);
  assert.equal(argsDiscuter({ message: 'a' })[1].nouvelle, false);
  const t = messageErreur(new Error(`Le service refuse la clé ${CLE} (mot de passe : Hunter2!x)`));
  assert.ok(!t.includes(CLE.slice(0, 12)) && !t.includes('Hunter2!x'), t);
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

test('route /api/discuter/flux : « Arrêter » (page coupée) → pas de « fin », la discussion garde « (réponse arrêtée) »', async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const S = await import('../src/sessions.mjs');
  const { REPONSE_ARRETEE } = await import('../src/discussion.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    plan = () => ({ flux: ['Je commence. '], pause: true });
    const r = await appelFlux(url, '/api/discuter/flux', { headers: { 'x-mandat': jeton }, body: JSON.stringify({ message: QUESTION, session: null }),
      surEvenement: (e, req) => { if (e.nom === 'morceau') { req.destroy(); return 'stop'; } } });
    assert.ok(r.coupe); assert.ok(!r.evs.some(e => e.nom === 'fin'));
    let dernier = null;
    for (let i = 0; i < 100; i++) { dernier = S.lireSession(S.courante()).messages.at(-1); if (dernier?.texte === REPONSE_ARRETEE) break; await attendre(20); }
    assert.equal(dernier?.texte, REPONSE_ARRETEE);
    assert.equal(S.lireSession(S.courante()).messages.at(-2).texte, QUESTION);
  } finally { plan = () => ({ json: 'Bonjour.' }); await new Promise(ok => srv.close(ok)); }
});

test('fin des tests : fetch rendu', () => { globalThis.fetch = vraiFetch; });
