// Le moteur de scènes (public/animation-scene.js) : chaque monde, geste et dessin se dessine à tout instant, toujours pareil.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..'), lire = (...p) => readFileSync(join(RACINE, ...p), 'utf8'), SCENE = lire('public', 'animation-scene.js'), MOTEUR = lire('public', 'animation.js');
// La même fausse toile que page-animation.test.mjs : elle note chaque trait et refuse tout nombre impossible. couleurs : tout ce qui est peint.
function toile() {
  const notes = [], couleurs = new Set(), etat = { globalAlpha: 1 }, pile = [];
  const ctx = new Proxy(etat, { get: (o, k) => k === 'measureText' ? t => ({ width: String(t).length * 14 }) : k in o ? o[k] : (...a) => { for (const x of a) if (typeof x === 'number' && !Number.isFinite(x)) throw new Error(`${String(k)}(${a})`); if ((k === 'arc' && a[2] < 0) || (k === 'ellipse' && (a[2] < 0 || a[3] < 0))) throw new Error(`rayon négatif : ${String(k)}(${a})`); if (k === 'save') pile.push(1); if (k === 'restore') { assert.ok(pile.length, 'restore sans save'); pile.pop(); } notes.push([k, ...a.filter(x => typeof x !== 'object')]); }, set: (o, k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${String(k)} = ${v}`); if (/Style$/.test(k)) couleurs.add(v); o[k] = v; notes.push([k, v]); return true; } });
  return { ctx, notes, couleurs, pile };
}
function charger() { const c = vm.createContext({ Path2D: class { constructor(d) { this.d = d; } }, URL }); vm.runInContext(SCENE, c); vm.runInContext(MOTEUR, c); return { S: c.LeoScene, A: c.LeoAnimation }; }
const rvb = f => { const h = /^#([0-9a-f]{6})$/i.exec(f), m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(f); return h ? [0, 2, 4].map(i => parseInt(h[1].slice(i, i + 2), 16)) : m ? m.slice(1, 4).map(Number) : null; };
const interdite = f => { const c = rvb(f); if (!c) return false; const [r, g, b] = c; return b > g + 45 && r > g + 25 || r > 225 && g > 195 && b < 90; };
const LISTE = ['coeur', 'piston', 'electron', 'estomac', 'eolienne', 'pyramide', 'bloc', 'chrysalide', 'refrigerateur', 'virus', 'virus-affaibli', 'morceau-de-virus', 'bacterie', 'anticorps', 'globule-blanc', 'globule-rouge', 'cellule', 'cellule-malade', 'cellule-memoire', 'corps', 'eau', 'dioxyde', 'oxygene', 'sucre', 'atome', 'magma', 'bulles', 'roche', 'etiquette-prix', 'panier', 'trou-noir', 'rayon', 'neurone', 'onde', 'chaleur', 'foule', 'vapeur'];
const MONDES = ['corps', 'sang', 'nature', 'ciel', 'mer', 'sousterre', 'espace', 'ville', 'marche', 'maison', 'labo', 'usine', 'ecole', 'neutre'];
const VERBES = ['montre', 'entre', 'sort', 'avance', 'monte', 'descend', 'grandit', 'retrecit', 'multiplie', 'disparait', 'attaque', 'detruit', 'fixe', 'mange', 'bloque', 'protege', 'reconnait', 'memorise', 'produit', 'contient', 'transforme', 'donne', 'relie', 'attire', 'tourne', 'circule', 'chauffe', 'refroidit', 'augmente', 'diminue', 'compare', 'explose', 'casse'];
const trie = l => JSON.stringify([...l].sort()), tableau = (monde, verbe, dessins = ['virus', 'cellule', 'anticorps'], n = 1) => ({ monde, acteurs: dessins.map((dessin, i) => ({ id: 'abcd'[i], dessin, nom: `Acteur ${i + 1}`, n: i ? 1 : n })), gestes: [{ verbe, a: 'a', b: 'b', c: 'c' }] });

test('les mondes, les gestes et les dessins sont exactement ceux du contrat', () => {
  const { S } = charger(); assert.equal(trie(S.MONDES), trie(MONDES)); assert.equal(trie(S.VERBES), trie(VERBES)); assert.equal(trie(S.MAISON), trie(LISTE));
});

test('chaque geste dans chaque monde se dessine, dans les deux formes, avant, pendant et après, sans nombre impossible', () => {
  const { S } = charger(); let k = 0;
  for (const m of S.MONDES) for (const v of S.VERBES) { const haut = k++ % 2 === 1, [L, H] = haut ? [720, 1280] : [1280, 720], t = tableau(m, v, undefined, k % 3 ? 1 : 6); for (const u of [0, .3, 1.1, 1.7, 2.4, 3.2, 4.4, 6]) { const { ctx, notes, pile } = toile(); S.dessiner(ctx, L, H, u, 6, t, { t: 20 + u, haut }); assert.ok(notes.length > 60, `${m} ${v} ${u}`); assert.equal(pile.length, 0, `${m} ${v} : la toile est rendue comme on l’a trouvée`); } }
});

test('l’effet de chaque geste reste visible à la fin, et on voit une différence avec le début', () => {
  const { S } = charger(), image = (v, u) => { const { ctx, notes } = toile(); S.dessiner(ctx, 1280, 720, u, 6, tableau('neutre', v), { t: 5 }); return JSON.stringify(notes); };
  for (const v of S.VERBES) assert.notEqual(image(v, .34), image(v, 5.9), v);
});

test('un geste sans sa cible, un acteur, un geste ou un monde inconnu : jamais une erreur', () => {
  const { S } = charger(); for (const v of S.VERBES) for (const g of [{ verbe: v, a: 'a' }, { verbe: v, a: 'a', b: 'corps' }, { verbe: v, a: 'a', b: 'a', c: 'a' }, { verbe: v, a: 'zz', b: 'a' }, { verbe: v }]) for (const u of [.2, 2, 5]) S.dessiner(toile().ctx, 1280, 720, u, 5, { monde: 'corps', acteurs: [{ id: 'a', dessin: 'dessin-inconnu', nom: 'X' }], gestes: [g] });
  for (const t of [{}, { monde: 'lune' }, { monde: 'constructor', acteurs: [], gestes: [] }, { acteurs: [{ id: 'a', dessin: 'toString', nom: '' }], gestes: [{ verbe: 'valueOf', a: 'a' }] }, { monde: 'mer', acteurs: Array.from({ length: 7 }, (_, i) => ({ id: `x${i}`, dessin: 'eau', nom: 'L’eau de la mer salée', n: 99 })), gestes: [] }]) S.dessiner(toile().ctx, 720, 1280, 2, 5, t);
});

test('chaque dessin de la maison se dessine, sans violet ni jaune vif (même teinté), et le même instant donne la même image', () => {
  const { S } = charger();
  for (const d of S.MAISON) { const image = t => { const { ctx, notes, couleurs } = toile(); S.objet(ctx, d, t); return [JSON.stringify(notes), couleurs]; }; for (const t of [0, .7, 3.3, 12]) { const [n, c] = image(t); assert.ok(n.length > 200, d); assert.equal(n, image(t)[0], d); assert.deepEqual([...c].filter(interdite), [], d); } }
  for (const v of S.VERBES) for (const m of ['corps', 'espace', 'marche']) { const t = tableau(m, v, ['globule-blanc', 'virus', 'eau']), image = u => { const { ctx, notes, couleurs } = toile(); S.dessiner(ctx, 1280, 720, u, 6, t, { t: u }); assert.deepEqual([...couleurs].filter(interdite), [], `${m} ${v}`); return JSON.stringify(notes); }; assert.equal(image(2.2), image(2.2), v); }
  assert.deepEqual([...SCENE.matchAll(/#[0-9a-f]{6}\b/gi)].map(x => x[0]).filter(interdite), []);
});

test('les dessins libres : demandés par leur nom, dessinés dès qu’ils arrivent, et jamais à la place des nôtres', () => {
  const { S } = charger(), t = tableau('labo', 'montre', ['syringe', 'virus', 'syringe']); assert.equal(JSON.stringify(S.noms(t)), '["syringe"]'); assert.equal(JSON.stringify(S.noms(null)), '[]');
  const textes = () => { const { ctx, notes } = toile(); S.objet(ctx, 'syringe', 0); return notes.filter(n => n[0] === 'fillText').map(n => n[1]); }; assert.deepEqual(textes(), ['syringe'], 'pas encore là : une pastille avec son nom');
  S.ajouterDessins({ syringe: [['#0074ba', 'M0 0h4v4z'], ['#00a6ed', 'M2 2h4v4z', .5, 1]], virus: [['#ff0000', 'M0 0z']] }); assert.deepEqual(textes(), []); const { ctx, couleurs } = toile(); S.objet(ctx, 'virus', 0); assert.ok(!couleurs.has('#ff0000')); S.ajouterDessins(null);
});

test('le même acteur repart de sa place d’avant, et ce qui a été collé reste collé', () => {
  const { S } = charger(), v = { id: 'v', dessin: 'virus', nom: 'Le virus' }, a = { id: 'a', dessin: 'anticorps', nom: 'Les anticorps', n: 6 }, un = { monde: 'corps', acteurs: [v, { id: 'c', dessin: 'cellule', nom: 'Une cellule' }], gestes: [{ verbe: 'attaque', a: 'v', b: 'c' }] }, w = (t, u, o) => S.dessiner(toile().ctx, 1280, 720, u, 6, t, o).S;
  const fin = w(un, 6, {}).v, debut = w({ ...un, gestes: [{ verbe: 'montre', a: 'v' }] }, 0, { avant: un }).v; assert.ok(Math.hypot(fin.x - debut.x, fin.y - debut.y) < 2, `${fin.x},${fin.y} → ${debut.x},${debut.y}`);
  const colle = { monde: 'corps', acteurs: [a, v], gestes: [{ verbe: 'fixe', a: 'a', b: 'v' }] }, suite = w({ monde: 'corps', acteurs: [a, v], gestes: [{ verbe: 'montre', a: 'v' }] }, 5, { avant: colle }); assert.equal(suite.a.colle, 'v'); assert.ok(Math.hypot(suite.a.x - suite.v.x, suite.a.y - suite.v.y) < 1);
  assert.equal(w({ ...un, monde: 'sang' }, 0, { avant: un }).v.deja, false, 'autre monde : on recommence');
});

test('les noms : jamais l’un sur l’autre à la fin d’un geste, jamais coupés, ni sous Léo ni sous le texte', () => {
  const { S } = charger();
  for (const [L, H] of [[1280, 720], [720, 1280]]) for (const n of [1, 2, 3, 4]) for (const m of ['corps', 'nature']) { const t = { monde: m, acteurs: ['virus', 'cellule', 'globule-blanc', 'bacterie'].slice(0, n).map((dessin, i) => ({ id: 'abcd'[i], dessin, nom: ['Le virus', 'Une cellule', 'Le globule blanc', 'Une bactérie'][i] })), gestes: [{ verbe: 'montre', a: 'a' }] };
    const { ctx, notes } = toile(); S.dessiner(ctx, L, H, 5, 6, t, { t: 5 }); const noms = notes.filter(x => x[0] === 'fillText' && /^(Le |Une )/.test(x[1])), Z = S.zone(L, H, H > L); assert.ok(noms.length >= n, `${n} noms`);
    for (const [, s, x, y] of noms) { assert.ok(x - s.length * 7 >= 0 && x + s.length * 7 <= L, `${s} coupé (${x})`); assert.ok(y > Z.y - 20 && y < Z.y + Z.h + 14, `${s} hors de la zone (${y})`); }
    for (let i = 0; i < noms.length; i++) for (let j = 0; j < i; j++) { const [, s, x, y] = noms[i], [, r, X, Y] = noms[j]; assert.ok(Math.abs(y - Y) > 27 || Math.abs(x - X) > (s.length + r.length) * 7 - 2, `${s} sur ${r} (${L})`); } }
});

test('dans le film : le tableau remplace l’ancien dessin, l’histoire continue sans rideau dans le même monde, et le texte reste lisible', () => {
  const { A } = charger(), s = (monde, plus = {}) => ({ qui: 'leo', action: 'explique', decor: 'labo', objet: 'loupe', texte: 'Le virus entre dans la cellule.', court: 'Il entre', chiffre: '2 jours', fait: { n: 1, texte: 'x' }, tableau: tableau(monde, 'entre'), ...plus });
  const film = { titre: 'Un essai', format: 'large', sources: [{ n: 1, url: 'https://a.org/x', titre: 'A', site: 'a.org' }], scenes: [s('nature', { tableau: tableau('nature', 'montre', ['corps']) }), s('corps', { qui: 'humain' }), s('corps', { qui: 'robot' }), s('labo'), { ...s('labo'), tableau: undefined }] };
  for (const format of ['large', 'haut']) { const f = { ...film, format }, pl = A.plan(f), [L, H] = A.TAILLES[format]; for (const p of pl.scenes) for (const t of [p.debut + .01, p.debut + .3, p.voix + .8, p.finVoix, p.fin - .2, p.fin - .01]) { const { ctx, notes, pile } = toile(); A.dessiner(ctx, L, H, t, f, pl); assert.equal(pile.length, 0); assert.ok(notes.length > 50); } }
  const pl = A.plan(film), mots = t => { const { ctx, notes } = toile(); A.dessiner(ctx, 1280, 720, t, film, pl); return notes; }, dit = t => mots(t).filter(n => n[0] === 'fillText').map(n => n[1]).join(' ');
  assert.match(dit(pl.scenes[1].voix + 1), /Dessin simplifié/); assert.match(dit(pl.scenes[1].voix + 1), /Source 1 · a\.org/); assert.match(dit(pl.scenes[1].voix + 1), /Acteur 2/); assert.doesNotMatch(dit(pl.scenes[4].voix + 1), /Dessin simplifié/, 'sans tableau : l’ancien dessin');
  // le rideau est le seul à peindre un pan de nuage de cette couleur, aussi haut que l'image
  const rideau = t => { const n = mots(t); return n.some((x, i) => x[0] === 'fillRect' && x[4] === 720 && n.slice(0, i).reverse().find(y => y[0] === 'fillStyle')?.[1] === '#f1f5f6'); };
  assert.equal(rideau(pl.scenes[1].fin), false, 'même monde : pas de rideau'); assert.equal(rideau(pl.scenes[0].fin), false, 'on plonge dans le corps'); assert.equal(rideau(pl.scenes[2].fin), true, 'autre monde : les nuages');
});

test('animation-scene.js : ni réseau, ni hasard, ni horloge, ni écriture HTML (il est aussi collé dans la page autonome)', () => {
  const code = SCENE.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document|window|\beval\(|new Function|fetch\(|XMLHttp|import\b|https?:|Math\.random|\bDate\b|performance|shadowBlur|\.filter\s*=/.test(code)); assert.ok(!/<\/script|<!--/i.test(SCENE));
});

test('ce que montre le vaccin reste visible dans la loupe, puis part de là vers le corps', () => {
  const { S } = charger(), t = { monde: 'neutre', acteurs: [{ id: 's', dessin: 'syringe', nom: 'Vaccin' }, { id: 'v', dessin: 'virus-affaibli', nom: 'Virus affaibli', n: 3 }, { id: 'c', dessin: 'corps', nom: 'Corps' }], gestes: [{ verbe: 'contient', a: 's', b: 'v' }, { verbe: 'entre', a: 'v', b: 'c' }] };
  const w = u => S.dessiner(toile().ctx, 1280, 720, u, 8, t, { t: u, voix: [.5, 7.5] }).S.v, dans = w(3.6), fin = w(7.9); assert.ok(dans.dansLoupe && dans.a > .9 && dans.x < 900, 'dans la loupe'); assert.ok(!fin.dansLoupe && fin.dedans === 'c', 'puis dans le corps');
});

test('rien de faux dans le décor : un volcan sous terre seulement si l’histoire en parle, un trou noir ne rend rien, et des microbes (pas des cailloux) frappent au corps', () => {
  const { S } = charger(), couleurs = (t, u = 5.5) => { const f = toile(); S.dessiner(f.ctx, 1280, 720, u, 6, t, { t: u }); return f.couleurs; };
  assert.ok(!couleurs(tableau('sousterre', 'descend', ['droplet'])).has('#dd6d38'), 'pas de magma sous la pluie'); assert.ok(couleurs(tableau('sousterre', 'monte', ['magma'])).has('#dd6d38'));
  const w = (t, u) => S.dessiner(toile().ctx, 1280, 720, u, 6, t, { t: u }).S; assert.ok(w(tableau('espace', 'attire', ['trou-noir', 'rayon']), 5.8).b.a < .05); assert.ok(w(tableau('espace', 'attire', ['earth', 'star']), 5.8).b.a > .9);
  assert.ok(couleurs(tableau('neutre', 'protege', ['syringe', 'corps']), 5.2).has('#c4533f') || couleurs(tableau('neutre', 'protege', ['syringe', 'corps']), 5.2).size > 20);
});
