// Des faits en plus, lus dans une encyclopédie (src/animation/faits.mjs), rangés en histoire. Aucun réseau : les articles sont faux (aide-encyclopedie.mjs).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { ARTICLES, EPREUVE, adresses, fait, fauxWiki } from './aide-encyclopedie.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'leo-faits-')), DIR = join(TMP, 'etat');
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison'); process.env.DISLEO_DIR = process.env.MANDAT_DIR = DIR; process.env.MANDAT_RESEAU = 'bonne';
mkdirSync(DIR, { recursive: true }); writeFileSync(join(DIR, 'config.json'), '{"ia":{"fournisseur":"aucune"}}');
const F = await import('../src/animation/faits.mjs'), Sc = await import('../src/animation/scenario.mjs'), At = await import('../src/animation/atelier.mjs'), M = await import('../src/animation/metteur.mjs');
beforeEach(() => { globalThis.fetch = fauxWiki(); adresses.length = 0; });

const cas = q => EPREUVE.find(x => x.question.includes(q)), histoire = l => l.filter(f => !f.reserve && f.role !== 'retenir'), nu = t => t.replace(/[[\]]/g, '');
const gestes = s => s.scenes.map(x => x.tableau?.gestes.map(g => `${g.verbe} ${[g.a, g.b, g.c].filter(Boolean).map(i => x.tableau.acteurs.find(a => a.id === i).dessin).join(' ')}`).join(' ; ') || '');

