// Séance 21 : l'accueil vivant (la grande scène du bureau en haut de l'accueil).
// On lit public/tableau.html comme les autres tests de page, et on teste pour de vrai les fonctions pures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const REPERE = '/* ---- Séance 21 : accueil vivant ---- */';
const FIN = '/* ---- fin Séance 21 ---- */';
const CSS_REPERE = '/* Séance 21 : accueil vivant */';
const CSS_FIN = '/* fin Séance 21 : accueil vivant */';
const bloc = html.slice(html.indexOf(REPERE), html.indexOf(FIN) + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);
const sectionDebut = html.indexOf('<section class="accueil" id="accueil"');
const section = html.slice(sectionDebut, html.indexOf('<div class="lanceurs replie">'));

// Les fonctions pures, sorties de la page et évaluées à part.
const SOURCE = html.slice(html.indexOf('// <accueil-etats>'), html.indexOf('// </accueil-etats>'));
const F = new Function(SOURCE + '\nreturn {etatsAgents,agentAuTravail,choisirPostes,phraseJournal,phraseDecisions};')();

test('accueil : repères uniques et à leur place', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN, '// <accueil-etats>', '// </accueil-etats>']) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'), 'CSS dans la feuille de style');
  assert.equal(html.slice(html.indexOf(CSS_FIN) + CSS_FIN.length, html.indexOf('</style>')).trim(), '', 'CSS juste avant </style>');
  const demarrage = html.indexOf('/* ================= DÉMARRAGE ================= */');
  assert.ok(html.indexOf(FIN) < demarrage && html.slice(html.indexOf(FIN) + FIN.length, demarrage).trim() === '', 'JS juste avant le démarrage');
});

test('accueil : la section, son titre accessible et le vrai #salut dedans', () => {
  assert.ok(sectionDebut > html.indexOf('<main class="tableau">'), 'dans le tableau');
  assert.match(section, /aria-label="Le bureau en direct"/);
  assert.equal(html.split('id="salut"').length, 2, '#salut unique');
  assert.ok(section.includes('<h1 class="salut" id="salut">Bonjour<small>'), '#salut déplacé tel quel (salut() remplit son premier texte)');
  for (const id of ['b21Postes', 'b21Leo', 'b21Phrase', 'b21Decider', 'b21Bureau', 'b21Recent', 'b21Projets', 'b21ProjetsListe', 'b21Direct']) assert.ok(section.includes(`id="${id}"`), `#${id}`);
  assert.match(section, />Décider maintenant</);
  assert.match(section, />Entrer au bureau</);
  assert.match(section, /class="b21-decor"[^>]*aria-hidden="true"/, 'décor caché aux lecteurs d’écran');
  assert.ok(!section.includes('{{'), 'aucun reste de maquette');
  assert.ok(!/<script|on\w+=/.test(section), 'pas de script dans le HTML');
});

test('accueil : visible seulement sur l’accueil, mise à jour seulement si visible', () => {
  const i = html.indexOf('function mode(m,detail){'), m = html.slice(i, html.indexOf('\n$(', i));
  assert.equal(m.split("$('#accueil').hidden=page;").length, 2, 'une seule instruction dans mode()');
  assert.ok(m.includes('if(!page)accueilMaj();'));
  assert.ok(bloc.includes("api('bureau/journal?n=30')"), 'lit le journal du bureau');
  assert.match(bloc, /setInterval\(\(\)=>\{if\(!document\.hidden&&!\$\('#accueil'\)\.hidden\)accueilMaj\(\)\},20000\)/);
  assert.ok(bloc.includes("mode('agents')"), 'Entrer au bureau');
  assert.ok(bloc.includes("$('#cartes')?.scrollIntoView"), 'Décider maintenant');
  assert.ok(/catch\{\/\*/.test(bloc) && bloc.includes(".catch(()=>null)"), 'repli silencieux si le serveur ne répond pas');
});

test('accueil : sécurité et règles du produit dans le bloc', () => {
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'outerHTML', 'eval(', 'document.write']) assert.ok(!bloc.includes(x), `interdit : ${x}`);
  assert.ok(bloc.includes('createElementNS'), 'bureaux dessinés en SVG construit');
  for (const zone of [bloc, css, section]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047|ffd54a)/i.test(zone), 'ni violet ni jaune vif');
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia|gold)\b/i.test(zone), 'pas de couleur nommée interdite');
    assert.ok(!/premium/i.test(zone), 'rien de Premium');
    assert.ok(!/\d+\s?%\s?(cpu|perf)/i.test(zone), 'pas de chiffre inventé');
  }
});

test('accueil : animations b21- (transform/opacity), coupées si l’on réduit les animations', () => {
  const noms = [...css.matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]);
  assert.ok(noms.length >= 3);
  for (const n of noms) {
    assert.ok(n.startsWith('b21-'), `préfixe b21- : ${n}`);
    assert.equal(html.split(`@keyframes ${n}{`).length, 2, `keyframes unique : ${n}`);
    const corps = css.slice(css.indexOf(`@keyframes ${n}{`)).match(/^@keyframes [\w-]+\{((?:[^{}]*\{[^}]*\})*)\}/)[1];
    for (const [, decl] of corps.matchAll(/\{([^}]*)\}/g)) for (const p of decl.split(';').filter(Boolean)) assert.ok(/^(transform|opacity):/.test(p.trim()), `${n} : ${p}`);
  }
  assert.ok(css.includes('@media (prefers-reduced-motion:reduce){.accueil *,.accueil *::before,.accueil *::after{animation:none!important;transition:none!important}}'));
  assert.ok(/\.b21-decor\{[^}]*pointer-events:none/.test(css), 'décor non cliquable');
  for (const m of css.matchAll(/transition:([^;}]*)/g)) assert.ok(/^(opacity [^,]*|none!important)$/.test(m[1]), `transition : ${m[1]}`);
});

