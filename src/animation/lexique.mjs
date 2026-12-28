// Le mot français → le dessin. « globules blancs » → globule-blanc ; « taux d'intérêt » → un curseur ; un mot sans image juste → rien.
// Trois couches, de la plus sûre à la plus large : les mots pièges (selon le reste de la phrase), le dictionnaire de la maison, puis le nom
// français de chaque dessin libre (dessins-fr.json, libellés d'emojibase, licence MIT). Une image fausse est pire que pas d'image.
// - trouver(texte, { contexte }) : les choses qu'on peut dessiner, dans l'ordre, avec leur place, leur nombre et leur nom.
// - dessinDe(mot, contexte)      : le dessin d'un seul mot, ou null.
// - connu(dessin)                : ce dessin existe-t-il ? (MAISON et les dessins libres)
import { readFileSync } from 'node:fs';
import { plat } from '../validite.mjs';
import { rangDuMot } from '../orthographe/orthographe.mjs';

const LIBRES = JSON.parse(readFileSync(new URL('./dessins-fr.json', import.meta.url), 'utf8')).dessins;
export const MAISON = 'virus virus-affaibli morceau-de-virus bacterie anticorps globule-blanc globule-rouge cellule cellule-malade cellule-memoire corps eau dioxyde oxygene sucre atome magma bulles roche etiquette-prix panier trou-noir rayon neurone onde chaleur foule vapeur coeur piston electron estomac eolienne pyramide bloc chrysalide refrigerateur'.split(' ');
const TOUS = new Set([...MAISON, ...Object.keys(LIBRES)]);
export const connu = d => TOUS.has(d);

