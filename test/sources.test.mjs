// Sources vérifiables : un lien n'est montré que s'il existe vraiment, jamais vers ton ordinateur ni ton réseau local.
// Le réseau n'est jamais touché : résolveur DNS et requête sont simulés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

process.env.MANDAT_DIR = join(mkdtempSync(join(tmpdir(), 'leo-sources-')), 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } })); // pas de cerveau : synthèse par extraits

const S = await import('../src/sources.mjs');
const reseau = await import('../src/reseau.mjs');
const mails = await import('../src/modules/mails.mjs');

// Un faux Internet : DNS et réponses par lien. Chaque requête est notée.
function fauxWeb({ dns = {}, pages = {} }) {
  const appels = [];
  return {
    appels,
    opts: {
      qualite: async () => 'bonne', cache: false,
      resoudre: async h => { if (!(h in dns)) throw new Error('introuvable'); return dns[h]; },
      requete: async ({ url, ip, methode, lire }) => {
        appels.push({ url, ip, methode, lire });
        const p = pages[url]; if (!p) throw new Error('pas de réponse');
        const r = typeof p === 'function' ? p(methode) : p;
        return { statut: r.statut, location: r.location || null, corps: r.corps };
      },
    },
  };
}

test('garde-fou partagé : mails.mjs et reseau.mjs utilisent la même fonction', () => {
  assert.equal(mails.ipPrivee, reseau.ipPrivee);
  assert.equal(mails.lookupFixe, reseau.lookupFixe);
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.5', '::1', '169.254.169.254', 'fd00::1']) assert.ok(reseau.ipPrivee(ip), ip);
  assert.equal(reseau.ipPrivee('93.184.216.34'), false);
});

test('lien vivant : HEAD 200 → ok, le corps n’est jamais demandé', async () => {
  const w = fauxWeb({ dns: { 'exemple.org': ['93.184.216.34'] }, pages: { 'https://exemple.org/a': { statut: 200 } } });
  const r = await S.verifierLien('https://exemple.org/a', w.opts);
  assert.equal(r.ok, true); assert.equal(r.statut, 200);
  assert.deepEqual(w.appels, [{ url: 'https://exemple.org/a', ip: '93.184.216.34', methode: 'HEAD', lire: 0 }], 'requête vers l’IP vérifiée, sans lire le corps');
});

test('HEAD refusé (405) → nouvel essai en GET', async () => {
  const w = fauxWeb({ dns: { 'exemple.org': ['93.184.216.34'] }, pages: { 'https://exemple.org/b': m => ({ statut: m === 'HEAD' ? 405 : 200 }) } });
  const r = await S.verifierLien('https://exemple.org/b', w.opts);
  assert.equal(r.ok, true);
  assert.deepEqual(w.appels.map(a => a.methode), ['HEAD', 'GET']);
});

test('lien mort (404) → refusé', async () => {
  const w = fauxWeb({ dns: { 'exemple.org': ['93.184.216.34'] }, pages: { 'https://exemple.org/x': { statut: 404 } } });
  const r = await S.verifierLien('https://exemple.org/x', w.opts);
  assert.equal(r.ok, false); assert.equal(r.statut, 404); assert.match(r.raison, /404/);
});

