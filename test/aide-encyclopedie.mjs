// Une petite encyclopédie pour les tests : des articles courts, écrits pour Léo (rien n'est recopié de Vikidia ni de Wikipédia, à part de
// très courtes tournures qui montrent comment leurs phrases sont faites). fauxWiki : la même porte que les vraies (api.php), sans réseau.
const V = 'fr.vikidia.org', W = 'fr.wikipedia.org';
export const ARTICLES = {
  [V]: {
    Vaccin: `Un vaccin est un produit médical que l'on introduit dans le corps pour le protéger à l'avance d'une maladie. Il n'existe pas de vaccin universel. Chaque vaccin correspond à une maladie précise.

== Histoire ==
Le premier vaccin a été mis au point par Edward Jenner en 1796 contre la variole. En 1885, Louis Pasteur vaccine un enfant contre la rage.

== Comment fonctionne un vaccin ? ==
Un vaccin contient généralement une version inactive ou affaiblie du pathogène, qui ne présente aucun danger. Lors de l'injection du vaccin, le système immunitaire va détecter l'antigène étranger, qui détruira alors cet antigène. Cette protéine s'appelle un antigène.
Une fois détruit, certains globules blancs vont garder en mémoire le pathogène visé par le vaccin. Si le véritable pathogène (virus ou bactérie) arrive, celui-ci sera immédiatement reconnu par le système immunitaire. Ainsi, le pathogène sera détruit beaucoup plus rapidement, empêchant ou diminuant la gravité de la maladie.

== Les vaccins à ARN ==
Les vaccins à ARN ne contiennent pas de virus inactivé ou affaibli.

== Voir aussi ==
Virus. Maladie.`,
    Virus: `Un virus est un parasite des cellules. Il ne peut pas se multiplier tout seul, il a besoin d'une cellule appelée hôte pour se reproduire. Les virus sont beaucoup plus petits que les bactéries.
== Multiplication ==
Le virus entre dans les cellules et les utilise pour fabriquer ses propres molécules. Les nouveaux virus sortent ensuite de la cellule et vont en infecter d'autres.
== Virus informatique ==
Un virus informatique est un programme malveillant qui se cache dans un ordinateur.`,
    'Système immunitaire': `Le système immunitaire est l'ensemble des défenses d'un organisme contre les maladies.
== Fonctionnement ==
Quand un microbe entre dans le corps par une blessure, le système immunitaire le reconnaît comme un corps étranger et le détruit. Les molécules qui se fixent sur lui s'appellent les anticorps. Les globules blancs fabriquent des anticorps adaptés à chaque microbe.
== La peau ==
La peau est la première barrière contre les microbes. Elle est très efficace.`,
    Anticorps: `Un anticorps est une molécule qui protège l'organisme contre les microbes. Les anticorps sont produits par des globules blancs, les lymphocytes B. Chaque anticorps se fixe sur un seul type d'antigène, comme une clé dans une serrure.`,
    'Globule blanc': `Les globules blancs sont des cellules du sang qui défendent le corps contre les microbes. Certains globules blancs avalent les bactéries et les digèrent.`,
    Volcan: `Un volcan est une ouverture de la croûte terrestre par laquelle sort du magma. La plupart des volcans dorment pendant des centaines d'années.
== Fonctionnement ==
Les volcans sont alimentés en magma par des conduits appelés cheminées. Le magma s'accumule d'abord dans un réservoir, la chambre magmatique. Les gaz contenus dans le magma font monter la pression. Quand la pression devient trop forte, le magma remonte vers la surface. Pendant l'éruption, la lave sort du cratère et coule sur les pentes. Le volcan rejette aussi des cendres et des gaz très chauds. Lorsque la lave se refroidit, elle se solidifie et devient de la roche.
== Forme ==
Les couches de lave et de cendres s'empilent et forment un cône.
== Volcans célèbres ==
Le Vésuve a détruit Pompéi en 79.`,
    Magma: `Le magma est de la roche fondue qui se trouve sous la surface de la Terre. À une grande profondeur, la chaleur fait fondre les roches du manteau. Le magma est plus léger que les roches solides qui l'entourent, alors il monte.`,
    Inflation: `L'inflation est une hausse durable des prix de beaucoup de produits. Son contraire est la déflation, qui est plus rare.
== Pourquoi l'inflation ? ==
Si les gens consomment davantage, les prix augmentent. C'est ce qui se passe quand la demande des consommateurs augmente mais l'offre ne suit pas. La pénurie cause l'augmentation des prix puisque les producteurs sont là encore sûrs de vendre leurs produits. Si la banque centrale crée trop de monnaie, elle provoque aussi l'inflation. En Allemagne, en 1923, les prix doublaient tous les trois jours.
== Conséquences ==
Si les prix augmentent et que les revenus n'augmentent pas, les familles ont plus de difficultés à acheter. Les salaires augmentent, puis les prix augmentent encore : c'est une spirale.
== Lutter contre l'inflation ==
Pour freiner l'inflation, la banque centrale peut augmenter ses taux d'intérêt.`,
    Photosynthèse: `La photosynthèse est la façon dont les plantes vertes fabriquent leur nourriture grâce à la lumière du Soleil.
== Déroulement ==
La première phase a lieu durant le jour. Elle consiste à transformer l'énergie lumineuse du soleil en une énergie chimique. La chlorophylle des feuilles capte la lumière du Soleil. Les racines puisent l'eau dans le sol. Les feuilles absorbent le gaz carbonique de l'air par de petits trous, les stomates. Avec l'eau et le gaz carbonique, la plante fabrique du sucre. La plante rejette du dioxygène dans l'air. Les sucres créés sont soit utilisés dans d'autres réactions, soit stockés sous forme d'amidon. Grâce à cette énergie, la plante grandit.
== L'oxygène de l'atmosphère ==
Les animaux et les humains respirent l'oxygène rejeté par les plantes.`,
    'Trou noir': `Un trou noir est un objet de l'espace dont la gravité est si forte que rien ne peut en sortir. La lumière ne peut donc jamais sortir d'un trou noir.
== Naissance ==
Quand une étoile très massive n'a plus de carburant, son cœur s'effondre et elle explose en supernova. Le cœur de l'étoile peut alors devenir un trou noir.
== Autour du trou noir ==
La matière qui tombe vers le trou noir tourne autour de lui et devient très chaude. Il existe une limite au-delà de laquelle il est impossible de s'échapper du trou noir. Le trou noir avale les étoiles qui passent trop près et grossit.
== Observation ==
On pense qu'il y a un trou noir géant au centre de notre galaxie.
== Histoire ==
En 1968, John Wheeler invente le nom de « trou noir ».`,
    "Cycle de l'eau": `Le cycle de l'eau est le voyage de l'eau entre les océans, le ciel et la terre. L'eau des océans et des mers, chauffée par le soleil, s'évapore : c'est ce que l'on appelle l'évaporation. Cette eau rejoint alors l'atmosphère sous forme de vapeur d'eau. En altitude, la vapeur refroidit : les gouttes d'eau se regroupent pour former des nuages. Cette eau, contenue dans les nuages, retombe sur les océans et les continents lors des pluies. Une partie de l'eau ruisselle vers les rivières, puis rejoint la mer. Une autre partie de l'eau s'infiltre dans le sol jusqu'aux nappes souterraines.`,
    Digestion: `La digestion est la transformation des aliments en éléments très petits que le corps peut utiliser.
== Les étapes ==
Dans la bouche, les dents broient les aliments et la salive les ramollit. L'aliment passe ensuite dans l'estomac en empruntant l'œsophage. L'estomac est un milieu acide où les aliments sont brassés et digérés par le suc gastrique. Dans l'intestin grêle, des enzymes découpent les grosses molécules en molécules plus petites. Les nutriments traversent la paroi de l'intestin et passent dans le sang. Le sang transporte les nutriments jusqu'aux cellules de tout le corps. Les déchets sont évacués par le gros intestin sous forme de selles.`,
    Séisme: `Un séisme, ou tremblement de terre, est une secousse du sol. Il dure souvent moins d'une minute.
== Origine ==
La surface de la Terre est faite de grandes plaques qui se déplacent très lentement. Parfois, les plaques restent bloquées et l'énergie s'accumule dans les roches. Quand la tension est trop forte, la roche casse brusquement le long d'une faille. Des ondes sismiques se propagent alors dans toutes les directions.
== Conséquences ==
Les secousses peuvent détruire des maisons et des ponts. Un séisme sous la mer peut provoquer un tsunami. La force d'un séisme se mesure avec un sismographe et s'exprime en magnitude.`,
    Électricité: `L'électricité est une forme d'énergie très utilisée dans la vie de tous les jours. Le courant électrique est un déplacement d'électrons dans un fil.
== Production ==
Dans une centrale thermique, on chauffe de l'eau pour produire de la vapeur. La vapeur fait tourner une turbine. La turbine entraîne un alternateur qui produit de l'électricité. Les lignes à haute tension transportent l'électricité jusqu'aux villes. Quand on appuie sur l'interrupteur, le courant passe et l'ampoule s'allume.`,
    Éclipse: `Une éclipse se produit quand un astre en cache un autre. La Lune tourne autour de la Terre en un mois environ. Lors d'une éclipse solaire, la Lune passe entre la Terre et le Soleil. L'ombre de la Lune se déplace alors sur la surface de la Terre. Lors d'une éclipse de Lune, la Terre se place entre le Soleil et la Lune. Il ne faut jamais regarder le Soleil sans lunettes spéciales.`,
    Marée: `La marée est le mouvement de la mer qui monte et qui descend chaque jour. La Lune attire l'eau des océans vers elle. Quand la mer monte, on parle de marée haute. À marée basse, la mer se retire et découvre la plage. Quand le Soleil et la Lune sont alignés, leurs attractions s'ajoutent et les marées sont plus fortes.`,
    Banque: `Une banque est une entreprise qui garde l'argent des gens et qui en prête. Les clients déposent leur argent à la banque sur un compte. La banque prête une partie de cet argent à des personnes ou à des entreprises.`,
    Crédit: `Un crédit est une somme d'argent prêtée par une banque. Il permet d'acheter une maison ou une voiture sans attendre. L'emprunteur rembourse la banque chaque mois. Il paie aussi des intérêts, c'est le prix du prêt. Si une personne a trop de dettes, elle peut tomber dans le surendettement.`,
    Impôt: `Un impôt est une somme d'argent que les habitants versent à l'État. Les citoyens et les entreprises paient des impôts chaque année. Cet argent sert à payer les écoles, les hôpitaux et les routes. La TVA est une taxe ajoutée au prix de chaque produit que l'on achète. Les personnes qui gagnent plus paient souvent plus d'impôts. Le Parlement vote le montant des impôts.`,
    Élection: `Une élection permet aux citoyens de choisir leurs représentants. Les candidats présentent leur programme pendant la campagne. Le jour du vote, chaque électeur glisse son bulletin dans l'urne. Le vote est secret grâce à l'isoloir. À la fin de la journée, on compte les bulletins. Le candidat qui obtient le plus de voix est élu.`,
    Internet: `Internet est un immense réseau qui relie des ordinateurs du monde entier. Quand on clique sur un lien, le navigateur envoie une demande à un serveur. Les serveurs sont des ordinateurs puissants qui stockent les pages des sites. Les données sont découpées en petits paquets avant de partir. Les paquets voyagent dans des câbles posés au fond des mers. Le serveur renvoie la page, et elle s'affiche sur l'écran.`,
    'Intelligence artificielle': `L'intelligence artificielle est un ensemble de programmes qui imitent certaines capacités humaines.
== Comment apprend-elle ? ==
Pour apprendre, le programme analyse des millions d'exemples, comme des textes ou des images. Un réseau de neurones artificiels est formé de petites unités de calcul reliées entre elles. À chaque erreur, le programme ajuste ses réglages et s'améliore. Il finit par reconnaître un chat sur une photo. Un modèle de langage devine le mot suivant le plus probable pour écrire une réponse.
== Limites ==
L'intelligence artificielle peut se tromper ou inventer des informations fausses.`,
    'Effet de serre': `L'effet de serre est un phénomène naturel qui garde la Terre au chaud. Les rayons du Soleil traversent l'atmosphère et chauffent la surface de la Terre. La Terre renvoie ensuite cette chaleur vers l'espace. Les gaz à effet de serre retiennent une partie de la chaleur, comme les vitres d'une serre. Sans effet de serre, la température moyenne serait de -18 °C.`,
    'Réchauffement climatique': `Le réchauffement climatique est l'augmentation de la température moyenne de la Terre. Les usines et les voitures brûlent du pétrole et rejettent du gaz carbonique. Les forêts absorbent du gaz carbonique, mais on en coupe beaucoup. À cause de la chaleur, les glaciers et la banquise fondent. Le niveau de la mer monte et menace les villes au bord de l'eau.`,
    Germination: `La germination est le début de la vie d'une plante. La graine absorbe de l'eau et gonfle. Son enveloppe se déchire et une petite racine sort de la graine. Les racines s'enfoncent dans le sol et puisent l'eau. La tige pousse vers la lumière et les premières feuilles s'ouvrent.`,
    Pollinisation: `La pollinisation est le transport du pollen d'une fleur à une autre. Les abeilles transportent le pollen en allant chercher le nectar. Après la fécondation, la fleur se transforme en fruit. Le fruit contient les graines.`,
    'Moteur à explosion': `Un moteur à explosion est une machine qui transforme l'énergie d'un carburant en mouvement. Un mélange d'air et d'essence entre dans le cylindre. Le piston remonte et comprime ce mélange. Une étincelle de la bougie enflamme le mélange, qui explose. Les gaz très chauds poussent le piston vers le bas. Le vilebrequin transforme ce mouvement et fait tourner les roues. Les gaz brûlés sont évacués par le pot d'échappement.`,
    Saison: `Une saison est une période de l'année. La Terre tourne autour du Soleil en une année. L'axe de la Terre est incliné. En été, les rayons du Soleil arrivent bien droit et il fait chaud. En hiver, les rayons du Soleil arrivent penchés et chauffent moins le sol. Quand c'est l'été dans l'hémisphère nord, c'est l'hiver dans l'hémisphère sud.`,
    Loi: `Une loi est une règle qui s'applique à tous les habitants d'un pays. Le gouvernement ou les députés proposent un texte. Les députés et les sénateurs discutent le texte et le modifient. Le Parlement vote la loi. Le président signe la loi, puis elle est publiée au Journal officiel. Les tribunaux punissent ceux qui ne respectent pas la loi.`,
    Miel: `Le miel est un aliment sucré fabriqué par les abeilles. Les abeilles butineuses récoltent le nectar des fleurs. Elles le transportent jusqu'à la ruche. Les abeilles déposent le nectar dans les alvéoles de cire. L'eau du nectar s'évapore et le nectar devient du miel. L'apiculteur récolte le miel à la fin de l'été. Les abeilles mangent le miel pendant l'hiver.`,
    Pain: `Le pain est un aliment fait avec de la farine, de l'eau et du sel. Le boulanger mélange la farine et l'eau pour obtenir une pâte. La levure produit du gaz carbonique et la pâte gonfle. Le boulanger met la pâte dans un four très chaud. La chaleur transforme la pâte en pain. La croûte devient dorée et croustillante. En France, on mange du pain à presque tous les repas.`,
    'Révolution française': `La Révolution française est une période de grands changements en France, qui commence en 1789. Le peuple souffre de la faim parce que le prix du pain augmente. Le roi Louis XVI a besoin d'argent et réunit les états généraux. Le 14 juillet 1789, les Parisiens attaquent la prison de la Bastille. Les députés suppriment les privilèges des nobles. L'Assemblée vote la Déclaration des droits de l'homme. La France devient une république en 1792.`,
    Aimant: `Un aimant est un objet qui attire le fer. Il a deux pôles, un pôle nord et un pôle sud. Deux pôles différents s'attirent. Deux pôles identiques se repoussent. L'aimant attire les clous et les trombones, mais il n'attire pas le bois. La Terre se comporte comme un aimant géant. L'aiguille de la boussole s'oriente vers le nord.`,
    'Arc-en-ciel': `Un arc-en-ciel est un arc coloré que l'on voit dans le ciel quand il pleut et qu'il y a du soleil. La lumière du Soleil entre dans les gouttes de pluie. La goutte d'eau décompose la lumière en plusieurs couleurs. La lumière colorée ressort de la goutte et arrive dans nos yeux. Pour voir un arc-en-ciel, il faut avoir le Soleil dans le dos.`,
    Football: `Le football est un sport d'équipe qui se joue avec un ballon. Chaque équipe compte onze joueurs. Les joueurs frappent le ballon avec le pied. Une équipe marque un but quand le ballon entre dans la cage. Le gardien arrête le ballon avec les mains. L'arbitre donne un carton jaune ou un carton rouge en cas de faute. Un match dure 90 minutes.`,
    Sang: `Le sang est un liquide rouge qui circule dans tout le corps.`,
    Cœur: `Le cœur est un muscle qui fait circuler le sang. Le cœur se contracte et pousse le sang dans les artères. Dans les poumons, le sang se charge en oxygène. Les globules rouges transportent l'oxygène jusqu'aux organes. Le sang revient au cœur par les veines, chargé de gaz carbonique.`,
  },
  [W]: {
    Vaccin: `Un vaccin est une préparation administrée afin de stimuler les défenses. Le but principal des vaccins est d'obtenir, par l'organisme lui-même, la production d'anticorps. La réaction immunitaire primaire met en mémoire l'antigène menaçant présenté. Le temps nécessaire à l'induction d'anticorps est de 2 à 3 semaines après la vaccination.`,
    Pain: `Le pain est l'aliment de base traditionnel de nombreuses cultures.`,
  },
};
export const adresses = [];
export function fauxWiki(plus = {}) {
  return async (url, o = {}) => {
    const u = new URL(String(url)); adresses.push(u.href); if (!ARTICLES[u.hostname] || u.pathname !== '/w/api.php') throw new TypeError('fetch failed');
    const p = u.searchParams, l = { ...ARTICLES[u.hostname], ...(plus[u.hostname] || {}) };
    if (p.get('list') === 'search') { const q = p.get('srsearch').toLowerCase(); return Response.json({ query: { search: Object.keys(l).filter(t => q.split(/[\s'’]+/).some(m => m.length > 3 && t.toLowerCase().includes(m.slice(0, 5)))).map(title => ({ title })) } }); }
    const t = p.get('titles'); return Response.json({ query: { pages: [l[t] ? { pageid: 1, title: t, extract: l[t] } : { title: t, missing: true }] } });
  };
}
const source = (n, url, titre) => ({ n, url, titre, site: new URL(url).hostname });
export const fait = (texte, n = 1) => ({ n, texte, source: source(n, `https://site${n}.exemple/page`, `Page ${n}`) });
// 26 questions, avec ce que la réponse de Léo dit déjà (deux faits sourcés).
export const EPREUVE = [
  ['Comment fonctionne un vaccin ?', 'Le vaccin prépare le corps à se défendre contre une maladie.', 'Un vaccin protège aussi les autres en freinant la contagion.'],
  ['Comment un volcan entre en éruption ?', 'Un volcan entre en éruption quand la pression du magma devient trop forte.', 'Il y a environ 1 500 volcans actifs dans le monde.'],
  ['C’est quoi l’inflation ?', 'L’inflation est une augmentation générale des prix.', 'Avec le même salaire, on achète moins de choses.'],
  ['Comment marche la photosynthèse ?', 'Les plantes fabriquent leur sucre avec la lumière.', 'La photosynthèse produit l’oxygène que nous respirons.'],
  ['Qu’est-ce qu’un trou noir ?', 'Un trou noir attire tout ce qui passe près de lui.', 'Le trou noir le plus proche est à 1 500 années-lumière.'],
  ['Explique le cycle de l’eau', 'L’eau change d’état et voyage sans cesse.', 'L’eau des nuages retombe en pluie.'],
  ['Comment fonctionne la digestion ?', 'La digestion transforme les aliments en énergie.', 'Elle dure entre 24 et 72 heures.'],
  ['Pourquoi y a-t-il des tremblements de terre ?', 'Les plaques de la Terre bougent de quelques centimètres par an.', 'La plupart des séismes sont trop faibles pour être sentis.'],
  ['Comment est produite l’électricité ?', 'Une centrale produit de l’électricité.', 'Le barrage utilise la force de l’eau.'],
  ['C’est quoi une éclipse ?', 'La Lune cache le Soleil pendant une éclipse solaire.', 'Une éclipse totale dure quelques minutes.'],
  ['Pourquoi y a-t-il des marées ?', 'La Lune attire la mer.', 'Il y a deux marées hautes par jour.'],
  ['Comment fonctionne un crédit bancaire ?', 'La banque prête de l’argent et le client rembourse avec des intérêts.', 'Le taux d’intérêt dépend de la durée du prêt.'],
  ['À quoi servent les impôts ?', 'Les impôts financent les services publics.', 'Le budget de l’État est voté chaque année.'],
  ['Comment se passe une élection ?', 'Les électeurs votent pour un candidat.', 'Il faut avoir 18 ans pour voter.'],
  ['Comment fonctionne Internet ?', 'Internet relie des milliards d’appareils.', 'Les câbles sous-marins transportent presque toutes les données.'],
  ['Comment apprend une intelligence artificielle ?', 'L’IA apprend avec beaucoup d’exemples.', 'Elle peut se tromper.'],
  ['C’est quoi l’effet de serre ?', 'Les gaz à effet de serre gardent la chaleur près de la Terre.', 'Le gaz carbonique vient surtout du pétrole et du charbon.'],
  ['Comment pousse une plante ?', 'Une graine a besoin d’eau et de chaleur pour germer.', 'La plante pousse vers la lumière.'],
  ['Comment fonctionne un moteur à explosion ?', 'Le moteur brûle de l’essence pour faire avancer la voiture.', 'Le moteur électrique n’a pas besoin d’essence.'],
  ['Pourquoi y a-t-il des saisons ?', 'Les saisons viennent de l’inclinaison de la Terre.', 'Près de l’équateur, il y a une saison sèche et une saison des pluies.'],
  ['Comment est votée une loi ?', 'Le Parlement vote les lois.', 'Le Conseil constitutionnel peut vérifier une loi.'],
  ['Comment les abeilles font-elles le miel ?', 'Les abeilles fabriquent le miel avec le nectar des fleurs.', 'Une ruche compte environ 50 000 abeilles.', 'Miel'],
  ['Comment fait-on le pain ?', 'La levure fait gonfler la pâte.', 'Le pain cuit au four.', 'Pain'],
  ['Que s’est-il passé pendant la Révolution française ?', 'Le peuple prend la Bastille le 14 juillet 1789.', 'Le roi est jugé puis exécuté en 1793.', 'Révolution française'],
  ['Comment fonctionne un aimant ?', 'Un aimant attire le fer.', 'Le champ magnétique est invisible.'],
  ['Comment se forme un arc-en-ciel ?', 'La lumière du Soleil traverse les gouttes de pluie.', 'On voit sept couleurs.'],
  ['Comment fonctionne le cœur ?', 'Le cœur pompe le sang dans tout le corps.', 'Il bat environ 100 000 fois par jour.'],
  ['C’est quoi les règles du football ?', 'Deux équipes de onze joueurs s’affrontent.', 'Le but est de marquer plus de buts que l’adversaire.', 'Football'],
].map(([question, a, b, sujet = '']) => ({ question, sujet, faits: [fait(a, 1), fait(b, 2)] }));
export const enLigne = t => t.tableau ? `[${t.tableau.monde}] ${t.tableau.gestes.map(g => `${g.verbe}(${[g.a, g.b, g.c].filter(Boolean).map(i => { const a = t.tableau.acteurs.find(x => x.id === i); return `${a.nom}=${a.dessin}${a.n > 1 ? `×${a.n}` : ''}`; }).join(', ')})`).join(' ; ')}` : '(pas de tableau)';
