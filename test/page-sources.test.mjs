// Séance 24 : sources vérifiées. Le moteur envoie r.sources = [{n,titre,url,site}] ;
// la page les montre sous la bulle de Léo, construites en DOM (textContent), protocole revérifié.
// On lit public/tableau.html (et la popup de l'extension) comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const html = lire('public/tableau.html');
const REPERE = '/* ---- Séance 24 : sources vérifiées ---- */';
const FIN = '/* ---- fin Séance 24 sources ---- */';
const CSS_REPERE = '/* Séance 24 : sources vérifiées (blanc, gris clair, vert) */';
const CSS_FIN = '/* fin Séance 24 : sources vérifiées */';
const bloc = html.slice(html.indexOf(REPERE), html.indexOf(FIN) + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);
const fonction = nom => { const i = bloc.indexOf('function ' + nom + '('); assert.ok(i >= 0, `fonction ${nom}`); const j = bloc.indexOf('\nfunction ', i + 10); return bloc.slice(i, j > i ? j : bloc.indexOf(FIN)); };

test('sources : repères uniques, bloc dans la discussion, CSS dans la feuille de style', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN]) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(html.indexOf(REPERE) > html.indexOf('/* ================= DISCUSSION'), 'après le début de la discussion');
  assert.ok(html.indexOf(FIN) < html.indexOf('async function dire('), 'avant dire()');
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'));
});

test('sources : r.sources passe à dire(), et les messages relus gardent leurs sources', () => {
  // Séance 26 : dire() reçoit aussi la carte de la bulle (r.carteBulle), après les sources.
  // Étape 2 « Léo collègue » : en 8e, la bulle déjà remplie en direct (flux.bulle), sinon undefined.
  assert.ok(html.includes('await dire(r.texte||r.erreur,r.humeur,r.carte,r.choix,r.guide,r.sources,r.carteBulle,flux.bulle);'));
  assert.ok(html.includes("async function dire(texte,h='explique',carte,choix,guide,sources,carteBulle){"));
  assert.ok(html.includes("const bl=bulleFlux||bulle('lion');await parler(bl,texte||'…');poserSources(bl,sources);"), 'sources posées après l’écriture du texte');
  const am = html.slice(html.indexOf('function afficherMessage('), html.indexOf('async function ouvrirSession('));
  assert.ok(am.includes('poserSources(b,m.sources)'), 'historique : sources du message stocké');
});

test('sources : construction DOM avec textContent, jamais innerHTML', () => {
  const code = bloc.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(code), 'aucune écriture HTML brute');
  const l = fonction('listeSources');
  assert.ok(l.includes("a.textContent=`[${s.n}] ${s.titre}`"), 'titre en textContent');
  assert.ok(l.includes('site.textContent=s.site'), 'site en textContent');
  assert.ok(l.includes("'Sources vérifiées'"));
  const r = fonction('relierRenvois');
  assert.ok(r.includes('a.textContent=m') && r.includes('document.createTextNode(m)'), 'renvois [n] en texte sûr');
});

