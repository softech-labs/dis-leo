// Séance 21 : la coque du tableau. Menu vert à gauche (l'élément <header> reste), mise en page menu | contenu | discussion,
// cartes et raccourcis façon maquette, discussion en panneau vert sombre, barre du haut sur téléphone.
// On lit public/tableau.html comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const entre = (a, b, depuis = 0) => { const i = html.indexOf(a, depuis); assert.ok(i >= 0, `repère manquant : ${a}`); const j = html.indexOf(b, i); assert.ok(j > i, `fin manquante : ${b}`); return html.slice(i, j); };

const CSS = entre('/* ---------- le ciel vivant ---------- */', '/* ---------- discussions (sessions) ---------- */');
const HEADER = entre('<header>\n', '</header>');
const MOBILE = entre('@media (max-width:900px){\n  .page,body.discuter .page', '\n}\n', html.indexOf('/* ---------- le ciel vivant ---------- */'));
const MODES = [['mDecider', 'Accueil'], ['mDiscuter', 'Discuter'], ['mAgents', 'Bureau Softech'], ['mProjets', 'Mes projets'], ['mEquip', 'Équipement'], ['mClaude', 'Claude'], ['mParam', 'Paramètres']];

test('coque : un seul <header>, le JS du démarrage le trouve toujours', () => {
  assert.equal(html.split('<header>').length, 2, 'un seul élément header');
  assert.ok(!html.includes("toggle('solide'") && !/\.solide\b/.test(html), 'plus d’écouteur de défilement mort (.solide)');
  assert.ok(HEADER.includes('<nav class="bascule" aria-label="Menu">'), 'le menu est une vraie navigation');
});

test('coque : les 7 entrées du menu gardent leur id, aria-pressed, une icône cachée et un libellé clair', () => {
  for (const [id, nom] of MODES) {
    const m = HEADER.match(new RegExp(`<button id="${id}"[^>]*>([\\s\\S]*?)</button>`));
    assert.ok(m, `bouton #${id} dans le header`);
    assert.ok(/aria-pressed="(true|false)"/.test(m[0]), `#${id} a aria-pressed`);
    assert.ok(/<svg[^>]*aria-hidden="true"[^>]*>/.test(m[1]), `#${id} a une icône aria-hidden`);
    assert.ok(/<svg[^>]*stroke="currentColor"/.test(m[1]), `#${id} : icône en trait qui suit la couleur du texte`);
    assert.ok(m[1].includes(`<span class="m-nom">${nom}</span>`), `#${id} s’appelle « ${nom} »`);
    assert.ok(m[0].includes(`title="${nom}"`), `#${id} : bulle « ${nom} » quand seules les icônes restent`);
    assert.equal(html.split(`id="${id}"`).length, 2, `#${id} est unique`);
  }
  assert.equal((HEADER.match(/aria-pressed="true"/g) || []).length, 1, 'une seule entrée active au départ (Accueil)');
  for (const id of ['theme', 'reseau', 'point', 'eco']) assert.ok(HEADER.includes(`id="${id}"`), `#${id} reste dans le header`);
  assert.ok(HEADER.includes('Il prépare. Tu décides. Il fait.'), 'la devise reste');
  assert.ok(/<img src="\/icone\.svg" alt=""/.test(HEADER), 'le lion de la marque est l’icône statique, sans JS');
  assert.ok(!/<script|on[a-z]+=/i.test(HEADER), 'pas de script dans le header');
});

test('coque : mode() n’a pas changé de comportement', () => {
  const f = entre('function mode(m,detail){', '\n$(\'#mDiscuter\').onclick');
  for (const id of ['mDiscuter', 'mDecider', 'mEquip', 'mProjets', 'mParam', 'mAgents', 'mClaude']) assert.ok(f.includes(`$('#${id}').setAttribute('aria-pressed'`), `mode() met à jour #${id}`);
});

test('coque : aucune couleur interdite (ni violet, ni jaune vif) dans le CSS et le HTML de la coque', () => {
  for (const zone of [CSS, HEADER]) {
    for (const c of ['#7c3aed', '#8b5cf6', '#a855f7', '#ffeb3b', '#ffff00', '#ffd54a']) assert.ok(!zone.toLowerCase().includes(c), `couleur interdite : ${c}`);
    for (const mot of ['purple', 'violet', 'yellow', 'gold', 'magenta', 'fuchsia']) assert.ok(!new RegExp(mot, 'i').test(zone), `mot interdit : ${mot}`);
  }
  assert.ok(!/@import|https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(CSS), 'rien d’externe (seul l’espace de noms SVG des icônes en data:)');
});

