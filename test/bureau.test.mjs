// Séance 13 : le journal du bureau (bureau.jsonl) et le suivi en direct (/api/bureau/flux).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, statSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'disleo-bureau-'));
const DOSSIER = join(TMP, 'etat');
mkdirSync(DOSSIER, { recursive: true });
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = DOSSIER;
process.env.MANDAT_RESEAU = 'hors-ligne';
// Aucune IA : une mission tourne hors-ligne, sans rien appeler.
writeFileSync(join(DOSSIER, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: ['dev'] } }));

const B = await import('../src/bureau.mjs');
const FICHIER = join(DOSSIER, 'bureau.jsonl');
const ANCIEN = join(DOSSIER, 'bureau-ancien.jsonl');
const lignes = () => readFileSync(FICHIER, 'utf8').split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
const attendre = ms => new Promise(r => setTimeout(r, ms));

test('Bureau : une ligne est AJOUTÉE, le début du fichier ne change pas', () => {
  const a = B.noter({ qui: 'leo-chef', nom: 'Léo', quoi: 'mission-debut', mission: 'm1', texte: 'Première mission' });
  assert.ok(a && a.n >= 1 && a.t);
  const avant = readFileSync(FICHIER);
  const b = B.noter({ qui: 'leo-web', nom: 'Léo Recherche', quoi: 'etape-debut', mission: 'm1', etape: 1, statut: 'en-cours', texte: 'Chercher' });
  const apres = readFileSync(FICHIER);
  assert.ok(apres.length > avant.length);
  assert.deepEqual(apres.subarray(0, avant.length), avant, 'les octets anciens restent identiques');
  assert.equal(b.n, a.n + 1);
  const derniere = lignes().at(-1);
  assert.deepEqual(Object.keys(derniere), ['n', 't', 'qui', 'nom', 'quoi', 'mission', 'etape', 'statut', 'texte']);
  assert.equal(derniere.etape, 1);
});

test('Bureau : un événement hors de la liste est refusé (rien n’est écrit)', () => {
  const avant = readFileSync(FICHIER);
  for (const quoi of ['piratage', '', undefined, 'MISSION-DEBUT', '__proto__', 'toString']) assert.equal(B.noter({ qui: 'x', quoi }), null, String(quoi));
  assert.equal(B.noter(), null);
  assert.deepEqual(readFileSync(FICHIER), avant);
});

test('Bureau : clés masquées, texte coupé à 200, champs bornés, champs absents omis', () => {
  const cle = 'sk-' + 'abcdefgh'.repeat(4);
  const l = B.noter({ qui: 'q'.repeat(300), nom: 'n'.repeat(300), quoi: 'revue', texte: `clé ${cle} puis ${'x '.repeat(400)}` });
  const ecrite = lignes().at(-1);
  assert.deepEqual(ecrite, l);
  assert.ok(!JSON.stringify(ecrite).includes(cle), 'la clé est masquée');
  assert.match(ecrite.texte, /\[clé masquée\]/);
  assert.ok(ecrite.texte.length <= 200);
  assert.ok(ecrite.qui.length <= 80 && ecrite.nom.length <= 80);
  assert.ok(!('mission' in ecrite) && !('etape' in ecrite) && !('statut' in ecrite));
  // Le dossier de Léo n'apparaît jamais en clair.
  const c = B.noter({ qui: 'leo-fichiers', quoi: 'etape-fait', texte: `trouvé dans ${join(DOSSIER, 'secret.txt')}` });
  assert.ok(!c.texte.includes(DOSSIER));
});

test('Bureau : numéros croissants, y compris après rechargement du module', async () => {
  const a = B.noter({ qui: 'a', quoi: 'embauche' });
  const b = B.noter({ qui: 'b', quoi: 'depart' });
  assert.equal(b.n, a.n + 1);
  const B2 = await import('../src/bureau.mjs?recharge=1'); // un « nouveau Léo » relit le dernier numéro
  const c = B2.noter({ qui: 'c', quoi: 'embauche' });
  assert.equal(c.n, b.n + 1);
  // Une ligne cassée à la fin n'empêche pas de reprendre.
  appendFileSync(FICHIER, '{ pas du json\n');
  const B3 = await import('../src/bureau.mjs?recharge=2');
  const d = B3.noter({ qui: 'd', quoi: 'embauche' });
  assert.equal(d.n, c.n + 1);
  // L'instance d'origine voit que le fichier a changé sans elle : pas de numéro en double.
  assert.equal(B.noter({ qui: 'e', quoi: 'embauche' }).n, d.n + 1);
});

