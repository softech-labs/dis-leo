// Séance 21 : l'accueil vivant (la grande scène du bureau en haut de l'accueil).
// On lit public/tableau.html comme les autres tests de page, et on teste pour de vrai les fonctions pures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { instantane } from '../src/vitrine.mjs';
import { postePublic } from '../vitrine/schema.mjs';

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
// La même chose, avec la vraie fonction masquer() de la page (clés et jetons cachés).
const MASQUER = html.slice(html.indexOf('function masquer(t){'), html.indexOf('\n', html.indexOf('function masquer(t){')));
const FM = new Function(MASQUER + '\n' + SOURCE + '\nreturn {phraseJournal};')();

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
  assert.equal(m.split("$('#accueil').hidden=cacherScene;").length, 2, 'une seule instruction dans mode()');
  assert.ok(m.includes('if(!cacherScene)accueilMaj();'));
  assert.ok(bloc.includes("api('bureau/journal?n=30')"), 'lit le journal du bureau');
  assert.match(bloc, /setInterval\(\(\)=>\{if\(!document\.hidden&&!\$\('#accueil'\)\.hidden\)accueilMaj\(\)\},20000\)/);
  assert.ok(!bloc.includes('accueilPhrase()},3000)'), 'plus de relecture toutes les 3 s : rafraichir() prévient l’accueil');
  assert.ok(html.includes("if(e===empreinte)return actives;empreinte=e;try{accueilPhrase()}catch{}"), 'la phrase suit les cartes à chaque changement');
  assert.ok(bloc.includes("lesCartes.filter(c=>c.statut==='attente'&&!masques.has(c.module))"), 'seules les cartes visibles comptent');
  assert.ok(bloc.includes("mode('agents')"), 'Entrer au bureau');
  assert.ok(bloc.includes("$('#cartes')?.scrollIntoView"), 'Décider maintenant');
  assert.ok(bloc.includes("$('#b21Decider').onclick=()=>{\n  mode('taches','valider');\n  $('#cartes')?.scrollIntoView("), 'Décider maintenant ouvre Tâches > À valider, puis descend aux cartes (bloc explicite)');
  assert.ok(!bloc.includes("mode('taches','valider')||"), 'plus d’astuce avec ||');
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
  assert.ok(!html.includes('b21-pouls') && /\.b21-direct i\{[^}]*animation:c21-pouls/.test(css) && /\.b21-pastille::after\{[^}]*animation:c21-pouls/.test(css), 'un seul pouls, celui de la coque');
  for (const m of css.matchAll(/transition:([^;}]*)/g)) assert.ok(/^(opacity [^,]*|none!important)$/.test(m[1]), `transition : ${m[1]}`);
});

test('accueil : thème sombre et téléphone', () => {
  assert.ok(css.includes('html[data-theme=sombre] .accueil{'), 'scène du soir en thème sombre');
  const mobile = css.slice(css.indexOf('@media (max-width:900px){'));
  assert.ok(mobile.includes('.accueil .b21-poste.p4{display:none}'), '3 postes max sur téléphone');
  assert.ok(!css.includes('.p5'), 'plus de 5e poste');
  assert.ok(mobile.includes('.b21-cartes{grid-template-columns:1fr}'), 'une colonne');
  assert.ok(/\.b21-btn\{[^}]*min-height:44px/.test(css) && /\.b21-projet\{[^}]*min-height:44px/.test(css), 'cibles ≥ 44 px');
  assert.ok(css.includes('.accueil .salut{'), '#salut stylé pour la scène');
  assert.equal(html.split('.salut small{').length, 2, 'une seule règle .salut small (dans .accueil)');
  assert.ok(css.includes('.accueil .b21-carte{background:var(--surface);border-radius:20px;padding:16px 18px;box-shadow:var(--ombre-carte);'), 'petites cartes : ombre partagée');
  assert.ok(css.includes('html[data-theme=sombre] .accueil .b21-carte{border:1px solid var(--ligne)}'), 'petites cartes bordées en sombre');
  assert.ok(/\.b21-liste li small\{[^}]*color:var\(--doux\)/.test(css), 'heures lisibles');
});

