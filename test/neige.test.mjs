// La neige vivante de l'accueil : les calculs (tas, raclage, éboulement), le climat d'Ottawa, et le branchement dans la page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { climat, comprendre, oublier, ADRESSE, SOURCE } from '../src/climat.mjs';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const html = lire('public/tableau.html'), moteur = lire('public/neige.js');
const { Neige } = (() => { const s = vm.createContext({ console, Math, performance }); vm.runInContext(moteur, s); return s; })();
const { Tas, versSol, prochainNiveau, NIVEAUX } = Neige.calcul;
const tas = o => new Tas({ x: 0, large: 200, profond: 80, pas: 5, rangs: 17, max: 20, ...o });

// ---------- Les tas ----------
test('neige : racler enlève la neige sous le curseur, pas ailleurs', () => {
  const t = tas(); t.remplir(1); const avant = t.volume(), loin = t.hauteur(180, 40);
  const enleve = t.racler(60, 40, 20, 1);
  assert.ok(enleve > 0); assert.ok(t.hauteur(60, 40) < .01, 'dégagé au centre'); assert.equal(t.hauteur(180, 40), loin);
  assert.ok(Math.abs(avant - enleve - t.volume()) < 1, 'le volume rendu est le volume enlevé');
});
test('neige : la neige qui tombe rebouche la trace', () => {
  const t = tas(); t.remplir(1); const h = t.hauteur(60, 40); t.racler(60, 40, 20, 1);
  for (let i = 0; i < 600; i++) t.recharger(.5, 46);
  assert.ok(t.hauteur(60, 40) > h * .95);
});
test('neige : un tas trop raide s’éboule sans perdre de neige', () => {
  const t = tas(); t.poser(100, 40, 12, 9000); const v = t.volume(), sommet = t.hauteur(100, 40);
  t.agite = 400; for (let i = 0; i < 400; i++) t.ebouler();
  assert.ok(t.hauteur(100, 40) < sommet); assert.ok(Math.abs(t.volume() - v) < v * .001);
  assert.ok(t.h.every(x => x >= 0 && Number.isFinite(x)));
});
test('neige : un tas ne monte jamais sans fin', () => {
  const t = tas(); for (let i = 0; i < 500; i++) t.poser(100, 40, 20, 5000);
  assert.ok(Math.max(...t.h) <= 20 * 1.7 + .001);
  const u = tas(); u.remplir(1); const haut = Math.max(...u.h); u.poser(100, 40, 20, 5000, .1); // un plafond plus bas que le tas n'enlève rien
  assert.ok(Math.max(...u.h) >= haut - .001);
});
test('neige : le curseur au-dessus du sol ne touche pas le sol', () => {
  const sol = tas({ sol: true }); sol.y = 500; sol.remplir(1);
  assert.equal(versSol(sol, 100, 300), null); assert.equal(versSol(sol, -50, 520), null);
  const z = versSol(sol, 100, 515); assert.ok(z >= 0 && z <= sol.profond);
  sol.recul = new Float32Array(sol.nx).fill(80); assert.equal(versSol(sol, 100, 505), null, 'le sol a reculé devant le texte');
});
test('neige : le dessin s’allège si le PC peine, et finit immobile plutôt que lent', () => {
  assert.equal(prochainNiveau(0, 16), 0); assert.equal(prochainNiveau(0, 30), 1); assert.equal(prochainNiveau(0, 200), NIVEAUX.length - 1);
  assert.equal(prochainNiveau(NIVEAUX.length - 1, 40), NIVEAUX.length - 1); assert.equal(prochainNiveau(NIVEAUX.length - 1, 90), NIVEAUX.length); assert.equal(prochainNiveau(NIVEAUX.length, 500), NIVEAUX.length);
});
test('neige : un écran à 30 images par seconde n’est pas un PC lent', () => {
  assert.equal(prochainNiveau(0, 33.3, 33.3), 0); assert.equal(prochainNiveau(0, 60, 33.3), 1, 'mais un vrai ralentissement compte toujours');
});
// Le vrai moteur, avec un faux dessin et un temps commandé à la main.
function moteurFaux(reduit = false) {
  let t = 1000, suite = [], minuteries = [], images = 0;
  const gl = new Proxy({ isContextLost: () => false, getShaderParameter: () => true, getProgramParameter: () => 0, getActiveUniform: () => ({ name: 'x' }), clear: () => { images++; } }, { get: (o, k) => k in o ? o[k] : /^[A-Z]/.test(String(k)) ? 1 : () => ({}) });
  const cv = { width: 0, height: 0, getContext: () => gl, addEventListener() {} };
  const s = vm.createContext({ console, Math, performance: { now: () => t }, window: { devicePixelRatio: 1 }, document: { hidden: false, addEventListener() {} },
    requestAnimationFrame: f => (suite.push(f), suite.length), cancelAnimationFrame: () => { suite = []; }, clearTimeout: id => { minuteries = minuteries.filter(m => m.id !== id); }, setTimeout: (f, ms) => { const id = Math.random(); minuteries.push({ id, f, a: t + ms }); return id; } });
  vm.runInContext(moteur, s); const N = s.Neige; assert.equal(N.demarrer(cv), true); N.regler({ tombe: !reduit, reduit });
  const plan = (l = 1100, h = 768) => ({ largeur: l, hauteur: h, saisie: { x: (l - 760) / 2, y: h - 79, l: 760, h: 62, r: 24 }, cartes: [], textes: [], colonne: { x: (l - 760) / 2, l: 760, bas: 500 } });
  N.placer(plan());
  const passer = (sec, pas = 16.7) => { const fin = t + sec * 1000; while (t < fin) { t += pas; for (const m of minuteries.filter(m => m.a <= t)) { minuteries = minuteries.filter(x => x !== m); m.f(); } const q = suite; suite = []; for (const f of q) f(t); } };
  return { N, plan, passer, get images() { return images; }, get maintenant() { return t; } };
}
const casser = (m, b) => { const [x, y] = b.ecran[0]; for (let i = 0; i <= 6; i++) m.N.pointeur(x - 60 + i * 20, y, m.maintenant + i * 16); };
test('neige : deux bonshommes se forment, un coup de curseur en casse un, il se refait', () => {
  const m = moteurFaux(); m.passer(27); assert.equal(m.N.etat().bonshommes.filter(b => b.complet).length, 2);
  casser(m, m.N.etat().bonshommes[0]); assert.equal(m.N.etat().bonshommes.length, 1); assert.ok(m.N.etat().grumeaux > 5);
  m.passer(45); assert.equal(m.N.etat().bonshommes.length, 2);
});
test('neige : changer la taille de la fenêtre garde les bonshommes et la neige', () => {
  const m = moteurFaux(); m.passer(27); const v = m.N.etat().tas[0].volume;
  m.N.placer(m.plan(1100, 700)); assert.equal(m.N.etat().bonshommes.length, 2); m.N.placer(m.plan(1300, 700)); assert.equal(m.N.etat().bonshommes.length, 2);
  m.N.placer(m.plan(0, 0)); m.passer(1); assert.equal(m.N.etat().bonshommes.length, 2); assert.ok(m.N.etat().tas[0].volume > v * .9);
  for (const b of m.N.etat().bonshommes) assert.ok(b.ecran[0][1] > 540 && b.ecran[0][1] < 690, 'toujours posé sur le sol');
});
test('neige : à 30 ou 80 images par seconde le dessin reste net ; un PC lent finit immobile', () => {
  for (const pas of [33.4, 12.5, 16.7, 8.33]) { const m = moteurFaux(); m.passer(14, pas); assert.equal(m.N.etat().niveau, 0, pas + ' ms'); }
  const lent = moteurFaux(); lent.passer(12, 200); assert.equal(lent.N.etat().niveau, NIVEAUX.length); assert.equal(lent.N.etat().flocons, 0); assert.equal(lent.N.etat().boucle, false);
});
test('neige : mouvement réduit, rien ne vole et la boucle s’arrête', () => {
  const m = moteurFaux(true); m.passer(3); const e = m.N.etat(); assert.equal(e.flocons, 0); assert.equal(e.boucle, false); assert.equal(e.bonshommes.length, 2);
  casser(m, e.bonshommes[0]); m.passer(.2); assert.equal(m.N.etat().boucle, false); assert.equal(m.N.etat().grumeaux, 0); assert.equal(m.N.etat().bonshommes.length, 1);
  const n = m.images; m.passer(8); assert.ok(m.images - n < 5, 'il dort');
});
test('neige : le temps dormi ne compte qu’une fois', () => {
  const m = moteurFaux(true); m.passer(3); m.N.regler({}); m.passer(.02); const t0 = m.maintenant, a = m.N.etat().temps; casser(m, m.N.etat().bonshommes[0]);
  for (let i = 0; i < 40; i++) { m.passer(.5); m.N.regler({}); } const reel = (m.maintenant - t0) / 1000, ecoule = m.N.etat().temps - a;
  assert.ok(ecoule <= reel + .5, `${ecoule} s comptées pour ${reel} s`);
});
test('neige : le moteur ne parle à aucun site', () => assert.doesNotMatch(moteur, /fetch\(|XMLHttpRequest|WebSocket|https?:\/\//));

// ---------- Le climat ----------
const T0 = Date.parse('2026-12-24T12:00:00Z');
const reponse = (en, fr, t, extra = {}) => ({ properties: { currentConditions: { condition: { en, fr }, temperature: { value: { en: t, fr: t } }, timestamp: { en: '2026-12-24T11:00:00Z' }, ...extra } } });
test('climat : la neige, le gel, le doux', () => {
  assert.deepEqual(comprendre(reponse('Light Snow', 'Faible neige', -6.4, { wind: { speed: { value: { en: 25, fr: 25 } } } }), T0), { etat: 'neige', force: .45, vent: .5, temperature: -6, texte: 'Faible neige' });
  assert.equal(comprendre(reponse('Heavy Snow', 'Forte neige', -2), T0).force, 1.15);
  assert.equal(comprendre(reponse('Snow', 'Neige', -2), T0).force, .75);
  assert.equal(comprendre(reponse('Mainly Clear', 'Généralement dégagé', -11), T0).etat, 'froid');
  assert.equal(comprendre(reponse('Rain', 'Pluie', 6), T0).etat, 'doux');
});
test('climat : les autres formes de réponse, et les réponses vides, vieilles ou cassées', () => {
  assert.equal(comprendre({ properties: { currentConditions: { condition: 'Snow', temperature: -3 } } }, T0).etat, 'neige');
  assert.equal(comprendre({ properties: { currentConditions: { condition: { value: { en: 'Snow' } }, temperature: { value: '-3' } } } }, T0).temperature, -3);
  assert.equal(comprendre(reponse('', '', 0), T0).etat, 'froid', 'sans mot du ciel, la température suffit');
  assert.equal(comprendre(reponse('', '', null), T0), null, 'ni mot du ciel, ni température : on ne devine pas');
  for (const x of [null, undefined, {}, [], 'x', { properties: {} }, { properties: { currentConditions: {} } }]) assert.equal(comprendre(x, T0), null);
  assert.equal(comprendre(reponse('Snow', 'Neige', -3), T0 + 8 * 3600_000), null, 'observation trop vieille');
});
test('climat : une seule lecture par demi-heure, même demandé dix fois', async () => {
  oublier(); let n = 0, t = T0; const o = { lireReseau: async () => 'bonne', charger: async () => { n++; return reponse('Snow', 'Neige', -3); }, maintenant: () => t };
  await Promise.all(Array.from({ length: 10 }, () => climat(o))); assert.equal(n, 1);
  const r = await climat(o); assert.equal(r.etat, 'neige'); assert.equal(r.ville, 'Ottawa'); assert.equal(r.source, SOURCE); assert.equal(n, 1);
  t += 31 * 60_000; await climat(o); assert.equal(n, 2); oublier();
});
test('climat : hors ligne ou en panne, pas d’erreur et aucun appel inutile', async () => {
  oublier(); let n = 0;
  assert.equal((await climat({ lireReseau: async () => 'hors-ligne', charger: async () => { n++; }, maintenant: () => T0 })).etat, 'inconnu'); assert.equal(n, 0);
  oublier(); const r = await climat({ lireReseau: async () => 'bonne', charger: async () => { throw new Error('non'); }, maintenant: () => T0 });
  assert.equal(r.etat, 'inconnu'); assert.equal(r.temperature, null); oublier();
});
test('climat : une seule adresse, officielle, sans rien sur l’utilisateur', () => {
  assert.equal(new URL(ADRESSE).origin, 'https://api.weather.gc.ca'); assert.match(ADRESSE, /on-118\?f=json$/); assert.match(SOURCE.lien, /^https:\/\/meteo\.gc\.ca\//);
});

// ---------- La page ----------
const bloc = html.slice(html.indexOf('/* ---- Neige vivante : la page dit'), html.indexOf('/* ---- fin Neige vivante ---- */', html.indexOf('/* ---- Neige vivante : la page dit')));
function page(choix) { const s = vm.createContext({ pref: () => choix, Math, Date, JSON, String }); vm.runInContext(bloc.slice(0, bloc.indexOf('function neigeInfo()')) + bloc.slice(bloc.indexOf('function ilNeige('), bloc.indexOf('// La place de chaque')) + ';Object.assign(globalThis,{NEIGE,neigeChoix,neigeVoulue,neigePhrase,ilNeige})', s); return s; }
test('page : trois choix, « Comme à Ottawa » par défaut, « Éteinte » ne lit aucune météo', () => {
  assert.equal(page(null).neigeChoix(), 'ottawa'); assert.equal(page('bidule').neigeChoix(), 'ottawa'); assert.equal(page('non').neigeChoix(), 'non');
  const lus = [...html.matchAll(/name="neige" value="(\w+)"/g)].map(m => m[1]); assert.deepEqual(lus, ['ottawa', 'toujours', 'non']);
  assert.match(bloc, /if\(choix==='ottawa'&&ici&&!document\.hidden[^)]*\)?.*?api\('climat'\)/s); assert.equal(bloc.split("api('climat')").length, 2);
});
test('page : s’il neige à Ottawa, il neige dans Léo', () => {
  const p = page(null), v = (c, d) => p.neigeVoulue('ottawa', c, d), hiver = new Date(2026, 11, 24), ete = new Date(2026, 6, 1);
  assert.equal(v({ etat: 'neige', force: .45, vent: .5 }, ete).tombe, true); assert.equal(v({ etat: 'froid' }, hiver).tombe, false); assert.equal(v({ etat: 'doux' }, hiver), null);
  assert.equal(v({ etat: 'inconnu' }, hiver).tombe, true, 'hors ligne : la saison'); assert.equal(v({ etat: 'inconnu' }, ete), null); assert.equal(v(null, hiver), null);
  assert.equal(p.neigeVoulue('non', { etat: 'neige' }, hiver), null); assert.equal(p.neigeVoulue('toujours', null, ete).tombe, true);
  p.NEIGE.climat = { etat: 'doux' }; assert.equal(p.ilNeige(true), false, 'la ligne du menu suit aussi Ottawa');
});
test('page : la phrase dit le temps à Ottawa et la source', () => {
  const p = page(null); assert.equal(p.neigePhrase('ottawa', { etat: 'neige', temperature: -7 }), 'Il neige à Ottawa (−7 °C).'); assert.equal(p.neigePhrase('ottawa', { etat: 'doux', temperature: 0 }), 'Pas de neige à Ottawa (0 °C).');
  assert.match(p.neigePhrase('ottawa', { etat: 'inconnu' }), /pas joignable/); assert.equal(p.neigePhrase('non', { etat: 'neige' }), ''); assert.match(bloc, /Source des données/);
});
test('page : la neige ne prend jamais un clic et reste derrière les panneaux', () => {
  assert.match(html, /const ciel=m\.noel\?'Il neige'/, 'jamais « Pluie » au menu quand il neige à l’accueil');
  const css = html.slice(html.indexOf('/* ---- Neige vivante (dessinée'), html.indexOf('/* ---- fin Neige vivante ---- */'));
  assert.match(css, /\.neige\{[^}]*pointer-events:none/); assert.match(css, /\.neige\{[^}]*z-index:2/); assert.match(html, /<canvas class="neige" id="neige" aria-hidden="true">/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.neige/); assert.match(bloc, /reduit\}/); assert.doesNotMatch(bloc, /innerHTML|preventDefault/);
  assert.match(html, /<script src="\/neige\.js\?v=\d+"><\/script>/); assert.match(lire('src/serveur.mjs'), /STATIQUES\['\/neige\.js'\] = 'text\/javascript/);
});