test('Bureau : lire(depuis, n) donne les dernières lignes, ignore les lignes illisibles', () => {
  const debut = B.noter({ qui: 'r', quoi: 'embauche' }).n;
  for (let i = 0; i < 5; i++) B.noter({ qui: 'r' + i, quoi: 'etape-fait', etape: i });
  appendFileSync(FICHIER, 'ligne cassée\n');
  const l = B.lire({ depuis: debut });
  assert.deepEqual(l.map(x => x.n), [1, 2, 3, 4, 5].map(i => debut + i));
  assert.equal(B.lire({ depuis: debut, n: 2 }).length, 2);
  assert.equal(B.lire({ depuis: debut, n: 2 }).at(-1).n, debut + 5);
  assert.ok(B.lire({ n: 10_000 }).length <= 200);
  assert.deepEqual(B.lire({ depuis: debut + 5 }), []);
});

test('Bureau : rotation au-delà de la taille maximale, les numéros continuent', () => {
  const max = B.reglages.maxOctets;
  assert.equal(max, 2 * 1024 * 1024);
  try {
    B.reglages.maxOctets = 2000;
    let n = 0;
    while (statSync(FICHIER).size <= 2000) n = B.noter({ qui: 'rot', quoi: 'etape-fait', texte: 'remplissage '.repeat(10) }).n;
    const tailleAvant = statSync(FICHIER).size;
    const suivante = B.noter({ qui: 'rot', quoi: 'etape-fait', texte: 'après rotation' });
    assert.equal(suivante.n, n + 1);
    assert.ok(existsSync(ANCIEN));
    assert.equal(statSync(ANCIEN).size, tailleAvant, 'l’ancien fichier est gardé tel quel');
    assert.deepEqual(lignes().map(x => x.n), [n + 1], 'on repart d’un fichier neuf');
    // lire complète avec la fin de l'ancien fichier.
    assert.deepEqual(B.lire({ depuis: n - 2 }).map(x => x.n), [n - 1, n, n + 1]);
  } finally { B.reglages.maxOctets = max; }
});

test('Bureau : abonner / se désabonner ; un abonné en panne ne gêne pas', () => {
  const vus = [];
  const stop = B.abonner(l => vus.push(l.n));
  const stopPanne = B.abonner(() => { throw new Error('abonné cassé'); });
  const a = B.noter({ qui: 'ab', quoi: 'embauche' });
  assert.ok(a, 'noter réussit malgré l’abonné cassé');
  B.noter({ qui: 'ab', quoi: 'pas-dans-la-liste' }); // refusé : personne n'est prévenu
  stop(); stopPanne();
  B.noter({ qui: 'ab', quoi: 'depart' });
  assert.deepEqual(vus, [a.n]);
  assert.equal(typeof B.abonner('pas une fonction'), 'function');
});

test('Bureau : une erreur d’écriture est avalée (le journal ne casse rien)', () => {
  const sauvegarde = readFileSync(FICHIER);
  rmSync(FICHIER); mkdirSync(FICHIER); // bureau.jsonl est un dossier : impossible d'y écrire
  try {
    assert.doesNotThrow(() => assert.equal(B.noter({ qui: 'x', quoi: 'embauche' }), null));
    assert.ok(Array.isArray(B.lire()), 'lire ne lance pas non plus');
  } finally { rmSync(FICHIER, { recursive: true, force: true }); writeFileSync(FICHIER, sauvegarde); }
  // Le dossier de Léo est impossible à créer.
  const bloque = join(TMP, 'un-fichier'); writeFileSync(bloque, 'x');
  process.env.DISLEO_DIR = join(bloque, 'sous-dossier');
  try { assert.doesNotThrow(() => assert.equal(B.noter({ qui: 'x', quoi: 'embauche' }), null)); }
  finally { process.env.DISLEO_DIR = DOSSIER; }
  assert.ok(B.noter({ qui: 'x', quoi: 'embauche' }), 'ça repart ensuite');
});

test('Bureau : une dernière ligne coupée (arrêt brutal) ne mange pas l’événement suivant', () => {
  const avant = B.noter({ qui: 'x', quoi: 'embauche' }).n;
  appendFileSync(FICHIER, '{"n":' + (avant + 1) + ',"t":"2026'); // ligne coupée en plein milieu
  const l = B.noter({ qui: 'apres-coupure', quoi: 'depart' });
  assert.ok(l);
  assert.ok(B.lire({ depuis: avant }).some(x => x.qui === 'apres-coupure'), 'la ligne écrite après la coupure se relit');
  assert.ok(readFileSync(FICHIER, 'utf8').endsWith('\n'));
});

test('Bureau : un emoji n’est jamais coupé en deux', () => {
  const l = B.noter({ qui: 'x', quoi: 'embauche', texte: '🦁'.repeat(300) });
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(l.texte), 'pas de demi-caractère');
  assert.equal(Array.from(l.texte).length, 200);
});

