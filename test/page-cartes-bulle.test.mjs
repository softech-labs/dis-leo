// Séance 26 : la carte que Léo présente s'affiche DANS la bulle du chat, avec ses boutons.
// On lit public/tableau.html et la popup de l'extension comme les autres tests de page,
// et on exécute pour de vrai les petites fonctions pures (repères // <cartes-bulle-pures>).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const lire = f => readFileSync(fileURLToPath(new URL('../' + f, import.meta.url)), 'utf8');
const html = lire('public/tableau.html');
const REPERE = '/* ---- Séance 26 : cartes dans la bulle ---- */';
const FIN = '/* ---- fin Séance 26 cartes ---- */';
const CSS_REPERE = '/* Séance 26 : cartes dans la bulle (couleurs du panneau : lisible en clair comme en sombre) */';
const CSS_FIN = '/* fin Séance 26 : cartes dans la bulle */';
const bloc = html.slice(html.indexOf(REPERE), html.indexOf(FIN) + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);
const sansCommentaires = t => t.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
const fonction = nom => { const i = bloc.indexOf('function ' + nom + '('); assert.ok(i >= 0, `fonction ${nom}`); const j = bloc.indexOf('\nfunction ', i + 10); return bloc.slice(i, j > i ? j : bloc.indexOf(FIN)); };
const entre = (a, b) => html.slice(html.indexOf(a), html.indexOf(b));
const PURES = bloc.slice(bloc.indexOf('// <cartes-bulle-pures>'), bloc.indexOf('// </cartes-bulle-pures>'));
const F = new Function(PURES + '\nreturn {pucesRestantes,carteBulleSure};')();

test('cartes bulle : repères uniques, JS dans la discussion, CSS dans la feuille de style', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN, '// <cartes-bulle-pures>', '// </cartes-bulle-pures>']) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(html.indexOf(REPERE) > html.indexOf('/* ================= DISCUSSION'), 'après le début de la discussion');
  assert.ok(html.indexOf(FIN) < html.indexOf('async function dire('), 'avant dire()');
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'));
  assert.ok(fonction('poserCarteBulle').length > 50, 'fonction de rendu présente');
});

