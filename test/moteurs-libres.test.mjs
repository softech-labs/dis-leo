// Moteurs de recherche sans clé (moteurs-libres.mjs) : rotation, refus, politesse. Aucun réseau.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
process.env.MANDAT_DIR = mkdtempSync(join(tmpdir(), 'leo-moteurs-'));
process.env.MANDAT_RESEAU = 'bonne';
const L = await import('../src/moteurs-libres.mjs'), R = await import('../src/recherche.mjs');
beforeEach(() => L.oublierRepos());

const page = (m, i) => ({ titre: `${m} ${i}`, url: `https://${m}.exemple/${i}`, extrait: 'texte' });
const bon = id => ({ id, nom: id, vus: 0, async chercher() { this.vus++; return [page(id, 1), page(id, 2)]; } });
const refuse = (id, statut = 403, attente = 0) => ({ id, nom: id, vus: 0, async chercher() { this.vus++; throw Object.assign(new Error('non'), { statut, attente }); } });

test('deux moteurs à la fois, mêlés, et ce ne sont pas toujours les mêmes', async () => {
  const m = ['a', 'b', 'c', 'd'].map(bon);
  const un = await L.chercherLibre('x', { moteurs: m });
  assert.deepEqual(un.map(r => r.titre), ['a 1', 'b 1', 'a 2', 'b 2']);
  await L.chercherLibre('x', { moteurs: m });
  assert.deepEqual(m.map(x => x.vus), [1, 2, 1, 0], 'la deuxième recherche part du moteur suivant');
});

test('un moteur qui refuse est remplacé par le suivant : la recherche n’est jamais vide pour ça', async () => {
  const m = [refuse('a'), bon('b'), refuse('c', 429), bon('d')], etats = [];
  const l = await L.chercherLibre('bourses', { moteurs: m, noter: x => etats.push(x) });
  assert.deepEqual(new Set(l.map(r => r.par)), new Set(['b', 'd']));
  assert.deepEqual(etats.filter(e => e.etat === 'bloque').map(e => e.moteur).sort(), ['a', 'c']);
});

test('un seul moteur vivant sur cinq suffit', async () => {
  const l = await L.chercherLibre('x', { moteurs: [refuse('a'), refuse('b'), refuse('c', 429), refuse('d', 500), bon('e')] });
  assert.equal(l.length, 2);
});

test('« trop de demandes » : le moteur est laissé tranquille, il n’est pas rappelé', async () => {
  const a = refuse('parallel', 429, 60), m = [a, bon('you')];
  await L.chercherLibre('x', { moteurs: m }); await L.chercherLibre('y', { moteurs: m }); await L.chercherLibre('z', { moteurs: m });
  assert.equal(a.vus, 1);
  assert.deepEqual(L.moteursReposes(), ['parallel']);
});

test('aucun moteur ne répond : une erreur, pas « rien trouvé »', async () => {
  await assert.rejects(L.chercherLibre('x', { moteurs: [refuse('a'), refuse('b', 500)] }), /Aucun moteur/);
});