test('redirection suivie à la main et revérifiée ; vers 127.0.0.1, 10.x ou ::1 → refusée', async () => {
  const dns = { 'exemple.org': ['93.184.216.34'], 'cdn.exemple.org': ['93.184.216.35'], 'piege.org': ['93.184.216.36'], 'interne.piege.org': ['10.0.0.8'] };
  const pages = {
    'https://exemple.org/r': { statut: 301, location: '/final' },
    'https://exemple.org/final': { statut: 302, location: 'https://cdn.exemple.org/vrai' },
    'https://cdn.exemple.org/vrai': { statut: 200 },
    'https://piege.org/1': { statut: 302, location: 'http://127.0.0.1/admin' },
    'https://piege.org/2': { statut: 302, location: 'http://interne.piege.org/' },
    'https://piege.org/3': { statut: 307, location: 'http://[::1]:80/' },
    'https://piege.org/4': { statut: 302, location: 'http://192.168.1.1/' },
  };
  const w = fauxWeb({ dns, pages });
  const bon = await S.verifierLien('https://exemple.org/r', w.opts);
  assert.equal(bon.ok, true); assert.equal(bon.finale, 'https://cdn.exemple.org/vrai');
  for (const n of [1, 2, 3, 4]) {
    w.appels.length = 0;
    const r = await S.verifierLien(`https://piege.org/${n}`, w.opts);
    assert.equal(r.ok, false, `piège ${n}`);
    assert.match(r.raison, /réseau local/, `piège ${n}`);
    assert.ok(w.appels.every(a => !reseau.ipPrivee(a.ip)), `aucune requête vers une IP privée (piège ${n})`);
  }
});

test('nom qui se résout vers une IP privée → refusé sans aucune requête', async () => {
  const w = fauxWeb({ dns: { 'malin.org': ['93.184.216.34', '127.0.0.1'] }, pages: {} });
  const r = await S.verifierLien('https://malin.org/', w.opts);
  assert.equal(r.ok, false); assert.match(r.raison, /réseau local/);
  assert.equal(w.appels.length, 0);
});

test('IP brute privée, localhost, .local, .internal, identifiants, port exotique, autre protocole → refusés d’office', async () => {
  const w = fauxWeb({ dns: { localhost: ['127.0.0.1'] }, pages: {} });
  for (const [lien, raison] of [
    ['http://127.0.0.1/', /réseau local/], ['http://10.0.0.1/', /réseau local/], ['http://[::1]/', /réseau local/], ['http://169.254.169.254/latest', /réseau local/],
    ['http://localhost/', /réseau local/], ['https://imprimante.local/', /réseau local/], ['https://api.internal/', /réseau local/],
    ['https://moi:secret@exemple.org/', /identifiants/], ['https://exemple.org:8443/', /porte/], ['ftp://exemple.org/', /http/],
    ['javascript:alert(1)', /http/], ['pas un lien', /invalide/],
  ]) {
    const r = await S.verifierLien(lien, w.opts);
    assert.equal(r.ok, false, lien); assert.match(r.raison, raison, lien);
  }
  assert.equal(w.appels.length, 0, 'aucune requête partie');
  assert.equal(S.refusLien('https://exemple.org:443/'), null, 'port 443 accepté');
  assert.equal(S.refusLien('http://exemple.org:80/'), null, 'port 80 accepté');
});

test('trop de redirections (plus de 3) → refusé', async () => {
  const pages = {}; for (let k = 0; k < 6; k++) pages[`https://boucle.org/${k}`] = { statut: 302, location: `/${k + 1}` };
  const w = fauxWeb({ dns: { 'boucle.org': ['93.184.216.34'] }, pages });
  const r = await S.verifierLien('https://boucle.org/0', w.opts);
  assert.equal(r.ok, false); assert.match(r.raison, /trop de redirections/);
  assert.equal(w.appels.length, 4, '1 requête + 3 redirections suivies, pas plus');
});

test('site introuvable ou muet → refusé', async () => {
  const w = fauxWeb({ dns: { 'muet.org': ['93.184.216.34'] }, pages: {} });
  assert.match((await S.verifierLien('https://inconnu.org/', w.opts)).raison, /introuvable/);
  assert.match((await S.verifierLien('https://muet.org/', w.opts)).raison, /pas de réponse/);
});

test('hors ligne → ok:false « hors-ligne », sans aucun appel réseau', async () => {
  let appels = 0;
  const r = await S.verifierLien('https://exemple.org/', { resoudre: async () => { appels++; return ['93.184.216.34']; }, requete: async () => { appels++; return { statut: 200 }; } });
  assert.deepEqual(r, { ok: false, statut: 0, url: 'https://exemple.org/', raison: 'hors-ligne' });
  assert.equal(appels, 0);
  assert.deepEqual(await S.verifierSources([{ titre: 'A', url: 'https://exemple.org/' }]), [], 'hors ligne : aucune source gardée');
  assert.equal(await S.lirePage('https://exemple.org/'), '');
});

