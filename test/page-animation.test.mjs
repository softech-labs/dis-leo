// « Explication animée détaillée », côté page : le moteur de dessin (animation.js), la carte (animation-page.js) et leur branchement.
// Le vrai navigateur (jouer, ajouter la voix, faire la vidéo) est essayé par scripts/essai-animation.mjs, sous Windows, à chaque PR.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACTIONS, DECORS, OBJETS, QUI, TROUPE } from '../src/animation/scenario.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..'), lire = (...p) => readFileSync(join(RACINE, ...p), 'utf8');
const MOTEUR = lire('public', 'animation.js'), PAGE = lire('public', 'animation-page.js'), html = lire('public', 'tableau.html'), serveur = lire('src', 'serveur.mjs');

// Une fausse toile : elle note chaque trait et refuse tout nombre impossible (le vrai navigateur, lui, se tairait).
function toile() {
  const notes = [], mesurer = t => ({ width: String(t).length * 14 });
  const ctx = new Proxy({ globalAlpha: 1 }, { get: (o, k) => k === 'measureText' ? mesurer : k in o ? o[k] : (...a) => { for (const x of a) if (typeof x === 'number' && !Number.isFinite(x)) throw new Error(`${String(k)}(${a})`); notes.push([k, ...a.filter(x => typeof x !== 'object')]); }, set: (o, k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${String(k)} = ${v}`); o[k] = v; notes.push([k, v]); return true; } });
  return { ctx, notes };
}
function charger() { const c = vm.createContext({ Path2D: class { constructor(d) { this.d = d; } }, URL }); vm.runInContext(MOTEUR, c); return c.LeoAnimation; }
const scene = (plus = {}) => ({ qui: 'leo', action: 'explique', decor: 'labo', objet: 'loupe', texte: 'Une phrase simple, dite tranquillement.', court: 'Un titre', chiffre: '', fait: { n: 1, texte: 'x' }, ...plus });
const film = (scenes, plus = {}) => ({ titre: 'Un essai', format: 'large', sources: [{ n: 1, url: 'https://a.org/x', titre: 'A', site: 'a.org' }], scenes, ...plus });

test('le dessin et le scénario parlent la même langue : mêmes gestes, lieux, objets et personnages', () => {
  const A = charger(), trie = l => JSON.stringify([...l].sort());
  assert.equal(trie(A.ACTIONS), trie(ACTIONS)); assert.equal(trie(A.DECORS), trie(DECORS)); assert.equal(trie(A.OBJETS), trie(OBJETS)); assert.equal(trie(Object.keys(A.NOMS)), trie(QUI));
  for (const q of QUI) assert.equal(A.NOMS[q], TROUPE[q]);
  for (const [liste, nom] of [[ACTIONS, 'action'], [DECORS, 'decor'], [OBJETS, 'objet']]) { const bloc = PAGE.slice(PAGE.indexOf(`${nom}: {`), PAGE.indexOf('}', PAGE.indexOf(`${nom}: {`))); for (const x of liste) assert.match(bloc, new RegExp(`\\b${x}: '`), `${nom} ${x} : pas de mot simple dans la carte`); }
});

test('chaque geste, lieu et objet se dessine, à tout instant et dans les deux formes, sans nombre impossible', () => {
  const A = charger(), combien = Math.max(ACTIONS.length, DECORS.length, OBJETS.length);
  for (const format of ['large', 'haut']) for (let k = 0; k < combien; k += 5) {
    const s = film(Array.from({ length: 5 }, (_, i) => scene({ qui: QUI[(k + i) % 3], action: ACTIONS[(k + i) % ACTIONS.length], decor: DECORS[(k + i) % DECORS.length], objet: OBJETS[(k + i) % OBJETS.length], chiffre: i % 2 ? 'jusqu’à 1 500 €' : '', court: i === 3 ? '' : 'Un titre' })), { format }), pl = A.plan(s), [L, H] = A.TAILLES[format];
    for (const t of [0, .4, 1.9, ...pl.scenes.flatMap(p => [p.debut + .01, p.debut + .7, p.voix + .3, p.finVoix, p.fin - .01]), pl.finScenes + .4, pl.duree, pl.duree + 9, -1]) { const { ctx, notes } = toile(); A.dessiner(ctx, L, H, t, s, pl); assert.ok(notes.length > 50, `${format} ${t}`); }
  }
});

test('le même instant donne toujours la même image (le film est celui qu’on a vu), et les longs textes tiennent', () => {
  const A = charger(), long = 'Anticonstitutionnellement, '.repeat(6).slice(0, 170), s = film([scene({ texte: long, court: 'W'.repeat(38) }), scene({ texte: 'x'.repeat(170) }), scene()]), pl = A.plan(s);
  const image = t => { const { ctx, notes } = toile(); A.dessiner(ctx, 1280, 720, t, s, pl); return JSON.stringify(notes); };
  for (const t of [1, 4, 9.3]) assert.equal(image(t), image(t)); assert.notEqual(image(4), image(4.2));
});

test('le minutage suit la vraie voix quand elle est là, et laisse le temps de lire sinon', () => {
  const A = charger(), s = film([scene(), scene({ action: 'marche' }), scene()]), sans = A.plan(s), avec = A.plan(s, [{ duree: 3.2, niveaux: [0, 1, .5], pas: 1 / 30 }, null, { duree: 1 }]);
  assert.equal(avec.scenes[0].parole, 3.2); assert.ok(sans.scenes[0].parole >= 2); assert.ok(avec.scenes.every((p, i) => p.debut < p.voix && p.voix < p.finVoix && p.finVoix < p.fin && (!i || p.debut === avec.scenes[i - 1].fin))); assert.ok(avec.duree > avec.finScenes);
  assert.equal(A.niveau(avec.scenes[0], s.scenes[0], avec.scenes[0].voix - .1), 0, 'bouche fermée avant de parler'); assert.ok(Math.abs(A.niveau(avec.scenes[0], s.scenes[0], avec.scenes[0].voix + 1 / 30) - 1) < 1e-6, 'la bouche suit le volume');
});

test('la source s’affiche à l’écran, sauf quand la phrase est la tienne', () => {
  const A = charger(), ecrit = s => { const pl = A.plan(s), { ctx, notes } = toile(); A.dessiner(ctx, 1280, 720, pl.scenes[1].voix + 1, s, pl); return notes.filter(n => n[0] === 'fillText').map(n => n[1]).join(' '); };
  assert.match(ecrit(film([scene(), scene(), scene()])), /Source 1 · a\.org/); assert.doesNotMatch(ecrit(film([scene(), scene({ modifie: true }), scene()])), /Source 1/);
});

test('animation.js et animation-page.js : aucune écriture HTML, couleurs de la page dans les styles, mots simples, mouvement réduit', () => {
  for (const [nom, brut] of [['animation.js', MOTEUR], ['animation-page.js', PAGE]]) {
    const code = brut.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|\beval\(|new Function/.test(code), nom); assert.ok(!/^\s*(import|export)\b/m.test(code), nom); assert.match(code, /prefers-reduced-motion:reduce/);
  }
  // Mouvement réduit : rien ne part tout seul, mais ton clic sur « Valider et regarder » lance bien l'animation.
  assert.match(MOTEUR, /if \(auto && \(!reduit \|\| auto === 'clic'\) && !document\.hidden\) jouer\(\)/); assert.match(PAGE, /auto: lire && 'clic'/);
  const css = PAGE.slice(PAGE.indexOf('const CSS = `'), PAGE.indexOf('`;', PAGE.indexOf('const CSS = `'))) + MOTEUR.slice(MOTEUR.indexOf("const STYLE = '"), MOTEUR.indexOf("';", MOTEUR.indexOf("const STYLE = '")));
  assert.ok(css.length > 1500 && !/#[0-9a-f]{3,8}\b|rgba?\(|hsl|purple|violet|yellow/i.test(css)); assert.ok(!/--(ambre|or|lilas|azur)\b|transition:\s*all/.test(css));
  const phrases = [...PAGE.slice(PAGE.indexOf('`;')).matchAll(/['`]([^'`\n]*[a-zà-ÿ]{3} [^'`\n]*)['`]/g)].map(m => m[1]).filter(x => /^[A-ZÀÉ]/.test(x)).join('\n'); assert.ok(phrases.length > 500);
  assert.ok(!/\b(modèles?|jetons?|JSON|API|serveur|codec|MP4|navigateur Web|télécharg\w*|install\w*|JavaScript)\b/i.test(phrases), phrases.match(/\b(modèles?|jetons?|JSON|API|serveur|codec|MP4|télécharg\w*|install\w*|JavaScript)\b/i)?.[0]);
  assert.ok(![...MOTEUR.matchAll(/#([0-9a-f]{6})\b/gi)].some(([, h]) => { const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); return b > g + 45 && r > g + 25 || r > 225 && g > 195 && b < 90; }), 'ni violet ni jaune vif dans les dessins');
});

test('branchement : fichiers servis, chargés avant le script principal, carte posée en direct et à la relecture', () => {
  const a = html.indexOf('<script src="/animation.js'), b = html.indexOf('<script src="/animation-page.js'), k = html.indexOf("<script>\nconst JETON='__JETON__';"); assert.ok(a > 0 && a < b && b < k);
  assert.match(serveur, /STATIQUES\['\/animation-scene\.js'\] = STATIQUES\['\/animation\.js'\] = STATIQUES\['\/animation-page\.js'\]/);
  assert.match(html, /if\(r\.animation&&typeof animationDansChat==='function'\)await animationDansChat\(/); assert.match(html, /if\(m\.animation&&typeof animationDansChat==='function'\)animationDansChat\(/);
});

test('mediabunny : le fichier officiel, jamais modifié, avec sa licence', () => {
  const d = join(RACINE, 'public', 'tiers', 'mediabunny'), empreinte = createHash('sha256').update(readFileSync(join(d, 'mediabunny.min.mjs'))).digest('hex');
  assert.equal(empreinte, 'e3792bdb58f6ea8de3d74a30b380057661a7621447a54df21090a0b3c8da8d8b'); assert.match(readFileSync(join(d, 'LICENSE'), 'utf8'), /Mozilla Public License/); assert.match(lire('NOTICE'), /mediabunny/i);
});
