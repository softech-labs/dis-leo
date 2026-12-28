// Le mot français → le dessin (src/animation/lexique.mjs) : les mots courants, les pièges, et rien plutôt qu'une image fausse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/animation/lexique.mjs';

const dessins = (t, contexte = '') => L.trouver(t, { contexte }).map(x => x.dessin);
// dessin : des mots courants, au singulier ou au pluriel.
const COURANTS = {
  virus: 'virus|le coronavirus', 'virus-affaibli': 'virus affaibli|un virus atténué|des microbes inactivés', 'morceau-de-virus': 'antigènes|morceau de virus', bacterie: 'bactéries', microbe: 'microbes|agent pathogène', anticorps: 'anticorps', 'globule-blanc': 'globule blanc|globules blancs|lymphocytes|système immunitaire', 'globule-rouge': 'globules rouges', 'cellule-malade': 'cellules infectées|cellule cancéreuse', 'cellule-memoire': 'cellules mémoire', corps: 'corps|corps humain|organisme', 'drop-of-blood': 'sang', syringe: 'vaccin|vaccins|seringue', pill: 'médicaments|antibiotique', dna: 'ADN|gènes', lungs: 'poumons', brain: 'cerveau', neurone: 'neurones', bone: 'os|squelette', tooth: 'dents', eye: 'œil|yeux', ear: 'oreilles', nose: 'nez', 'flexed-biceps': 'muscles', hospital: 'hôpital|hôpitaux', 'health-worker': 'médecins|infirmière', thermometer: 'thermomètre|température|fièvre',
  eau: 'molécule d’eau', droplet: 'eau|gouttes d’eau', vapeur: 'vapeur d’eau', dioxyde: 'gaz carbonique|dioxyde de carbone|CO2|CO₂', oxygene: 'oxygène|dioxygène', sucre: 'sucre|glucose', atome: 'atomes|électrons|molécules', bulles: 'gaz|gaz à effet de serre|méthane', roche: 'roches|plaques tectoniques', magma: 'magma|lave|roche fondue', rayon: 'lumière|rayons du soleil', onde: 'ondes|ondes sismiques', chaleur: 'chaleur', fire: 'feu|incendie', ice: 'banquise|glaciers', magnet: 'aimant', 'high-voltage': 'électricité|courant électrique|énergie', battery: 'batterie', 'light-bulb': 'ampoule', 'test-tube': 'enzymes',
  'potted-plant': 'plantes|végétaux', seedling: 'jeune pousse', beans: 'graines', 'deciduous-tree': 'arbres|forêt', hibiscus: 'fleurs', 'red-apple': 'fruits', honeybee: 'abeilles', 'paw-prints': 'animaux', 'sheaf-of-rice': 'blé|récoltes', 'ear-of-corn': 'le maïs', sun: 'soleil', cloud: 'nuages', 'cloud-with-rain': 'pluie', 'water-wave': 'océan|mers|marées|vagues', mountain: 'montagnes', volcano: 'volcans', desert: 'désert|sécheresse',
  star: 'étoiles', 'ringed-planet': 'planètes', 'full-moon': 'lune', 'milky-way': 'galaxies', 'trou-noir': 'trou noir|trous noirs', rocket: 'fusée', satellite: 'satellites', astronaut: 'astronaute',
  'etiquette-prix': 'prix', panier: 'aliments|marchandises', coin: 'monnaie|bitcoin', 'money-bag': 'argent|salaires|épargne|crédit', bank: 'banque|banque centrale', receipt: 'impôts|dette|taxes', 'level-slider': 'taux d’intérêt|taux d’inflation', factory: 'usines|centrale nucléaire', 'office-building': 'entreprises', 'factory-worker': 'ouvriers|salariés', 'convenience-store': 'magasin|supermarché',
  foule: 'population|citoyens|consommateurs|gens', house: 'maison|logements', cityscape: 'ville', 'classical-building': 'gouvernement|Parlement', school: 'école|écoles', 'ballot-box-with-ballot': 'élection|urne', scroll: 'loi|lois|constitution', 'balance-scale': 'tribunal|justice', judge: 'juges', 'crown': 'roi', castle: 'château', 'crossed-swords': 'guerre', 'world-map': 'pays|continents',
  laptop: 'ordinateurs|logiciel', 'desktop-computer': 'serveur', 'globe-with-meridians': 'Internet', 'mobile-phone': 'téléphones|smartphone', robot: 'intelligence artificielle|IA|chatbot', gear: 'algorithme|moteur|turbine', 'card-file-box': 'données', 'speech-balloon': 'message', locked: 'mot de passe',
  automobile: 'voitures', airplane: 'avion', ship: 'bateaux', train: 'train', bicycle: 'vélo', wheel: 'roues', farmer: 'agriculteurs|paysan', cook: 'cuisinier|boulanger', bread: 'pain', egg: 'œuf|œufs', 'honey-pot': 'miel', child: 'élèves|enfants', books: 'livres', scientist: 'chercheurs|scientifique', microscope: 'microscope', 'soccer-ball': 'football', tractor: 'tracteur', hammer: 'marteau', cat: 'chat', dog: 'chien', elephant: 'éléphants', butterfly: 'papillon',
};
test('Plus de 150 mots courants trouvent leur dessin, au singulier comme au pluriel', () => {
  let n = 0; for (const [d, l] of Object.entries(COURANTS)) for (const m of l.split('|')) { assert.equal(L.dessinDe(m), d, m); n++; } assert.ok(n >= 150, String(n));
});
test('Chaque dessin du dictionnaire existe (maison ou Fluent Emoji), et le dictionnaire est large', () => {
  assert.ok(L.MOTS_MAISON.length > 900, String(L.MOTS_MAISON.length)); for (const m of L.MOTS_MAISON) { const d = L.dessinDe(m); assert.ok(d === null || L.connu(d), m); }
  assert.equal(L.connu('virus'), true); assert.equal(L.connu('../virus'), false); assert.equal(L.connu('constructor'), false);
});
test('Les mots pièges : le sens vient du reste de la phrase', () => {
  for (const [t, d] of [
    ['La bourse aide les étudiants à payer leur master.', 'graduation-cap'], ['La bourse monte quand les actions des entreprises montent.', 'chart-increasing'],
    ['La souris clique sur l’écran.', 'computer-mouse'], ['La souris mange du fromage.', 'mouse'],
    ['Le courant passe dans le fil électrique.', 'high-voltage'], ['Le courant marin réchauffe l’océan.', 'water-wave'],
    ['La pile contient de l’énergie chimique.', 'battery'], ['La cellule est attaquée par le virus.', 'cellule'], ['Une note de musique.', 'musical-note'], ['L’élève a une bonne note à l’école.', 'memo'],
    ['L’avocat parle au juge.', 'briefcase'], ['L’avocat est un fruit.', 'avocado'], ['Le noyau contient des protons.', 'atome'], ['La racine de la plante boit.', 'seedling'], ['Un virus attaque les fichiers de l’ordinateur.', 'bug'],
    ['La glace fond au pôle.', 'ice'], ['Une glace à la vanille.', 'ice-cream'], ['La reine des abeilles pond.', 'honeybee'], ['Le champ magnétique.', 'magnet'], ['Le champ de blé.', 'sheaf-of-rice'], ['Les feuilles de l’arbre captent la lumière.', 'herb'], ['Les feuilles tombent en automne.', 'fallen-leaf'],
  ]) assert.ok(dessins(t).includes(d), `${t} → ${dessins(t)}`);
});
test('Rien plutôt qu’une image fausse', () => {
  for (const [t, d] of [['Le gouvernement a créé une cellule de crise.', 'cellule'], ['Un détenu dort dans sa cellule de prison.', 'cellule'], ['Je l’ai mis au courant hier.', 'high-voltage'], ['Il y a une pile de livres.', 'battery'], ['Le chat dort mais il a faim.', 'ear-of-corn'], ['L’air chaud s’élève.', 'child'], ['Un liquide sucré.', 'sucre'], ['La médaille est en argent et en or.', 'money-bag'], ['Il montre la carte.', 'watch'], ['Il apprend la leçon par cœur.', 'coeur'], ['Le cœur de l’étoile s’effondre.', 'coeur'], ['Il porte un sac.', 'door'], ['Le plus grand intérêt de ce livre.', 'coin'], ['À l’échelle du pays.', 'ladder']]) assert.ok(!dessins(t).includes(d), `${t} → ${dessins(t)}`);
  for (const m of ['liberté', 'conséquence', 'phénomène', 'phase', 'manière', 'cœur']) assert.equal(L.dessinDe(m), null, m);
});
test('trouver : la place, le nombre et le nom du texte', () => {
  const t = 'Deux abeilles et plusieurs virus rencontrent des millions de cellules dans le corps.', l = L.trouver(t); for (const x of l) assert.equal(t.slice(x.d, x.f), x.mot);
  assert.deepEqual(l.map(x => [x.dessin, x.n]), [['honeybee', 2], ['virus', 5], ['cellule', 5], ['corps', 1]]);
  assert.deepEqual(L.trouver('L’œuf éclôt.').map(x => x.mot), ['œuf']); assert.deepEqual(L.trouver(''), []); assert.deepEqual(L.trouver(null), []);
  assert.deepEqual(dessins('Un vaccin contient une version inactive ou affaiblie du pathogène.'), ['syringe', 'virus-affaibli']);
});
test('mondeDe : le lieu de la phrase', () => {
  for (const [t, m] of [['Les globules rouges circulent dans le sang.', 'sang'], ['Les anticorps attaquent le virus.', 'corps'], ['Le magma monte sous la croûte terrestre.', 'sousterre'], ['La Lune passe devant l’étoile.', 'espace'], ['Le navire traverse l’océan.', 'mer'], ['Les nuages donnent de la pluie.', 'ciel'], ['Les abeilles vont de fleur en fleur.', 'nature'], ['Les clients achètent au marché.', 'marche'], ['La turbine de la centrale tourne.', 'usine'], ['Le Parlement vote la loi.', 'ville'], ['Il fait beau.', 'neutre'], ['Il fait froid.', 'neutre']]) assert.equal(L.mondeDe(t), m, t);
});
