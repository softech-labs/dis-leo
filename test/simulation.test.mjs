// La simulation « fortune » : les années réelles, les calculs refaits à la main, ce qui est compris (et ce qui ne l'est pas), et le film pour toutes
// sortes d'hypothèses : chaque nombre dit vient du calcul. Aucun réseau, aucun cerveau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dansLeTemps } from './aide-vitesse.mjs';
import { lireSimulation, scenarioSimulation, simulationDe } from '../src/animation/simulation.mjs';
import { nettoyer, donneeSure, SCENES_MAX, SCENES_SIMULATION, TEXTE_MAX, COURT_MAX } from '../src/animation/scenario.mjs';

const L = globalThis.LeoSimulation, proche = (a, b, e, quoi) => assert.ok(Math.abs(a - b) <= e, `${quoi} : ${a} au lieu de ${b}`);
const LONGUE = 'fait une explication animé de l\'évolution d\'une personne qui devient milliardaire grace à la tec tu explques dans la vidéo dans quoi il doit investir en premier comment structurer sa fortune etc..... note qu\'il a 25 ans et est devenu millairdaire en vendant un produit numérique IA à une grande structure à 48,9milliards de dollars et à gardé etc.......';
const sim = q => simulationDe(lireSimulation(q), { question: q }), val = (s, id) => s.hypotheses.find(h => h.id === id)?.valeur, NOE = sim(LONGUE);

test('les années : 1928 à 2025, contrôlées avec les valeurs finales de la page', () => {
  assert.equal(L.ANNEES.length, 98); L.ANNEES.forEach((a, i) => { assert.equal(a.length, 7); assert.equal(a[0], 1928 + i); assert.ok(a.every(Number.isFinite)); });
  const finale = j => L.ANNEES.reduce((v, a) => v * (1 + a[j] / 100), 100);
  // La page arrondit chaque année à 0,01 : après 98 ans, l'écart reste sous 0,1 %. Obligations : 7,80 % écrit pour 2025, 8,29 % d'après ses valeurs → 0,6 %.
  for (const [nom, j, fin, ecart] of [['actions', 1, 1157598.95, .001], ['bons à 3 mois', 2, 2578.3, .001], ['obligations', 3, 7752.88, .006], ['immobilier', 4, 5626.02, .001], ['or', 5, 21025.41, .001]]) proche(finale(j) / fin, 1, ecart, nom);
  proche(finale(6) / 100, 324.054 / 17.3, .2, 'prix : indice de décembre 2025 sur décembre 1927'); // 17,3 est arrondi au dixième : moins de 1 % d'écart
  const an = a => L.ANNEES[a - 1928];
  for (const [a, r] of [[1929, -8.3], [1930, -25.12], [1931, -43.84], [1932, -8.64], [2008, -36.55], [2022, -18.04], [2023, 26.06], [2024, 24.88], [2025, 17.78]]) assert.equal(an(a)[1], r, a);
  assert.equal(an(2022)[3], -17.83); assert.equal(an(1931)[3], -2.56); assert.equal(an(1946)[6], 18.13); // les phrases « À lire » les citent
});

test('avant : prix, part, impôt, reste, refaits à la main', () => {
  const r = L.calculer(NOE.hypotheses, NOE.graine);
  assert.deepEqual([r.prix, r.brut, r.impot, r.reste, r.autres], [48.9e9, 7.824e9, 1862112000, 5961888000, 41.076e9]); assert.equal(r.bas[0], r.haut[0]); assert.equal(r.milieu[0], r.reste);
  assert.equal(L.argentCourt(r.reste, '$'), '5,96 milliards $'); assert.equal(L.argentDit(r.brut, '$'), '7,82 milliards de dollars');
  for (const [n, d, court, dit] of [[12e6, '€', '12 millions €', '12 millions d’euros'], [850000, 'FCFA', '850 000 FCFA', '850 000 francs CFA'], [1e6, '$', '1 million $', '1 million de dollars'], [999999, '$', '1 million $', '1 million de dollars'], [1.5e9, '€', '1,5 milliard €', '1,5 milliard d’euros'], [0, '$', '0 $', '0 dollar'], [1.2e12, '$', '1 200 milliards $', '1 200 milliards de dollars'], [1, '€', '1 €', '1 euro']]) { assert.equal(L.argentCourt(n, d), court); assert.equal(L.argentDit(n, d), dit); }
});