test('accueil : lisible sur le voile vert (PC et téléphone)', () => {
  assert.ok(css.includes('.accueil .b21-btn.verre{background:rgba(14,58,37,.55);color:#fff;border:1px solid rgba(255,255,255,.35);'));
  assert.ok(css.includes('.accueil .b21-voile{position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(90deg,rgba(14,58,37,.9) 0,rgba(14,58,37,.72) 40%,rgba(14,58,37,0) 62%)}'));
  assert.ok(css.includes('.accueil .b21-voile{background:linear-gradient(180deg,rgba(14,58,37,.9) 0,rgba(14,58,37,.7) 55%,rgba(14,58,37,0) 78%)}'));
});

test('accueil : écran moyen, le texte ne touche plus les postes (la scène ne vit plus à côté de la discussion)', () => {
  const moyen = css.slice(css.indexOf('@media (min-width:901px) and (max-width:1180px){'));
  // Léo collègue : la discussion et les pages ne s'affichent plus côte à côte → plus de règle « body.discuter .accueil »
  assert.ok(!css.includes('body.discuter .accueil'), 'plus de scène resserrée à côté de la discussion');
  for (const [z, p] of [[moyen, '.accueil ']]) {
    const bloc = z.slice(0, z.indexOf('\n}'));
    assert.ok(bloc.includes(`${p}.b21-texte{width:min(300px,40%)}`), `${p}: texte plus court`);
    assert.ok(bloc.includes(`${p}.b21-poste.p1{left:60%}`) && bloc.includes(`${p}.b21-poste.p2{left:71%}`) && bloc.includes(`${p}.b21-poste.p3{left:82%}`), `${p}: postes décalés`);
    assert.ok(bloc.includes(`${p}.b21-poste.p4{display:none}`), `${p}: 3 postes`);
    assert.ok(bloc.includes(`${p}.b21-leo{transform:scale(.8);transform-origin:100% 100%}`), `${p}: Léo réduit`);
  }
});

test('accueil : honnête — « … » au départ, « Rien de neuf » seulement si le journal répond vide, rien d’effacé en cas de panne', () => {
  assert.ok(section.includes('<ul class="b21-liste" id="b21Recent"><li class="b21-vide">…</li></ul>'), 'au départ : « … »');
  assert.ok(!html.includes('Ton équipe se repose.'), 'plus de phrase « se repose » inventée');
  assert.ok(bloc.includes("'Rien de neuf pour l’instant.'"));
  assert.ok(bloc.includes("if(lignes){accueilRecent(lignes);ACCUEIL.etats=etatsAgents(lignes,Date.now())}"), 'journal muet : liste et états d’avant gardés');
  assert.ok(bloc.includes('accueilScene(ACCUEIL.etats)'));
  assert.ok(!bloc.includes('accueilRecent([])'), 'plus de branche morte');
  assert.ok(!bloc.includes('ACCUEIL.projets'), 'ACCUEIL.projets jamais lu : retiré');
});

test('accueil : un appel bloqué ne fige pas l’accueil plus de 30 s', () => {
  assert.ok(bloc.includes('const ACCUEIL_BLOQUE=30000;'));
  assert.ok(bloc.includes('if(ACCUEIL.enCours&&Date.now()-ACCUEIL.enCours<ACCUEIL_BLOQUE)return;'));
  assert.ok(bloc.includes('finally{if(tour===ACCUEIL.tour)ACCUEIL.enCours=0}'));
  assert.ok(bloc.includes('if(tour!==ACCUEIL.tour)return;'), 'une vieille réponse n’écrase pas une plus récente');
});

test('accueil : visages seulement en https ou chemin local, postes sans bulle', () => {
  assert.ok(bloc.includes('/^\\/[^/\\\\]/.test(a.visage)'), 'chemin local : ni // ni \\ après la barre');
  const re = /^\/[^/\\]/;
  assert.ok(re.test('/avatars/a.png') && !re.test('//mal.example/x.png') && !re.test('/\\mal.example\\x.png'));
  const poste = bloc.slice(bloc.indexOf('function accueilPoste('), bloc.indexOf('function accueilPhrase('));
  assert.ok(!poste.includes('title'), 'pas de bulle sur un élément non cliquable');
});