test('sources : liens avec target _blank et rel noopener noreferrer', () => {
  // Regex tolérantes (espaces, guillemets, ordre des clés) : on vérifie le sens, pas l'écriture exacte.
  const cible = bloc.match(/target\s*:\s*['"]_blank['"]/g) || [], rel = bloc.match(/rel\s*:\s*['"]noopener noreferrer['"]/g) || [];
  assert.equal(cible.length, 2, 'liste + renvois : target _blank');
  assert.equal(rel.length, 2, 'liste + renvois : rel noopener noreferrer');
  assert.ok(!/rel:'noopener'[,}]/.test(bloc));
});

test('sources : protocole revérifié, 5 au plus (actualité), rien si vide (fonctions exécutées)', () => {
  const code = fonction('urlSource') + '\n' + fonction('sourcesSures') + '\nreturn sourcesSures;';
  const sourcesSures = new Function(code)();
  assert.deepEqual(sourcesSures(undefined), []);
  assert.deepEqual(sourcesSures([]), []);
  assert.deepEqual(sourcesSures('x'), []);
  const mauvais = ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'ftp://a.org', '//a.org', 'https://', 'file:///etc/passwd', 42, null];
  assert.deepEqual(sourcesSures(mauvais.map((url, i) => ({ n: i + 1, titre: 't', url }))), [], 'aucun lien douteux');
  const l = sourcesSures([1, 2, 3, 4, 5, 6].map(n => ({ n, titre: 'Titre ' + n, url: `https://www.exemple${n}.org/page`, site: n === 1 ? 'exemple1.org' : '' })));
  assert.equal(l.length, 5, '5 sources au plus (une réponse d’actualité en cite 5)');
  assert.deepEqual(l[0], { n: 1, titre: 'Titre 1', url: 'https://www.exemple1.org/page', site: 'exemple1.org' });
  assert.equal(l[1].site, 'exemple2.org', 'site déduit de l’adresse si absent');
  const mix = sourcesSures([{ n: 1, url: 'javascript:x' }, { n: 2, titre: 'Bon', url: 'http://ok.org' }, { n: 2, titre: 'Doublon', url: 'https://ok2.org' }]);
  assert.equal(mix.length, 1, 'mauvaise source ignorée, doublon de numéro ignoré');
  assert.equal(mix[0].url, 'http://ok.org/');
  const img = sourcesSures([{ n: 1, url: 'https://a.org', image: 'https://a.org/i.jpg' }, { n: 2, url: 'https://b.org', image: 'http://b.org/i.jpg' }, { n: 3, url: 'https://c.org', image: 'javascript:x' }]);
  assert.equal(img[0].image, 'https://a.org/i.jpg', 'image d’aperçu https gardée');
  assert.ok(!('image' in img[1]) && !('image' in img[2]), 'image http ou douteuse ignorée');
  assert.ok(fonction('poserSources').includes('if(!l.length)return;'), 'rien affiché si aucune source sûre');
});

test('sources : style Dis Léo (variables vert/gris, pas de violet ni de jaune vif), mobile et mouvement réduit', () => {
  assert.ok(css.includes('var(--vert2)') && css.includes('var(--doux)') && css.includes('var(--surface)'));
  assert.ok(!/#[0-9a-f]{3,6}\b/i.test(css), 'uniquement des variables du thème (clair, sombre, panneau)');
  assert.ok(/@media \(max-width:560px\)/.test(css));
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.sources-leo{animation:none!important}}'));
});

test('sources : la popup de l’extension montre aussi les sources de façon sûre', () => {
  const js = lire('extension/popup.js'), page = lire('extension/popup.html');
  assert.match(js, /function\s+blocSources\s*\(\s*sources\s*\)/);
  // La réponse affichée = la bulle (texte en textContent) suivie du bloc des sources (vérifié par le sens, pas au caractère près).
  assert.match(js, /const\s+reponse\s*=\s*\(?\s*r\s*\)?\s*=>[\s\S]{0,200}?textContent\s*:\s*r\.texte[\s\S]{0,120}?blocSources\(\s*r\.sources\s*\)/);
  assert.equal((js.match(/sortie\.replaceChildren\(\s*\.\.\.\s*reponse\(\s*r\s*\)\s*\)/g) || []).length, 2, 'page regardée + question libre');
  assert.ok(js.includes("rel: 'noopener noreferrer'") && js.includes("target: '_blank'"));
  assert.ok(js.includes("x.protocol === 'https:' || x.protocol === 'http:'") && js.includes('ol.children.length >= 4'));
  assert.ok(!/innerHTML/.test(js));
  const st = page.slice(page.indexOf(' .sources{'), page.indexOf(' .err{'));
  assert.ok(st.includes('#26683f') && !/#8b7cf6/.test(st), 'sources en vert');
});