test('après : une vie, le krach et l’épargne refaits à la main', () => {
  // Tout en actions, sans frais ni dépenses ni pause : le krach multiplie par les quatre années réelles, prix retirés.
  const nu = Object.entries({ gain: 1e6, ageGain: 30, impot: 0, attente: 0, actions: 100, obligations: 0, immobilier: 0, or: 0, liquide: 0, frais: 0, depenses: 0, dons: 0, ageFin: 60 }).map(([id, valeur]) => ({ id, valeur }));
  const r = L.calculer(nu, 3), krach = [1, 2, 3, 4].reduce((w, i) => w * (1 + L.ANNEES[i][1] / 100) / (1 + L.ANNEES[i][6] / 100), 1e6);
  proche(r.crise.actions, krach, 1, 'krach'); assert.equal(r.crise.actions, r.crise.reparti); assert.deepEqual([r.seule.apres, r.seule.cinq], [2e5, 9.6e5]); assert.equal(r.ages.length, 31);
  // La première année : la vie du milieu a forcément vécu une vraie année du tableau.
  const annees = L.ANNEES.map(a => Math.round(1e6 * (1 + a[1] / 100) / (1 + a[6] / 100))); assert.ok(annees.includes(r.milieu[1])); assert.ok(annees.includes(r.bas[1])); assert.ok(annees.includes(r.haut[1]));
  for (let k = 0; k <= 30; k++) assert.ok(r.bas[k] <= r.milieu[k] && r.milieu[k] <= r.haut[k]);
  // 98 ans de vraies années donnent, prix retirés, à peu près 6 à 7 % par an en actions : la vie du milieu n'en est pas loin.
  const paran = (r.milieu[30] / 1e6) ** (1 / 30) - 1; assert.ok(paran > .05 && paran < .09, `${paran}`);
  // Des dépenses plus grandes que tout : il ne reste rien, jamais moins que rien.
  const fou = L.calculer(nu.map(h => (h.id === 'depenses' ? { ...h, valeur: 2e6 } : h)), 3); assert.equal(fou.haut.at(-1), 0); assert.ok(fou.bas.every(x => x >= 0));
  // L'épargne, une année : versée tout au long, elle prend la moitié du rendement.
  const e = L.calculer(Object.entries({ parMois: 1000, depart: 0, ageDebut: 20, actions: 0, obligations: 0, immobilier: 0, or: 0, liquide: 100, frais: 0, ageFin: 50 }).map(([id, valeur]) => ({ id, valeur })), 5);
  assert.ok(L.ANNEES.map(a => Math.round(12000 * (1 + (1 + a[2] / 100) / (1 + a[6] / 100)) / 2)).includes(e.milieu[1])); assert.equal(e.total, 360000);
});

test('même graine, mêmes nombres ; assez vite pour un curseur', () => {
  const a = JSON.stringify(L.calculer(NOE.hypotheses, 7)); for (let g = 8; g < 16; g++) L.calculer(NOE.hypotheses, g); // l'ancien calcul est oublié
  assert.equal(JSON.stringify(L.calculer(NOE.hypotheses, 7)), a); assert.notEqual(JSON.stringify(L.calculer(NOE.hypotheses, 6)), a);
  proche(L.calculer(NOE.hypotheses, 6).resume.milieu / L.calculer(NOE.hypotheses, 7).resume.milieu, 1, .15, 'une autre graine raconte la même chose');
  let g = 100; dansLeTemps(() => L.calculer(NOE.hypotheses, g++), 150, 'calculer');
  for (const t of [`simule une personne qui ${'vend '.repeat(700)}`, `simule ${'1 000 '.repeat(600)}`, `imagine quelqu'un qui met ${'a'.repeat(3900)}`, `simule une personne ${'9'.repeat(3900)}`]) dansLeTemps(() => lireSimulation(t), 300, 'lireSimulation');
});