const T0 = Date.parse('2026-12-21T10:00:00Z'), iso = ms => new Date(ms).toISOString();

test('état : seules les lignes travail/repos comptent (comme la vitrine)', () => {
  const e = F.etatsAgents([
    { n: 1, t: iso(T0 - 60000), qui: 'leo-web', quoi: 'etape-debut' },
    { n: 2, t: iso(T0 - 50000), qui: 'claude:testeur', quoi: 'etape-debut' },
    { n: 3, t: iso(T0 - 40000), qui: 'claude:testeur', quoi: 'etape-fait' },
    { n: 4, t: iso(T0 - 30000), qui: 'leo-studio', quoi: 'fiche-ouverte' },
    { n: 5, t: iso(T0 - 25000), qui: 'leo-studio', quoi: 'tour-de-table' },
    { n: 6, t: iso(T0 - 24000), qui: 'leo-studio', quoi: 'question' },
    { n: 7, t: iso(T0 - 23000), qui: 'leo-web', quoi: 'outil-propose' },
    { n: 8, t: iso(T0 - 20000), qui: 'leo-compta', quoi: 'embauche' },
    { n: 9, t: iso(T0 - 5000), qui: 'claude:dev-moteur', quoi: 'claude-agent-debut' },
    { n: 10, t: iso(T0 - 4000), qui: 'leo-juriste', quoi: 'fiche-ouverte' },
    { n: 11, t: iso(T0 - 3000), qui: 'leo-juriste', quoi: 'fiche-fermee' },
    { n: 12, t: iso(T0 - 2000), qui: 'claude', quoi: 'claude-agent-debut' },
    { n: 13, t: iso(T0 - 1000), qui: 'claude', quoi: 'claude-agent-fin' },
  ], T0);
  assert.deepEqual(e, { 'leo-web': 'travail', 'sa-testeur': 'repos', 'leo-studio': 'travail', 'sa-dev-moteur': 'travail', 'leo-juriste': 'repos', 'claude-code': 'repos' });
});

test('état : Léo au travail tant qu’une mission ou une session Claude Code n’a pas sa fin', () => {
  const l = (n, quoi, mission) => ({ n, t: iso(T0 - 60000 + n), qui: 'leo-chef', quoi, mission });
  assert.equal(F.etatsAgents([l(1, 'mission-debut', 'a')], T0)['leo-chef'], 'travail');
  assert.equal(F.etatsAgents([l(1, 'mission-debut', 'a'), l(2, 'mission-fin', 'a')], T0)['leo-chef'], undefined);
  assert.equal(F.etatsAgents([l(1, 'mission-debut', 'a'), l(2, 'claude-debut', 'b'), l(3, 'mission-fin', 'a')], T0)['leo-chef'], 'travail');
  assert.equal(F.etatsAgents([l(1, 'claude-debut', 'b'), l(2, 'mission-fin', 'b')], T0)['leo-chef'], 'travail', 'une fin de mission ne ferme pas Claude Code');
  assert.equal(F.etatsAgents([l(1, 'etape-debut'), l(2, 'mission-debut', 'a'), l(3, 'mission-fin', 'a')], T0)['leo-chef'], 'repos');
});

test('état : plus de 30 minutes → ne compte plus ; lignes cassées ou dans le futur ignorées ; l’ordre du journal décide', () => {
  const e = F.etatsAgents([null, 'texte', { n: 1, qui: 'x', quoi: 'etape-debut', t: iso(T0 - 31 * 60000) },
    { n: 2, qui: 'w', quoi: 'etape-debut', t: iso(T0 - 29 * 60000) },
    { n: 3, qui: 'y', quoi: 'etape-debut', t: 'pas une date' }, { n: 4, quoi: 'etape-debut', t: iso(T0) },
    { n: 5, qui: 'z', quoi: 'etape-debut', t: iso(T0 + 5 * 60000) }, { n: 6, qui: { a: 1 }, quoi: 'etape-debut', t: iso(T0) }], T0);
  assert.deepEqual(e, { w: 'travail' });
  assert.deepEqual(F.etatsAgents(undefined, T0), {});
  const t = iso(T0);
  assert.equal(F.etatsAgents([{ n: 9, qui: 'z', quoi: 'etape-fait', t }, { n: 8, qui: 'z', quoi: 'etape-debut', t }], T0).z, 'repos');
  assert.equal(Object.getPrototypeOf(F.etatsAgents([{ n: 1, qui: '__proto__', quoi: 'etape-debut', t }], T0)), Object.prototype, 'un nom piégé ne change rien');
});