test('coque : menu vert à gauche, contenu au milieu, discussion vert sombre à droite', () => {
  assert.ok(/\n:root\{[\s\S]*?--menu-l:236px;[\s\S]*?--fond-page:#eef1ed;/.test(html), 'largeur du menu et fond de page');
  assert.ok(/\nheader\{position:fixed;[^}]*width:var\(--menu-l\);[^}]*linear-gradient\(180deg,#0e3a25 0%,#17563a 55%,#1e6a47 100%\)/.test(CSS), 'menu collé à gauche, dégradé vert');
  assert.ok(/\.bascule button\[aria-pressed=true\][^{]*\{background:#fff;color:#0e3a25/.test(CSS), 'entrée active = pilule blanche, texte vert foncé');
  assert.ok(/\n\.page\{[^}]*grid-template-columns:minmax\(0,1fr\) 380px;[^}]*margin:0 0 0 var\(--menu-l\)/.test(CSS), 'menu | contenu | discussion');
  const p = CSS.match(/\n\.panneau\{([^}]*)\}/);
  assert.ok(p, 'règle .panneau');
  for (const v of ['--surface:', '--surface2:', '--encre:', '--doux:', '--ligne:', '--fond:']) assert.ok(p[1].includes(v), `le panneau redéfinit ${v}`);
  assert.ok(p[1].includes('linear-gradient(180deg,#123f29,#0e3121)') && p[1].includes('border-radius:24px'), 'panneau vert sombre, rayon 24');
  assert.ok(/html\[data-theme=sombre\] \.panneau\{/.test(CSS), 'le panneau a sa version sombre');
  assert.ok(/html\[data-theme=sombre\] header\{/.test(CSS), 'le menu a sa version sombre');
});

test('coque : cartes blanches rayon 20 et raccourcis en tuiles à icône en dégradé', () => {
  assert.ok(/\n\.carte\{[^}]*border-radius:20px;[^}]*box-shadow:var\(--ombre-carte\)/.test(CSS), 'carte rayon 20, ombre douce');
  assert.ok(html.includes('--ombre-carte:0 1px 2px rgba(20,30,25,.05),0 14px 30px -20px rgba(20,30,25,.35)'), 'ombre de la maquette');
  assert.ok(/\.lanceurs \.lanceur svg\{[^}]*linear-gradient\(135deg,#2f7d4f,#4fb27a\)/.test(CSS), 'tuile verte');
  for (const g of ['#1f8f8a,#3cb8a8', '#d46a3a,#ee9a5b', '#2f6fa8,#4f95d6']) assert.ok(CSS.includes(g), `dégradé ${g}`);
  assert.ok(/#cartes>h2::before\{/.test(CSS), 'les titres de cartes ont leur tuile d’icône');
});

test('coque : le ciel n’est plus un fond de page et ne dessine que si la scène de Léo est visible', () => {
  assert.ok(html.includes('<div class="ciel-vivant" aria-hidden="true"><canvas id="ciel"></canvas></div>'), 'l’élément reste pour le JS');
  assert.ok(/\.ciel-vivant\{[^}]*visibility:hidden/.test(CSS), 'ciel caché');
  const ciel = entre('/* ================= LE CIEL VIVANT', '/* L\'heure, la saison');
  assert.ok(ciel.includes('new IntersectionObserver(e=>{visible=e[0].isIntersecting}).observe(miroir||cv);'), 'la boucle suit la scène visible');
  assert.ok(ciel.includes('if(!visible||document.hidden||now<suivant)return;'), 'la boucle s’arrête quand rien ne se voit');
  assert.ok(html.includes('<div class="scene" id="scene"><canvas id="cielScene"></canvas></div>'), 'la scène du lion reste');
});

test('coque : sur téléphone (≤ 900 px) le menu devient une barre en haut qui défile, cibles de 44 px', () => {
  assert.ok(/header\{position:relative;[^}]*flex-direction:row;[^}]*flex-wrap:wrap/.test(MOBILE), 'menu en barre horizontale');
  assert.ok(/\.bascule\{[^}]*flex-direction:row;[^}]*overflow-x:auto/.test(MOBILE), 'les entrées défilent de côté');
  assert.ok(/\.page,body\.discuter \.page\{grid-template-columns:1fr;margin:0/.test(MOBILE), 'une seule colonne, sans marge de menu');
  assert.ok(/header #mParam\{width:44px/.test(MOBILE) && /#theme\{min-height:44px/.test(MOBILE), 'boutons du haut à 44 px');
  assert.ok(/\.bascule button,header #mParam\{[^}]*min-height:44px/.test(CSS), 'entrées du menu à 44 px');
});

test('coque : animations en transform/opacity seulement, coupées sous reduced-motion', () => {
  const kf = [...CSS.matchAll(/@keyframes (c21-[\w-]+)\{(.*?\})\}/g)];
  assert.ok(kf.length >= 1, 'au moins une animation de la coque');
  for (const [, nom, corps] of kf) {
    for (const [, prop] of corps.matchAll(/([a-z-]+):/g)) assert.ok(['transform', 'opacity'].includes(prop), `${nom} : propriété ${prop} interdite`);
    const qui = [...CSS.matchAll(new RegExp(`\\n?([^{}\\n]+)\\{[^}]*animation:${nom}\\b`, 'g'))].map(m => m[1].trim());
    assert.ok(qui.length, `${nom} est utilisée`);
  }
  // une seule règle reduced-motion, générale : elle coupe tout (la règle ciblée en double est partie)
  assert.ok(CSS.includes('@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}'), 'reduced-motion coupe tout');
  assert.ok(!CSS.includes('@media (prefers-reduced-motion:reduce){.point,'), 'plus de règle reduced-motion en double');
  assert.equal(html.split('@keyframes b21-pouls').length + html.split('@keyframes c21-pouls').length, 3, 'un seul pouls (c21-pouls)');
});

test('coque : la visionneuse s’arrête avant la discussion (calcul à 1000, 1280, 1366, 1440 et 1920 px)', () => {
  const large = html.match(/@media \(min-width:901px\)\{html body \.visionneuse\{top:18px;left:calc\(var\(--menu-l\) \+ 22px\);width:min\(760px,calc\(100vw - var\(--menu-l\) - (\d+)px\)\)\}html body\.discuter \.visionneuse\{width:min\(600px,calc\(\(100vw - var\(--menu-l\) - (\d+)px\) \* ([\d.]+) \+ (\d+)px\)\)\}/);
  assert.ok(large, 'largeur calculée depuis le menu et la discussion');
  const moyen = html.match(/@media \(min-width:901px\) and \(max-width:1180px\)\{html body \.visionneuse\{width:min\(760px,calc\(100vw - var\(--menu-l\) - (\d+)px\)\)\}\}/);
  assert.ok(moyen, 'écran moyen : discussion de 340 px');
  assert.ok(!html.includes('calc(100vw - 720px)'), 'ancienne largeur fixe du mode Discuter retirée (elle cassait aussi le téléphone)');
  // la mise en page réelle, lue dans le CSS
  assert.ok(/\n\.page\{[^}]*grid-template-columns:minmax\(0,1fr\) 380px;gap:22px;[^}]*padding:20px 20px 64px 26px/.test(CSS));
  assert.ok(CSS.includes('@media (min-width:901px) and (max-width:1180px){.page{grid-template-columns:minmax(0,1fr) 340px}}'));
  assert.ok(CSS.includes('body.discuter .page{grid-template-columns:minmax(0,.8fr) minmax(0,1fr)}'));
  const [, k, d1, coef, d2] = large.map(Number), km = Number(moyen[1]);
  for (const vw of [1000, 1180, 1280, 1366, 1440, 1920]) for (const barre of [0, 15]) {
    const menu = vw <= 1180 ? 84 : 236, panneau = vw <= 1180 ? 340 : 380;
    const gauche = menu + 22, bordDiscussion = vw - barre - 20 - panneau;
    const larg = Math.min(760, vw - menu - (vw <= 1180 ? km : k));
    assert.ok(gauche + larg <= bordDiscussion - 12, `${vw} px : la visionneuse (${gauche + larg}) passe sous la discussion (${bordDiscussion})`);
    assert.ok(larg >= 420, `${vw} px : visionneuse assez large (${larg})`);
    // mode Discuter : colonne de gauche = 0,8 part sur 1,8
    const W = vw - barre - menu - 46, colonne = (W - 22) * 0.8 / 1.8, bordD = menu + 26 + colonne + 22;
    const largD = Math.min(600, (vw - menu - d1) * coef + d2);
    assert.ok(gauche + largD <= bordD - 8, `${vw} px, Discuter : ${gauche + largD} > ${bordD}`);
    assert.ok(largD >= 300, `${vw} px, Discuter : visionneuse assez large (${largD})`);
  }
});

test('coque : écran moyen, très grand écran, thème et code mort', () => {
  const moyen = entre('/* écran moyen : le menu ne garde que les icônes */', '\n}\n');
  assert.ok(moyen.includes('#eco{display:none!important}'), 'le compteur de jetons se cache entre 901 et 1180 px');
  assert.ok(/\n\.tableau\{[^}]*max-width:1480px/.test(CSS), 'contenu central borné sur très grand écran');
  assert.ok(!html.includes('.engrenage'), 'règle .engrenage inutilisée retirée');
  assert.ok(!/\n\.salut\{/.test(html) && !/\n\.salut small\{/.test(html), 'ancienne règle .salut fondue dans .accueil .salut');
  const theme = entre('function appliquerTheme(){', '\nfunction meteo(');
  assert.ok(theme.includes("THEMES.includes(lu)?lu:'auto'"), 'valeur stockée inconnue → Auto');
  assert.ok(theme.includes("Object.hasOwn(NOM_THEME,choix)?NOM_THEME[choix]:'Auto'"), 'nom de thème avec repli');
  assert.ok(theme.includes("bt.setAttribute('aria-label','Thème : '+nom)"), 'le bouton thème dit son état aux lecteurs d’écran');
});