// [ce qui est écrit, la variante, les valeurs lues]
const OUI = [
  [LONGUE, 'vente', { prixVente: 48.9e9, ageVente: 25, part: 16 }],
  ["simule une personne qui devient milliardaire", 'vente', {}],
  ["fais une simulation d'un jeune qui vend sa startup 2 millions d'euros à 28 ans", 'vente', { prixVente: 2000000, ageVente: 28 }],
  ["Simule quelqu'un qui vend son entreprise 500k€ à 40 ans, il a gardé 20 %", 'vente', { prixVente: 500000, ageVente: 40, part: 20 }],
  ["imagine quelqu'un qui gagne 10 millions au loto", 'gain', { gain: 10000000 }],
  ["imagine un homme qui gagne à la loterie à 35 ans, 3 millions de dollars", 'gain', { gain: 3000000, ageGain: 35 }],
  ["simule une femme qui hérite de 300 000 €", 'gain', { gain: 300000 }],
  ["simule un eritage de 1,5 M€ à 45 ans", 'gain', { gain: 1500000, ageGain: 45 }],
  ["fais une simulation de quelqu'un qui signe un gros contrat de 5 millions de dollars", 'gain', { gain: 5000000 }],
  ["simule une personne qui met 50 000 FCFA par mois de côté dès 20 ans", 'epargne', { parMois: 50000, ageDebut: 20 }],
  ["simule quelqu'un qui devient millionnaire en épargnant", 'epargne', { objectif: 1000000 }],
  ["fait une simulation d'une personne qui epagne 200 euros par mois pendant 30 ans", 'epargne', { parMois: 200, ageFin: 50 }],
  ["explication animée d'une personne qui devient riche grâce à la tech", 'vente', {}],
  ["fais une vidéo animée sur un entrepreneur qui devient millionnaire", 'vente', {}],
  ["fait une explication animé d'une personne qui devient millairdaire", 'vente', {}],
  ["fais-moi une animation sur quelqu'un qui gagne au loto", 'gain', {}],
  ["simule mon argent, j'ai 200 000 FCFA à placer", 'gain', { gain: 200000 }],
  ["simule si je mets 100 € de côté chaque mois dès 25 ans", 'epargne', { parMois: 100, ageDebut: 25 }],
  ["simule l'évolution de mon épargne : 25 000 FCFA par mois pendant 20 ans", 'epargne', { parMois: 25000 }],
  ["Simulation : un jeune de 22 ans vend son appli 12 millions de dollars aux États-Unis", 'vente', { prixVente: 12000000, ageVente: 22, impot: 23.8 }],
  ["simule un entrepreneur camerounais qui vend sa boîte 800 millions de FCFA à 33 ans", 'vente', { prixVente: 800000000, ageVente: 33, impot: 16.5 }],
  ["simule une personne au Canada qui vend son entreprise 3 millions de dollars", 'vente', { prixVente: 3000000, impot: 26.8 }],
  ["imagine une personne qui touche un héritage de 80 000 euros et place tout en actions", 'gain', { gain: 80000, actions: 100 }],
  ["simule un gars qui crée sa startup à 19 ans et la vend à 27 ans pour 1 milliard de dollars", 'vente', { prixVente: 1000000000, ageCreation: 19, ageVente: 27 }],
  ["fait une simulation d'un milliardaire qui a gardé toutes ses parts, vente de son entreprise à 2 milliards", 'vente', { prixVente: 2000000000, part: 100 }],
  ["imagine une étudiante qui économise 10 € par semaine", 'epargne', { parMois: 43 }],
  ["simule quelqu'un qui investit 300 euros par mois en bourse jusqu'à 65 ans", 'epargne', { parMois: 300, ageFin: 65 }],
  ["simule une personne qui gagne 400 000 FCFA par mois et épargne 20 % de son salaire", 'epargne', { parMois: 80000 }],
  ["simule quelqu'un qui a déjà 5 000 € et met 150 € par mois", 'epargne', { depart: 5000, parMois: 150 }],
  ["simule un gagnant du loto de 30 ans", 'gain', { ageGain: 30 }],
  ["simulation d'une personne qui reçoit 1 million d'euros à 50 ans", 'gain', { gain: 1000000, ageGain: 50 }],
  ["Imagine que quelqu'un vend un logiciel d'intelligence artificielle 700 millions de dollars", 'vente', { prixVente: 700000000 }],
  ["simule une personne qui veut devenir riche avec son entreprise", 'vente', {}],
  ["fais une explication animée de l'évolution d'un jeune qui devient milliardaire", 'vente', {}],
  ["simule : héritage 60 000 000 fcfa", 'gain', { gain: 60000000 }],
  ["simule deux millions d'euros gagnés au loto", 'gain', { gain: 2000000 }],
  ["simuler un investissement de 10 000 euros pendant 15 ans", 'gain', { gain: 10000, ageFin: 45 }],
  ["imagine un développeur qui revend son saas 4 millions d'euros en France à 31 ans, il garde 60%", 'vente', { prixVente: 4000000, part: 60, impot: 31.4, ageVente: 31 }],
  ["simule une personne de 18 ans qui épargne 5000 fcfa par semaine", 'epargne', { ageDebut: 18 }],
  ["fais une simulation d'une personne qui a vendu sa société 48,9 milliards de dollars, 30 % d'impôt et donne 25 % à une fondation", 'vente', { impot: 30, dons: 25 }],
  ["raconte la vie d'une personne qui gagne 5 millions de dollars au loto", 'gain', { gain: 5000000 }],
  ["simule une personne qui hérite d'une grosse somme d'argent", 'gain', {}],
  ["simule quelqu'un qui vend son entreprise 1,2 mds $ et dépense 3 millions par an", 'vente', { prixVente: 1200000000, depenses: 3000000 }],
  ["simule un jeune qui met 1000 € de côté par an", 'epargne', { parMois: 83 }],
];
const NON = [
  "comment on devient riche en histoire",
  "fais une explication animée sur l'inflation",
  "explication animée de l'évolution de l'homme",
  "fais une explication animée de la vie d'Elon Musk",
  "comment Elon Musk est devenu milliardaire en animation",
  "explication animée sur Bill Gates qui devient milliardaire",
  "fais une animation sur la photosynthèse",
  "explique moi en animation la bourse",
  "fais une vidéo animée sur comment les pays deviennent riches",
  "explication animée du loto",
  "simule un prêt de 200 000 euros sur 20 ans",
  "simulation de crédit immobilier",
  "simule un entretien d'embauche",
  "code une appli qui simule l'épargne d'une personne",
  "fais un tableau excel qui simule l'épargne",
  "j'ai 200 000 FCFA, que faire ?",
  "combien vaut 48,9 milliards de dollars en FCFA ?",
  "une personne qui devient riche",
  "bonjour",
  "imagine un monde sans argent",
  "imagine un logo pour mon entreprise",
  "imagine une histoire d'un dragon",
  "explication animée de l'héritage génétique",
  "explique en animation l'héritage de Napoléon",
  "fais une explication animée sur la vente aux enchères",
  "ne simule pas une personne qui devient riche",
  "arrête la simulation",
  "explication animée d'une personne qui vend des légumes au marché",
  "simule une panne de réseau",
  "fais une animation sur une personne qui gagne un marathon",
  "explication animée de la politique aux états unis",
  "explique comment devenir médecin en animation",
  "simule la météo de demain",
  "fais une vidéo animée sur l'histoire de l'argent",
  "pourquoi les milliardaires ne paient pas d'impôts, en animation",
  "rappelle-moi de mettre 50 000 FCFA de côté chaque mois",
  "cherche une bourse d'études au Canada",
  "simule une attaque de virus",
  "fais une explication animée d'une abeille",
  "imagine quelqu'un qui hérite d'une maladie rare",
  "simule une conversation avec un client",
  "explication animée : comment une banque gagne de l'argent",
  "fais une animation sur l'intelligence artificielle",
  "simule l'évolution d'une espèce",
  "imagine une personne qui marche dans la forêt",
  "fais une explication animée de la fortune de Bernard Arnault",
  "anime l'histoire d'Aliko Dangote qui devient milliardaire",
  "explique en animation comment Marie Dupont est devenue millionnaire",
  "simule le salaire net d'un employé",
  "comment marche une simulation ?",
  "imagine un personnage pour mon roman",
  "super animation de la personne riche",
  "je veux vendre mon entreprise, aide-moi",
  "écris un mail à quelqu'un qui vend son entreprise",
  "explique en vidéo comment créer une entreprise",
  "fais une animation pour vendre mon produit",
  "fais une vidéo animée pour ma boîte qui vend des chaussures",
  "fais une animation d'un homme qui met un chapeau",
  "imagine un plan marketing pour vendre mon application",
  "simule 1000 visiteurs sur mon site",
  "explication animée de comment investir en bourse",
  "fais une animation sur les millionnaires",
  "explication animée sur les gens qui deviennent riches",
  "explication animée du salaire",
  "imagine une image d'un homme riche",
  "simule un tirage du loto",
  "explique en animation comment marche un héritage",
  "fais une animation du cerveau d'une personne qui gagne au jeu",
  "combien gagne un développeur par mois au Cameroun ? 500 000 FCFA ?",
];
test('comprend une personne et son argent, fautes comprises', () => {
  assert.ok(OUI.length >= 40);
  for (const [q, v, attendu] of OUI) {
    const l = lireSimulation(q); assert.equal(l?.variante, v, q); const h = Object.fromEntries(l.hypotheses.map(x => [x.id, x]));
    for (const [id, n] of Object.entries(attendu)) { assert.equal(h[id]?.valeur, n, `${id} : ${q}`); if (id !== 'impot' && q !== LONGUE) assert.equal(h[id].origine, 'toi', `${id} : ${q}`); }
    proche(L.PARTS.reduce((s, p) => s + h[p].valeur, 0), 100, 1e-6, 'les cinq parts'); assert.ok(l.hypotheses.every(x => x.valeur >= x.min && x.valeur <= x.max && x.aide.length <= 160), q);
    const s = scenarioSimulation(l, { question: q }); assert.ok(s.simulation, q); assert.ok(s.scenes.length >= 8 && s.scenes.length <= 16, q);
  }
});
test('laisse passer le reste', () => { assert.ok(NON.length >= 40); for (const q of NON) assert.equal(lireSimulation(q), null, q); assert.equal(lireSimulation(''), null); assert.equal(lireSimulation(null), null); });