test('cartes bulle : construction DOM en textContent, jamais innerHTML, rien du serveur en nom d’attribut', () => {
  const code = sansCommentaires(bloc);
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(code), 'aucune écriture HTML brute');
  assert.ok(code.includes('titre.textContent=c.titre') && code.includes('p.textContent=c.resume') && code.includes('l.textContent=x'));
  assert.ok(code.includes("k.setAttribute('aria-label','Décision : '+c.titre)") && code.includes("role:'group'"), 'groupe accessible « Décision : titre »');
  assert.ok(!/el\([^)]*\{\s*\[/.test(code), 'pas de clé calculée dans el()');
});

test('cartes bulle : envoyer() garde sa signature et ajoute la carte au corps', () => {
  const env = entre('async function envoyer(', '/* ================= SESSIONS DE DISCUSSION');
  assert.ok(env.startsWith('async function envoyer(m,affiche,carte){'));
  assert.ok(env.includes('const corps={message:m,session:SESSION,pieces:pj.map(p=>p.id)};if(carte!=null)corps.carte=carte;'));
  assert.ok(env.includes("api('discuter',corps)"));
  assert.ok(env.includes('await dire(r.texte||r.erreur,r.humeur,r.carte,r.choix,r.guide,r.sources,r.carteBulle);'));
});

test('cartes bulle : dire() fige les anciennes, pose la carte sous la bulle et ne fait plus voler le lion', () => {
  const d = entre('async function dire(', 'async function envoyer(');
  assert.ok(d.indexOf('figerCartesBulle()') < d.indexOf("bulle('lion')"), 'les cartes précédentes se figent à chaque nouvelle bulle');
  assert.ok(d.indexOf('poserSources(bl,sources)') < d.indexOf('poserCarteBulle(carteBulle)'), 'après le texte et les sources');
  assert.ok(d.includes('if(cb)choix=pucesRestantes(choix,carteBulle);'));
  assert.ok(d.includes('if(carte&&!cb)montrer(carte);'), 'montrer() seulement sans carte de bulle');
});

test('cartes bulle : Oui / Non / Plus tard passent par envoyer(…, c.id) — même chemin que taper', () => {
  const a = fonction('actionsCarteBulle');
  for (const r of ['Oui', 'Non', 'Plus tard']) assert.ok(a.includes(`envoyer('${r}',undefined,c.id)`), `${r} → envoyer`);
  assert.ok(a.includes("if(!c.cliquer){"), 'cas normal séparé du cas « cliquer »');
  const v = fonction('verrouCarteBulle');
  assert.ok(v.includes('b.disabled=true'), 'après un clic, tous les boutons sont éteints');
  assert.equal((a.match(/verrouCarteBulle\(k,/g) || []).length, 4, 'chaque bouton verrouille la carte');
  assert.ok(fonction('boutonArme').includes("verrouCarteBulle(k,'Oui')"), 'le bouton armé aussi');
});

test('cartes bulle : carte « cliquer » armée (Confirmer ?) puis decider, comme le panneau', () => {
  const b = fonction('boutonArme');
  assert.ok(b.includes("b.textContent='Confirmer ?'") && b.includes('5000'), '1er clic : Confirmer ? pendant 5 s');
  assert.ok(b.includes("api('decider/'+c.id,{decision:'oui',choix:o?.id,confirme:!!o?.attention})"), '2e clic : décision directe');
  assert.ok(b.includes('await annoncerDecision(r)') && b.includes('setTimeout(rafraichir,850)'));
  const a = fonction('actionsCarteBulle');
  assert.ok(a.includes("api('decider/'+c.id,{decision:'non'})"), 'Non direct');
  assert.ok(a.includes("o.attention?'cb-danger'"), 'option attention en style danger');
  assert.ok(fonction('poserCarteBulle').includes('Celle-ci, c’est ton clic qui décide'), 'la raison est dite en une phrase');
  // La logique « que dit Léo après une décision » est partagée avec choisir() du panneau.
  const ch = entre('async function choisir(', 'async function tout(');
  assert.ok(ch.includes("if(d==='oui')annoncerDecision(r);"));
  assert.ok(fonction('annoncerDecision').includes("r.statut==='file'"));
});

test('cartes bulle : figer = plus de boutons, « Plus valable ici » et Revoir cette carte, aussi après expireDans', () => {
  const f = fonction('figerCarteBulle');
  assert.ok(f.includes(".cb-actions,.cb-raison") && f.includes('x.remove()'), 'boutons retirés');
  assert.ok(f.includes("'Plus valable ici.'") && f.includes("'Revoir cette carte'"));
  assert.ok(f.includes("envoyer('Montre la décision',undefined,id)"));
  assert.ok(fonction('poserCarteBulle').includes('setTimeout(()=>figerCarteBulle(k),c.expireDans)'), 'figée à l’expiration');
  assert.ok(bloc.includes("fil.querySelectorAll('.carte-bulle:not(.figee)').forEach(figerCarteBulle)"), 'une seule carte vivante');
  assert.ok(fonction('poserCarteBulle').includes('fil.scrollTop=1e9'));
});

test('cartes bulle : l’historique montre une carte figée (carteResume), jamais de Oui direct', () => {
  const am = entre('function afficherMessage(', 'async function ouvrirSession(');
  assert.ok(am.includes('if(m.carteResume)carteBulleFigee(m.carte,m.carteResume);'));
  const f = fonction('carteBulleFigee');
  assert.ok(f.includes('figerCarteBulle(k)') && !f.includes('actionsCarteBulle') && !/'Oui'/.test(f), 'aucun bouton de décision');
});

test('cartes bulle : fonctions pures (exécutées)', () => {
  const { pucesRestantes, carteBulleSure } = F;
  const choix = ['Oui', 'Non', 'Plus tard', 'La suivante', 'Tout accepter (3)', 'La première'];
  assert.deepEqual(pucesRestantes(choix, { id: 'a' }), ['La suivante', 'Tout accepter (3)', 'La première']);
  assert.deepEqual(pucesRestantes(choix, null), choix, 'sans carte : rien ne change');
  assert.deepEqual(pucesRestantes(undefined, { id: 'a' }), []);
  assert.equal(carteBulleSure(null), null);
  assert.equal(carteBulleSure({ titre: 'x' }), null, 'sans id');
  assert.equal(carteBulleSure({ id: '../x?y' }), null, 'id douteux refusé');
  const c = carteBulleSure({ id: 'abc-1', titre: '  Ranger  ', resume: 'r', details: ['a', '', 3, 'b', 'c', 'd', 'e'], nomModule: 'PC', rang: 2, total: 5, cliquer: false, raison: 'x', options: [{ id: 'o' }] });
  assert.equal(c.titre, 'Ranger');
  assert.deepEqual(c.details, ['a', 'b', 'c', 'd'], '4 détails au plus, textes seulement');
  assert.equal(c.rang, 2); assert.equal(c.total, 5);
  assert.deepEqual(c.options, [], 'pas d’options si la carte ne se clique pas');
  assert.equal(c.raison, '');
  assert.equal(c.expireDans, 600000, '10 min par défaut');
  const k = carteBulleSure({ id: 'k', cliquer: true, raison: 'supprimer pour de bon', rang: 9, total: 3, options: [{ id: 'definitif', label: 'Supprimer', attention: true }, { id: 'mauvais id!' }, 'x'], expireDans: 5000 });
  assert.equal(k.cliquer, true); assert.equal(k.rang, null, 'rang incohérent ignoré');
  assert.deepEqual(k.options, [{ id: 'definitif', label: 'Supprimer', attention: true, aide: '' }]);
  assert.equal(k.raison, 'supprimer pour de bon'); assert.equal(k.expireDans, 5000);
  assert.equal(carteBulleSure({ id: 'z' }).titre, 'Une décision');
});

test('cartes bulle : style du panneau (variables seulement), boutons ≥ 40 px, téléphone et mouvement réduit', () => {
  assert.ok(css.includes('.carte-bulle{'));
  for (const v of ['var(--surface2)', 'var(--encre)', 'var(--doux)', 'var(--vert)', 'var(--rouge)', 'var(--ligne)']) assert.ok(css.includes(v), v);
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i.test(css), 'aucune couleur en dur');
  assert.ok(!/violet|purple|magenta|yellow|jaune|gold/i.test(css));
  assert.ok(css.includes('max-width:88%') && css.includes('border-bottom-left-radius:5px'), 'comme la bulle de Léo');
  assert.ok(css.includes('min-height:40px') && css.includes(':focus-visible'));
  assert.ok(/@media \(max-width:560px\)\{[^\n]*min-height:44px/.test(css));
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.carte-bulle{animation:none!important}'));
  assert.ok(!/(^|[^-])\.carte[\s{.:,[]/m.test(css), 'les sélecteurs .carte du panneau ne sont pas touchés');
});

test('cartes bulle : la popup garde sa discussion, envoie carte: id, ne décide jamais elle-même', () => {
  const js = lire('extension/popup.js'), page = lire('extension/popup.html');
  assert.ok(js.includes("get('sessionPopup')") && js.includes('set({ sessionPopup: r.session })'), 'sa propre discussion');
  assert.ok(js.includes("api('/api/ext/discuter', corps)") && js.includes('if (carte) corps.carte = carte;'), 'carte: id envoyé');
  assert.match(js, /const reponse = r => \[[^\n]*blocSources\(r\.sources\), blocCarte\(r\.carteBulle\)\]/);
  assert.ok(!/innerHTML/.test(js));
  assert.ok(!/decider/.test(js), 'aucune décision directe dans la popup');
  assert.ok(js.includes("'Celle-ci se valide sur le tableau de Léo'"));
  for (const r of ["'cb-oui', 'Oui'", "'cb-non', 'Non'", "'Plus tard'"]) assert.ok(js.includes(r), r);
  assert.ok(js.includes("'Plus valable ici.'") && js.includes('figerCarte(k)'), 'figée après expireDans');
  const st = page.slice(page.indexOf('/* Séance 26'), page.indexOf('</style>'));
  assert.ok(st.includes('#2f7d4f') && st.includes('#26683f') && !/#8b7cf6/i.test(st), 'vert naturel, pas de violet ajouté');
});
