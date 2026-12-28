// La mise en scène (src/animation/metteur.mjs, gabarits.mjs) : de vraies phrases → ce qu'il faut dessiner. Jamais un geste que la phrase nie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/animation/metteur.mjs';
import * as G from '../src/animation/gabarits.mjs';
import { connu } from '../src/animation/lexique.mjs';

const scene = (texte, plus = {}) => ({ texte, court: '', fait: { n: 1, texte }, ...plus });
const tableau = (t, o = {}) => M.mettreEnScene([scene(t)], o)[0].tableau;
const ecrit = t => (t ? t.gestes.map(g => `${g.verbe} ${[g.a, g.b, g.c].filter(Boolean).map(i => t.acteurs.find(a => a.id === i).dessin).join(' ')}`).join(' ; ') : '');
// domaine : [phrase, les gestes attendus]
const PHRASES = {
  sante: [['Les anticorps se fixent sur le virus.', 'fixe anticorps virus'], ['Le virus est détruit par les globules blancs.', 'detruit globule-blanc virus'], ['Le vaccin empêche le virus d’entrer dans les cellules.', 'bloque syringe virus'], ['Les bactéries se multiplient très vite.', 'multiplie bacterie'], ['Les antibiotiques tuent les bactéries mais ne détruisent pas les virus.', 'detruit pill bacterie'], ['L’insuline permet au sucre d’entrer dans les cellules du corps.', 'entre sucre cellule'], ['Certains globules blancs gardent le virus en mémoire.', 'memorise globule-blanc virus'], ['Les lymphocytes reconnaissent l’antigène.', 'reconnait globule-blanc morceau-de-virus']],
  corps: [['Le sang apporte l’oxygène aux muscles.', 'donne drop-of-blood flexed-biceps oxygene'], ['Les dents broient les aliments.', 'casse panier'], ['Le muscle se contracte.', 'retrecit flexed-biceps'], ['Les ondes sonores entrent dans l’oreille.', 'entre onde ear'], ['Le cerveau reçoit des messages des nerfs.', 'donne neurone brain speech-balloon']],
  nature: [['Les plantes absorbent le gaz carbonique et rejettent de l’oxygène.', 'entre dioxyde potted-plant ; sort oxygene potted-plant'], ['La graine devient une plante.', 'transforme beans potted-plant'], ['Le lapin est mangé par le loup.', 'mange wolf rabbit'], ['Les abeilles sont tuées par des pesticides.', 'disparait honeybee'], ['La chenille devient un papillon.', 'transforme bug butterfly'], ['Les vaches mangent de l’herbe et produisent du lait.', 'mange cow herb ; produit cow glass-of-milk'], ['Sans eau, les plantes meurent.', 'disparait potted-plant']],
  climat: [['La pluie tombe des nuages.', 'descend cloud-with-rain'], ['L’eau s’évapore sous l’effet du soleil.', 'transforme droplet vapeur ; monte vapeur'], ['Les glaciers fondent.', 'retrecit ice'], ['Le soleil chauffe la mer.', 'chauffe water-wave'], ['La couche d’ozone protège la Terre des rayons ultraviolets.', 'protege shield globe-showing-europe-africa ; bloque shield rayon'], ['Quand l’air chaud s’élève, il se refroidit.', 'monte chaleur ; refroidit chaleur']],
  geologie: [['Le magma monte vers la surface.', 'monte magma'], ['La lave coule sur les pentes du volcan.', 'circule magma'], ['Les secousses ont détruit la ville.', 'detruit onde cityscape'], ['Le pétrole est formé à partir de plantes et d’animaux morts.', 'transforme paw-prints oil-drum']],
  espace: [['La Terre tourne autour du Soleil.', 'tourne globe-showing-europe-africa sun'], ['Le trou noir avale une étoile.', 'mange trou-noir star'], ['L’étoile explose.', 'explose star'], ['Une fusée décolle vers l’espace.', 'monte rocket'], ['Le Soleil attire les planètes.', 'attire sun ringed-planet'], ['Le soleil est plus grand que la Terre.', 'compare sun globe-showing-europe-africa'], ['La Terre met 24 heures pour tourner sur elle-même.', 'tourne globe-showing-europe-africa']],
  physique: [['L’aimant attire le fer.', 'attire magnet nut-and-bolt'], ['La pile produit du courant électrique.', 'produit battery high-voltage'], ['L’eau est transformée en vapeur par la chaleur.', 'transforme droplet vapeur'], ['La chaleur fait monter l’air chaud.', 'monte chaleur'], ['Les panneaux solaires transforment la lumière en électricité.', 'transforme rayon high-voltage'], ['Le bois brûle et produit de la chaleur.', 'chauffe wood ; produit wood chaleur'], ['Le moteur fait tourner les roues.', 'tourne wheel']],
  economie: [['Les prix augmentent.', 'augmente etiquette-prix'], ['Les prix ont baissé.', 'diminue etiquette-prix'], ['La banque prête de l’argent aux entreprises.', 'donne bank office-building money-bag'], ['Le client rembourse la banque.', 'donne foule bank money-bag'], ['La banque centrale augmente le taux d’intérêt.', 'augmente level-slider'], ['L’inflation est une hausse durable des prix.', 'augmente etiquette-prix'], ['Les producteurs de lait augmentent les prix.', 'augmente etiquette-prix'], ['Une entreprise emprunte de l’argent à la banque.', 'donne bank office-building money-bag']],
  societe: [['Les citoyens paient des impôts à l’État.', 'donne foule classical-building receipt'], ['Le gouvernement a réduit les impôts.', 'diminue receipt'], ['Les pompiers éteignent le feu.', 'disparait fire'], ['Le Parlement vote la loi.', 'montre classical-building ; montre scroll']],
  histoire: [['Les soldats attaquent le château.', 'attaque military-helmet castle'], ['Les dinosaures ont disparu il y a 66 millions d’années.', 'disparait sauropod'], ['Le roi est chassé par le peuple.', 'montre person-with-crown ; montre foule'], ['La guerre éclate en 1914.', 'montre crossed-swords']],
  informatique: [['L’ordinateur envoie un message au serveur.', 'donne laptop desktop-computer speech-balloon'], ['Le serveur est relié à Internet.', 'relie desktop-computer globe-with-meridians'], ['L’intelligence artificielle produit du texte.', 'produit robot page-facing-up'], ['Le pare-feu bloque les virus informatiques.', 'bloque shield bug'], ['Le robot apprend à reconnaître des images.', 'reconnait robot framed-picture']],
  cuisine: [['La levure fait gonfler la pâte.', 'grandit flatbread'], ['La chaleur transforme la pâte en pain.', 'transforme flatbread bread'], ['Le lait devient du fromage.', 'transforme glass-of-milk cheese-wedge'], ['Le boulanger mélange la farine et l’eau pour obtenir une pâte.', 'produit cook flatbread']],
  ecole: [['Le professeur donne un livre à l’élève.', 'donne man-teacher child books']], sport: [['Le ballon entre dans la cage du gardien.', 'entre soccer-ball goal-net']], agriculture: [['L’agriculteur sème des graines.', 'sort beans farmer']],
};
test('Plus de 60 phrases, de plus de 12 domaines : le tableau attendu', () => {
  let n = 0; for (const [d, l] of Object.entries(PHRASES)) for (const [t, attendu] of l) { assert.equal(ecrit(tableau(t)), attendu, `${d} : ${t}`); n++; }
  assert.ok(n >= 60, String(n)); assert.ok(Object.keys(PHRASES).length >= 12);
});
test('Une négation ne montre jamais le geste nié, ni ce que la chose n’est pas', () => {
  for (const t of ['Le vaccin ne provoque pas la maladie.', 'La lumière ne peut pas sortir du trou noir.', 'La voiture électrique ne rejette pas de gaz carbonique.', 'Les arbres ne poussent plus.', 'Les planètes ne tombent pas sur le Soleil.', 'Le vaccin n’attaque jamais les cellules du corps.', 'Le virus n’entre dans aucune cellule du corps.', 'Les prix n’augmentent plus.', 'Le champignon n’est pas une plante.', 'Les anticorps ne détruisent pas les cellules du corps.'])
    assert.ok(M.prudent(tableau(t)), `${t} → ${ecrit(tableau(t))}`);
  assert.equal(ecrit(tableau('Le champignon n’est pas une plante.')), 'montre mushroom'); assert.equal(ecrit(tableau('La voiture électrique ne rejette pas de gaz carbonique.')), 'montre automobile');
  assert.equal(ecrit(tableau('Les virus ne se multiplient que dans une cellule vivante.')), 'multiplie virus', '« ne… que » dit oui');
});
test('Le doute reste calme : un sujet sans image n’est pas remplacé par le nom d’à côté', () => {
  for (const [t, attendu] of [['La paroi des cellules du corps bloque le virus.', /^montre/], ['Le conseil de l’école attaque le virus.', /^montre/], ['La peau protège le corps contre les microbes.', /^montre/], ['Le client du magasin de fruits arrive.', /^montre/]]) assert.match(ecrit(tableau(t)), attendu, t);
  assert.equal(tableau('Cette notion reste difficile à comprendre.'), undefined);
});
test('Les ids suivent les acteurs d’une scène à l’autre, avec le nom et le nombre du texte', () => {
  const s = M.mettreEnScene([scene('Le virus entre dans la cellule du corps.'), scene('Plusieurs anticorps se fixent sur le virus.'), scene('Les anticorps bloquent le virus.')]), id = (k, d) => s[k].tableau.acteurs.find(a => a.dessin === d);
  assert.equal(id(0, 'virus').id, id(1, 'virus').id); assert.equal(id(1, 'anticorps').id, id(2, 'anticorps').id); assert.equal(id(1, 'anticorps').n, 5); assert.equal(id(0, 'virus').nom, 'Virus');
  for (const x of s) for (const a of x.tableau.acteurs) assert.match(a.id, /^[a-z0-9]{1,12}$/);
  // Le même dessin pour deux choses différentes : deux acteurs.
  const t = tableau('Le magasin vend des produits au supermarché.'); if (t) assert.equal(new Set(t.acteurs.map(a => a.id)).size, t.acteurs.length);
});
test('tableauSur : la liste blanche', () => {
  const bon = { monde: 'corps', acteurs: [{ id: 'a', dessin: 'virus', nom: 'Le virus', n: 1 }, { id: 'b', dessin: 'corps', nom: 'Corps', n: 1 }], gestes: [{ verbe: 'entre', a: 'a', b: 'b' }] };
  assert.deepEqual(M.tableauSur(bon), bon);
  const x = M.tableauSur({ monde: 'enfer', extra: 1, acteurs: [...bon.acteurs, { id: '<b>', dessin: 'virus' }, { id: 'c', dessin: 'bombe-sale' }, { id: 'd', dessin: 'eau', nom: `<img src=x>${'y'.repeat(99)}`, n: 99, onclick: 'x' }, { id: 'e', dessin: 'sucre', n: 'x' }, { id: 'f', dessin: 'roche' }], gestes: [{ verbe: 'vole', a: 'a' }, { verbe: 'attaque', a: 'a' }, { verbe: 'attaque', a: 'a', b: 'a' }, { verbe: 'constructor', a: 'a' }, { verbe: 'monte', a: 'z' }, { verbe: 'monte', a: 'a', b: 'b' }, ...bon.gestes, ...Array(9).fill({ verbe: 'monte', a: 'd', x: 1 })] });
  assert.equal(x.monde, 'neutre'); assert.deepEqual(x.acteurs.map(a => a.id), ['a', 'b', 'd', 'e']); assert.equal(x.acteurs[2].n, 12); assert.ok(x.acteurs[2].nom.length <= 22 && !/[<>]/.test(x.acteurs[2].nom)); assert.equal(x.acteurs[3].n, 1); assert.deepEqual(Object.keys(x), ['monde', 'acteurs', 'gestes']);
  assert.equal(x.gestes.length, 3); assert.deepEqual(x.gestes[0], { verbe: 'entre', a: 'a', b: 'b' }); assert.deepEqual(x.gestes[1], { verbe: 'monte', a: 'd' });
  for (const t of [null, 'x', {}, { acteurs: [], gestes: [] }, { acteurs: bon.acteurs, gestes: [] }, { acteurs: 'x', gestes: 'y' }]) assert.equal(M.tableauSur(t), null);
});