test('accueil : thème sombre et téléphone', () => {
  assert.ok(css.includes('html[data-theme=sombre] .accueil{'), 'scène du soir en thème sombre');
  const mobile = css.slice(css.indexOf('@media (max-width:900px){'));
  assert.ok(mobile.includes('.b21-poste.p4,.accueil .b21-poste.p5{display:none}'), '3 postes max sur téléphone');
  assert.ok(mobile.includes('.b21-cartes{grid-template-columns:1fr}'), 'une colonne');
  assert.ok(/\.b21-btn\{[^}]*min-height:44px/.test(css) && /\.b21-projet\{[^}]*min-height:44px/.test(css), 'cibles ≥ 44 px');
  assert.ok(css.includes('.accueil .salut{'), '#salut restylé pour la scène seulement');
  assert.ok(html.includes('.salut{margin:0 0 18px;color:#fff;'), 'règle .salut d’origine intacte');
});

test('état : « commence » récent → au travail, fini ou échec → au repos', () => {
  const t0 = Date.parse('2026-12-21T10:00:00Z'), iso = ms => new Date(ms).toISOString();
  const e = F.etatsAgents([
    { n: 1, t: iso(t0 - 60000), qui: 'leo-web', quoi: 'etape-debut' },
    { n: 2, t: iso(t0 - 50000), qui: 'sa-testeur', quoi: 'etape-debut' },
    { n: 3, t: iso(t0 - 40000), qui: 'sa-testeur', quoi: 'etape-fait' },
    { n: 4, t: iso(t0 - 30000), qui: 'leo-studio', quoi: 'etape-debut' },
    { n: 5, t: iso(t0 - 20000), qui: 'leo-studio', quoi: 'etape-echec' },
    { n: 6, t: iso(t0 - 10000), qui: 'leo-chef', quoi: 'mission-debut' },
    { n: 7, t: iso(t0 - 5000), qui: 'claude:dev-moteur', quoi: 'claude-agent-debut' },
  ], t0);
  assert.equal(e['leo-web'], 'travail');
  assert.equal(e['sa-testeur'], 'repos');
  assert.equal(e['leo-studio'], 'repos');
  assert.equal(e['leo-chef'], 'travail', 'mission en cours');
  assert.equal(e['claude:dev-moteur'], 'travail');
});

test('état : plus de 10 minutes sans nouvelle → au repos ; lignes cassées ignorées', () => {
  const t0 = Date.parse('2026-12-21T10:00:00Z');
  const e = F.etatsAgents([null, 'texte', { n: 1, qui: 'x', quoi: 'etape-debut', t: new Date(t0 - 11 * 60000).toISOString() },
    { n: 2, qui: 'y', quoi: 'etape-debut', t: 'pas une date' }, { n: 3, quoi: 'etape-debut', t: new Date(t0).toISOString() }], t0);
  assert.deepEqual(e, { x: 'repos', y: 'repos' });
  assert.deepEqual(F.etatsAgents(undefined, t0), {});
  // l'ordre d'arrivée ne compte pas : c'est le numéro de ligne qui décide
  const t = new Date(t0).toISOString();
  assert.equal(F.etatsAgents([{ n: 9, qui: 'z', quoi: 'etape-fait', t }, { n: 8, qui: 'z', quoi: 'etape-debut', t }], t0).z, 'repos');
});

test('état : un sous-agent Claude est au travail par son nom', () => {
  const etats = { 'claude:testeur': 'travail', 'leo-web': 'repos' };
  assert.equal(F.agentAuTravail(etats, { id: 'sa-testeur', sousAgent: 'testeur' }), true);
  assert.equal(F.agentAuTravail(etats, { id: 'leo-web' }), false);
  assert.equal(F.agentAuTravail(etats, null), false);
});

test('postes : les responsables d’abord, 5 au plus, jamais Léo', () => {
  const equipe = ['leo-chef', 'a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => ({ id }));
  const v = { equipe, organigramme: [{ responsable: 'c' }, { responsable: null }, { responsable: 'leo-chef' }, { responsable: 'f' }, { responsable: 'inconnu' }] };
  assert.deepEqual(F.choisirPostes(v).map(a => a.id), ['c', 'f', 'a', 'b', 'd']);
  assert.deepEqual(F.choisirPostes({ equipe: [{ id: 'leo-chef' }, { id: 'a' }] }).map(a => a.id), ['a']);
  assert.deepEqual(F.choisirPostes(null), []);
});

test('phrases : simples, vraies, bornées', () => {
  assert.equal(F.phraseJournal({ nom: 'Testeur', quoi: 'etape-fait', texte: 'Lancer les tests' }), 'Testeur a fini : Lancer les tests');
  assert.equal(F.phraseJournal({ nom: 'Harvey', quoi: 'embauche', texte: 'rejoint l’équipe' }), 'Harvey rejoint l’équipe');
  assert.equal(F.phraseJournal({ nom: 'Léo', quoi: 'mission-fin', texte: 'fini' }), 'Léo a terminé une mission');
  assert.equal(F.phraseJournal({ qui: 'leo-web', quoi: 'outil-propose', texte: 'Inkscape' }), 'leo-web : Inkscape');
  assert.ok(F.phraseJournal({ nom: 'X', quoi: 'etape-debut', texte: 'a'.repeat(400) }).length <= 120);
  assert.equal(F.phraseJournal(null), '');
  assert.equal(F.phraseDecisions(0), 'Rien à décider pour l’instant.');
  assert.equal(F.phraseDecisions(1), '1 décision t’attend.');
  assert.equal(F.phraseDecisions(3), '3 décisions t’attendent.');
});