test('état : mêmes réponses que vitrine.instantane sur les mêmes journaux', () => {
  const equipe = [
    { id: 'leo-chef', service: 'direction', poste: 'Chef' },
    { id: 'leo-web', service: 'recherche', poste: 'Analyste web' },
    { id: 'leo-compta', service: 'admin', poste: 'Comptable' },
    { id: 'leo-juriste', service: 'juridique', poste: 'Juriste' },
    { id: 'sa-testeur', type: 'sousagent', sousAgent: 'testeur', service: 'qualite', poste: 'Testeuse qualité' },
    { id: 'sa-dev-moteur', type: 'sousagent', sousAgent: 'dev-moteur', service: 'dev', poste: 'Développeur moteur (Node.js)' },
    { id: 'claude-code', service: 'dev', poste: 'Développeur autonome' },
  ];
  const quis = ['leo-chef', 'leo-web', 'leo-compta', 'leo-juriste', 'claude:testeur', 'claude:dev-moteur', 'claude', 'inconnu', 7];
  // pas de réunion ici : la vitrine montre « en réunion », l'accueil ne connaît que travail / repos
  const quois = ['etape-debut', 'etape-fait', 'etape-echec', 'manque', 'revue', 'correction', 'claude-agent-debut', 'claude-agent-fin',
    'fiche-ouverte', 'fiche-fermee', 'mission-debut', 'mission-fin', 'claude-debut', 'claude-fin', 'tour-de-table', 'question', 'embauche', 'outil-propose', 'garde-fou'];
  let graine = 21;
  const hasard = k => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine % k; };
  for (let essai = 0; essai < 400; essai++) {
    const lignes = Array.from({ length: 1 + hasard(25) }, () => ({
      n: hasard(40), t: iso(T0 - hasard(40) * 60000 + (hasard(3) === 0 ? 5 * 60000 : 0)), qui: quis[hasard(quis.length)],
      quoi: quois[hasard(quois.length)], mission: ['a', 'b', undefined][hasard(3)], texte: 'x',
    }));
    const v = instantane({ equipe, lignes, maintenant: T0 }), e = F.etatsAgents(lignes, T0);
    assert.equal(v.leo === 'travail', e['leo-chef'] === 'travail', `essai ${essai} : Léo`);
    for (const a of equipe.slice(1)) {
      const p = v.services.find(s => s.id === a.service).postes.find(x => x.poste === postePublic(a.poste));
      assert.ok(p, `${a.id} dans la vitrine`);
      assert.equal(F.agentAuTravail(e, a), p.etat === 'travail', `essai ${essai} : ${a.id}`);
    }
  }
});

test('état : un sous-agent Claude est au travail par son nom', () => {
  const etats = { 'sa-testeur': 'travail', 'leo-web': 'repos' };
  assert.equal(F.agentAuTravail(etats, { id: 'sa-testeur', sousAgent: 'testeur' }), true);
  assert.equal(F.agentAuTravail(etats, { id: 'autre', sousAgent: 'testeur' }), true);
  assert.equal(F.agentAuTravail(etats, { id: 'leo-web' }), false);
  assert.equal(F.agentAuTravail(etats, null), false);
});

