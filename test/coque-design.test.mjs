// Séance 21 : la coque du tableau. Menu vert à gauche (l'élément <header> reste), cartes et raccourcis façon maquette.
// Séance « Léo collègue » (étape 1) : la discussion devient la maison, au centre ; l'onglet Discuter disparaît ;
// la barre de gauche ressemble à celle de Claude (Nouvelle discussion, Tâches, Projets, Studio, récentes, Paramètres) ;
// sur téléphone, la barre devient un tiroir. Les tests gardent l'intention de la séance 21.
// On lit public/tableau.html comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const entre = (a, b, depuis = 0) => { const i = html.indexOf(a, depuis); assert.ok(i >= 0, `repère manquant : ${a}`); const j = html.indexOf(b, i); assert.ok(j > i, `fin manquante : ${b}`); return html.slice(i, j); };

const CSS = entre('/* ---------- le ciel vivant ---------- */', '/* ---------- discussions (sessions) ---------- */');
const HEADER = entre('<header id="menu">\n', '</header>');
const MOBILE = entre('@media (max-width:900px){\n  .page,body.discuter .page', '\n}\n', html.indexOf('/* ---------- le ciel vivant ---------- */'));
const COQUE = entre('/* Léo collègue : la coque façon Claude */', '/* fin Léo collègue : la coque */');
const JS = entre('/* ---- Léo collègue : la coque (barre de gauche', '/* ---- fin Léo collègue : la coque ---- */');
const MODES = [['mTaches', 'Tâches'], ['mProjets', 'Projets'], ['mStudio', 'Studio'], ['mParam', 'Paramètres']];

test('coque : un seul <header>, le JS du démarrage le trouve toujours', () => {
  assert.equal(html.split('<header').length, 2, 'un seul élément header');
  assert.ok(!html.includes("toggle('solide'") && !/\.solide\b/.test(html), 'plus d’écouteur de défilement mort (.solide)');
  assert.ok(HEADER.includes('<nav class="bascule" aria-label="Menu">'), 'le menu est une vraie navigation');
});