test('ce qui est dit garde son origine ; ce qui manque ou est flou est expliqué', () => {
  const h = Object.fromEntries(NOE.hypotheses.map(x => [x.id, x]));
  assert.equal(h.prixVente.origine, 'toi'); assert.equal(h.ageVente.origine, 'toi'); assert.equal(h.part.origine, 'source'); assert.match(h.part.aide, /« gardé » sans dire combien/); assert.equal(h.impot.valeur, 23.8); assert.equal(h.ageCreation.valeur, 21);
  assert.equal(NOE.quoi, 'ia'); assert.equal(NOE.devise, '$'); assert.deepEqual(lireSimulation(LONGUE).sansReponse, []);
  const l = lireSimulation('fais une explication animée d’une personne qui devient milliardaire. Tu expliques comment choisir son avocat et dans quoi investir'); assert.deepEqual(l.sansReponse, ['comment choisir son avocat']);
  assert.equal(lireSimulation('simule mon argent, j\'ai 200 000 FCFA à placer').moi, true); assert.equal(scenarioSimulation(lireSimulation('simule mon argent, j\'ai 200 000 FCFA à placer')).prive, true); // rien ne sort du PC
  assert.equal(lireSimulation(LONGUE).moi, false);
  for (const s of L.SOURCES) assert.match(s.url, /^https:\/\//);
});

test('changer : borné, les parts font 100, les âges restent dans l’ordre', () => {
  let s = L.changer(NOE, 'actions', 80); proche(L.PARTS.reduce((a, p) => a + val(s, p), 0), 100, 1e-9, 'somme'); assert.equal(val(s, 'actions'), 80); assert.equal(s.hypotheses.find(h => h.id === 'actions').origine, 'toi'); proche(val(s, 'obligations') / val(s, 'immobilier'), 22 / 12, .05, 'en proportion');
  assert.equal(s.hypotheses.find(h => h.id === 'or').origine, 'choix'); assert.equal(val(NOE, 'actions'), 55, 'l’ancienne simulation ne bouge pas'); assert.notEqual(s.resume.milieu, NOE.resume.milieu);
  s = L.changer(NOE, 'actions', 100); assert.equal(val(s, 'or'), 0); s = L.changer(s, 'actions', 40); assert.equal(val(s, 'liquide'), 60);
  assert.equal(val(L.changer(NOE, 'part', 900), 'part'), 100); assert.equal(val(L.changer(NOE, 'impot', -4), 'impot'), 0); assert.equal(val(L.changer(NOE, 'prixVente', '2 000 000'), 'prixVente'), 2e6);
  for (const v of [NaN, Infinity, null, undefined, '', 'abc', {}]) assert.equal(L.changer(NOE, 'part', v), NOE); assert.equal(L.changer(NOE, 'inconnu', 3), NOE);
  s = L.changer(NOE, 'ageCreation', 70); assert.ok(val(s, 'ageCreation') < val(s, 'ageVente')); s = L.changer(NOE, 'ageFin', 10); assert.equal(val(s, 'ageFin'), 30);
  s = L.changer(NOE, 'prixVente', 1e6); assert.equal(val(s, 'depenses'), 610, 'les dépenses choisies par l’équipe suivent la fortune'); s = L.changer(L.changer(NOE, 'depenses', 5e7), 'part', 20); assert.equal(val(s, 'depenses'), 5e7, 'les tiennes ne bougent pas');
});

// ---------- Le film ----------
const nombres = t => [...t.matchAll(/\d+(?: \d{3})*(?:,\d+)?(?: (?:milliards?|millions?))?/g)].map(m => m[0]);
// Tous les nombres qu'une phrase a le droit de dire : le calcul, les hypothèses, et ce qui s'en déduit.
function permis(s) {
  const r = L.calculer(s.hypotheses, s.graine), out = new Set(['5', '80', '1929', '1932', '1 500', '100', '1', '0']), ecrire = n => L.argentCourt(n, '').trim(), k = Math.min(10, Math.floor(r.duree / 2)), unite = Math.max(1, 10 ** (Math.floor(Math.log10(Math.max(1, r.reste))) - 2)), mis = r.reste + r.verse * k, trois = n => Number(n.toPrecision(3));
  const plonger = o => { for (const x of Object.values(o)) if (typeof x === 'number') out.add(ecrire(x)); else if (x && typeof x === 'object') plonger(x); }; plonger(r);
  for (const h of s.hypotheses) { out.add(ecrire(h.valeur)); out.add(String(h.valeur).replace('.', ',')); out.add(h.valeur.toFixed(1).replace('.', ',').replace(/,0$/, '')); }
  for (const n of [k, unite, unite / 100, r.reste / unite, Math.round(Math.round(r.reste / unite) * 100 / 365), Math.round(r.prix / r.reste), mis, trois(r.milieu[k]) - trois(mis), 10]) out.add(ecrire(n)); out.add(String(Math.round(r.reste / unite)).replace(/\B(?=(\d{3})+$)/g, ' ')); return out;
}
function verifier(s, ou) {
  const film = L.scenes(s), ok = permis(s), r = L.calculer(s.hypotheses, s.graine); assert.ok(film.length >= 8 && film.length <= 16, `${film.length} scènes : ${ou}`); let age = 0;
  film.forEach((x, i) => {
    const quoi = `${x.court} | ${x.texte} | ${ou}`; assert.ok(x.texte.length <= TEXTE_MAX && x.court.length <= COURT_MAX, quoi); assert.doesNotMatch(x.texte, /NaN|Infinity|undefined|null|—|(?<![\d,])[01](?:,\d+)? (?:millions|milliards)|(?<!\d )(?<![\d,])0 (?:dollar|euro|franc)|tu dois/, quoi);
    for (const n of nombres(x.texte)) assert.ok(ok.has(n), `« ${n} » ne vient pas du calcul : ${quoi}`);
    assert.deepEqual(donneeSure(x.donnee), x.donnee, quoi); assert.ok(['enfant', 'jeune', 'adulte', 'mur', 'age'].includes(x.acte));
    if (i) { assert.ok(x.etat.age >= age, `il rajeunit : ${quoi}`); age = x.etat.age; assert.ok(x.etat.argent >= 0); } else assert.equal(x.etat, undefined);
    if (x.donnee.type === 'cascade') { const e = x.donnee.etapes; assert.equal(e[0].valeur - e.slice(1, -1).reduce((a, y) => a + y.valeur, 0), e.at(-1).valeur, quoi); }
    if (x.donnee.type === 'parts') proche(x.donnee.parts.reduce((a, y) => a + y.valeur, 0), 100, .11, quoi);
    if (/Répartir amortit/.test(x.texte)) assert.ok(r.crise.reparti > r.crise.actions, quoi); if (/ne fait pas grandir/.test(x.texte)) assert.ok(r.liquide.at(-1) < r.resume.milieu, quoi);
  });
  assert.match(film.at(-1).texte, /Personnage inventé\. Calculs faits avec les années passées, qui ne disent pas l’avenir\. Ce n’est pas un conseil\.$/, ou);
}
test('le film de la demande réelle : 12 à 16 scènes, dans l’ordre d’une vie', () => {
  verifier(NOE, 'Noé'); const film = L.scenes(NOE); assert.ok(film.length >= 12);
  assert.deepEqual(film.map(x => x.donnee.type), ['frise', 'parts', 'compare', 'compteur', 'cascade', 'echelle', 'liste', 'parts', 'liste', 'compare', 'compare', 'compare', 'courbe', 'compare', 'courbe', 'liste']);
  assert.match(film[4].texte, /7,82 milliards.*1,86 milliard\..*5,96 milliards de dollars/);
});
test('le film reste juste pour toutes sortes d’hypothèses', () => {
  let g = 11; const hasard = () => { g = Math.imul(g, 48271) >>> 0; return g / 4294967296; };
  for (const q of [LONGUE, 'simule une personne qui gagne 1 million d’euros au loto', 'simule quelqu’un qui devient millionnaire en épargnant 50 000 FCFA par mois', 'simule quelqu’un qui vend son entreprise 1000 euros à 79 ans, sans impôt', 'simule une personne qui vend sa société 900 000 dollars et dépense 300 000 dollars par an']) {
    const s0 = sim(q); verifier(s0, q); for (const h of s0.hypotheses) for (const v of [h.min, h.max]) verifier(L.changer(s0, h.id, v), `${h.id} = ${v}`);
    for (let i = 0; i < 12; i++) { let s = s0; for (const { id } of s0.hypotheses) if (hasard() < .6) { const h = s.hypotheses.find(x => x.id === id); s = L.changer(s, id, h.echelle ? h.min * (h.max / h.min) ** hasard() : h.min + hasard() * (h.max - h.min)); } verifier(s, s.hypotheses.map(h => `${h.id}=${h.valeur}`).join(' ')); }
  }
});

test('nettoyer : une simulation jusqu’à 18 scènes, calcul au lieu de modifié, rien d’autre que la liste blanche', () => {
  const s = scenarioSimulation(lireSimulation(LONGUE), { question: LONGUE }); assert.deepEqual(nettoyer(s), { ...s, maj: nettoyer(s).maj }); assert.equal(s.scenes.length, L.scenes(s.simulation).length); assert.deepEqual(s.simulation, { ...NOE });
  s.scenes.forEach((x, i) => { assert.equal(x.modifie, undefined); assert.equal(!!x.calcul, i > 0 && !x.fait); if (x.fait) assert.equal(x.dit, true); }); assert.ok(s.scenes.some(x => x.fait) && s.scenes.some(x => x.calcul));
  for (const x of s.scenes) if (x.fait) assert.ok(s.sources.some(y => y.n === x.fait.n)); for (const h of s.simulation.hypotheses) if (h.source) assert.ok(s.sources.some(y => y.n === h.source));
  assert.equal(nettoyer({ ...s, scenes: Array(30).fill(s.scenes[3]) }).scenes.length, SCENES_SIMULATION); const sans = nettoyer({ ...s, simulation: undefined }); assert.equal(sans.scenes.length, SCENES_MAX); assert.equal(sans.simulation, undefined); assert.ok(sans.scenes.every(x => !x.donnee && !x.etat && !x.acte && !x.calcul)); assert.equal(sans.scenes[3].modifie, true);
  assert.equal(nettoyer({ ...s, scenes: s.scenes.map(x => ({ ...x, modifie: true })) }).scenes[3].modifie, true, 'tes mots restent tes mots');
  const casser = f => { const c = structuredClone(s); f(c.simulation, c); return nettoyer(c); };
  for (const f of [x => { x.genre = 'autre'; }, x => { x.variante = '__proto__'; }, x => { x.hypotheses = []; }, x => { x.hypotheses[0].valeur = NaN; }, x => { x.hypotheses[0].valeur = '12'; }, x => { x.resume.milieu = Infinity; }, x => { x.graine = null; }]) assert.equal(casser(f).simulation, undefined);
  const c = casser((x, y) => { x.mechant = 1; x.hypotheses[0].valeur = 1e30; x.hypotheses[0].nom = '<b>Prix</b> https://x.fr'; x.hypotheses.push({ id: 'constructor', valeur: 1, min: 0, max: 1, pas: 1 }); x.hypotheses[3].source = 999; y.scenes[4].donnee.etapes[0].valeur = '5'; y.scenes[5].donnee.plus = 1; y.scenes[6].donnee.items[0].dessin = 'nimporte'; y.scenes[7].etat = { age: 'x', argent: 1 }; y.scenes[8].acte = 'roi'; });
  assert.equal(c.simulation.mechant, undefined); assert.ok(c.simulation.hypotheses[0].valeur <= 1e12); assert.doesNotMatch(c.simulation.hypotheses[0].nom, /[<>]|http/); assert.ok(!c.simulation.hypotheses.some(h => h.id === 'constructor')); assert.equal(c.simulation.hypotheses[3].origine, 'choix');
  assert.equal(c.scenes[4].donnee, undefined); assert.equal(c.scenes[5].donnee.plus, undefined); assert.equal(c.scenes[6].donnee, undefined); assert.equal(c.scenes[7].etat, undefined); assert.equal(c.scenes[8].acte, undefined);
  for (const d of [null, 1, {}, { type: 'courbe', x: [1, 2], series: [{ nom: 'a', ton: 'bas', valeurs: [1] }] }, { type: 'compare', barres: [] }, { type: 'echelle', petit: null, grand: null }, { type: 'parts', parts: Array(9).fill({ nom: 'a', valeur: 1 }) }]) assert.equal(donneeSure(d), null);
});