// ---------- Serveur ----------

function appel(url, chemin, { headers = {} } = {}) {
  const { port } = new URL(url);
  return new Promise((ok, ko) => {
    const r = request({ host: '127.0.0.1', port, path: chemin, headers: { host: '127.0.0.1', ...headers } }, rep => {
      let d = ''; rep.on('data', c => { d += c; }); rep.on('end', () => ok({ status: rep.statusCode, json: (() => { try { return JSON.parse(d); } catch { return null; } })() }));
    });
    r.on('error', ko); r.end();
  });
}

// Ouvre un flux SSE et garde les messages reçus.
function suivre(url, chemin, headers = {}) {
  const { port } = new URL(url);
  return new Promise((ok, ko) => {
    const r = request({ host: '127.0.0.1', port, path: chemin, headers: { host: '127.0.0.1', ...headers } }, rep => {
      const f = { status: rep.statusCode, entetes: rep.headers, brut: '', messages: [], fermer: () => r.destroy() };
      f.jusqua = async (n, ms = 3000) => { const fin = Date.now() + ms; while (f.messages.length < n && Date.now() < fin) await attendre(10); return f.messages; };
      rep.setEncoding('utf8');
      rep.on('data', c => {
        f.brut += c;
        const blocs = f.brut.split('\n\n'); f.brut = blocs.pop();
        for (const b of blocs) {
          if (b.startsWith(':')) continue; // signal de vie
          const champs = Object.fromEntries(b.split('\n').map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 2)]));
          f.messages.push({ id: Number(champs.id), event: champs.event, data: JSON.parse(champs.data), bloc: b });
        }
      });
      rep.on('error', () => {});
      ok(f);
    });
    r.on('error', e => { if (e.code !== 'ECONNRESET') ko(e); });
    r.end();
  });
}

test('API : /api/bureau/journal exige le jeton et renvoie les lignes', async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    const n = B.noter({ qui: 'api', quoi: 'embauche', texte: 'pour l’API' }).n;
    assert.equal((await appel(url, '/api/bureau/journal')).status, 403);
    assert.equal((await appel(url, '/api/bureau/journal', { headers: { 'x-mandat': 'mauvais' } })).status, 403);
    const r = await appel(url, `/api/bureau/journal?depuis=${n - 1}&n=5`, { headers: { 'x-mandat': jeton } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.lignes.map(x => x.n), [n]);
    assert.equal(r.json.lignes[0].texte, 'pour l’API');
    assert.equal((await appel(url, '/api/bureau/journal?n=3', { headers: { 'x-mandat': jeton } })).json.lignes.length, 3);
    // Mauvais hôte (DNS rebinding) : refusé, même avec le jeton.
    assert.equal((await appel(url, '/api/bureau/journal', { headers: { host: 'evil.com', 'x-mandat': jeton } })).status, 403);
  } finally { srv.close(); }
});