test('coque : les entrées du menu ont leur id, aria-pressed, une icône cachée et un libellé clair', () => {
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
  const n = HEADER.match(/<button id="mNouvelle"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(n && n[1].includes('<span class="m-nom">Nouvelle discussion</span>') && n[0].includes('title="Nouvelle discussion"'), 'Nouvelle discussion en tête');
  assert.ok(!n[0].includes('aria-pressed'), 'Nouvelle discussion est une action, pas une page');
  assert.ok(HEADER.indexOf('id="mNouvelle"') < HEADER.indexOf('id="mTaches"'), 'Nouvelle discussion avant Tâches');
  assert.equal((HEADER.match(/aria-pressed="true"/g) || []).length, 0, 'au départ, la discussion est ouverte : aucune page active');
  for (const id of ['mDiscuter', 'mDecider', 'mAgents']) assert.ok(!html.includes(`id="${id}"`) && !html.includes(`'#${id}'`), `#${id} a disparu`);
  for (const id of ['mEquip', 'mClaude']) {
    assert.equal(html.split(`id="${id}"`).length, 2, `#${id} unique`);
    assert.ok(!HEADER.includes(`id="${id}"`) && entre('<nav class="sous-onglets" id="ongletsParam"', '</nav>').includes(`id="${id}" type="button" aria-pressed="false"`), `#${id} rangé dans Paramètres`);
  }
  for (const id of ['theme', 'reseau', 'point', 'eco']) assert.ok(HEADER.includes(`id="${id}"`), `#${id} reste dans le header`);
  assert.ok(HEADER.includes('Il prépare. Tu décides. Il fait.'), 'la devise reste');
  assert.ok(/<img src="\/icone\.svg" alt=""/.test(HEADER), 'le lion de la marque est l’icône statique, sans JS');
  assert.ok(!/<script|on[a-z]+=/i.test(HEADER), 'pas de script dans le header');
});

test('coque : mode() n’a pas changé de comportement', () => {
  const f = entre('function mode(m,detail){', '\n$(\'#mNouvelle\').onclick');
  for (const id of ['mTaches', 'mProjets', 'mStudio', 'mParam', 'oReglages', 'mEquip', 'mClaude']) assert.ok(f.includes(`$('#${id}').setAttribute('aria-pressed'`), `mode() met à jour #${id}`);
  assert.ok(f.includes("if(m==='decider'){m='taches';detail='valider'}else if(m==='studio')m='agents';"), 'les anciens noms mènent toujours quelque part');
  assert.ok(f.includes("document.body.classList.toggle('discuter',discuter);\n  document.body.classList.toggle('sur-page',!discuter);"), 'discussion ou page, jamais les deux');
  assert.ok(f.includes('const cacherScene=onglet!==\'encours\';') && !/\bpage=/.test(f), 'la variable dit ce qu’elle fait : cacherScene');
  for (const l of f.split('\n').slice(1, -1)) if (/^\s{2}\$\('#/.test(l)) assert.ok(!/;\s*\$\(/.test(l.replace(/\/\/.*$/, '')), `une instruction par ligne : ${l.trim()}`);
  // Sur téléphone, pas de focus automatique au chargement (il ouvrirait le clavier).
  assert.ok(f.includes("if(discuter&&!matchMedia('(max-width:900px)').matches)$('#saisie').focus();"), 'pas de focus sous 900 px');
  assert.ok(!f.includes("if(discuter)$('#saisie').focus()"), 'plus de focus sans condition');
  for (const id of ['equip', 'projets', 'parametres', 'agents', 'claude', 'taches']) assert.ok(f.includes(`$('#${id}').hidden=`), `mode() montre ou cache #${id}`);
  assert.ok(f.includes('fermerMenu();') && f.includes('marquerRecent();'), 'mode() referme le tiroir du téléphone et marque la discussion ouverte');
  assert.ok(html.includes("mode('discuter');majRecents();chargerTaches();"), 'au démarrage, la discussion est la maison');
});

test('coque : aucune couleur interdite (ni violet, ni jaune vif) dans le CSS et le HTML de la coque', () => {
  for (const zone of [CSS, HEADER, COQUE, JS]) {
    for (const c of ['#7c3aed', '#8b5cf6', '#a855f7', '#ffeb3b', '#ffff00', '#ffd54a']) assert.ok(!zone.toLowerCase().includes(c), `couleur interdite : ${c}`);
    for (const mot of ['purple', 'violet', 'yellow', 'gold', 'magenta', 'fuchsia']) assert.ok(!new RegExp(mot, 'i').test(zone), `mot interdit : ${mot}`);
  }
  assert.ok(!/@import|https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(CSS), 'rien d’externe (seul l’espace de noms SVG des icônes en data:)');
});

test('coque : menu vert à gauche, discussion claire au centre (ou la page choisie)', () => {
  assert.ok(/\n:root\{[\s\S]*?--menu-l:256px;[\s\S]*?--fond-page:#eef1ed;/.test(html), 'largeur du menu et fond de page');
  assert.ok(/\nheader\{position:fixed;[^}]*width:var\(--menu-l\);[^}]*linear-gradient\(180deg,#0e3a25 0%,#17563a 55%,#1e6a47 100%\)/.test(CSS), 'menu collé à gauche, dégradé vert');
  assert.ok(/\.bascule button\[aria-pressed=true\][^{]*\{background:#fff;color:#0e3a25/.test(CSS), 'entrée active = pilule blanche, texte vert foncé');
  assert.ok(/\n\.page\{[^}]*grid-template-columns:minmax\(0,1fr\);[^}]*margin:0 0 0 var\(--menu-l\)/.test(CSS), 'menu | une seule colonne au centre');
  assert.ok(CSS.includes('body.discuter .tableau{display:none}') && CSS.includes('body.sur-page .panneau{display:none}'), 'la discussion ou la page, jamais l’une sous l’autre');
  const p = CSS.match(/\n\.panneau\{([^}]*)\}/);
  assert.ok(p, 'règle .panneau');
  assert.ok(p[1].includes('--colonne:760px') && p[1].includes('background:var(--surface)') && p[1].includes('height:100dvh'), 'grande colonne claire, toute la hauteur');
  assert.ok(!/linear-gradient\(180deg,#123f29/.test(CSS), 'plus de panneau vert sombre');
  assert.ok(/html\[data-theme=sombre\] \.panneau\{/.test(CSS), 'le panneau a sa version sombre');
  assert.ok(COQUE.includes('.panneau .fil{padding:8px max(16px,calc((100% - var(--colonne)) / 2)) 14px}'), 'lecture centrée, 760 px au plus');
  assert.ok(/\.panneau form\.ecrire\{width:min\(var\(--colonne\),calc\(100% - 32px\)\);[^}]*border-radius:24px/.test(COQUE), 'saisie arrondie, alignée sur la colonne');
  assert.ok(html.includes('placeholder="Demande n’importe quoi à Léo…"'), 'la saisie invite à tout demander');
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

test('coque : sur téléphone (≤ 900 px) la barre de gauche devient un tiroir, la discussion prend tout l’écran, cibles de 44 px', () => {
  assert.ok(/header\{z-index:60;[^}]*transform:translateX\(-104%\);visibility:hidden/.test(MOBILE), 'tiroir fermé hors de l’écran (et hors du clavier)');
  assert.ok(/header\.ouvert\{transform:none;visibility:visible/.test(MOBILE), 'tiroir ouvert');
  assert.ok(/\.page,body\.discuter \.page\{grid-template-columns:1fr;margin:0/.test(MOBILE), 'une seule colonne, sans marge de menu');
  assert.ok(MOBILE.includes('body.discuter .page{padding:56px 0 0}') && MOBILE.includes('.panneau{height:calc(100vh - 56px);height:calc(100dvh - 56px)}'), 'discussion plein écran sous la barre du haut');
  assert.ok(html.includes('<div class="barre-mobile"><button type="button" id="bMenu" aria-label="Ouvrir le menu" aria-controls="menu" aria-expanded="false">'), 'bouton menu accessible');
  assert.ok(/\.barre-mobile button\{width:44px;height:44px/.test(COQUE) && /\.fermer-menu\{[^}]*width:44px;height:44px/.test(COQUE), 'boutons du haut à 44 px');
  assert.ok(/\.bascule button,header #mParam\{[^}]*min-height:44px/.test(CSS), 'entrées du menu à 44 px');
  assert.ok(JS.includes("$('#voileMenu').onclick=fermerMenu;") && JS.includes("e.key==='Escape'&&$('#menu').classList.contains('ouvert')"), 'le voile et Échap referment le tiroir');
  assert.ok(JS.includes("$('#bMenu').setAttribute('aria-expanded','true')") && JS.includes("$('#bMenu').setAttribute('aria-expanded','false')"), 'aria-expanded suit le tiroir');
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

test('coque : la visionneuse s’ouvre à droite et la page se resserre : la saisie n’est jamais dessous (901 à 1920 px)', () => {
  assert.ok(html.includes('--doc-l:min(720px,44vw);'), 'largeur du panneau de droite');
  assert.ok(CSS.includes('@media (min-width:901px){.visionneuse,html body .visionneuse{top:14px;bottom:14px;left:auto;right:14px;width:var(--doc-l)}body.doc-ouvert .page{padding-right:calc(var(--doc-l) + 28px)}'), 'panneau droit + page resserrée');
  assert.ok(!html.includes('calc(100vw - 720px)') && !html.includes('body.discuter .visionneuse'), 'anciens calculs retirés');
  // Un seul observateur (Léo collègue étape 3) : visionneuse OU panneau Fichiers ; testé en vrai dans fichiers-discussion.test.mjs.
  assert.ok(html.includes("document.body.classList.toggle('doc-ouvert',!$('#visionneuse').hidden||!$('#fichiers').hidden)"), 'la page sait quand la visionneuse est ouverte');
  // Choix : les chiffres sont LUS dans le CSS (largeur du panneau, marge à droite, retrait de la page), pas recopiés.
  // Avant, l'écart était calculé avec 28 et 14 écrits en dur : il valait toujours 14 et ne testait rien.
  // Maintenant, si quelqu'un réduit le retrait de la page ou décale le panneau, l'écart change et le test le voit.
  const largeur = /--doc-l:min\((\d+)px,(\d+)vw\);/.exec(html), droite = /\.visionneuse,html body \.visionneuse\{[^}]*right:(\d+)px;width:var\(--doc-l\)\}/.exec(CSS);
  const retrait = /body\.doc-ouvert \.page\{padding-right:calc\(var\(--doc-l\) \+ (\d+)px\)\}/.exec(CSS);
  assert.ok(largeur && droite && retrait, 'largeur, marge droite et retrait lisibles dans le CSS');
  const [maxDoc, vwDoc, marge, pad] = [+largeur[1], +largeur[2], +droite[1], +retrait[1]];
  // La saisie vit dans .page (donc dans le retrait), la visionneuse en dehors ; aucune des deux zones de discussion n'est en position fixe.
  const page = entre('<div class="page">', '<aside class="visionneuse"');
  assert.ok(page.includes('id="fEcrire"') && page.includes('class="panneau"'), 'la saisie est dans la page qui se resserre');
  assert.ok(!/\.(ecrire|panneau)\{[^}]*position:fixed/.test(html), 'la saisie suit la page (pas en position fixe)');
  for (const vw of [901, 1000, 1180, 1280, 1366, 1440, 1920]) for (const barre of [0, 15]) {
    const menu = vw <= 1180 ? 84 : 256, doc = Math.min(maxDoc, vw * vwDoc / 100);
    const bordDiscussion = vw - barre - (doc + pad), gaucheDoc = vw - barre - marge - doc;
    assert.ok(gaucheDoc - bordDiscussion >= 12, `${vw} px : la visionneuse recouvre ou touche la discussion (écart ${gaucheDoc - bordDiscussion} px)`);
    assert.ok(bordDiscussion - menu >= 300, `${vw} px : discussion assez large (${bordDiscussion - menu})`);
    assert.ok(doc >= 390, `${vw} px : visionneuse assez large (${doc})`);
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