test('postes : les responsables d’abord, 4 au plus, jamais Léo, jamais deux fois', () => {
  const equipe = ['leo-chef', 'a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => ({ id }));
  const v = { equipe, organigramme: [{ responsable: 'c' }, { responsable: null }, { responsable: 'leo-chef' }, { responsable: 'f' }, { responsable: 'inconnu' }] };
  assert.deepEqual(F.choisirPostes(v).map(a => a.id), ['c', 'f', 'a', 'b']);
  assert.deepEqual(F.choisirPostes({ equipe: [{ id: 'a' }, { id: 'a', nom: 'double' }, { id: 'b' }, { id: 'b' }] }).map(a => a.id), ['a', 'b']);
  assert.deepEqual(F.choisirPostes({ equipe: [{ id: 'a' }, { id: 'a' }], organigramme: [{ responsable: 'a' }, { responsable: 'a' }] }).length, 1);
  assert.ok(bloc.includes('choisirPostes(ACCUEIL.equipe)'), 'la scène prend le maximum par défaut');
  assert.deepEqual(F.choisirPostes({ equipe: [{ id: 'leo-chef' }, { id: 'a' }] }).map(a => a.id), ['a']);
  assert.deepEqual(F.choisirPostes(null), []);
});

test('phrases : la demande d’une mission ne s’affiche pas ; coupe propre à 90 caractères ; clés masquées', () => {
  assert.equal(F.phraseJournal({ nom: 'Léo', quoi: 'mission-debut', texte: 'Écris à jean@exemple.fr au 06 12 34 56 78' }), 'Léo lance une mission');
  assert.equal(F.phraseJournal({ qui: 'claude', quoi: 'claude-debut', texte: 'Corrige le projet secret' }), 'claude lance Claude Code');
  const p = F.phraseJournal({ nom: 'Testeur', quoi: 'etape-fait', texte: '🦁'.repeat(200) });
  assert.equal(p, 'Testeur a fini : ' + '🦁'.repeat(89) + '…', 'coupé à 90 caractères entiers');
  assert.ok(!/[\ud800-\udbff]$/.test(p.slice(0, -1)), 'jamais un demi-emoji');
  assert.ok(Array.from(F.phraseJournal({ nom: '👩🏽‍💻'.repeat(80), quoi: 'etape-debut', texte: 'é'.repeat(300) })).length <= 120);
  assert.equal(FM.phraseJournal({ nom: 'Dev', quoi: 'etape-debut', texte: 'clé sk-or-v1-abcdefghijklmnop12345678' }), 'Dev commence : clé sk-or-v1-••••5678');
});

test('phrases : rien de piégé ni d’anonyme', () => {
  assert.equal(F.phraseJournal({ nom: 'X', quoi: 'constructor', texte: 't' }), 'X : t', 'pas de verbe hérité du prototype');
  assert.equal(F.phraseJournal({ nom: 'X', quoi: 'toString' }), 'X a bougé');
  assert.equal(F.phraseJournal({ qui: 42, quoi: 'etape-fait', texte: 't' }), '', 'qui pas une chaîne et pas de nom : rien');
  assert.equal(F.phraseJournal({ qui: { a: 1 }, quoi: 'etape-fait' }), '');
  assert.equal(F.phraseJournal({ nom: '  ', qui: 'leo-web', quoi: 'etape-fait', texte: 't' }), 'leo-web a fini : t');
  assert.ok(bloc.includes('.map(x=>[x,phraseJournal(x)]).filter(([,p])=>p)'), 'une ligne sans phrase n’est pas affichée');
});

test('phrases : simples, vraies, bornées', () => {
  assert.equal(F.phraseJournal({ nom: 'Testeur', quoi: 'etape-fait', texte: 'Lancer les tests' }), 'Testeur a fini : Lancer les tests');
  assert.equal(F.phraseJournal({ nom: 'Harvey', quoi: 'embauche', texte: 'rejoint l’équipe' }), 'Harvey rejoint l’équipe');
  assert.equal(F.phraseJournal({ nom: 'Léo', quoi: 'mission-fin', texte: 'fini' }), 'Léo a terminé une mission');
  assert.equal(F.phraseJournal({ qui: 'leo-web', quoi: 'outil-propose', texte: 'Inkscape' }), 'leo-web : Inkscape');
  assert.ok(Array.from(F.phraseJournal({ nom: 'X', quoi: 'etape-debut', texte: 'a'.repeat(400) })).length <= 120);
  assert.equal(F.phraseJournal(null), '');
  assert.equal(F.phraseDecisions(0), 'Rien à décider pour l’instant.');
  assert.equal(F.phraseDecisions(1), '1 décision t’attend.');
  assert.equal(F.phraseDecisions(3), '3 décisions t’attendent.');
});