// ---------- Le dictionnaire de la maison ----------
// « dessin: mot, mot composé, … ». Au singulier ; les pluriels et les accents sont compris tout seuls.
const MOTS = `
# Santé et corps
virus: virus, coronavirus, rétrovirus, particule virale, virus de la grippe
virus-affaibli: virus affaibli, virus atténué, virus inactivé, virus inactif, virus mort, virus tué, virus désactivé, microbe affaibli, microbe inactivé, microbe mort, pathogène affaibli, agent pathogène affaibli, bactérie affaiblie, forme affaiblie, forme atténuée, version affaiblie
morceau-de-virus: antigène, protéine virale, protéine du virus, protéine de surface, morceau de virus, morceau du virus, morceau de microbe, morceau du microbe, fragment de virus, fragment du virus, partie du virus, protéine spike, spicule
bacterie: bactérie, bacille, cyanobactérie, bactérie intestinale
microbe: microbe, micro-organisme, microorganisme, agent pathogène, pathogène, agent infectieux, germe, corps étranger, parasite, amibe
anticorps: anticorps, immunoglobuline
globule-blanc: globule blanc, leucocyte, lymphocyte, lymphocyte b, lymphocyte t, macrophage, phagocyte, système immunitaire, défense immunitaire, défense naturelle, défense de l'organisme, défense du corps, défense de l'organisme, cellule immunitaire, cellule de défense, plasmocyte
globule-rouge: globule rouge, hématie, hémoglobine
cellule-malade: cellule malade, cellule infectée, cellule cancéreuse, cellule tumorale, tumeur
cellule-memoire: cellule mémoire, cellule à mémoire, lymphocyte mémoire, mémoire immunitaire
cellule: cellule vivante, cellule hôte, cellule humaine, cellule animale, cellule végétale, cellule saine, cellule musculaire, cellule de la peau, cellule du corps, spermatozoïde
corps: corps, corps humain, organisme, organisme humain
drop-of-blood: sang, goutte de sang, circulation sanguine, plasma sanguin
syringe: vaccin, seringue, piqûre, injection, vaccination, vaccin à arn, insuline, dose de vaccin
pill: médicament, antibiotique, antiviral, comprimé, gélule, pilule, cachet, traitement, remède
dna: adn, arn, arn messager, gène, chromosome, matériel génétique, code génétique, information génétique
lungs: poumon, bronche, alvéole pulmonaire, appareil respiratoire
brain: cerveau, cervelle, système nerveux
neurone: neurone, cellule nerveuse, synapse, réseau de neurones, nerf
bone: os, squelette, colonne vertébrale
tooth: dent, molaire, incisive, carie, mâchoire
eye: œil, rétine, pupille
ear: oreille, tympan
nose: nez, narine
tongue: langue de l'homme, papille
mouth: bouche, lèvre, salive
flexed-biceps: muscle, biceps, masse musculaire
foot: pied
leg: jambe, genou, cuisse
hospital: hôpital, clinique, dispensaire
health-worker: médecin, docteur, soignant, infirmier, infirmière, chirurgien, personnel soignant, professionnel de santé
person-in-bed: malade, patient, personne malade
baby: bébé, nourrisson, nouveau-né
thermometer: thermomètre, fièvre, température
adhesive-bandage: pansement, blessure, plaie, cicatrice
stethoscope: stéthoscope
ambulance: ambulance
pregnant-woman: femme enceinte, grossesse
soap: savon, hygiène, hygiène des mains, lavage des mains
person-in-manual-wheelchair: handicap, personne handicapée
# Matière et chimie
eau: molécule d'eau, h2o
droplet: goutte, goutte d'eau, eau, eau liquide, gouttelette, eau douce, eau salée, eau de mer, eau souterraine, sève, sueur
vapeur: vapeur, vapeur d'eau, évaporation, eau évaporée
dioxyde: dioxyde de carbone, gaz carbonique, co2, co₂, carbone
oxygene: oxygène, dioxygène, o2
sucre: sucre, glucose, glucide, amidon, saccharose, matière organique
atome: atome, molécule, électron, proton, neutron, particule, ion, noyau atomique, noyau d'atome, uranium, hydrogène, azote, hélium, noyau d'hydrogène, noyau d'hélium
bulles: gaz, méthane, gaz à effet de serre, bulle, bulle de gaz, gaz volcanique, gaz d'échappement, gaz naturel, biogaz, ozone
roche: roche, pierre, minerai, minéral, sédiment, caillou, granite, granit, basalte, calcaire, rocher, croûte terrestre, plaque tectonique, plaque lithosphérique, plaque océanique, plaque continentale, astéroïde, météorite, manteau terrestre, lithosphère
magma: magma, lave, roche fondue, roche en fusion, coulée de lave
rayon: lumière, rayon, rayonnement, rayon du soleil, rayon lumineux, rayon solaire, lumière du soleil, énergie lumineuse, énergie solaire, photon, laser, lumière solaire, rayonnement solaire, ultraviolet, infrarouge, rayonnement infrarouge, rayon infrarouge, rayon x, rayon ultraviolet
onde: onde, onde sonore, vibration, son, bruit, onde sismique, secousse, écho, onde radio, onde gravitationnelle, ultrason, secousse sismique, onde électromagnétique
chaleur: chaleur, canicule, énergie thermique, air chaud, rayon de chaleur
fire: feu, flamme, incendie, combustion
ice: glaçon, banquise, calotte glaciaire, glacier, iceberg, eau gelée, calotte polaire
magnet: aimant, champ magnétique, électroaimant, magnétisme
high-voltage: électricité, courant électrique, énergie électrique, éclair, foudre, énergie, énergie mécanique, énergie chimique, décharge électrique, tension électrique, électricité statique
battery: batterie, pile électrique, accumulateur, batterie au lithium
electric-plug: prise, prise électrique, fil électrique, câble, câble électrique, réseau électrique, ligne électrique
light-bulb: ampoule, lampe, idée, invention, innovation, lampadaire
test-tube: éprouvette, tube à essai, réaction chimique, acide, suc gastrique, suc digestif, enzyme, produit chimique, solution chimique
radioactive: radioactivité, déchet nucléaire, déchet radioactif, réacteur nucléaire, matière radioactive
# Nature, plantes, animaux
potted-plant: plante, végétal, plante verte
seedling: jeune pousse, germe de la plante, germination, pousse, plantule, bourgeon, jeune plante
beans: graine, semence, haricot, graine de haricot
herb: chlorophylle, feuille de la plante, feuille verte, herbe, algue, mousse, feuille de plante
fallen-leaf: feuille morte, engrais naturel, compost, humus
deciduous-tree: arbre, forêt, arbuste, chêne, bois et forêts, bosquet
evergreen-tree: sapin, conifère, pin maritime, épicéa
palm-tree: palmier, cocotier, bananier, palmier à huile
sheaf-of-rice: blé, céréale, champ de blé, récolte, moisson, épi, riziculture, paddy, mil, orge
ear-of-corn: maïs, épi de maïs
cooked-rice: riz
hibiscus: fleur, pistil, étamine, pétale
red-apple: fruit, pomme
honeybee: abeille, insecte pollinisateur, pollinisateur, guêpe
bug: insecte, chenille, larve, ver informatique
worm: ver de terre, lombric, asticot
mosquito: moustique
fish: poisson
whale: baleine, cétacé
bird: oiseau
hatching-chick: éclosion, œuf qui éclôt
frog: grenouille, amphibien, têtard, crapaud
sauropod: dinosaure
t-rex: tyrannosaure
paw-prints: animal, bétail, espèce animale, faune, proie, animal sauvage, animal domestique
lion: lion, prédateur, carnivore, félin
cow: vache, bovin
goat: chèvre
ewe: mouton, brebis
chicken: poule, volaille
monkey: singe, primate
mushroom: champignon
rabbit: lapin, lièvre
wolf: loup
# Ciel, météo, climat, mer, sol
sun: soleil
cloud: nuage
cloud-with-rain: pluie, précipitation, averse, pluie acide
cloud-with-lightning-and-rain: orage, tempête, mousson
cloud-with-snow: neige, chute de neige
snowflake: flocon, gel, froid
leaf-fluttering-in-wind: vent, courant d'air, air en mouvement, brise, souffle
cyclone: cyclone, ouragan, typhon
tornado: tornade
fog: brouillard, brume, pollution, fumée, smog
rainbow: arc-en-ciel
desert: désert, sécheresse, sable, désertification
water-wave: vague, océan, mer, marée, tsunami, marée haute, courant marin, inondation, rivière, fleuve, cours d'eau, ruisseau, raz-de-marée, niveau de la mer, niveau des mers, niveau des océans, torrent, lac
mountain: montagne, relief, colline, chaîne de montagnes, cône volcanique
snow-capped-mountain: sommet enneigé
volcano: volcan, éruption, éruption volcanique, cratère, cheminée volcanique, supervolcan, volcan sous-marin
hole: trou, puits, crevasse, faille
globe-showing-europe-africa: planète terre, surface de la terre, surface terrestre, globe terrestre, globe, climat, atmosphère terrestre, noyau de la terre, réchauffement climatique, changement climatique
wood: bois, bûche, branche
oil-drum: pétrole, baril, énergie fossile, combustible fossile, combustible, énergies fossiles, charbon, carburant
fuel-pump: essence, gazole, diesel, station-service, biocarburant
# Espace
star: étoile, supernova, étoile massive, étoile géante
ringed-planet: planète, saturne, exoplanète, planète géante
full-moon: lune, pleine lune
milky-way: galaxie, voie lactée, univers, cosmos, amas de galaxies
comet: comète
trou-noir: trou noir, trou noir supermassif, trou noir stellaire, horizon des événements, trou noir géant
rocket: fusée, lanceur, navette spatiale, vaisseau spatial, vaisseau
satellite: satellite artificiel, station spatiale, sonde spatiale, sonde, satellite, engin spatial
astronaut: astronaute, cosmonaute, spationaute
telescope: télescope, lunette astronomique, observatoire, astronomie
# Argent, économie, travail
etiquette-prix: prix, tarif, coût, prix des produits, prix à la consommation, coût de la vie
panier: panier, course du ménage, produit alimentaire, nourriture, aliment, denrée, marchandise, bien de consommation, repas, panier de la ménagère
package: colis, produit, paquet, paquet de données, livraison, bien, objet, exportation, importation
shopping-cart: chariot, achat, caddie, consommation
coin: monnaie, pièce de monnaie, intérêt du prêt, pièce d'or, bitcoin, cryptomonnaie, centime, unité monétaire
money-bag: argent, capital, épargne, salaire, revenu, prêt, crédit, emprunt, somme d'argent, richesse, fonds, bénéfice, dépôt, économies, dépense, subvention, prêt bancaire, crédit immobilier, somme empruntée, argent emprunté, investissement, budget, profit
euro-banknote: euro, billet de banque
dollar-banknote: dollar, billet en dollars
credit-card: carte bancaire, carte de crédit, paiement, compte bancaire, compte en banque
bank: banque, banque centrale, banquier, établissement bancaire, bce, banque commerciale, banque centrale européenne
receipt: facture, dette, impôt, taxe, tva, ticket de caisse, reçu, mensualité, cotisation, impôt sur le revenu, amende, loyer
level-slider: taux d'intérêt, taux directeur, taux d'inflation, taux, taux de change, taux de chômage
chart-increasing: croissance économique, croissance, pib
chart-decreasing: récession, déflation, crise économique, krach
convenience-store: magasin, boutique, commerce, commerçant, marchand, vendeur, supermarché, épicerie, supérette
factory: usine, industrie, centrale électrique, centrale, centrale nucléaire, centrale thermique, fabrique, centrale à charbon
office-building: entreprise, bureau d'une entreprise, compagnie, employeur, start-up, startup, assurance, siège social
factory-worker: ouvrier, travailleur, salarié, employé, main-d'œuvre, producteur, fabricant
office-worker: patron, cadre d'entreprise, député, élu, sénateur, ministre, candidat, maire
handshake: accord, contrat, traité, partenariat, négociation, alliance
gem-stone: diamant, pierre précieuse, bijou
trophy: victoire, champion, trophée, coupe du monde
# Société, droit, histoire
foule: foule, gens, population, personnes, citoyen, habitant, consommateur, électeur, public, client, contribuable, acheteur, homme et femme, peuple, ménage, humanité, spectateur, manifestant, société civile, usager, utilisateur, internaute, victime, êtres humains, être humain, passager
house: maison, logement, habitation, foyer, bâtiment
houses: village, quartier
cityscape: ville, agglomération, métropole, capitale du pays
classical-building: gouvernement, parlement, assemblée, assemblée nationale, état, ministère, sénat, administration, pouvoir public, mairie, musée, institution, trésor public, services publics
school: école, collège, lycée, université
ballot-box-with-ballot: vote, urne, élection, bulletin de vote, scrutin, référendum, démocratie, bulletin
scroll: loi, constitution, texte de loi, projet de loi, décret, règlement, parchemin, déclaration des droits, code civil, proposition de loi, charte
balance-scale: justice, tribunal, procès, balance, cour de justice, droits de l'homme, égalité, équilibre
judge: juge, magistrat
police-officer: policier, police, gendarme, force de l'ordre
crown: roi, reine, royaute, empereur, monarque, pharaon, souverain, couronne, monarchie, royaume, empire
castle: château, forteresse, château fort
crossed-swords: guerre, bataille, combat militaire, conflit armé
military-helmet: soldat, armée, militaire
dove: paix
world-map: pays, continent, frontière, territoire, planisphère, région du monde
firefighter: pompier
farmer: agriculteur, paysan, fermier, cultivateur, éleveur
fork-and-knife-with-plate: plat cuisiné, restaurant
cook: cuisinier, chef cuisinier, boulanger, pâtissier
artist: artiste, peintre
chains: esclavage, chaîne
# Informatique, internet, IA
laptop: ordinateur, logiciel, programme informatique, navigateur, site internet, site web, page web, programme, pc, code informatique
desktop-computer: serveur informatique, serveur web, centre de données, data center, serveur
globe-with-meridians: internet, web, réseau internet, réseau informatique, toile mondiale, réseau mondial, réseau social
mobile-phone: téléphone, smartphone, téléphone portable, appli, application mobile, téléphone mobile
robot: robot, intelligence artificielle, ia, chatbot, agent conversationnel, modèle de langage, chatgpt, assistant vocal, modèle d'ia, androïde
piston: piston, cylindre du moteur
pyramide: pyramide, pyramide d'Égypte
bloc: bloc de pierre, bloc de calcaire
chrysalide: chrysalide, cocon
refrigerateur: réfrigérateur, frigo, congélateur, frigidaire
eolienne: éolienne, parc éolien, champ d'éoliennes
electron: électron
gear: engrenage, algorithme, mécanisme, machine, moteur, turbine, roue dentée, processeur, automate, alternateur, moteur électrique, moteur à explosion, moteur thermique, vilebrequin, machine à vapeur, générateur
card-file-box: donnée, base de données, information, archive, fichier, donnée personnelle, données d'entraînement
speech-balloon: message, mot, parole, réponse, conversation, langage, sms, phrase, question
page-facing-up: texte, document, page, article, feuille de papier, formulaire, dossier, courrier, lettre, contrat de travail
framed-picture: image, tableau, photo, photographie, peinture, dessin
detective: pirate informatique, hacker, espion, cybercriminel
locked: mot de passe, cadenas, chiffrement, sécurité informatique, verrou
key: clé, clé de chiffrement
antenna-bars: signal, wifi, wi-fi, réseau mobile, connexion
satellite-antenna: antenne, antenne relais, parabole
link: lien, lien hypertexte, maillon, blockchain, chaîne de blocs
warning: danger, risque, alerte, menace
shield: protection, bouclier, antivirus, immunité, couche d'ozone, pare-feu
# Transport
automobile: voiture, automobile, véhicule, voiture électrique, véhicule électrique
airplane: avion, aile, compagnie aérienne, avion de ligne
helicopter: hélicoptère
ship: bateau, navire, cargo, porte-conteneurs, paquebot, caravelle
sailboat: voilier, voile du bateau
train: train, chemin de fer, tgv
bus: bus, autobus, autocar
articulated-lorry: camion, poids lourd
bicycle: vélo, bicyclette
motorcycle: moto
wheel: roue, pneu
motorway: route, autoroute, chaussée
person-running: coureur, athlète, sportif, joueur
parachute: parachute
sled: traîneau
# Cuisine, école, sport, objets
bread: pain
honey-pot: miel
flatbread: galette, pâte, pâte à pain
egg: œuf, ovule
glass-of-milk: lait
cheese-wedge: fromage, yaourt
salt: sel
cut-of-meat: viande
hot-pepper: piment
carrot: carotte, légume
potato: pomme de terre
chocolate-bar: chocolat, cacao, fève de cacao
hot-beverage: café, thé, boisson chaude
pot-of-food: marmite, casserole, soupe
cooking: poêle, cuisson
child: enfant, élève, écolier, petit garçon, petite fille
graduation-cap: diplôme, étudiant, bourse d'études, bourse d'étude, bourse de master, master, licence universitaire
books: livre, manuel, bibliothèque, connaissance, savoir, leçon
memo: examen, exercice, devoir, liste, note écrite
backpack: cartable
man-teacher: professeur, enseignant, instituteur, maître d'école
scientist: scientifique, chercheur, savant, biologiste, physicien, chimiste, expert
microscope: microscope
magnifying-glass-tilted-left: loupe, recherche scientifique, enquête, analyse
soccer-ball: football, ballon, ballon de foot, match de football, ballon de football
goal-net: but de football, filet du gardien
stadium: stade
stopwatch: chronomètre
hourglass-not-done: sablier, délai, durée, attente
mantelpiece-clock: horloge, temps qui passe
calendar: calendrier, date
hammer: marteau, outil
hammer-and-pick: mine de charbon, mineur de fond, extraction
brick: brique, mur
building-construction: chantier, construction
tractor: tracteur
balloon: ballon gonflable, montgolfière
bomb: bombe, explosif, bombe atomique
door: porte
musical-notes: musique, mélodie, chanson
drum: tambour, tam-tam
guitar: guitare
movie-camera: film, cinéma
newspaper: journal, presse, journaliste
microphone: micro, chanteur, discours
kite: cerf-volant
wastebasket: déchet, ordure, poubelle
sponge: éponge
umbrella: parapluie
bridge-at-night: pont`;