test('cache : un lien vérifié n’est pas revérifié pendant 10 minutes', async () => {
  S.viderCache();
  const w = fauxWeb({ dns: { 'cache.org': ['93.184.216.34'] }, pages: { 'https://cache.org/': { statut: 200 } } });
  const opts = { ...w.opts, cache: true };
  assert.equal((await S.verifierLien('https://cache.org/', opts)).ok, true);
  assert.equal((await S.verifierLien('https://cache.org/', opts)).ok, true);
  assert.equal(w.appels.length, 1, 'une seule vraie vérification');
  S.viderCache();
  await S.verifierLien('https://cache.org/', opts);
  assert.equal(w.appels.length, 2);
});

test('verifierSources : en parallèle, ordre gardé, seulement les vivants, 4 au plus', async () => {
  let enCours = 0, pic = 0;
  const verifierLien = async url => { enCours++; pic = Math.max(pic, enCours); await new Promise(r => setTimeout(r, 5)); enCours--; return { ok: !url.includes('mort') }; };
  const liste = ['a', 'mort1', 'b', 'c', 'mort2', 'd', 'e', 'f'].map(x => ({ titre: x, url: `https://${x}.org/` }));
  const r = await S.verifierSources([{ titre: 'js', url: 'javascript:1' }, ...liste, { titre: 'a bis', url: 'https://a.org/' }], { verifierLien });
  assert.deepEqual(r.map(x => x.titre), ['a', 'b', 'c', 'd']);
  assert.ok(pic > 1 && pic <= 5, `parallèle et plafonné (pic ${pic})`);
});

test('nettoyerReponse : un lien inventé est retiré, un lien vérifié reste', () => {
  const sources = [{ titre: 'Vrai', url: 'https://vrai.org/page' }];
  const t = S.nettoyerReponse('Selon [1] (https://vrai.org/page). Voir aussi https://invente.example/x. Et [ce site](https://faux.example/y).', sources);
  assert.match(t, /https:\/\/vrai\.org\/page/);
  assert.doesNotMatch(t, /invente\.example|faux\.example/);
  assert.match(t, /Voir aussi \(lien retiré : je n’ai pas pu le vérifier\)\./);
  assert.match(t, /Et ce site \(lien retiré : je n’ai pas pu le vérifier\)\./);
  assert.equal(S.nettoyerReponse('Va sur www.site.org ou https://x.example', []), 'Va sur (lien retiré : je n’ai pas pu le vérifier) ou (lien retiré : je n’ai pas pu le vérifier)', 'www. non vérifié retiré aussi');
});

test('nettoyerReponse : un renvoi [n] orphelin est retiré, les autres restent', () => {
  const sources = [{ titre: 'A', url: 'https://a.org' }, { titre: 'B', url: 'https://b.org' }];
  assert.equal(S.nettoyerReponse('Un fait [1], un autre [2] et un inventé [3].', sources), 'Un fait [1], un autre [2] et un inventé.');
  assert.equal(S.nettoyerReponse('Rien [1].', []), 'Rien.');
  assert.equal(S.nettoyerReponse('Numéro [1], pas [4].', [{ n: 4, titre: 'D', url: 'https://d.org' }]), 'Numéro [1], pas.', 'numérotation par position : un n entrant est ignoré');
});

