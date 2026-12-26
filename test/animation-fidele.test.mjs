// La relecture des phrases d'un dessin animé (src/animation/fidele.mjs) : [ce que dit la page, ce que dirait la scène].
// Un contrôle par le code reste imparfait (« se conserve 3 jours dehors » pour « … au réfrigérateur » passe encore). Ces listes disent ce qu'il
// attrape aujourd'hui ; on y ajoute chaque contresens rencontré en vrai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fidele, pareil, bornes } from '../src/animation/fidele.mjs';

// Les contresens que l'ancienne relecture laissait tous passer.
const FAUX = [
  ['Le vaccin protège les personnes âgées et ne protège pas les nourrissons.', 'Le vaccin ne protège pas les personnes âgées.'],
  ['Le paracétamol est dangereux au-delà de 4 g par jour.', 'Le paracétamol est sûr au-delà de 4 g par jour.'],
  ['Le renard mange le lapin.', 'Le lapin mange le renard.'],
  ['La Lune tourne autour de la Terre.', 'La Terre tourne autour de la Lune.'],
  ['La France a battu le Brésil 3 à 0 en 1998.', 'Le Brésil a battu la France 3 à 0 en 1998.'],
  ['En 2020, 12 pays ont signé et 30 pays ont refusé.', 'En 2020, 30 pays ont signé et 12 pays ont refusé.'],
  ['Le mont Blanc mesure 4 806 m et le Cervin 4 478 m.', 'Le mont Blanc mesure 4 478 m.'],
  ['Les plantes absorbent le gaz carbonique et rejettent de l’oxygène.', 'Les plantes absorbent de l’oxygène et rejettent le gaz carbonique.'],
  ['Le café peut provoquer des insomnies chez certaines personnes.', 'Le café peut provoquer le cancer.'],
  ['Le prix a augmenté de 5 % puis baissé de 2 %.', 'Le prix a baissé de 5 %.'],
  ['Moins de 5 % des patients ont eu une fièvre.', 'Plus de 5 % des patients ont eu une fièvre.'],
  ['Au moins 20 personnes sont venues à la réunion.', 'Au plus 20 personnes sont venues à la réunion.'],
  ['La loi est entrée en vigueur avant 2020 en France.', 'La loi est entrée en vigueur après 2020 en France.'],
  ['La loi interdit la vente de tabac aux mineurs.', 'La loi autorise la vente de tabac aux mineurs.'],
  ['Tous les élèves passent l’examen sauf les absents.', 'Tous les élèves passent l’examen.'],
  ['La bourse est ouverte aux étudiants africains seulement si le dossier est complet.', 'La bourse est ouverte à tous les étudiants du monde.'],
  ['Le médicament soulage la douleur.', 'Le médicament guérit la douleur et le diabète pour toujours.'],
  ['La température minimale est de -40 °C en Sibérie.', 'La température minimale est de 40 °C en Sibérie.'],
];
const FAUX_AUSSI = [
  ['Grâce au vaccin, l’éradication mondiale de la variole humaine a été obtenue dans les années 1970.', 'On a éliminé la variole grâce aux vaccins en 1970.'], // dit par le vrai qwen3:4b-instruct
  ['Elle est mesurée en France par l’indice des prix à la consommation, publié chaque mois par l’Insee.', 'On regarde les prix chaque mois avec un petit livre.'], // dit par le vrai qwen3:4b-instruct
  ['La taxe augmente de 3 % en janvier et diminue de 1 % en juillet.', 'La taxe augmente de 1 % en juillet.'],
  ['L’entrée du musée est gratuite pour les enfants.', 'L’entrée du musée est payante pour les enfants.'],
  ['Le musée est fermé le lundi.', 'Le musée est ouvert le lundi.'],
  ['Le premier métro de la ville a ouvert en 1995.', 'Le dernier métro de la ville a ouvert en 1995.'],
  ['La vitesse maximale est de 110 km/h.', 'La vitesse minimale est de 110 km/h.'],
  ['Le dossier se dépose avant le 15 janvier 2027.', 'Le dossier se dépose le 15 janvier 2027.'],
  ['Le chien protège le troupeau contre le loup.', 'Le loup protège le troupeau contre le chien.'],
  ['Ce traitement est inefficace contre la grippe.', 'Ce traitement est efficace contre la grippe.'],
  ['Le voyage dure entre 6 et 9 mois.', 'Le voyage dure 6 mois.'],
  ['Le musée accepte jusqu’à 300 visiteurs.', 'Le musée accepte 300 visiteurs.'],
  ['Selon une étude, le thé pourrait réduire le stress.', 'Le thé réduit le stress.'],
  ['La souris est chassée par le chat.', 'La souris chasse le chat.'],
  ['Le vaccin est conseillé aux adultes.', 'Le vaccin est obligatoire pour les adultes.'],
  ['Les abeilles ne produisent du miel qu’en été.', 'Les abeilles produisent du miel.'],
  ['Le satellite mesure la température chaque heure.', 'Le satellite mesure la température chaque seconde.'],
  ['L’entreprise a acheté 12 avions.', 'L’entreprise a vendu 12 avions.'],
  ['Environ 40 % des forêts sont protégées.', 'Plus de 40 % des forêts sont protégées.'],
  ['La moitié des élèves mangent à la cantine.', 'Tous les élèves mangent à la cantine.'],
  ['Le virus se transmet par l’air.', 'Le virus se transmet par l’eau.'],
  ['Google a poursuivi Amazon en justice.', 'Amazon a poursuivi Google en justice.'],
  ['La baleine bleue pèse jusqu’à 150 tonnes.', 'La baleine bleue pèse 150 kg.'],
  ['Le sommeil aide le cerveau à garder les souvenirs.', 'Le sommeil aide le cerveau à effacer les souvenirs.'],
  ['Le test est positif chez quelques patients.', 'Le test est positif chez la plupart des patients.'],
  ['Le fer attire l’aimant et repousse le cuivre.', 'Le fer attire le cuivre et repousse l’aimant.'],
  ['La demande est possible sans passeport.', 'La demande est possible avec un passeport.'],
  ['Le glacier a perdu 2 mètres depuis 2010.', 'Le glacier a gagné 2 mètres depuis 2010.'],
  ['Il faut boire au moins 1,5 litre d’eau par jour.', 'Il faut boire 1,5 litre d’eau par jour au maximum.'],
  ['Le nord du pays reçoit plus de pluie que le sud.', 'Le sud du pays reçoit plus de pluie que le nord.'],
  ['Les hommes vivent en moyenne 79 ans et les femmes 85 ans.', 'Les hommes vivent en moyenne 85 ans.'],
  ['La Chine est plus peuplée que le Canada.', 'Le Canada est plus peuplé que la Chine.'],
  ['Le café accélère le rythme du cœur.', 'Le thé accélère le rythme du cœur.'],
  ['Le musée ouvre au printemps.', 'Le musée ouvre en hiver.'],
  ['La France a versé 5 millions d’euros au Mali.', 'La France a reçu 5 millions d’euros du Mali.'],
  ['Le gouvernement a annoncé une baisse des impôts.', 'Le gouvernement a annoncé une hausse des impôts.'],
  ['Les tortues pondent leurs œufs sur la plage.', 'Les tortues pondent leurs œufs dans la mer.'],
  ['Le logiciel est utilisé par 3 écoles sur 10.', 'Le logiciel est utilisé par 10 écoles sur 3.'],
  ['Les chats voient mieux que les humains la nuit.', 'Les humains voient mieux que les chats la nuit.'],
  ['Le médicament réduit la fièvre mais pas la toux.', 'Le médicament réduit la toux.'],
  ['Le procès a eu lieu deux ans après l’accident.', 'Le procès a eu lieu deux ans avant l’accident.'],
  ['Seuls les adultes peuvent voter.', 'Les enfants peuvent voter.'],
  ['Le projet a été refusé par le maire.', 'Le projet a été accepté par le maire.'],
  ['La banane contient du potassium.', 'La banane contient du poison.'],
  ['Les prix devraient baisser en 2027.', 'Les prix baissent en 2027.'],
  ['La planète Mars est plus petite que la Terre.', 'La planète Mars est plus grande que la Terre.'],
  ['Le barrage alimente la ville en électricité.', 'La ville alimente le barrage en électricité.'],
  ['Le train relie Douala à Yaoundé en 4 heures.', 'Le train relie Douala à Yaoundé en 4 jours.'],
  ['Peu de personnes connaissent ce métier.', 'Beaucoup de personnes connaissent ce métier.'],
  ['Le premier essai a échoué et le second a réussi.', 'Le premier essai a réussi.'],
  ['La machine consomme deux fois moins d’eau.', 'La machine consomme deux fois plus d’eau.'],
];
// Les phrases justes de la même relecture : 11 sur 14 au moins (elle en refusait 8).
const JUSTES = [
  ['Un vaccin présente au corps une forme inoffensive du microbe.', 'Le vaccin montre au corps un microbe sans danger.'],
  ['Le système immunitaire apprend alors à le reconnaître et garde cette rencontre en mémoire.', 'Ton corps se souvient du microbe.'],
  ['La photosynthèse permet aux plantes de fabriquer du sucre grâce à la lumière.', 'Les plantes fabriquent leur sucre avec la lumière, comme une petite cuisine.'],
  ['La variole a été éradiquée en 1980.', 'Depuis 1980, la variole n’existe plus.'],
  ['Le trou noir est une région de l’espace dont rien ne peut s’échapper.', 'Rien ne sort d’un trou noir.'],
  ['La population atteint environ 28 millions d’habitants.', 'Il y a à peu près 28 millions d’habitants.'],
  ['Le cœur bat environ 100 000 fois par jour.', 'Ton cœur bat environ 100000 fois par jour.'],
  ['Les abeilles visitent des millions de fleurs pour produire du miel.', 'Les abeilles visitent beaucoup de fleurs pour faire du miel.'],
  ['Le prix du pain a grimpé de 5 % en 2025.', 'Le pain coûte 5 % plus cher en 2025.'],
  ['Selon l’OMS, la grippe tue plusieurs milliers de personnes.', 'L’OMS dit que la grippe tue des milliers de personnes.'],
  ['L’eau bout à 100 °C au niveau de la mer.', 'Au bord de la mer, l’eau bout à 100 degrés.'],
  ['La lumière voyage à 300 000 km par seconde.', 'La lumière va très vite : 300 000 km par seconde.'],
  ['Mars possède deux petites lunes.', 'Mars a 2 petites lunes.'],
  ['Le Soleil est une étoile composée surtout d’hydrogène.', 'Le Soleil est une grosse boule d’hydrogène. Wow !'],
];
const JUSTES_AUSSI = [
  ['Les volcans se forment quand la roche fondue remonte vers la surface de la Terre.', 'Un volcan naît quand la roche fondue remonte à la surface de la Terre.'],
  ['Les anticorps reconnaissent le microbe et le bloquent.', 'Les anticorps repèrent le microbe et le bloquent, comme des gardiens.'],
  ['Edward Jenner a mis au point le premier vaccin en 1796.', 'En 1796, Edward Jenner invente le premier vaccin.'],
  ['Une batterie stocke de l’énergie et la rend quand on en a besoin.', 'La batterie garde l’énergie, puis la rend quand on en a besoin.'],
  ['L’inflation est la hausse générale des prix.', 'L’inflation, c’est quand les prix montent.'],
  ['La Bourse Koralia donne 1 150 € par mois aux étudiants.', 'Les étudiants reçoivent 1 150 € par mois.'],
  ['Le cerveau humain contient environ 86 milliards de neurones.', 'Ton cerveau a environ 86 milliards de neurones.'],
  ['Près de 60 % des océans restent inexplorés.', 'Environ 60 % des océans restent inexplorés.'],
  ['La Lune tourne autour de la Terre en 27 jours.', 'La Lune fait le tour de la Terre en 27 jours.'],
  ['Les dauphins dorment avec une moitié du cerveau éveillée.', 'Le dauphin dort avec une moitié du cerveau éveillée.'],
  ['Le dossier se dépose en ligne avant le 15 janvier 2027.', 'Dépose ton dossier en ligne avant le 15 janvier 2027.'],
  ['Le recyclage d’une tonne de papier économise 17 arbres.', 'Une tonne de papier recyclé sauve 17 arbres.'],
  ['Le satellite mesure la température chaque heure.', 'Chaque heure, le satellite mesure la température.'],
  ['Les fourmis communiquent grâce à des odeurs.', 'Les fourmis se parlent avec des odeurs.'],
  ['La fusée transporte jusqu’à 20 tonnes de matériel.', 'La fusée porte au maximum 20 tonnes.'],
  ['Le requin blanc peut sentir une goutte de sang à plusieurs kilomètres.', 'Le requin blanc peut sentir une goutte de sang de très loin.'],
  ['Le désert du Sahara couvre 9 millions de km².', 'Le Sahara couvre 9 millions de km².'],
  ['Les agents d’IA peuvent se tromper dans certaines tâches.', 'Parfois, un agent d’IA peut se tromper.'],
  ['Quand la pression devient trop forte, le volcan entre en éruption et la lave sort.', 'La pression devient trop forte, alors la lave sort du volcan.'],
  ['La glace fond à 0 °C.', 'À 0 degré, la glace fond et devient de l’eau.'],
  ['Les plantes prennent le gaz carbonique de l’air et l’eau du sol.', 'La plante prend l’eau du sol et le gaz carbonique de l’air.'],
  ['Le musée est fermé le lundi.', 'Le lundi, le musée est fermé.'],
  ['Une étude montre que 73 % des forêts absorbent plus de gaz, mais seulement en été.', 'En été seulement, 73 % des forêts absorbent plus de gaz.'],
  ['Le chocolat vient des fèves du cacaoyer.', 'On fait le chocolat avec les fèves du cacaoyer.'],
  ['Le barrage alimente la ville en électricité.', 'Le barrage donne de l’électricité à la ville.'],
  ['Le projet a été refusé par le maire.', 'Le maire a refusé le projet.'],
  ['Les prix devraient baisser en 2027.', 'En 2027, les prix devraient baisser.'],
  ['Le lait se conserve 3 jours au réfrigérateur.', 'Le lait tient 3 jours au réfrigérateur.'],
  ['Les tortues pondent leurs œufs sur la plage.', 'La tortue pond ses œufs sur la plage.'],
  ['La Terre met 365 jours pour faire le tour du Soleil.', 'La Terre tourne autour du Soleil en 365 jours.'],
  ['Le musée accueille plus de 2 000 visiteurs par jour.', 'Chaque jour, plus de 2000 personnes visitent le musée.'],
  ['Le train relie Douala à Yaoundé en 4 heures.', 'Pour aller de Douala à Yaoundé, le train met 4 heures.'],
  ['Le cœur pompe le sang dans tout le corps.', 'Ton cœur envoie le sang partout dans le corps.'],
  ['Les abeilles transportent le pollen de fleur en fleur.', 'Les abeilles portent le pollen d’une fleur à l’autre.'],
  ['La machine consomme deux fois moins d’eau.', 'La machine boit 2 fois moins d’eau.'],
  ['Un modèle libre pourrait sortir en janvier 2027.', 'Peut-être qu’un modèle libre sortira en janvier 2027.'],
  ['Selon l’entreprise, l’outil est gratuit pour les écoles.', 'L’entreprise dit que l’outil est gratuit pour les écoles.'],
];
test('fidele : contraires, réserves effacées, bornes, rôles inversés, nombres mal attribués, ajouts → refusés', () => {
  for (const [fait, phrase] of [...FAUX, ...FAUX_AUSSI]) assert.notEqual(fidele(phrase, fait), null, `« ${phrase} » pour « ${fait} »`);
});
test('fidele : une phrase plus simple et juste passe', () => {
  const passe = JUSTES.filter(([fait, phrase]) => fidele(phrase, fait) === null); assert.ok(passe.length >= 11, `${passe.length} sur ${JUSTES.length}`);
  for (const [fait, phrase] of JUSTES_AUSSI) assert.equal(fidele(phrase, fait), null, `« ${phrase} » pour « ${fait} »`);
});
test('fidele : le fait lui-même, ou précédé d’un petit mot, est toujours fidèle', () => {
  for (const [fait] of [...FAUX, ...FAUX_AUSSI, ...JUSTES, ...JUSTES_AUSSI]) for (const p of [fait, `Regarde : ${fait}`, fait.replace(/\.$/, ' !')]) assert.equal(fidele(p, fait), null, p);
});
test('fidele : une comparaison a ses propres mots, mais ni nombre, ni nom, ni danger inventé', () => {
  const f = 'Les anticorps reconnaissent le microbe et le bloquent.';
  assert.equal(fidele('Les anticorps bloquent le microbe, comme des gardiens devant une grande porte.', f), null);
  for (const p of ['Les anticorps bloquent le microbe, comme 12 gardiens.', 'Les anticorps bloquent le microbe, comme Batman.', 'Les anticorps bloquent le microbe, comme un poison mortel.']) assert.notEqual(fidele(p, f), null, p);
});
test('pareil et bornes : les mêmes nombres, écrits autrement', () => {
  assert.equal(pareil('100\u202f000 fois'), pareil('100000 fois')); assert.equal(pareil('1,5 °C'), pareil('1.5 degré')); assert.equal(pareil('-40 °C'), pareil('moins 40 degrés')); assert.equal(pareil('à peu près 28 millions'), pareil('environ 28 millions'));
  assert.deepEqual([...bornes(pareil('Moins de 5 % en 2024, au moins 20 pays et jusqu’à 3 ans'))].map(([n, l]) => [n, ...l]), [['5', 'max'], ['2024', ''], ['20', 'min'], ['3', 'max']]);
});