test('API : /api/bureau/flux envoie les 20 dernières puis le direct ; 3 suivis au plus', async () => {
  const { demarrer, MAX_FLUX } = await import('../src/serveur.mjs');
  assert.equal(MAX_FLUX, 3);
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  const ouverts = [];
  try {
    for (let i = 0; i < 25; i++) B.noter({ qui: 'flux', quoi: 'etape-fait', etape: i });
    const dernier = B.lire({ n: 1 })[0].n;
    // Sans jeton, ou depuis un autre hôte : refusé.
    assert.equal((await appel(url, '/api/bureau/flux')).status, 403);
    assert.equal((await appel(url, '/api/bureau/flux', { headers: { host: 'evil.com', 'x-mandat': jeton } })).status, 403);
    // Le jeton dans l'adresse ne suffit pas.
    assert.equal((await appel(url, `/api/bureau/flux?j=${jeton}`)).status, 403);

    const f = await suivre(url, '/api/bureau/flux', { 'x-mandat': jeton }); ouverts.push(f);
    assert.equal(f.status, 200);
    assert.equal(f.entetes['content-type'], 'text/event-stream; charset=utf-8');
    assert.equal(f.entetes['cache-control'], 'no-store');
    assert.equal(f.entetes['x-accel-buffering'], 'no');
    const debut = await f.jusqua(20);
    assert.equal(debut.length, 20);
    assert.deepEqual(debut.map(m => m.id), Array.from({ length: 20 }, (_, i) => dernier - 19 + i));
    assert.equal(debut[0].event, 'bureau');
    assert.equal(debut[0].bloc, `id: ${debut[0].id}\nevent: bureau\ndata: ${JSON.stringify(debut[0].data)}`);
    // Une ligne poussée en direct.
    const neuve = B.noter({ qui: 'direct', quoi: 'mission-fin', statut: 'fait' });
    const tout = await f.jusqua(21);
    assert.equal(tout.length, 21);
    assert.deepEqual(tout[20].data, neuve);

    // Reprise : Last-Event-ID (ou ?depuis=) ne renvoie que la suite.
    const g = await suivre(url, `/api/bureau/flux?depuis=${neuve.n - 1}`, { 'x-mandat': jeton }); ouverts.push(g);
    assert.deepEqual((await g.jusqua(1)).map(m => m.id), [neuve.n]);
    const h = await suivre(url, '/api/bureau/flux', { 'x-mandat': jeton, 'last-event-id': String(neuve.n - 2) }); ouverts.push(h);
    assert.deepEqual((await h.jusqua(2)).map(m => m.id), [neuve.n - 1, neuve.n]);

    // Un 4e suivi : 429.
    const quatrieme = await appel(url, '/api/bureau/flux', { headers: { 'x-mandat': jeton } });
    assert.equal(quatrieme.status, 429);
    assert.deepEqual(quatrieme.json, { erreur: 'Trop de suivis ouverts' });

    // On en ferme un : la place se libère (et il ne reçoit plus rien).
    g.fermer();
    let encore = null;
    for (let i = 0; i < 100; i++) { await attendre(20); encore = await suivre(url, '/api/bureau/flux', { 'x-mandat': jeton }); if (encore.status === 200) break; }
    assert.equal(encore.status, 200, 'place libérée après fermeture');
    ouverts.push(encore);
    const vuG = g.messages.length;
    B.noter({ qui: 'apres', quoi: 'embauche' });
    await f.jusqua(22);
    assert.equal(f.messages.length, 22);
    assert.equal(g.messages.length, vuG);
  } finally {
    // srv.close() doit aboutir même avec des suivis encore ouverts.
    await new Promise((ok, ko) => { const t = setTimeout(() => ko(new Error('srv.close() bloqué par un flux')), 3000); srv.close(() => { clearTimeout(t); ok(); }); });
    for (const f of ouverts) f.fermer();
  }
});

test('Mission : lancerMission note mission-debut puis mission-fin', async () => {
  const Ag = await import('../src/agents.mjs');
  const avant = B.lire({ n: 1 })[0]?.n || 0;
  const m = await Ag.lancerMission('Écris un petit mot de bienvenue');
  for (let i = 0; i < 300 && !Ag.lireMission(m.id)?.fin; i++) await attendre(20);
  assert.ok(Ag.lireMission(m.id).fin, 'la mission se termine hors-ligne');
  const l = B.lire({ depuis: avant, n: 200 }).filter(x => x.mission === m.id);
  assert.equal(l[0].quoi, 'mission-debut');
  assert.equal(l[0].qui, 'leo-chef');
  assert.equal(l.at(-1).quoi, 'mission-fin');
  assert.equal(l.at(-1).statut, Ag.lireMission(m.id).statut);
  assert.ok(l.some(x => x.quoi === 'etape-debut'));
  for (let i = 1; i < l.length; i++) assert.ok(l[i].n > l[i - 1].n);
  // Embauche et départ sont notés aussi.
  Ag.ajouter('apollo'); Ag.retirer('apollo');
  const ed = B.lire({ n: 2 });
  assert.deepEqual(ed.map(x => [x.qui, x.quoi]), [['apollo', 'embauche'], ['apollo', 'depart']]);
});

test('Claude : le début et la fin d’un sous-agent sont notés depuis le flux', async () => {
  // lireFlux n'est pas exporté : on vérifie que les points d'action sont bien branchés dans le code.
  const src = readFileSync(new URL('../src/claude-equipe.mjs', import.meta.url), 'utf8');
  for (const q of ['claude-debut', 'claude-agent-debut', 'claude-agent-fin', 'claude-fin']) assert.match(src, new RegExp(`quoi: '${q}'`), q);
  assert.match(src, /qui: `claude:\$\{qui\}`/);
});

test('API : le flux envoie ses en-têtes tout de suite, même avec un journal vide', async () => {
  const { demarrer } = await import('../src/serveur.mjs');
  const { srv, jeton, url } = await demarrer({ port: 0, routines: false });
  try {
    const debut = Date.now();
    const f = await suivre(url, `/api/bureau/flux?depuis=${Number.MAX_SAFE_INTEGER}`, { 'x-mandat': jeton });
    assert.equal(f.status, 200);
    assert.ok(Date.now() - debut < 8000, 'les en-têtes arrivent sans attendre le signal de vie');
    f.fermer();
  } finally { srv.close(); }
});