// ---------- Les gabarits ----------
test('Chaque étape de chaque gabarit est dessinable : dessins, verbes, mondes connus, titre court', () => {
  assert.ok(G.GABARITS.length >= 20);
  for (const g of G.GABARITS) {
    assert.ok(g.pages.length >= 2 && M.MONDES.includes(g.monde), g.id); assert.equal(new Set(g.etapes.map(e => e.id)).size, g.etapes.length, g.id); if (g.affiche) assert.deepEqual(M.tableauSur(g.affiche), g.affiche, g.id);
    for (const e of [...g.etapes, ...(g.retenir ? [g.retenir] : [])]) { assert.ok(e.court.length <= 38, `${g.id} ${e.id} : ${e.court}`); assert.ok(!e.versions.at(-1).re, 'une version sans condition à la fin'); for (const v of e.versions) { assert.deepEqual(M.tableauSur(v.t), v.t, `${g.id} ${e.id}`); assert.ok(v.t.acteurs.every(a => connu(a.dessin) && a.nom.length <= 22)); } }
  }
});
test('gabaritDe : le bon mécanisme pour la question, ou aucun', () => {
  for (const [q, id] of [['Comment fonctionne un vaccin ?', 'vaccin'], ['C’est quoi la grippe ?', 'infection'], ['Pourquoi les volcans explosent ?', 'volcan'], ['les séismes', 'seisme'], ['le cycle de l’eau', 'eau'], ['la photosynthèse', 'photosynthese'], ['la digestion', 'digestion'], ['Comment marche une éolienne ?', 'electricite'], ['les saisons', 'saisons'], ['une éclipse', 'eclipse'], ['les marées', 'maree'], ['un trou noir', 'trounoir'], ['la gravité', 'gravite'], ['l’inflation', 'inflation'], ['un crédit immobilier', 'credit'], ['À quoi servent les impôts ?', 'impot'], ['une élection', 'vote'], ['Comment naît une loi ?', 'loi'], ['Internet', 'internet'], ['l’intelligence artificielle', 'ia'], ['l’effet de serre', 'climat'], ['Comment germe une graine ?', 'plante'], ['un moteur à explosion', 'moteur']]) assert.equal(G.gabaritDe(q)?.id, id, q);
  for (const q of ['la Révolution française', 'comment faire du pain', 'le football', '']) assert.equal(G.gabaritDe(q), null, q);
});
test('Une étape demande une phrase qui la dit ; une phrase négative ne compte pas', () => {
  const v = G.gabaritDe('un vaccin'), ids = t => G.etapesDites(v, t).map(e => e.id);
  assert.deepEqual(ids('Le vaccin contient un virus affaibli.'), ['vaccin']); assert.deepEqual(ids('Les vaccins à ARN ne contiennent pas de virus affaibli.'), []); assert.deepEqual(ids('Le vaccin est remboursé.'), []);
  assert.ok(ids('Un virus ne peut pas se multiplier seul : il a besoin d’une cellule.').includes('multiplie'), 'cette négation-là dit bien comment il se multiplie'); assert.ok(!ids('Le virus ne se multiplie pas dans l’air.').includes('multiplie'));
  const n = G.gabaritDe('un trou noir'); assert.deepEqual(G.etapesDites(n, 'La lumière ne peut jamais sortir d’un trou noir.').map(e => e.id), ['lumiere']);
});
test('Une phrase changée : seule sa scène est recalculée ; « À retenir » reprend l’image de son fait', () => {
  const l = M.mettreEnScene([scene('Le virus entre dans la cellule du corps.'), scene('Les prix augmentent.'), scene('À retenir : Les prix augmentent.', { fait: { n: 1, texte: 'Les prix augmentent.' } })]);
  assert.deepEqual(l[2].tableau, l[1].tableau);
  const apres = M.mettreEnScene([l[0], { ...l[1], texte: 'Les prix baissent.', modifie: true }, l[2]], { seulement: [1] }); assert.equal(apres[0], l[0]); assert.equal(apres[2], l[2]); assert.equal(ecrit(apres[1].tableau), 'diminue etiquette-prix');
});