test('format pour le chat : { n, titre, url, site } et seulement les sources citées', () => {
  assert.deepEqual(S.versSourceChat({ titre: '  Le  titre ', url: 'https://www.exemple.org/a?b=1' }, 2), { n: 2, titre: 'Le titre', url: 'https://www.exemple.org/a?b=1', site: 'exemple.org' });
  const sources = [{ titre: 'A', url: 'https://a.org' }, { titre: 'B', url: 'https://b.org' }];
  assert.deepEqual(S.sourcesCitees('Voir [2].', sources), [{ n: 2, titre: 'B', url: 'https://b.org', site: 'b.org' }]);
  assert.equal(S.texteAvecSources({ texte: 'Voir [2].', sources: S.sourcesCitees('Voir [2].', sources) }), 'Voir [2].\n\nSources (liens vérifiés) :\n[2] B — https://b.org');
});

test('lirePage : même garde-fou, taille plafonnée, redirection vers le réseau local refusée', async () => {
  const w = fauxWeb({
    dns: { 'page.org': ['93.184.216.34'] },
    pages: { 'https://page.org/ok': { statut: 200, corps: '<p>Bonjour</p>' }, 'https://page.org/piege': { statut: 302, location: 'http://10.0.0.1/' } },
  });
  assert.equal(await S.lirePage('https://page.org/ok', w.opts), '<p>Bonjour</p>');
  assert.equal(w.appels[0].lire, S.TAILLE_PAGE, 'taille lue plafonnée');
  assert.equal(w.appels[0].methode, 'GET');
  assert.equal(await S.lirePage('https://page.org/piege', w.opts), '');
  assert.equal(await S.lirePage('http://192.168.1.1/', w.opts), '');
});