test('internet coupé puis revenu : les moteurs resservent tout de suite', async () => {
  let coupe = true; const m = [{ id: 'exa', nom: 'exa', chercher: async () => { if (coupe) throw new TypeError('fetch failed'); return [page('exa', 1)]; } }];
  await assert.rejects(L.chercherLibre('x', { moteurs: m })); coupe = false;
  assert.equal((await L.chercherLibre('x', { moteurs: m })).length, 1);
});
test('un moteur muet alors que les autres répondent est laissé une minute : on ne l’attend pas à chaque fois', async () => {
  const muet = { id: 'exa', nom: 'exa', vus: 0, async chercher() { this.vus++; throw new TypeError('fetch failed'); } }, m = [muet, bon('you')];
  for (let i = 0; i < 4; i++) await L.chercherLibre('x', { moteurs: m }); assert.equal(muet.vus, 1);
});
test('un code secret tapé par erreur est masqué avant tout moteur, quel que soit le chemin', async t => {
  const vrai = globalThis.fetch, corps = []; t.after(() => { globalThis.fetch = vrai; });
  globalThis.fetch = async (u, o) => { corps.push(decodeURIComponent(String(u)) + String(o?.body || '')); return new Response('non', { status: 403 }); };
  await R.moteurWeb('banque en ligne, mon code pin est 1234').catch(() => {});
  assert.ok(corps.length); assert.ok(corps.join().includes('banque en ligne')); assert.ok(!corps.join().includes('1234'));
});
test('« Arrêter » n’est pas gardé comme une panne', async t => {
  const F = await import('../src/flux.mjs'), vrai = globalThis.fetch; t.after(() => { globalThis.fetch = vrai; });
  let n = 0; globalThis.fetch = async (u, o) => { n++; return new Promise((_, ko) => o?.signal?.addEventListener('abort', () => ko(o.signal.reason), { once: true })); };
  const c = new AbortController(); setTimeout(() => c.abort(), 50);
  await F.avecFlux({ emettre: () => {}, signal: c.signal }, () => R.rechercheWeb('une question arrêtée')).catch(() => {});
  globalThis.fetch = async () => { n = -1; return new Response('non', { status: 403 }); };
  await R.rechercheWeb('une question arrêtée'); assert.equal(n, -1, 'la même question repart vraiment');
});
test('des adresses qui ne sont pas des pages web sont jetées', async () => {
  const l = await L.chercherLibre('x', { moteurs: [{ id: 'a', nom: 'a', chercher: async () => [{ titre: 't', url: 'javascript:alert(1)' }, { titre: 'f', url: 'file:///c:/x' }, page('a', 1)] }] });
  assert.deepEqual(l.map(r => r.url), ['https://a.exemple/1']);
});

test('le texte d’Exa est lu', () => {
  const l = L.lireExa('Title: Bourse A\nURL: https://a.exemple/1\nPublished: 2026-12-01\nHighlights:\nJusqu’au 1er mars\n---\n\nTitle: Bourse B\nURL: https://b.exemple/2\nPublished: N/A\nHighlights:\nOuverte');
  assert.deepEqual(l.map(r => [r.titre, r.url, r.date]), [['Bourse A', 'https://a.exemple/1', '2026-12-01'], ['Bourse B', 'https://b.exemple/2', undefined]]);
});

test('seuls les mots de la recherche partent : ni profil, ni document, ni discussion', async t => {
  const envois = []; const vrai = globalThis.fetch; t.after(() => { globalThis.fetch = vrai; });
  globalThis.fetch = async (url, o) => { envois.push({ url: String(url), corps: JSON.parse(o.body), entetes: JSON.stringify(o.headers) }); return new Response('non', { status: 403 }); };
  await assert.rejects(L.chercherLibre('bourses en Belgique', { ensemble: 5 }));
  assert.equal(envois.length, L.LIBRES.length);
  for (const e of envois) {
    assert.match(e.url, /^https:\/\//);
    const textes = JSON.stringify(e.corps); assert.ok(textes.includes('bourses en Belgique'));
    const args = e.corps.params?.arguments || e.corps;
    for (const [k, v] of Object.entries(args)) assert.ok(typeof v === 'number' || [v].flat().every(x => x === 'bourses en Belgique'), `${e.url} : ${k}`);
    assert.doesNotMatch(e.entetes, /authorization|cookie|api-key/i);
  }
});

test('DuckDuckGo refuse Léo : la recherche marche quand même, sans Wikipédia pour une question de date', async t => {
  const vrai = globalThis.fetch, vus = []; t.after(() => { globalThis.fetch = vrai; });
  globalThis.fetch = async (url, o) => {
    vus.push(String(url));
    if (/firecrawl/.test(url)) return Response.json({ data: { web: [{ title: 'Bourse MASTER.IN', url: 'https://wbi.exemple/bourse', description: 'Bourse en Belgique, jusqu’au 31 mars 2027' }] } });
    return new Response('robot ?', { status: 403 });
  };
  const etats = [], l = await R.moteurWeb('bourses ouvertes en Belgique', { large: true, encyclopedie: false, noter: x => etats.push(x) });
  assert.ok(l.some(r => r.url === 'https://wbi.exemple/bourse'));
  assert.ok(!l.some(r => /wikipedia/.test(r.url)));
});