// Un mot, sans accent ni pluriel : « globules blancs » et « globule blanc » ont la même forme. (Même règle des deux côtés : « corps » → « corp » partout.)
const PLURIELS = { travaux: 'travail', yeux: 'oeil', aux: 'aux', cours: 'cours', fils: 'fils', taux: 'taux', os: 'os', gaz: 'gaz', etats: 'etat', sens: 'sens', est: 'est', pas: 'pas', plus: 'plus', dans: 'dans', sans: 'sans' };
const forme1 = m => PLURIELS[m] ?? (m.length > 3 ? m.replace(/eaux$/, 'eau').replace(/yaux$/, 'yau').replace(/aux$/, 'al').replace(/eux$/, 'eu').replace(/[sx]$/, '') : m);
export const lisse = t => plat(String(t ?? '').replace(/œ/g, 'oe').replace(/Œ/g, 'Oe').replace(/₂/g, '2')).replace(/[’`´]/g, "'");
export const forme = t => (lisse(t).match(/[a-z0-9]+/g) || []).map(forme1).join(' ');

const DICO = new Map(), LONG = { max: 1 }, FINIT_EN_E = /(?:é|ée|és|ées)$/iu, ACCENT = new Set(); // « sucré » n'est pas « sucre », « salé » n'est pas « sale »
const ajouter = (mot, dessin) => { const f = forme(mot); if (!f || DICO.has(f) || !connu(dessin)) return; DICO.set(f, dessin); if (FINIT_EN_E.test(mot)) ACCENT.add(f); LONG.max = Math.max(LONG.max, f.split(' ').length); };
for (const l of MOTS.split('\n')) { const m = /^([a-z0-9-]+): (.+)$/.exec(l); if (m) for (const x of m[2].split(', ')) ajouter(x, m[1]); }
export const MOTS_MAISON = [...DICO.keys()];

// ---------- Les mots pièges ----------
// Un mot qui a plusieurs sens : [ce que dit le reste de la phrase (ou la question), le dessin]. Rien ne va ? Pas d'image.
const PIEGES = {
  comprime: [[/medic|aval|pharma|docteur|malade|boite de|douleur|patient/, 'pill']],
  ouvrier: [[/abeille|ruche|miel|essaim/, 'honeybee'], [/fourmi|termite/, 'ant'], [/./, 'factory-worker']], ouvriere: [[/abeille|ruche|miel|essaim/, 'honeybee'], [/fourmi|termite/, 'ant'], [/./, 'factory-worker']], soldat: [[/fourmi|termite/, 'ant'], [/./, 'military-helmet']],
  bourse: [[/etud|master|universit|ecole|eleve|scolar|licence|doctora/, 'graduation-cap'], [/action|entrepris|investi|cotee?|trader|financ|krach|marche/, 'chart-increasing']],
  cellule: [[/prison|detenu|garde a vue|de crise|photovolt|solaire|excel|tableur|parti /, null], [/virus|corps|sang|vivant|plante|vegeta|anima|adn|organ|maladi|cancer|bacteri|globule|microb|biolog|vaccin|peau|cerveau|tissu|membrane|humain|muscl|sucre|enzyme|intestin|insuline|gene/, 'cellule']],
  souris: [[/clic|cliqu|ordinateur|clavier|ecran|curseur|sans fil/, 'computer-mouse'], [/chat|rongeur|fromage|animal|animaux|labo|souris/, 'mouse']],
  courant: [[/electri|prise|volt|pile|ampoule|circuit|alternateur|electron|cable|batterie|turbine|aimant/, 'high-voltage'], [/ocean|marin|(?<![a-z])mer|fleuve|riviere|eau /, 'water-wave']],
  pile: [[/electr|batterie|courant|energie|lithium|borne|chimi|zinc|volta/, 'battery']],
  note: [[/musi|gamme|instrument|piano|guitare|melodie|partition/, 'musical-note'], [/ecole|eleve|examen|professeur|classe|devoir/, 'memo']],
  avocat: [[/juge|tribuna|proces|(?<![a-z])loi|justice|accus|plaid|client/, 'briefcase'], [/fruit|mang|arbre|salade|cuisin|recolt|noyau/, 'avocado']],
  peche: [[/poisson|bateau|(?<![a-z])mer|filet|pecheur|ocean/, 'fishing-pole'], [/fruit|noyau|sucre|confiture|arbre/, 'peach']],
  glace: [[/creme|vanille|dessert|cornet|parfum|sorbet/, 'ice-cream'], [/miroir|reflet/, 'mirror'], [/banquise|(?<![a-z])eau|fond|froid|gel|pole|polaire|climat|glacier|antarcti|arcti|solide|neige|vapeur/, 'ice']],
  piece: [[/monnaie|euro|argent|centime|payer|billet/, 'coin'], [/theatre|acteur|scene/, 'performing-arts'], [/puzzle/, 'puzzle-piece'], [/moteur|machine|mecani|usine/, 'nut-and-bolt']],
  billet: [[/banque|euro|monnaie|argent|coupure|imprim/, 'euro-banknote'], [/train|avion|concert|spectacle|cinema|voyag|entree/, 'ticket']],
  feuille: [[/automne|morte|tomb/, 'fallen-leaf'], [/arbre|plante|photosynth|vegeta|chlorophylle|soleil|seve|racine|foret|lumiere|stomate/, 'herb'], [/papier|impri|ecri|cahier/, 'page-facing-up']],
  racine: [[/plante|arbre|terre|(?<![a-z])sol|seve|graine|feuille|tige|vegeta/, 'seedling']],
  tige: [[/plante|arbre|terre|(?<![a-z])sol|seve|graine|feuille|racine|fleur/, 'seedling']],
  terre: [[/plante|graine|racine|jardin|cultiv|labour|agricult|potager|semer|engrais|enterr|sous terre|par terre|tremblement/, null], [/soleil|lune|orbite|planete|espace|atmosphere|climat|univers|gravit|ocean|tourne|interieur de la|surface|noyau|manteau|satellite|temperature|serre|saison|rechauff|axe|magma|rayon|ozone|(?<![a-z])plate|ronde|boule|comete|asteroide|meteor/, 'globe-showing-europe-africa']],
  noyau: [[/atome|electron|proton|neutron|nucleaire|fission|fusion/, 'atome']],
  reseau: [[/electri/, 'electric-plug'], [/internet|ordinateur|informati|web|donnees|serveur|wifi/, 'globe-with-meridians']],
  memoire: [[/ordinateur|informati|disque|octet|donnees/, 'floppy-disk'], [/immuni|globule|vaccin|anticorps|microbe|virus|pathogene/, 'cellule-memoire'], [/cerveau|neurone|souvenir/, 'brain']],
  virus: [[/ordinateur|informati|logiciel|pirate|fichier|antivirus|programme/, 'bug']],
  ver: [[/informati|ordinateur|reseau/, 'bug'], [/terre|jardin|(?<![a-z])sol|compost/, 'worm']],
  interet: [[/banque|pret|credit|emprunt|taux|epargne|rembours|dette/, 'coin']],
  argent: [[/metal|minerai|(?<![a-z])or |bijou|medaille/, null], [/./, 'money-bag']],
  produit: [[/chimi|toxiqu/, 'test-tube'], [/prix|achet|vend|magasin|client|consommat|usine|commerc|marche|inflation|import|export|entrepris/, 'package']],
  parasite: [[/virus|maladi|corps|cellule|microb|paludisme|sang|moustique|bacteri/, 'microbe']],
  germe: [[/graine|plante|sol|terre/, 'seedling'], [/maladi|infect|corps|microb|bacteri|mains/, 'microbe']],
  traitement: [[/maladi|medecin|patient|malade|sante|virus|guer|medic/, 'pill']],
  charge: [[/electri|atome|electron|proton/, 'high-voltage']],
  champ: [[/magneti|aimant/, 'magnet'], [/ble|cultiv|agricult|recolte|mais|paysan|tracteur|ferm/, 'sheaf-of-rice']],
  marche: [[/fruit|legume|vend|achet|marchand|client/, 'convenience-store']],
  etat: [[/impot|gouvern|citoyen|budget|loi|taxe|dette|pays|public|vote/, 'classical-building']],
  moteur: [[/recherche/, 'magnifying-glass-tilted-left'], [/./, 'gear']],
  coeur: [[/etoile|supernova|galaxie|noyau|terre|reacteur|centrale|ville|probleme|(?<![a-z])(?:par|a) coeur/, null], [/sang|pomp|batt|(?<![a-z])bat(?![a-z])|muscle|organe|poumon|corps|arter|veine|cardia|oreillette|ventricule|circul|santé|sante/, 'coeur']],
  estomac: [[/./, 'estomac']],
  ballon: [[/foot|joueur|but|match|sport|equipe/, 'soccer-ball'], [/helium|gonfl|s'envole/, 'balloon']],
  joueur: [[/foot|ballon|match|equipe|sport|tennis|rugby|basket/, 'person-running']],
  son: [[/oreille|onde|vibr|entend|bruit|instrument|tympan|musique|vitesse du/, 'onde']],
  page: [[/web|internet|site|navigateur/, 'laptop'], [/livre|papier|imprim|ecri/, 'page-facing-up']],
  vague: [[/(?<![a-z])mer|ocean|eau|vent|surf|plage|littoral/, 'water-wave']],
  course: [[/magasin|achat|panier|supermarche/, 'panier'], [/athlet|coureur|sport|vitesse/, 'person-running']],
  maree: [[/noire|petrole/, 'oil-drum'], [/./, 'water-wave']],
  bois: [[/./, 'wood']],
  tableau: [[/peint|musee|artiste/, 'framed-picture']],
  information: [[/ordinateur|internet|donnee|reseau|informati|numerique|serveur|(?<![a-z])ia(?![a-z])/, 'card-file-box'], [/nerf|neurone|cerveau/, 'neurone'], [/journal|presse|media/, 'newspaper']],
  mot: [[/passe/, 'locked'], [/langage|phrase|texte|lire|ecri|(?<![a-z])ia(?![a-z])|langue/, 'speech-balloon']],
  temperature: [[/./, 'thermometer']],
  siege: [[/./, null]], chaine: [[/montagne/, 'mountain'], [/esclav|prison/, 'chains'], [/velo/, 'link']],
  bien: [[/achet|vend|prix|services|consommat/, 'package']], objet: [[/espace|celeste/, null], [/aimant|lourd|tombe|gravit|poids|lance|fabriqu/, 'package']],
  gel: [[/froid|hiver|glace|(?<![a-z])eau/, 'snowflake']], poele: [[/cui|huile|four/, 'cooking']], pousse: [[/plante|graine|arbre/, 'seedling']],
  lettre: [[/alphabet|mot/, null], [/courrier|post|envoy|facteur/, 'page-facing-up']], somme: [[/argent|banque|pret|emprunt|euro/, 'money-bag']],
  capital: [[/banque|pret|entrepris|investi|emprunt/, 'money-bag']], aile: [[/avion|vol/, 'airplane'], [/oiseau/, 'bird']], branche: [[/arbre/, 'wood']],
  depot: [[/banque|epargne|compte/, 'money-bag']], fond: [[/./, null]], page_web: [],
  accord: [[/pays|sign|trait|climat|gouvern|entrepris/, 'handshake']], signal: [[/nerf|neurone|cerveau/, 'neurone'], [/telephone|radio|antenne|onde|satellite|internet/, 'antenna-bars']],
  article: [[/(?<![a-z])loi|constitution|code/, 'scroll'], [/journal|presse/, 'newspaper'], [/magasin|prix|vend/, 'package']], etoile: [[/hotel|restaurant/, null], [/./, 'star']],
  assurance: [[/./, null]], consommation: [[/achat|prix|menage|produit/, 'shopping-cart']], lien: [[/web|internet|page|site|cliqu/, 'link']], liste: [[/electoral|candidat/, null], [/./, 'memo']],
  alveole: [[/poumon|respir|oxygene/, 'lungs'], [/cire|ruche|miel/, null]], fer: [[/aimant|rouille|metal|acier|fonte|minerai/, 'nut-and-bolt']], clou: [[/aimant|marteau|planche/, 'nut-and-bolt']], trombone: [[/aimant|papier/, 'linked-paperclips'], [/musi|orchestre/, null]], cage: [[/ballon|foot|gardien/, 'goal-net']],
  reine: [[/abeille|ruche|fourmi|pond/, 'honeybee'], [/(?<![a-z])rois?(?![a-z])|royaume|couronn|pays|palais|angleterre|trone|monarch/, 'crown']], casque: [[/musique|(?<![a-z])son(?![a-z])|ecout|audio|oreille/, 'headphone'], [/./, 'rescue-workers-helmet']], manteau: [[/froid|laine|habit|vetement|porter/, 'coat']], sommeil: [[/./, 'person-in-bed']], defense: [[/immuni|corps|organisme|microb|virus|vaccin/, 'globule-blanc'], [/elephant|ivoire/, 'elephant']],
};
const PIEGE = new Map(Object.entries(PIEGES).map(([m, l]) => [forme(m), l]));
// Des noms de dessins qui sont aussi un verbe, un autre mot courant ou une chose trop particulière : pas d'image par leur seul libellé.
const SANS_LIBELLE = new Set('montre page plus moins ok stop short adulte siege signets regle basket muet hotel chaine batterie volant bois ville garde tong cage voile sel nez cle lien pied main levee'.split(' ').concat('trinquer decamper etreinte croissant hockey ruban pion dessin travaux construction glace peche avocat souris pile cellule note course lime clap crosse trombones intercalaires pochette label danger jeu consigne eclat trou rose orange tour cadre toilettes wc lama taco mate ail explosion des lit elan echelle infini langue tente rosette partition paresseux reveil fil radioactif punaise epingle'.split(' ')));
for (const [d, fr] of Object.entries(LIBRES)) { const n = fr.split(' ').length; if (n <= 3 && !/[:(]/.test(fr) && !SANS_LIBELLE.has(lisse(fr)) && !PIEGE.has(forme(fr))) ajouter(fr, d); }
// « porte », « marche », « note », « pousse »… : un nom seulement après « la », « une », « des »…
const APRES_ARTICLE = new Set('ver porte montre couronne marche note garde juge tasse pousse peche scie brique roue livre place vague plante trompe lance voile carte germe forme ferme combat attaque trou visite marque course charge capture danse mousse branche bouche dent somme poele produit bien etat courant son but page or cultive sel mine bulle cadre pile taxe loge image signal boit pompe griffe vote souffle menace risque recolte moisson pluie fruit'.split(' ').map(forme1));
const ARTICLES = new Set('le la les l un une des du d de au aux ce cet cette ces son sa ses leur leurs mon ma mes ton ta tes notre nos votre vos chaque plusieurs quelques deux trois quatre cinq six sept huit neuf dix certains certaines nombreux nombreuses autre autres petit petite petits petites grand grande grands grandes gros grosse grosses vrai vraie jeune jeunes meme nouveau nouvelle nouveaux nouvelles toute toutes tout tous et ou en premier premiere bonne bon'.split(' '));

// « la version affaiblie ou inactive du pathogène », « le virus est affaibli » : dit en plusieurs morceaux.
const TOURNURES = [
  [/(?:version|forme|souche)s? (?:[a-z]+ (?:ou |et |, )?){0,2}?(?:affaiblie|attenuee|inactiv?e?e|inoffensive|inactivee|desactivee|morte)s?(?: (?:ou|et) (?:affaiblie|attenuee|inactivee?|inactive|desactivee|morte)s?)?(?: (?:du |de la |de l'|d'un |d'une |de |des )(?:agent |micro)?[a-z-]+(?: pathogene| infectieux)?)?/g, 'virus-affaibli'],
  [/(?:virus|microbe|bacterie|pathogene|germe)s? (?:ou bacteries? |ou virus )?(?:est |sont |a ete |ont ete )?(?:tres |deja |completement )?(?:affaiblie?|attenuee?|inactivee?|inactif|inactive|desactivee?|tuee?|morte?)s?(?: ou (?:affaiblie?|attenuee?|inactivee?|tuee?|morte?)s?)?(?![a-z])/g, 'virus-affaibli'],
  [/(?:petit )?(?:morceau|fragment|bout|partie|proteine)x?s? (?:du |de |d'un |des )(?:virus|microbe|pathogene|bacteries?)s?(?![a-z])/g, 'morceau-de-virus'],
  [/cellules? (?:[a-z]+ )?(?:infectee|malade|contaminee|cancereuse)s?(?![a-z])/g, 'cellule-malade'],
  [/(?<![a-z])la terre(?= (?:tourne|est une planete|se rechauffe|recoit|attire|renvoie|met |fait ))/g, 'globe-showing-europe-africa'],
];
const NOMBRES = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12 };
const BEAUCOUP = /(?:plusieurs|nombreux|nombreuses|beaucoup d(?:e|')|(?:de|d')?innombrables?|(?:des )?(?:milliers|millions|milliards|centaines|dizaines) d(?:e|')|plein d(?:e|')|(?:de )?tres nombreux|tous les|toutes les)\s*(?:[a-z]+ )?$/;
const UN_SEUL = new Set('foule corps globe-showing-europe-africa sun full-moon bank classical-building thermometer chaleur water-wave etiquette-prix level-slider fire bulles vapeur magma globe-with-meridians cloud-with-rain coin money-bag volcano rayon'.split(' '));

// Le texte sans accent, lettre pour lettre (une place dans l'un = la même place dans l'autre). « œ » compte pour une lettre : « o ».
const calque = t => [...String(t)].map(c => (c.length > 1 ? '  ' : c === 'œ' || c === 'Œ' ? 'o' : c === 'æ' || c === 'Æ' ? 'a' : c === '₂' ? '2' : /[’`´]/.test(c) ? "'" : (plat(c)[0] ?? ' '))).join('');
const oe = m => m.replace(/^oil$/, 'oeil').replace(/^ouf(s?)$/, 'oeuf$1').replace(/^cour(s?)$/, 'cour$1').replace(/^nouds?$/, 'noeud').replace(/^fotus$/, 'foetus').replace(/^souds?$/, 'soeur');
// Sans accent, ces deux-là se confondent : « mais » (le mot de liaison) et « maïs », « mûr » et « mur ».
const HOMONYMES = { mai: /^mais$/i, mur: /û/i };
export function trouver(texte, { contexte = '' } = {}) {
  const brut = String(texte ?? '').normalize('NFC'), t = calque(brut), autour = `${lisse(brut)} ${lisse(contexte)} `, mots = [...t.matchAll(/[a-z0-9]+/g)].map(m => { const vrai = brut.slice(m.index, m.index + m[0].length); return { m: /œ/i.test(vrai) ? lisse(vrai) : m[0], d: m.index, f: m.index + m[0].length }; });
  const out = [], pris = (d, f) => out.some(x => d < x.f && f > x.d);
  const noter = (d, f, dessin) => {
    if (!dessin || !connu(dessin) || pris(d, f)) return; const mot = brut.slice(d, f).replace(/ (?:est|sont|a été|ont été) /, ' '), avant = t.slice(Math.max(0, d - 60), d), der = (avant.match(/([a-z0-9]+)'?\s*(?:(?:petit|grand|gros|nouve|autre|different|vrai|veritable|jeune)[a-z]*\s*)?$/) || [])[1] || '', pluriel = /[sx]$/.test(mot.split(/[\s'’-]/)[0]) && !/^(?:virus|corps|anticorps|gaz|prix|os|souris|bois|taux|bras|temps|pays|poids|repas|univers|maïs|riz|voix|louis|jus|fois|noix)$/i.test(mot.split(/[\s'’-]/)[0]) || /^(?:les|des|ces|ses|leurs|plusieurs|nombreux|quelques|certains)$/.test(der);
    let n = 1; if (!UN_SEUL.has(dessin)) { if (NOMBRES[der]) n = NOMBRES[der]; else if (BEAUCOUP.test(avant)) n = 5; else if (/^\d+$/.test(der) && +der >= 1 && +der <= 12) n = +der; else if (pluriel) n = 3; }
    out.push({ d, f, mot, dessin, n, pluriel });
  };
  for (const [re, dessin] of TOURNURES) for (const m of t.matchAll(re)) noter(m.index, m.index + m[0].trimEnd().length, dessin);
  for (let i = 0; i < mots.length; i++) {
    if (pris(mots[i].d, mots[i].f)) continue;
    for (let k = Math.min(LONG.max, mots.length - i); k >= 1; k--) {
      const l = mots.slice(i, i + k), fin = l.at(-1).f; if (/[,;:.!?()«»]/.test(t.slice(l[0].d, fin)) || pris(l[0].d, fin)) continue;
      const cle = l.map(x => forme1(x.m)).join(' '), seul = k === 1, avant = mots[i - 1]?.m || '';
      if (seul && APRES_ARTICLE.has(cle) && !ARTICLES.has(avant) && i > 0) continue;
      if (/^(?:s|se|ne|n|il|elle|ils|elles|on|qui|j|je)$/.test(avant) && !(seul && cle === 'eau')) continue; // « l'air s'élève », « elle porte » : un verbe
      if (seul && HOMONYMES[cle]?.test(brut.slice(l[0].d, fin))) continue;
      if (seul && FINIT_EN_E.test(brut.slice(l[0].d, fin)) && !ACCENT.has(cle) && !PIEGE.has(cle)) continue;
      const piege = seul && PIEGE.get(cle); let dessin;
      if (piege) { const choix = piege.find(([re]) => re.test(cle === 'souri' ? autour.replace(/(?<![a-z])souris?(?![a-z])/g, ' ') + (contexte && forme(contexte) !== cle ? '' : ' souris') : autour.replace(new RegExp(`(?<![a-z])${l[0].m}(?![a-z])`, 'g'), ' '))); dessin = choix ? choix[1] : DICO.get(cle) && !SANS_DEFAUT.has(cle) ? DICO.get(cle) : null; } else dessin = DICO.get(cle);
      if (dessin === undefined) continue; if (dessin) noter(l[0].d, fin, dessin); if (dessin || piege) { if (dessin) i += k - 1; break; }
    }
  }
  return out.sort((a, b) => a.d - b.d);
}
// Ces pièges-là n'ont pas de sens par défaut, même si le dictionnaire connaît le mot.
const SANS_DEFAUT = new Set('comprime bourse cellule courant pile note avocat peche glace piece billet feuille racine tige terre noyau reseau memoire ver interet germe traitement charge champ marche etat son page course information objet bien siege estomac fond lettre assurance produit accord manteau alveole fer clou trombone cage'.split(' ').map(forme1));
export function dessinDe(mot, contexte = '') { const l = trouver(`${/^\p{Ll}/u.test(mot) ? 'le ' : ''}${mot}`, { contexte }); return l[0]?.dessin || null; }

// ---------- Le lieu d'une phrase ----------
// [mots (sans accent), monde] : le premier qui convient. Le sujet du dessin animé départage.
const LIEUX = [
  [/(?<![a-z])(?:dans|circul\w*|transport\w*|par|voie)(?: \w+)? sang(?![a-z])|vaisseaux? sanguins?|arteres?|veines?|globules? rouges?/, 'sang'],
  [/anticorps|globules?|virus(?! informati\w*)|vaccin\w*|immunitaire|microbes?|pathogenes?|bacteries?|organisme|estomac|intestin\w*|oesophage|digest\w*|poumons?|neurones?|cellules?(?! (?:de crise|photovolt\w*|solaires?))|muscles?|cerveau|corps humain|antigenes?|infect\w*|insuline|foie|coeur/, 'corps'],
  [/magma|croute terrestre|plaques? (?:tectoniques?|oceaniques?|continentales?|lithosph\w*)|manteau|seismes?|tremblements? de terre|nappes? phreatiques?|souterrain\w*|sous (?:la |le )?(?:terre|sol)|volcan\w*|subduction|fossiles?|infiltr\w*|racines?|foyer du seisme|failles?/, 'sousterre'],
  [/trous? noirs?|galaxies?|orbites?|etoiles?|planetes?|astronaut\w*|univers|eclipses?|fusees?|autour du soleil|autour de la terre|la lune|satellites?|gravit\w*|espace-temps|big bang|astres?/, 'espace'],
  [/oceans?|(?<![a-z])mers?(?![a-z])|marees?|vagues?|sous-marin\w*|poissons?|baleines?|navires?|bateaux?/, 'mer'],
  [/nuages?|atmosphere|pluies?|meteo|vents?|orages?|ouragans?|cyclones?|effet de serre|dans l'air|dans le ciel|avions?|arcs?-en-ciel|foudre|eclairs?|oiseaux?/, 'ciel'],
  [/plantes?|arbres?|feuilles?|forets?|graines?|champs?|agricult\w*|recoltes?|fleurs?|abeilles?|animaux|photosynth\w*|chlorophylle|engrais|sol|rivieres?|climat\w*|paysans?|desert\w*|soleil/, 'nature'],
  [/prix|inflation|marches?|magasins?|achet\w*|vend\w*|clients?|consommat\w*|marchand\w*|offre et (?:la )?demande/, 'marche'],
  [/usines?|(?<!banques? )centrales?|turbines?|alternateurs?|machines?|moteurs?|pistons?|industri\w*|ouvriers?|electricite|fabrication/, 'usine'],
  [/ecoles?|eleves?|professeurs?|classes?|etudiants?|universit\w*|examens?|enseign\w*/, 'ecole'],
  [/laboratoires?|chercheurs?|scientifiques?|experiences?|atomes?|molecules?|reactions? chimiques?|electrons?|microscopes?/, 'labo'],
  [/maisons?|familles?|cuisines?|(?<![a-z])four(?![a-z])|logements?|pain|recettes?|domestiques?/, 'maison'],
  [/villes?|gouvernement\w*|parlement\w*|citoyens?|(?<![a-z])lois?(?![a-z])|elections?|vot\w+|banques?|impots?|tribuna\w*|entreprises?|routes?|police|rues?|population|rois?|revolution/, 'ville'],
].map(([re, m]) => [new RegExp(`(?<![a-z])(?:${re.source})(?![a-z])`), m]);
export function mondeDe(texte, sujet = '') {
  const t = lisse(texte), s = lisse(sujet), k = LIEUX.map(([re, m], i) => ({ m, i, p: (t.match(new RegExp(re.source, 'g')) || []).length * 2 + (re.test(s) ? 1.5 : 0) })).filter(x => x.p).sort((a, b) => b.p - a.p || a.i - b.i);
  return k[0]?.m || 'neutre';
}

// ---------- Facile à écouter ? ----------
// Les mots qu'on n'entend pas tous les jours. rares : ni courants, ni dessinables (« lithosphère », « tuf ») : aucune image ne les explique.
const PEU_COURANTS = t => (String(t).match(/(?<![\p{L}’'-])\p{Ll}{4,}(?!\p{L})/gu) || []).filter(m => rangDuMot(m) > 12_000);
export const rares = t => PEU_COURANTS(t).filter(m => !trouver(m).length);
// Une phrase dure à suivre à l'oreille : un mot savant, trop longue, ou qui renvoie à une phrase qu'on n'a pas entendue (« ce magma… »).
// Les mots que l'animation montre et nomme (« anticorps », « globules », « magma »…) ne comptent pas.
const APPRIS = /^(?:anticorps|globules?|magma|volcans?|vaccins?|microbes?|electrons?|planetes?|graines?|racines?|pollen|germes?|vapeurs?|nuages?|gouttes?|poumons?|estomac|intestins?|respirons?|respirer?|oxygene|carbone|carbonique|galaxies?|gravite|marees?|piston|bulletins?|urne|serveurs?|cables?|inflation|glaciers?|feuilles?|fleurs?|fond(?:ent|ue?s?)|refroidit?)$/;
export function dure(t) {
  const x = String(t), savants = PEU_COURANTS(x).filter(m => !APPRIS.test(lisse(m))).length; if (/\d/.test(x)) return savants > 1 || x.length > 150; // un nombre se perdrait : on y touche moins
  return savants > 0 || x.length > 100 || /^(?:ce|cet|cette|ces)\s(?!qui|que|sont)/iu.test(x);
}