test('requeteVersIp (vraie requête, serveur local de test) : va à l’IP donnée, ne suit pas la redirection, plafonne la lecture', async () => {
  const http = await import('node:http');
  const vus = [];
  const serveur = http.createServer((req, res) => {
    vus.push({ methode: req.method, hote: req.headers.host, chemin: req.url });
    if (req.url === '/redir') { res.writeHead(302, { Location: 'http://127.0.0.1/ailleurs' }); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('x'.repeat(50_000));
  });
  await new Promise(ok => serveur.listen(0, '127.0.0.1', ok));
  const port = serveur.address().port;
  try {
    // Le nom « site.test » n'existe pas : seule l'IP fournie est utilisée (pas de 2e résolution DNS).
    const h = await S.requeteVersIp({ url: `http://site.test:${port}/page`, ip: '127.0.0.1', methode: 'HEAD' });
    assert.equal(h.statut, 200); assert.equal(h.corps, undefined, 'corps jamais lu');
    const r = await S.requeteVersIp({ url: `http://site.test:${port}/redir`, ip: '127.0.0.1' });
    assert.equal(r.statut, 302); assert.equal(r.location, 'http://127.0.0.1/ailleurs', 'redirection rendue, pas suivie');
    const g = await S.requeteVersIp({ url: `http://site.test:${port}/page`, ip: '127.0.0.1', lire: 1000 });
    assert.equal(g.corps.length, 1000, 'lecture plafonnée');
    assert.equal(vus[0].hote, `site.test:${port}`);
    assert.equal(vus.filter(v => v.chemin === '/ailleurs').length, 0);
  } finally { serveur.close(); }
});

// ---------- recherche.mjs : synthèse et lecture des pages ----------
const R = await import('../src/recherche.mjs');
const RES = { resultats: [
  { titre: 'Vivant', url: 'https://vivant.org/a', extrait: 'Un extrait vérifiable.', phrases: ['La bonne phrase.'] },
  { titre: 'Mort', url: 'https://mort.org/b', extrait: 'Page disparue.', phrases: [] },
] };

test('synthese sans IA : seulement les extraits des sources vérifiées, aucun lien dans le texte', async () => {
  const s = await R.synthese('quoi ?', RES, { verifier: async l => l.filter(x => !x.url.includes('mort')) });
  assert.match(s.texte, /\[1\] Vivant\nLa bonne phrase\./);
  assert.doesNotMatch(s.texte, /Mort|https?:/);
  assert.deepEqual(s.sources, [{ n: 1, titre: 'Vivant', url: 'https://vivant.org/a', site: 'vivant.org' }]);
});

test('synthese : aucun lien vérifié → phrase honnête, aucune source', async () => {
  const s = await R.synthese('prix du riz', RES); // hors ligne : le vérificateur par défaut ne garde rien
  assert.equal(s.texte, S.AUCUNE_SOURCE);
  assert.equal(R.AUCUNE_SOURCE, S.AUCUNE_SOURCE, 'texte partagé, écrit une seule fois');
  assert.ok(!('sources' in s)); // contrat : clé absente sans source
});

test('rechercheWeb : une page de résultat qui mène au réseau local n’est jamais lue', async () => {
  const avant = { fetch: globalThis.fetch, reseau: process.env.MANDAT_RESEAU };
  const demandes = [];
  const html = '<a class="result__a" href="http://127.0.0.1:8080/secret">Piège</a> <a class="result__snippet">secret interne</a>'
    + '<a class="result__a" href="http://169.254.169.254/latest/meta-data">Nuage</a> <a class="result__snippet">clé du nuage</a>';
  globalThis.fetch = async (url, o) => { demandes.push(String(url)); return new Response(html, { status: 200 }); };
  process.env.MANDAT_RESEAU = 'bonne';
  try {
    const r = await R.rechercheWeb('secret interne piège unique', { pages: 2 });
    assert.ok(r.resultats.length >= 1, 'le moteur a bien rendu les résultats piégés');
    assert.ok(demandes.every(u => /duckduckgo|parallel\.ai|you\.com|exa\.ai|keenable\.ai|firecrawl\.dev/.test(new URL(u).hostname)), 'seuls les moteurs de recherche sont appelés : ' + demandes.join(', '));
    assert.ok(r.resultats.every(x => !x.phrases?.length), 'rien n’a été lu sur le réseau local');
    const s = await R.synthese('secret', r, { verifier: S.verifierSources });
    assert.ok(!('sources' in s), 'aucun lien du réseau local n’est gardé comme source'); // contrat : clé absente sans source
  } finally { globalThis.fetch = avant.fetch; process.env.MANDAT_RESEAU = avant.reseau; }
});

test('Séance 24 : la discussion garde les sources vérifiées (http(s) seulement) pour le rechargement', async () => {
  const Se = await import('../src/sessions.mjs');
  const id = Se.creer().id;
  Se.ajouter(id, 'lion', 'Réponse [1]', { sources: [{ n: 1, titre: 'Doc', url: 'https://exemple.org/a', site: 'exemple.org' }, { n: 2, titre: 'Piège', url: 'javascript:alert(1)', site: 'x' }] });
  const m = Se.lireSession(id).messages.at(-1);
  assert.deepEqual(m.sources, [{ n: 1, titre: 'Doc', url: 'https://exemple.org/a', site: 'exemple.org' }]);
});

test('Un site à plusieurs adresses : une page qui arrive lentement garde tout son temps, une adresse muette laisse la place', async () => {
  const vues = [], resoudre = async () => ['93.184.215.14', '93.184.215.15'];
  const html = '<p>' + 'contenu '.repeat(50) + '</p>';
  const lente = async ({ ip, surReponse }) => { vues.push(ip); surReponse(); await new Promise(ok => setTimeout(ok, 1900)); return { statut: 200, type: 'text/html', location: null, corps: html, coupe: false }; };
  assert.equal(await S.lirePage('https://lente.exemple/a', { resoudre, requete: lente, echeanceMs: 3000, qualite: async () => 'bonne', cache: false }), html); assert.deepEqual(vues, ['93.184.215.14']);
  vues.length = 0;
  const muette = async ({ ip }) => { vues.push(ip); if (ip.endsWith('.14')) await new Promise(ok => setTimeout(ok, 2900)); return { statut: 200, type: 'text/html', location: null, corps: html, coupe: false }; };
  assert.equal(await S.lirePage('https://muette.exemple/a', { resoudre, requete: muette, echeanceMs: 3000, qualite: async () => 'bonne', cache: false }), html); assert.deepEqual(vues, ['93.184.215.14', '93.184.215.15']);
});