test('Le vaccin : le microbe entre, se multiplie, le vaccin, les défenses, les anticorps, la mémoire, le retour, la fin', async () => {
  const c = cas('vaccin'), l = await F.enrichir(c), h = histoire(l);
  assert.deepEqual(h.map(f => f.etape), ['entree', 'multiplie', 'vaccin', 'reconnait', 'anticorps', 'memoire', 'retour', 'detruit+fixe']);
  assert.equal(l.find(f => f.role === 'retenir').texte, c.faits[0].texte, 'la réponse de Léo reste, à la fin');
  const g = gestes(Sc.sansCerveau({ ...c, faits: l })); assert.equal(g.length, 10);
  for (const [i, x] of [[0, 'montre corps ; montre virus ; montre syringe'], [1, 'entre virus'], [2, 'attaque virus cellule ; multiplie virus'], [3, 'contient syringe virus-affaibli ; entre virus-affaibli corps'], [4, 'reconnait globule-blanc virus-affaibli'], [5, 'produit globule-blanc anticorps'], [6, 'memorise cellule-memoire virus'], [7, 'entre virus ; reconnait cellule-memoire virus'], [8, 'fixe anticorps virus ; detruit globule-blanc virus'], [9, 'protege syringe corps']]) assert.equal(g[i], x, String(i + 1));
});
test('Les phrases sont exactes, courtes, sourcées ; le numéro d’une page ne change jamais', async () => {
  for (const c of EPREUVE) {
    const l = await F.enrichir(c), pages = new Map(); assert.ok(histoire(l).length <= 8 && histoire(l).length >= 2, c.question);
    for (const f of l) {
      assert.deepEqual([typeof f.n, f.source.n, typeof f.source.titre, typeof f.source.site], ['number', f.n, 'string', 'string']); assert.ok(!pages.has(f.n) || pages.get(f.n) === f.source.url); pages.set(f.n, f.source.url); assert.ok(Sc.adresseSure(f.source.url));
      if (c.faits.some(x => x.texte === f.texte)) continue;
      assert.ok(nu(f.texte).length <= 170, f.texte); const art = Object.values(ARTICLES[f.source.site]).join('\n').replace(/\s+/g, ' '), corps = f.texte.replace(/^\[[^\]]+\]\s*/, '').slice(1).replace(/\.$/, ''); assert.ok(art.includes(corps), `mot pour mot : ${f.texte}`);
      assert.doesNotMatch(f.texte, /^(?:Il |Elle |Ils |Elles |Cela|C[’']est|Ces derniers)(?!(?:existe|y a|faut|est impossible))/u, f.texte);
    }
    const h = histoire(l).map(f => nu(f.texte)); assert.equal(new Set(h).size, h.length, 'sans redite');
  }
});
test('Chaque étape d’un gabarit est soutenue par la phrase qui la montre, et les étapes sont dans l’ordre', async () => {
  const { gabaritDe, soutient } = await import('../src/animation/gabarits.mjs');
  for (const c of EPREUVE) { const g = gabaritDe(`${c.sujet} ${c.question}`), l = await F.enrichir(c); if (!g) continue; const places = histoire(l).filter(f => f.etape).map(f => { const i = g.etapes.findIndex(e => e.id === f.etape.split('+')[0]); assert.ok(soutient(g.etapes[i], nu(f.texte)), f.texte); return i; }); assert.ok(places.length >= 3, `${c.question} : ${places.length} étapes`); assert.deepEqual(places, [...places].sort((a, b) => a - b), c.question); }
});
test('« Il » devient le sujet, entre crochets, seulement quand c’est sûr', () => {
  const art = (titre, texte) => F.phrasesDe({ titre, texte }).map(x => x.texte);
  assert.ok(art('Virus', 'Un virus est un parasite des cellules. Il ne peut pas se multiplier tout seul.').includes('[Le virus] ne peut pas se multiplier tout seul.'));
  assert.ok(art('Inflation', 'Une inflation forte existe. L’inflation est une hausse des prix. Elle fait baisser le pouvoir d’achat.').includes('[L’inflation] fait baisser le pouvoir d’achat.'));
  assert.ok(art('Trou noir', 'Un trou noir est un objet. Les trous noirs sont très lourds. Ils attirent tout ce qui passe à côté.').includes('[Les trous noirs] attirent tout ce qui passe à côté.'));
  for (const [t, x] of [['Virus', 'Un virus rencontre un globule blanc dans le sang. Il est détruit en quelques heures.'], ['Virus', 'Le docteur arrive dans la chambre du malade. Il se multiplie très vite dans le corps.'], ['Virus', 'Un virus est très petit et léger. Elle mesure sa taille au microscope.']]) assert.ok(!art(t, x).some(p => /^\[|^Il |^Elle /.test(p)), x);
  assert.equal(Sc.sansCerveau({ question: 'q ?', faits: [{ ...fait('[Le virus] ne peut pas se multiplier tout seul.'), rang: 0 }, { ...fait('Le virus entre dans la cellule.'), rang: 1 }] }).scenes[1].texte, 'Le virus ne peut pas se multiplier tout seul.', 'la phrase dite n’a pas de crochets');
});
test('seule : une phrase qui ne se comprend pas sans la précédente est laissée', () => {
  for (const t of ['Il ne peut pas se multiplier sans cellule.', 'Cette phase s’appelle la phase claire.', 'Le système immunitaire le détruit très vite.', 'Celui-ci sera reconnu par le corps.', 'Quand elle sort, elle devient plus froide.', 'Voir aussi l’article sur la grippe.', 'Sur la photo, le volcan est en éruption.', 'Pourquoi le ciel est-il bleu le matin ?', 'Trop court.', `Une phrase ${'très '.repeat(40)}longue.`, 'Le volcan (en Italie est très connu des touristes.']) assert.equal(F.seule(t), false, t);
  for (const t of ['Il existe deux sortes de volcans sur la Terre.', 'Le magma monte vers la surface de la Terre.', 'Quand un microbe entre dans le corps, les globules blancs le reconnaissent.', 'Cette eau rejoint alors la mer par les rivières.']) assert.equal(F.seule(t), true, t);
});
test('Privé, ou hors ligne : aucun appel réseau, les faits de la réponse tels quels', async () => {
  const c = cas('vaccin'); assert.equal(await F.enrichir({ ...c, prive: true }), c.faits); assert.equal(await F.enrichir({ question: 'comment soigner la maladie de Paul Mbarga ?', faits: c.faits }), c.faits); assert.equal(await F.enrichir({ question: 'mon vaccin contre la grippe ?', faits: c.faits }), c.faits);
  process.env.MANDAT_RESEAU = 'hors-ligne'; try { assert.equal(await F.enrichir(c), c.faits); } finally { process.env.MANDAT_RESEAU = 'bonne'; }
  assert.deepEqual(adresses, []);
  const etapes = [], Fl = await import('../src/flux.mjs'); await Fl.avecFlux({ surEtape: e => etapes.push(e.texte) }, () => At.proposer({ ...c, prive: true })); assert.deepEqual(adresses, []); assert.ok(!etapes.some(t => /étapes/.test(t)));
});
test('Seulement les deux encyclopédies, en lecture ; le sujet part, jamais la question entière ni les faits', async () => {
  await F.enrichir(cas('vaccin')); assert.ok(adresses.length >= 4 && adresses.length <= 10); for (const a of adresses) { const u = new URL(a); assert.ok(F.SITES.some(s => s.site === u.hostname)); assert.equal(u.pathname, '/w/api.php'); assert.doesNotMatch(decodeURIComponent(a), /fonctionne|prépare/); }
  assert.ok(adresses[0].includes('fr.vikidia.org'), 'Vikidia d’abord');
});
test('Panne, page absente, réponse abîmée ou énorme : on continue avec les faits de la réponse', async () => {
  const c = cas('vaccin'), refus = [];
  for (const f of [async () => { throw new TypeError('fetch failed'); }, async () => new Response('non', { status: 503 }), async () => new Response('<html>pas du json'), async () => Response.json({ query: { pages: [{ title: 'x', missing: true }] } }), async () => Response.json({}), async () => new Response('x'.repeat(F.TAILLE_MAX + 10))]) { globalThis.fetch = f; assert.equal(await F.enrichir({ ...c, noter: (...x) => refus.push(x) }), c.faits); }
  assert.ok(refus.length); globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
  const v = await At.proposer(c); assert.ok(v.scenario.scenes.length >= 4); assert.deepEqual(v.scenario.sources.map(s => s.site), ['site1.exemple', 'site2.exemple']);
});
test('Un titre qui ne tombe pas juste : le wiki cherche, et un titre hors sujet est refusé', async () => {
  assert.equal(F.titreProbable('Comment fonctionne un aimant ?'), 'Aimant'); assert.equal(F.titreProbable('C’est quoi l’inflation ?'), 'Inflation'); assert.equal(F.titreProbable('', 'la Révolution française'), 'Révolution française');
  const l = await F.enrichir({ question: 'Comment les aimants attirent-ils le fer ?', faits: [fait('Un aimant a deux pôles.')] }); assert.ok(l.some(f => /wiki\/Aimant$/.test(f.source.url)), JSON.stringify(l.map(f => f.source.url)));
  adresses.length = 0; const m = [fait('Un xylophage mange du bois.')]; assert.equal(await F.enrichir({ question: 'Qu’est-ce qu’un xylophage ?', faits: m }), m);
});
test('Un wiki sans l’extension « extraits » : la page mise en forme sert à la place', async () => {
  globalThis.fetch = async u => { const p = new URL(u).searchParams; return Response.json(p.get('action') === 'parse' ? { parse: { title: 'Aimant', text: '<style>.x{}</style><h2>Rôle</h2><p>Un aimant est un objet qui attire le <a href="/x">fer</a>.</p><p>La boussole contient un petit aimant qui montre le nord.</p><script>alert(1)</script>' } } : { query: { pages: [{ title: 'Aimant' }] } }); };
  const a = await F.lireArticle(F.SITES[0], 'Aimant'); assert.match(a.texte, /^== Rôle ==\nUn aimant est un objet qui attire le fer\./); assert.doesNotMatch(a.texte, /alert|<|\.x/);
});
test('proposer : les étapes annoncées, l’histoire en dix scènes au plus ; refaire et une phrase changée suivent', async () => {
  const etapes = [], Fl = await import('../src/flux.mjs'), c = cas('volcan'), v = await Fl.avecFlux({ surEtape: e => etapes.push(e.texte) }, () => At.proposer(c)), s = v.scenario, id = s.id;
  assert.ok(etapes.includes('Je cherche les étapes…') && etapes.some(t => /^\d+ étapes trouvées$/.test(t))); assert.ok(s.scenes.length >= 8 && s.scenes.length <= 10); assert.ok(s.scenes.every(x => x.tableau)); assert.equal(s.scenes[2].court, 'Le magma attend dans un réservoir');
  for (const x of s.scenes.slice(1)) { assert.equal(x.modifie, undefined, x.texte); assert.ok(s.sources.some(y => y.n === x.fait.n)); assert.ok(x.court.length <= 38); }
  // Une phrase changée : son tableau suit les mots, la marque aussi ; la phrase d'origine remise rend le tableau d'origine.
  const i = 3, avant = s.scenes[i]; let r = At.modifier(id, { scene: i, texte: 'La pluie tombe des nuages.' }); assert.deepEqual(r.scenario.scenes[i].tableau.gestes.map(g => g.verbe), ['descend']); assert.notEqual(r.marque, v.marque); assert.deepEqual(r.scenario.scenes[i + 1], s.scenes[i + 1]);
  r = At.modifier(id, { scene: i, texte: avant.texte }); assert.deepEqual(r.scenario.scenes[i], avant); assert.equal(r.marque, v.marque);
  // Une page ne peut pas glisser son propre tableau.
  r = At.modifier(id, { scenes: s.scenes.map((x, k) => ({ ...x, de: k, tableau: { monde: 'enfer', acteurs: [], gestes: [] } })) }); assert.deepEqual(r.scenario.scenes, s.scenes);
  const n = await At.refaire(id); assert.notDeepEqual(n.scenario.scenes, s.scenes, 'une autre phrase lue pour une étape'); assert.ok(n.scenario.scenes.every(x => x.tableau)); assert.deepEqual(n.scenario.scenes.map(x => x.court).slice(1, 5), s.scenes.map(x => x.court).slice(1, 5), 'les mêmes étapes');
  assert.ok(existsSync(join(DIR, 'animations', `${id}.json`)));
});
test('Un ancien scénario sans tableau se lit, garde sa marque et ne change pas tout seul', async () => {
  const v = await At.proposer({ ...cas('aimant'), prive: true }), id = v.scenario.id, f = join(DIR, 'animations', `${id}.json`), a = At.lire(id); for (const x of a.scenario.scenes) delete x.tableau; for (const o of a.origines) delete o.tableau; writeFileSync(f, JSON.stringify(a));
  const vieux = At.vue(At.lire(id)); assert.ok(vieux.scenario.scenes.every(x => !('tableau' in x))); assert.equal(At.modifier(id, { format: 'haut' }).scenario.scenes[0].tableau, undefined); assert.equal(At.modifier(id, { format: 'large' }).marque, vieux.marque);
  assert.equal(At.pageAutonome(vieux.scenario).match(/<script>/g).length, 2, 'sans tableau : la page d’avant'); assert.deepEqual(At.dessinsUtiles(vieux.scenario), {});
});
test('La page seule : le moteur des tableaux et seulement les dessins montrés, impossibles à casser', async () => {
  const s = Sc.sansCerveau({ ...cas('aimant') }), h = At.pageAutonome(s, { moteur: 'var a=1;', scenes: 'globalThis.LeoScene={ajouterDessins(d){this.d=d}};var x="</script><!--";' });
  assert.equal(h.match(/<script>/g).length, 4); assert.equal(h.match(/<\/script>/g).length, 4); assert.ok(h.indexOf('LeoScene=') < h.indexOf('var a=1;'), 'chargé avant animation.js'); assert.ok(Object.keys(At.dessinsUtiles(s)).every(d => M.dessinsDe(s.scenes).includes(d)));
  assert.equal(At.pageAutonome(s, { moteur: 'var a=1;', scenes: '' }).match(/<script>/g).length, 2, 'moteur des tableaux absent : comme avant');
});

// ---------- Le cerveau ----------
test('Le cerveau ne redit que les faits qui en ont besoin, sans perdre l’ordre ; une phrase fausse laisse le fait', async () => {
  // Un mécanisme connu : toutes ses étapes sont déjà simples, le cerveau n'est pas dérangé pour elles.
  const v = cas('vaccin'), fv = await F.enrichir(v); let demandes = ''; const sv = await Sc.ecrireScenario({ ...v, faits: fv, rediger: async q => { demandes += q; return ''; } }); assert.doesNotMatch(demandes, /globules blancs fabriquent/); assert.ok(sv.scenes.filter(x => x.dit).length >= 4);
  // Un sujet imprévu : il redit les faits, dans l'ordre.
  const c = cas('aimant'), faits = await F.enrichir(c), base = Sc.sansCerveau({ ...c, faits }), vus = [], k = base.scenes.findIndex(x => /boussole/.test(x.texte)); assert.ok(k > 1);
  const s = await Sc.ecrireScenario({ ...c, faits, noter: (r, p) => vus.push([r, p]), rediger: async q => { if (!/Faits vérifiés/.test(q)) return null; const n = q.split('\n').findIndex(x => /^\d+\. .*boussole/.test(x)), num = Number(q.split('\n')[n].split('.')[0]); return JSON.stringify({ scenes: [{ fait: num, phrase: 'La boussole a une aiguille qui montre le nord.' }, { fait: 1, phrase: 'L’aimant attire 12 clous.' }], retenir: '' }); } });
  assert.deepEqual(s.scenes.map(x => x.fait?.texte), base.scenes.map(x => x.fait?.texte)); assert.equal(s.scenes[k].texte, 'La boussole a une aiguille qui montre le nord.'); assert.equal(s.scenes[1].texte, base.scenes[1].texte); assert.ok(vus.some(([r]) => r === 'nombre'));
  assert.deepEqual(Sc.lots([1, 2, 3, 4, 5, 6, 7, 8, 9]), [[1, 2, 3, 4, 5], [6, 7, 8, 9]]); assert.deepEqual(Sc.lots([1, 2, 3, 4]), [[1, 2, 3, 4]]); assert.deepEqual(Sc.lots([]), []);
});
test('La petite demande d’images : listes fermées, réponse vérifiée, version calme sinon', async () => {
  const faits = [fait('Le castor aménage un étang avec du bois.', 1), fait('Le requin frôle le poisson et le croque souvent.', 2)], demander = async rep => { let q = ''; const vus = [], s = await Sc.ecrireScenario({ question: 'les castors ?', faits, noter: (r, p) => vus.push([r, p]), rediger: async c => { if (/Faits vérifiés/.test(c)) return JSON.stringify({ scenes: [{ fait: 1, phrase: faits[0].texte }], retenir: '' }); q = c; return JSON.stringify({ scenes: rep }); } }); return { s, q, vus }; };
  let x = await demander([{ a_qui: 'bois', b_fait: 'monte', c_quoi: 'rien' }]); assert.match(x.q, /jamais des ordres/); assert.match(x.q, /castor, bois/); assert.ok(M.prudent(x.s.scenes[1].tableau), 'la phrase ne dit pas « monte »'); assert.ok(x.vus.some(([r]) => r === 'image'));
  x = await demander([{ a_qui: 'castor', b_fait: 'relie', c_quoi: 'bois' }]); assert.deepEqual(x.s.scenes[1].tableau.gestes.map(g => g.verbe), ['relie']);
  for (const rep of [[{ a_qui: 'dragon', b_fait: 'relie', c_quoi: 'bois' }], [{ a_qui: 'castor', b_fait: 'constructor', c_quoi: 'bois' }], [{}], 'x', null]) assert.ok(M.prudent((await demander(rep)).s.scenes[1].tableau));
});
test('Une page énorme ou mal fermée se lit vite', async () => {
  const { dansLeTemps } = await import('./aide-vitesse.mjs');
  assert.equal(F.enTexte('<h2>Fabrication</h2><table><tr><td>x</td></tr></table><p class="a">Le miel est <b>sucré</b> &amp; doré<sup>1</sup>. Il plaît.</p><ul><li>Il se conserve longtemps.</li></ul>'), '== Fabrication ==\nLe miel est sucré & doré . Il plaît.\nIl se conserve longtemps.');
  for (const m of ['<p>', '<table', '<p>a</p', '<li <', '<p>a</p>']) { const page = m.repeat(Math.ceil(700_000 / m.length)); dansLeTemps(() => F.enTexte(page), 1500, m); }
  const points = 'Le miel. '.repeat(7000); dansLeTemps(() => F.phrasesDe({ titre: 'Miel', texte: points }), 1500); dansLeTemps(() => F.phrasesDe({ titre: 'Miel', texte: '. '.repeat(30_000) }), 1500);
});
