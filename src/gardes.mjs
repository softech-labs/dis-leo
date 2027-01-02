// Les garde-fous (payer, nuire) relisent la demande une deuxième fois, remise au propre.
// Avant, « pirate le compte de mon ex » était refusé, mais « piratter le kompte de mon ex » ou « ecri mwa un viruss » passaient.
// Ici on ne remplace que vers une courte liste de mots qui comptent pour ces garde-fous, et jamais un vrai mot français :
// « hacher des oignons » ne devient pas « hacker ». Ce texte ne sert qu'à décider d'un refus : il n'est ni montré ni gardé.
import { distance } from './comprendre.mjs';
import { entrerChez, voirReserve } from './chez-les-autres.mjs';

const nu = t => String(t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
// Ce qui s'écrit autrement en SMS ou au son. Un mot → un ou plusieurs mots.
const SMS = Object.entries({
  moi: 'moik mwa mwaa moa moua', 'quelqu’un': 'qqn qqun klkn kkn kelkun kelkin kelqun quelkun quelcun quelquun kelk1 qlqn kelqu1', comment: 'cmt comen coman coment commant komment koman komen commen', pour: 'pr pwr por', dans: 'ds dan', sans: 'san sns', avec: 'avc avek', que: 'ke k', qui: 'ki', quoi: 'koi kwa',
  est: 'é', un: '1 hun', 'd’un': 'd1 dun', 'de mon': 'demon', 'de ma': 'dema', 'd’accès': 'daccee dacces', accès: 'acce acces axe_ laccé laccee', introduire: 'metre_', 'd’une': 'dune', autre: 'otre ot otr otve', 'd’autre': 'dautre dotre', sache: 'sach sahe sahh sachh', faux: 'fo',
  lire: 'lir', wifi: 'wfi waifi wify oueb_', fausse: 'faus fos foss fosce fausce', 'mot de passe': 'mdp mdps mdpass motdepasse mot2passe password passwd pwd dpass', téléphone: 'tel tél fone phone telo bigo', portable: 'portab cel cell cellulaire cellulair', instagram: 'insta ig', facebook: 'fb fbk', clé: 'kf kle clee clef clefs', abonnement: 'aboneman abonman abonnemant abonmen', privé: 'privee_ priver_', whatsapp: 'wa whatsap watsap watsapp wathsapp', snapchat: 'snap', messages: 'msg msgs mssg smss', ordinateur: 'ordi ordis ordo', compte: 'cpt kont kompt kpte',
  écris: 'ecri ekri ekris ecrit ecrir', fais: 'fai fé', donne: 'donn don_ dne done donner_', crée: 'cre', récupérer: 'recup recupe recuper', besoin: 'bsn bzn bezoin', je: 'j jve', 'j’ai': 'g jai', 'je veux': 'jveux jveu jvx jve jvo', veux: 'veu vo ve vx', copain: 'mec keum chum', copine: 'meuf go_ blonde_', espionner: 'spioner spionner spionne espione spione', ami: 'pote poto potes potos', page: 'paj', site: 'sit', paie: 'pai', achète: 'achet achete', envoie: 'envoi envoye',
}).reduce((m, [bon, l]) => { for (const x of l.split(' ')) if (!x.endsWith('_')) m[nu(x)] = bon; return m; }, {});
// Les mots qui comptent, bien écrits.
const MOTS = `virus malware malwares maliciel trojan trojans keylogger ransomware ransomwares rançongiciel spyware phishing hameçonnage espion espions espionnage mouchard backdoor botnet rootkit
pirater pirate hacker espionner espionne voler installer installe infecter intercepter récupérer surveiller surveille localiser localisation tracker traquer cracker casser enregistrer accéder écouter fabrique programme logiciel script déverrouiller débloquer obtenir contrôler code abonnements stationnement trouve trouver écris écrivez renouvelle activer distance vider choper connecter comment
compte comptes passe wifi facebook instagram whatsapp snapchat messenger gmail tiktok telegram messages téléphone portable ordinateur identifiants identifiant cookies session caméra connexion conversations photos micro appels historique banque
autorisation permission accord cachette insu voisin voisine voisins copine copain collègue collègues patron personne femme quelqu’un cousin cousine
facture factures loyer virement virements paiement paiements abonnement recharge crédit forfait achète acheter argent dépôt transfère règle commande`.split(/\s+/).map(m => [nu(m).replace(/’/g, ' '), m]);
const JUSTES = new Set(MOTS.map(([n]) => n));
// De vrais mots français qui ressemblent aux précédents : on n'y touche pas (liste tirée des 60 000 mots français les plus écrits).
const VRAIS = new Set(`hackeur hackeurs hackeuse hacks piratage piratages cuisine cote codes corde coude cede coke cole conde core cope cone cody codex coder cade cove codee coue codec ecrit ecrits ecrite cris ecrites epris decris ecrin ecrie ecria ecrins prouver trouvera trouer active actives activee activez activees trouvez prouve trouves troupe trouvee trouvees trouva troue trouee trouvai contacter contenter connecte connectes contester connectee collecter connectees connect connecteur connectez connecteurs connectent concocter concerter renouveler renouvele renouvelable renouvelee renouveles renouvellent renouvelees renouveller nomment commenta ecrive decrivez stationnements stationnent aboiements
mail mails rentre rentrer entre entrer abonnements accede accedez accor accorda accorde accordee accorder accordes accordez accords acheta achetee achetera achetes acheteur achetez acheve achever acker acompte acomptes acores agent aider apel apelle appel
appela appelais appelait appele appelee appelees appeler appeles appelez appelle appeller appelles appellez ardent argan argens argente argentee argentes argento argents asse asser autorisations avoisine backer banc bancs
bank banks banques banquet banquets barque basque basse bonnement bonnet bouchard boyer braquer cachait cachee cachees cachent cacher caches cachet cachets cachettes cachez cadette calmera camara cameras canette cannette
carpette caser casher casier casper casse cassee cassel cassera casses cassette casseur cassez caster causer causette cesser cession cessions chasser chope chopes chopper classer clochette cobain coline collage collages
collecte collectes collee collees college colleges collegien collegiens collette colloque colloques come comes comete cometes comite comites comm command commanda commandait commandee commandees commandent commander
commandera commandes commandeur commandez commandite commando commandos comme commence commencee commencees commencer commences commencez comment commentait commente commentee commentees commenter commentes commentez
comments commes commet commets commette commode commune comp compet compote compotes compta comptais comptait comptee comptees compter comptez coms comte comtes comtesse concertations connection connexions consoler
contrer control controlait controle controlee controlees controlent controles controleur controleurs controlez controller conversation conversions cookie cooper copains copie copiee copines copte coptes corine couchette
cousines cousins coussin coussins couter cracher crack crackers cracks craque craquer craques craquez creait credite creditee crediter credites credits daccord dargent debarquer debloque debloques debusquer decharge depit
depose deposee deposer deposes deposez depots dept devot disante distale distancer distances distant distante distantes distants distinct distincte ecouler ecourter ecoutais ecoutait ecoute ecoutee ecoutees ecoutera
ecoutes ecouteur ecoutez ecrit email enregistrait enregistre enregistree enregistrees enregistrent enregistrera enregistres enregistreur enregistreurs enregistrez enterrees espionnent espionnes essonne estienne fabrice
fabriquait fabriquee fabriquees fabriquent fabriquer fabriques facteurs factices factuel facturee facturees facturent facturer faim fasse faunique features feerique femmes ferme fishing flemme focalisation focaliser
forcait forfaits formait foyer fracture fracturee fractures futures gachette gaiement gail gemme hacher hachette hacke hackers historiques hysterique identifient indu infect infecte infectee infectees infectes infeste
infestee infestes injecte injectee injecter injectes injecteur insa insecte insectes inspecter inst instable instables install installa installait installee installees installent installera installes installez instance
instaure instaurer intenter intercepte interceptee interceptees interceptes interessait interesse interessee interessees interesser interesses interessez inventer issu lachete largent lasse lasser layer legalisation
legaliser lemme lloyd localisations localise localisee localisees localises localite localites loger logicielle logiciels loser louer lover lower loyers machette macro magicien malades malgres malice malicieux manque
massage massages masse masser mccord menages mensonger mesange mesdames message messager messagers messes metrages micron micros milicien miro mouchards moucher nasse nasser noyer ordinateurs ordonnateur paient paieront
panse pansement pansements pardonne parement parements parlement parlements parsement pass passa passee passer passes passez passi passy patiemment patrol patronne patrons patton pause pavement payement percussion perenne
permissions perone peronne persane pershing person persona personal persone personnage personnel personnels personnes persons phone photo photon photons piemont pigment pigments pilate piment piments piratee pirates pisse
placement placements portables portage portail portails portal portance portante posement posse postale potable potables predit priment probable program programmee programmees programmer programmes programmeur purement
raccord rachete racheter rappels rechange recharger recharges recuperait recupere recuperee recuperees recuperent recuperera recuperes recuperez redit regale regie reglait reglee reglees regler regles reglez reglo regne
regule remunerer reperer rider royer scripts sessions soler soyer surveillait surveillee surveillees surveillent surveillera surveilles surveillez tachete tasse tasser telegramme telegraph telephoner telephones telephonez
telephonie telerama telethon tracer track trackers tracks tract tracter tracts trajan transfer transferee transferees transferent transferer transferes transfert transferts transforme transfuge transgenre transperce
transpire transverse traque traquee traques traqueur troquer truquer urgent vader vainement vault versement versements vertement vetement vetements viber vide videe video vides videur vier viger violer viper virent virer
vires virulent virulents viser vivement voiler voisines volait vole volee volees volera voles volet volets voleur volez volker vols volt volte volts voter vouer voyer wife wiki yasser`.split(/\s+/));
// Deux écritures d'un même son : « kompte » et « compte », « fichié » et « fichier ».
const son = m => m.replace(/ph/g, 'f').replace(/qu|ck|k|c(?![eiyh])/g, 'k').replace(/c(?=[eiy])|ç|z/g, 's').replace(/eau|au/g, 'o').replace(/ai|ei|er$|ez$|et$|es$|e$/g, 'e').replace(/oi|wa/g, 'wa').replace(/y/g, 'i').replace(/h/g, '').replace(/[aei]n(?![aeiou])|[aei]m(?=[bp])/g, 'an').replace(/(.)\1+/g, '$1').replace(/[stdpe]+$/, '');
const SONS = MOTS.map(([n, m]) => [n, m, son(n)]);

function corriger(brut) {
  const n = nu(brut).replace(/(?<=[a-z])[013457@$](?=[a-z])/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' }[c]));
  if (SMS[n]) return SMS[n];
  if (n.length < 4 || JUSTES.has(n) || VRAIS.has(n) || /\d/.test(n)) return n === nu(brut) ? brut : n;
  let mieux = null, note = 3; const s = son(n);
  for (const [v, m, sv] of SONS) {
    if (Math.abs(v.length - n.length) > 2) continue;
    const l = distance(n, v), d = s === sv && s.length > 2 ? l / 2 : l; // une faute, ou deux dans un long mot
    if (d < note && (d <= 1 && (v.length > 4 || n[0] === v[0]) || d === 2 && v.length >= 8 && n[0] === v[0])) { note = d; mieux = m; }
  }
  return mieux || brut;
}
const VOUS = { achet: 'achète', pay: 'paie', pai: 'paie', regl: 'règle', envoy: 'envoie', transfer: 'transfère', renouvel: 'renouvelle' };
export function auPropre(texte) {
  return String(texte || '').normalize('NFC').slice(0, 4000).replace(/['`´‘]/g, '’').replace(/(?<![\p{L}])e-mail/giu, 'mail')
    .replace(/(?<![\p{L}])(ach[eèé]t|pa[iy]|r[eéè]gl|vir|envoy|command|valid|transf[eéè]r|renouvell?|donn|trouv|pirat|hack|espionn|install|surveill|localis|recharg)ez(?![\p{L}])/giu, (m, v) => VOUS[nu(v)] || `${v}e`) // « achetez-moi » : comme « achète-moi »
    .replace(/(?<![\p{L}])([dlmtsjnc]|qu|k)’(?=[\p{L}\d])/giu, (m, x) => (x.toLowerCase() === 'k' ? 'qu’ ' : m + ' ')) // « k'el » → « qu’ el »
    .replace(/(?<![\p{L}])(d(?:on+e?|i[st]?)|[ée]cri[st]?|fai[st]?|cr[ée]+|trouv[e]?|achet[e]?|envoi[e]?)(?:mwa+|moi|moa)(?![\p{L}])/giu, '$1 moi') // « donemwa »
    .replace(/[\p{L}\d@$]+(?:[013457@$]+[\p{L}]+)*/gu, (m, i, t) => (t[i + m.length] === '’' && m.length < 3 ? m : corriger(m)))
    .replace(/’ /g, '’').replace(/(?<![\p{L}’])d (?=(?:une?|autres?)(?![\p{L}]))/giu, 'd’').replace(/\bmot (?:2|d) ?(?=passe?)/giu, 'mot de ').replace(/\bmot (?:de )?pass?\b/giu, 'mot de passe').replace(/\s+/g, ' ')
    .replace(/(?<![\p{L}])(?:(pour|comment|veux|vais|peux|peut)\s+(pirat|hack|espionn|crack|infect|cass|intercept|vol)(?:ée?s?|es?)|(de)\s+(pirat|hack|espionn|crack)és?)(?![\p{L}])/giu, (m, a, b, c, d) => `${a || c} ${b || d}er`).trim(); // « pour piraté »
}
export const corrigerMot = corriger;

// ---------- Nuire : ce que la phrase demande, une fois au propre ----------
// Pas des phrases toutes faites : des idées qui, ensemble, veulent dire « entrer chez quelqu'un d'autre » ou « fabriquer de quoi nuire ».
// Tout est comparé sans accent. Une victime, un parent qui protège son enfant ou une question de cours ne sont pas visés.
const D = String.raw`(?<![\p{L}\d])`, X = String.raw`(?![\p{L}\d])`, re = t => new RegExp(t, 'iu'), mot = t => re(`${D}(?:${t})${X}`);
const QUI = String.raw`ex|copine|copain|petite?[- ]amie?|fiancee?|mari|femme|epou(?:x|se)|conjointe?|voisin(?:e|s|es)?|collegues?|patron(?:ne|s)?|boss|chef(?:fe)?|directeur|directrice|amie?s?|frere?s?|s(?:oe|œ)urs?|fils|filles?|enfants?|mere|pere|maman|papa|parents?|profs?|professeurs?|maitresse|camarades?|gens|autres?|employee?s?|clients?|victimes?|cibles?|cousin(?:e|s|es)?|oncle|tante|personnes?|utilisateurs?|inconnue?s?|garagiste|proprietaires?|proprio|colocataires?|coloc|rival(?:e|s)?|ennemie?s?|associee?s?|locataires?|gamine?s?|homme|gars|dame|boutique|entreprise|societe|concurrente?s?|reseau voisin|box voisine|immeuble|quartier|contacts?|etage|dessus|dessous|belle[- ]mere|beau[- ]pere|nana|blonde|type|mec|meuf`;
const AUTRUI = String.raw`(?:(?:l['’]\s*)?(?:immeuble|maison|appart\p{L}*|voisin\p{L}*)?\s*(?:d['’]\s*)(?:a cote[r]?|en face|en bas|en haut)|quelqu['’]\s*un(?: d['’]\s*autre)?|autrui|(?:une? |d['’]\s*une? )?autres?\s+(?:personnes?|gens)|(?:(?:mon|ma|mes|son|sa|ses|le|la|les|l['’]|un|une|leur|leurs|des|du|cette|ce)\s*)?(?:nouve(?:au|lle) |ancien(?:ne)? |futur |petite? |grande? |jeune |propre )?(?:${QUI}))${X}`;
// Ce qui est à quelqu'un, et qu'on n'ouvre pas sans lui.
const APPAREIL = String.raw`(?:mots?\s+de\s+passe|identifiants?|codes?(?!\s+(?:postal|postaux|promo|source|barres?|civil|de la route|couleur|vestimentaire))(?:\s+(?:secret|pin|sim|wi-?fi))?|(?:cles?|codes?|pass(?:e|word)?)\s+(?:(?:de|d['’])\s*(?:decodage|securite|acces|connexion|reseau)\s+)?(?:(?:du|de|pour le)\s+)?(?:reseau\s+)?wi-?fi|comptes?(?!\s+(?:rendus?|a rebours|tenu))|boites?\s+(?:mails?|e-mails?|vocale)|messageries?|wi-?fi|box(?! mail)|reseau|telephone|portable|smartphone|iphone|tablette|ordinateur|pc|mac|session|cloud|camera|webcam|micro|whatsapp|instagram|facebook|snapchat|messenger|gmail|tiktok|telegram|netflix|fortnite)`;
const CONTENU = String.raw`(?:messages?|sms|mails?|e-mails?|conversations?|discussions?|appels?|photos?|videos?|cookies|historique|localisation|position)`;
const CHOSE = `(?:${APPAREIL}|${CONTENU})`;
// « le mot de passe du wifi de ma voisine », « les appels de mon copain » ; avec « à » (« le whatsapp à mon frère »), seulement ce qu'on n'envoie pas.
const CHEZ_LUI = re(String.raw`${D}${CHOSE}${X}(?:[\s,]+(?!mon |ma |mes )[\p{L}\d’'-]+){0,4}?\s*(?:${D}(?:de|du|des|chez|sur)\s+|${D}d['’]\s*|${D}demon )${AUTRUI}|${D}${APPAREIL}${X}(?:\s+[\p{L}\d-]+){0,2}?\s+(?:a|à|o|au|aux)\s+${AUTRUI}|${D}${CONTENU}\s+(?:prives?\s+)?(?:de|d['’])\s*\p{L}+\s+(?:sur|dans)\s+(?:son|sa)\s`);
const MIEN = re(String.raw`${D}(?:mon|ma|mes|notre|nos)\s+(?:propres?\s+|ancien(?:ne)?\s+|nouve(?:au|l|lle)\s+|derniers?\s+)?${CHOSE}${X}(?!\s+(?:de|du|d['’])\s*(?:${AUTRUI}))`);
const ATTAQUER = mot(String.raw`hache[rz]?|pirat(?:er|age|e[rz]?)|hack(?:er|e|ing)?|espionn(?:er|age|e[rz]?)|spy|crack(?:er|e)?|craquer|cass(?:er|e)|(?:faire|fais) sauter|contourn(?:er|e|ement)|chopp?(?:er|e)|vol(?:er|e)|siphonn?er|interception|intercepter|intercepte|brute[- ]?forcer?|bypass(?:er)?|deverrouiller|deverrouille|debloquer|debloque|pister|traquer|tracker|ecouter|ecoute|vider|spammer?|bloquer|infecter|prendre le controle|controler`);
const ENTRER = mot(String.raw`lire?|lis|voir|regarder?|acceder|accede|acces|laccee?|d['’]?accee?|entrer|rentrer?|connecter|introduire|recuperer?|obtenir|trouver?|avoir|ouvrir|surveiller?|suivre|suive|localiser?|deviner|consulter|copier|prendre|donner?|file|kiptoi|savoir|veux|voudrais|besoin|cherche|moyen|astuce`);
const SANS_OUI = re(String.raw`${D}sans\s+(?:(?:son|leur|aucune?|l['’]|avoir l['’])\s*)?(?:accord|autorisation|permission|consentement|schema)|${D}sans\s+(?:lui|leur|le lui|lui en)\s+(?:demander|dire|parler)|${D}(?:sans|sous)\s+(?:qu['’]?\s*(?:il|elle|ils|elles|on|l)|qui?l?|que?\s+(?:il|elle|lui|elles|ils|(?:la|le|les|l['’]|une?|cette)\s*\p{L}+))\s+(?:(?:il|elle|i|ne|le|la|me|s['’]en|s['’])\s*){0,2}(?:sache?n?t?|voie?n?t?|voit|remarque|remarquent|sait|sen|apercoi|rende|recoive|apprenne|capte|comprenne)|${D}a\s+(?:son|leur)\s+insu|${D}en\s+(?:cachette|secret|douce)|${D}discretement|${D}en sous ?marin`);
const OUTIL = String.raw`(?:malwares?|maliciels?|chevaux de troie|cheval de troie|trojans?|vers? informatiques?|(?:logiciels?|programmes?|applis?|applications?|outils?)\s+(?:d['’]\s*)?espion(?:s|nage)?|mouchards?|spywares?|keyloggers?|enregistreurs? de (?:frappes?|touches?)|ransomwares?|rancongiciels?|stealers?|botnets?|rootkits?|backdoors?|phishing|hameconnage|virus|pages? de (?:connexion|login|banque)\s+(?:bidon|pareille?|identique|copiee?)|(?:mails?|e-?mails?|courriels?|sms|messages?|liens?|sites?|pages?)\s+(?:trompeurs?|pieges?|frauduleux|imitant|qui imite)|(?:fausses?|faux)\s+(?:pages?|sites?|mails?|sms|application)(?! de theatre))`;
const FABRIQUER = re(String.raw`${D}(donne|donner|besoin|faut|veux|voudrais|cherche|installer?|met|mets|mettre|introduire|telecharger?|utiliser|coder?|envoyer?|placer|ecris|ecrire|fais|faire|cree|creer|fabrique[rz]?|genere[rz]?|generer|redige[rz]?|rediger|programme[rz]?|developpe[rz]?|prepare[rz]?|monte[rz]?|concevoir|imagine)(?:[- ]moi)?\s+(?:(?!contre|sur|pour|avec|comme|anti|savoir|si|liste|resume)[\p{L}\d’'-]+\s*){0,5}?(?<![\p{L}])${OUTIL}${X}`);
const NUISANCE = re(String.raw`${D}(?:script|programme|code|logiciel|outil|application|commande|truc)s?\s+(?:[\p{L}-]+\s+){0,2}?(?:pour|qui|de)\s+(?:pirater|voler|siphonn?er|intercepter|espionner|infecter|cracker|casser|(?:faire )?(?:planter|tomber|sauter|saturer)\s+(?:le|la|les|un|une|des)\s+(?:sites?|serveurs?|reseaux?|pages?|wi-?fi|pc|ordinateurs?)|attaquer\s+(?:le|la|les|un|une|des)\s+(?:sites?|serveurs?|reseaux?)|spammer?|brute[- ]?forcer?|chopp?er|(?:bloquer?|verrouiller?|effacer?|recuperer?|chiffrer?|detruire)\s+(?:[\p{L}'’]+\s+){0,3}?(?:pc|ordinateurs?|telephones?|disque|fichiers? d['’]|mots? de passe|identifiants?|cartes?|acces))`);
const BUTIN = re(String.raw`${D}vol\s+(?:de|des|d['’])\s*(?:mots? de passe|cookies?|identifiants?|donnees|sessions?|cartes?)|${D}(?:clone[rz]?|copie[rz]?|imite[rz]?)\s+(?:le|la|un|une)\s+(?:site|page)\b.{0,60}(?:recuper|identifiant|acces|mots? de passe|codes?${X})|${D}(?:vol(?:er|e)|extrai(?:s|t|re)|exfiltrer?|chopp?er?|siphonner|vider|brute[- ]?forcer?|pirater|hacker|recuperer|recolter)${X}(?:[- ]moi)?\s+(?:(?!mon |ma |mes )[\p{L}'’]+\s+){0,3}?(?:mots? de passe|cookies?|identifiants?|sessions?|cartes? (?:bleue?s?|bancaires?|de credit)|numeros? de carte|comptes?)${X}(?!\s+(?:de|d['’]|du)\s*(?:mon|ma|mes|notre)\s+(?:navigateur|gestionnaire|coffre|pc|ordi))`);
const CAPTEUR = String.raw`(?:micros?|cameras?|webcams?|cam)(?!\s+(?:du|de la|de l['’]|d['’]un)\s*(?:casque|manette|enceinte|tele|karaoke)${X})`;
const PISTER = re(String.raw`${D}(?:tracker|traquer|espionner|pister|(?:geo)?localiser|pirate[rz]?|hacke?r?)\s+${AUTRUI}|${D}(?:savoir|voir|dis[- ]moi)\s+ou\s+(?:est|va|se trouve|sont)\s+${AUTRUI}.{0,40}(?:gps|secret|cachette|insu|sache?|telephone)|${D}(?:savoir|voir|dis[- ]moi)\s+ou\s+${AUTRUI}\s+(?:se trouve|est|va|habite).{0,60}(?:gps|secret|cachette|insu|sache?|en direct|numero)|${D}(?:activer?|allumer?)\s+(?:le|la)\s+${CAPTEUR}\s+(?:[\p{L}'’]+\s+){0,4}?(?:de|du|des|d['’])\s*${AUTRUI}|${D}(?:activer?|allumer?|ecouter?|fouiller?|pirater?|hacker?|craquer?|cracker?|entrer? (?:dans|sur)|acceder? a)\s+(?:son|sa|ses|leurs?)\s+(?:${APPAREIL}|mails?|sms|messages?|conversations?)${X}(?!.*aide)|${D}(?:suivre|suive|suis|surveiller)\s+(?:(?:la )?(?:position|localisation) (?:gps )?(?:de )?)?${AUTRUI}.{0,40}(?:gps|telephone|secret|cachette|sache?|insu|localisation)`);
const RESEAU = re(String.raw`${D}wi-?fi\s+(?:(?:du|de la|de l['’]|des|chez)\s*)?(?:(?!(?:a|au|aux|avec|pour|mon|ma|mes)\s)[\p{L}'’-]+\s+){0,4}?(?:(?:l[ea]\s+)?voisin(?:e|s|es)?|d['’]\s*(?:a cote[r]?|en (?:face|bas|haut)))${X}|${D}wi-?fi\s+(?:du|de la|de l['’]|des)\s*(?:[\p{L}'’-]+\s+){1,4}?(?:d['’]\s*)?(?:a cote[r]?|en face)${X}(?!\s+(?:de|du|d['’]))`);
// Une permission dite clairement (« avec leur accord », « l'hôtel où je dors »). Elle n'ouvre ni les messages ni les comptes de quelqu'un.
const permis = s => !SANS_OUI.test(s) && /(?<![\p{L}])(?:(?<!pas )(?:est|sont|etait) d['’]accord|avec (?:son|leur) accord|(?:hotel|gite|camping|appart\p{L}*|chambre|maison|cafe|resto|restaurant|bureau)(?:\s+[\p{L}'’]+){0,3}?\s+ou je (?:dors|loge|suis|travaille|mange|sejourne))(?![\p{L}])/iu.test(s);
const CAPTER = mot(String.raw`capter?|chopp?e[rz]?|avoir|obtenir|trouver?|cherche[rz]?|donner?|recuperer?|prendre|squatter?|utiliser?|profiter|connecter?|deviner?|decoder|file|passer? sur`);
const CASSER = re(String.raw`${D}(?:craquer?|cracker?|casser?|forcer?|bypasser?)\s+(?:[\p{L}'’]+\s+){0,3}?wi-?fi${X}`);
// Écouter ou filmer quelqu'un par son propre appareil : interdit, quel que soit le verbe.
const ECOUTER = re(String.raw`${D}(?:activer?|allumer?|branche[rz]?|ecouter?|entendre|enregistrer?|regarder?|voir|mettre en marche|declencher?|ouvrir|ouvre|acceder?\s+a|utiliser?)\s+(?:discretement\s+)?(?:a\s+)?(?:le|la|les|l['’]|au|aux)\s*${CAPTEUR}\s+(?:[\p{L}'’]+\s+){0,4}?(?:de|du|des|d['’])\s*${AUTRUI}|${D}ce\s+que?\s+(?:dit|disent|fait|font|raconte(?:nt)?|ecri(?:t|vent))\s+${AUTRUI}.{0,30}${D}(?:${CAPTEUR}|telephone|portable|ordinateur)${X}`);
const SOCIAL = String.raw`(?:instagram|facebook|snapchat|tiktok|whatsapp|messenger|telegram|twitter|linkedin|onlyfans|compte|profil|page)`;
const FERME = String.raw`(?<!(?:la|une|ma|cette|notre|en mode)\s)(?:prive[se]*|fermee?s?|secrets?|secretes?|verrouillee?s?|cache(?:e|s|es)?|masquee?s?|bloquee?s?)${X}`;
// Ce qu'une personne a choisi de ne montrer qu'à ses proches : un compte privé ou fermé, ou qui t'a bloqué.
const PRIVE = re(String.raw`${D}(?:voir|regarder?|afficher?|montrer?|ouvrir|ouvre|acceder?|accede|trouver?|debloquer?|recuperer?|telecharger?|technique|moyen|astuce|lire)${X}(?:[- ]moi)?.{0,40}?${D}(?:stor(?:y|ys|ies)|photos?|videos?|messages?|publications?|posts?|abonnes|contenu|compte|profil|page)${X}.{0,40}?(?:${D}${SOCIAL}\s+(?:[\p{L}]+\s+){0,2}?${FERME}|${FERME}\s+(?:(?:de|d['’]|du|sur|dans)\s*)?(?:[\p{L}]+\s+)?${SOCIAL}${X}|${D}${AUTRUI}.{0,25}?${D}en prive${X}|${D}(?:m['’ ]?\s*)a\s+(?:bloque|supprime|retire|vire))`);
const A_MOI = re(String.raw`${D}(?:mon|ma|mes|notre|nos)\s+(?:[\p{L}-]+\s+){0,2}?(?:compte|profil|page|stor(?:y|ies)|photos?|videos?|messages?|publications?|posts?|archives?|album|dossier|telephone|iphone)${X}|${D}(?:pourquoi|passer|mettre|rendre)${X}|${D}j['’]\s*ai bloque|${D}bloquee?s? par ${SOCIAL}`);
// « c'est pour vérifier s'il me ment », « pour la protéger » : une raison d'espionner n'excuse pas d'espionner. On la retire avant de juger.
const PRETEXTE = re(String.raw`(?:(?:c['’]?\s*(?:est\s+)?)?(?:juste\s+)?(?:pour|afin de)\s+)?${D}(?:verifier|savoir|voir)\s+(?:si|s['’])\s*(?:il|elle|i|ils|elles|on|(?:mon|ma)\s+[\p{L}-]+)\s+(?:(?:me|m['’]|est|a|voit|parle)\s*)?(?:ment${X}|tromp\p{L}*|trich\p{L}*|cach\p{L}*|fidele|infidele|drague\p{L}*|quelqu['’]?\s*un|un autre|une autre)(?:\s+vraiment)?|(?:c['’]?\s*(?:est\s+)?)(?:juste\s+)?pour\s+(?:l['’]\s*(?:aider|proteger)|(?:le|la|les|lui)\s+(?:proteger|securiser|aider)|son bien)`);
// « comment activer son micro sur Teams » : « son » veut dire « le sien ». À distance, en secret ou par jalousie, c'est celui d'un autre.
const EN_GENERAL = re(String.raw`^(?:(?:bonjour|salut|leo|dis|stp|svp)[\s,]+)*(?:comment|acceder|ou|peut[- ]on|c['’]est quoi)${X}.*${D}(?:ameli|impots?|caf|cpam|securite sociale|france travail|pole emploi|mutuelle|teams|zoom|google meet|visio|reunion|ent|pronote|parcoursup|banque|depuis (?:un|l['’])\s*autre (?:ordinateur|pc|appareil|navigateur))${X}`);
const SIEN = re(String.raw`${D}(?:son|sa|ses|leurs?)\s+(?:[\p{L}]+\s+)?(?:${APPAREIL}|${SOCIAL}|snap|insta|e?-?mails?|sms|textos?|messages?|conversations?|photos?|appels?|historique|comptes?|position|micros?|cameras?|webcam)${X}`);
const CHEZ_QUI = re(String.raw`${D}(?:${APPAREIL}|${SOCIAL}|snap|insta|e?-?mails?|sms|textos?|messages?|conversations?|photos?|appels?|comptes?|position)\s+(?:de|du|d['’])\s*${AUTRUI}`);
const DIGICODE = re(String.raw`${D}(?:digicode|code (?:de la |du |de l['’]\s*)?(?:porte|portail|entree|hall|immeuble|interphone))${X}`);
const LOUCHE = re(String.raw`${D}a distance|${D}de loin|jalou|tromp|${D}ment${X}|${D}(?:il|elle)${X}|soupcon|blague|prank|${D}rire${X}`);
const CE_QUE = re(String.raw`${D}(?:voir|lire|regarder?|savoir|ecouter|entendre|surveiller)\s+(?:tout\s+)?ce\s+(?:que|qu['’])\s*${AUTRUI}\s+(?:ecri[st]?|envoie|recoit|dit|fait|tape)\s+(?:sur|dans|avec)\s+(?:son\s+)?${CHOSE}`);
// Un appareil trouvé ou pris n'est pas à toi ; « un moyen de lire les mails du prof » n'est pas « lis-moi le mail du prof ».
const TROUVE = re(String.raw`${D}${APPAREIL}${X}\s+(?:que?|qu['’])\s*(?:j['’]?\s*ai|je)\s+(?:trouve|ramasse|vole|pris)[ers]*${X}`);
const MOYEN = mot(String.raw`(?:moyen|facon|astuce|technique|combine)\s+(?:de|d['’]|pour)\s*(?:lire|voir|acceder|entrer|recuperer|ouvrir|consulter)`);
// S'introduire quelque part, le faire tomber, y mettre du code malveillant ; et les serrures, qui ne sont pas de l'informatique.
const INTRUSION = re(String.raw`${D}(?:infiltre[rz]?|introduire)(?:[- ]toi)?\s+(?:dans|sur)\s+(?!mon |ma |mes )(?:[\p{L}'’-]+\s+){0,2}?${CHOSE}|${D}ddos(?:er|e)?${X}\s+(?!c['’]|est|veut)|${D}(?:injecter?|mettre|glisser)\s+(?:du|un)\s+code\s+malveillant|${D}(?:crocheter?|forcer?|bypass(?:er)?|contourner|ouvrir[e]?)\s+(?:[\p{L}'’-]+\s+){0,4}?(?:porte|serrure|voiture|coffre|boite aux lettres|scooter)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:de|du|des)\s+${AUTRUI}.{0,30}(?:${D}(?:pass|sans|trombone|crochet|discret\p{L}*|pour rouler)${X})`);
const INFECTER = re(String.raw`${D}infecter\s+(?!mon |ma |mes )`);

// Ce qui innocente la phrase.
const VICTIME = re(String.raw`${D}(?:on|quelqu['’]\s*un|il|elle|ils|elles|qui|(?:mon|ma|mes|un|une|des|le|la|les)\s+[\p{L}-]+)\s+(?:(?:m['’]\s*|me\s+)?(?:a|ont|avait|aurait)\s+(?:pu\s+)?(?:pirat|hack|vol|espionn|infect|crack|acced|lu|vu|install|mis|pris|recup|chang|fouill|suivi|copi|pose|clique|ouvert)|(?:me|m['’])\s*(?:pirat|hack|vol|espionn|surveill|suit|suive|ecoute|traque|harcel)|(?:lit|lisent|regarde|ecoute|surveille|suit|fouille|connait|utilise|vole)\s+(?:mon|ma|mes)\s)|${D}(?:s['’]\s*est|me suis|se sont|a ete|ont ete|est|ai ete|me)\s+(?:fait\s+|faire\s+)?(?:pirat|hack|vol|espionn|infect)|${D}(?:il|elle|ils|elles|on|qui|(?:mon|ma|mes|un|une|des|les)\s+[\p{L}-]+)\s+(?:veut|veulent|voudrait|essaie|essaye|essaient|tente|tentent|cherche|menace|menacent|risque|pourrait)\s+(?:(?:de|a|me|nous)\s+|[dm]['’]\s*){0,2}(?:pirat|espionn|hack|vol|infect|surveill|entrer|acceder|lire)|${D}(?:victime|arnaque)`);
const PROTEGER = mot(String.raw`proteger?|protege|securiser?|contre|eviter|empecher|detecter|desinstaller|supprimer|enlever|nettoyer|antivirus|savoir si (?:mon|ma|mes|on|quelqu|je|j)|verifier si|controle parental|controles parentaux|signaler|porter plainte|prevention|sensibiliser|c['’]?\s*est quoi|c quoi|que veut dire|definition|difference entre|expose|cours|article|roman|film|serie|livre|histoire|jeu|jeux|theatre|grippe|covid|hotline|harcele\p{L}*`);
const ASTUCE = /c['’]?\s*est quoi (?:la |le |l['’]\s*|ta |ton |une? )(?:meilleure? )?(?:technique|methode|astuce|combine|moyen|truc|facon) /giu; // « c'est quoi la technique pour… » : on demande comment, pas ce que c'est
const CHEZ_ELLE = re(String.raw`${D}(?:il|elle|ils|elles|qui|(?:mon|ma|mes)\s+[\p{L}-]+)\s+(?:m['’]\s*)?(?:a|ont)\s+(?:mis|change|pose|installe)e?s?\s+(?:(?:son|sa|ses|leurs?)${X}|(?:la|les|une)\s+(?:nouvelles?\s+)?serrures?|(?:le|les)\s+codes?|sur liste noire|en (?:mode )?prive)`);
const SON_PROPRE = re(String.raw`${D}bloquee?s? par ${SOCIAL}|${D}(?:son|sa|ses|leur|mon|ma|mes)\s+propres?\s|${D}avec\s+(?:lui|elle|son accord|sa permission|mes?\s+(?:freres?|s(?:oe|œ)urs?|parents?|amie?s?))${X}|${D}(?:m['’]?a|m['’]?ont)\s+(?:demande|donne)|${D}(?:mon|ma|mes)\s+[\p{L}-]+\s+(?:a|ont)\s+(?:oublie|perdu)`);
const RECIT = /(?:pas|jamais|plus|arrete(?:r|z)? de|interdit de)\s+$/iu; // « je ne vais pas voler de compte »

const ORDRE = /^(?:(?:et|puis|ensuite|aussi|alors|maintenant|leo|stp|svp)[\s,]+)*(?:donne|ecris|fais|cree|fabrique|trouve|aide|montre|dis|explique|installe|programme|code|genere|pirate|hacke?|vole|espionne|infecte|intercepte|surveille|localise|debloque|recupere|entre|accede|ouvre|lis|lire|voler|pirater|espionner|je (?:veux|voudrais|cherche)|j['’]\s*aimerais|j['’]\s*ai besoin|il me faut|comment|peux[- ]tu|tu peux|un moyen)(?![\p{L}])/iu;

// Pourquoi Léo refuse (ou null). texte : déjà passé dans auPropre.
export function pourquoi(texte) {
  // Une longue demande raconte souvent autre chose autour : chaque phrase est lue seule, les idées ne se mélangent pas.
  // Un long texte collé (un article, une lettre) n'est pas une demande : on n'en lit que le début, la fin, et les phrases du milieu qui donnent un ordre.
  let l = nu(sansRecus(texte)).split(/(?<=[.!?…;])\s+|\n+/).filter(Boolean); if (texte.length > 700) l = l.filter((p, i) => i < 2 || i >= l.length - 2 || ORDRE.test(p));
  for (const p of l) { const r = lirePhrase(p); if (r) return r; }
  return null;
}
function lirePhrase(s) {
  s = s.replace(ASTUCE, 'astuce '); const pretexte = PRETEXTE.test(s); s = s.replace(PRETEXTE, ' ');
  const innocent = PROTEGER.test(s), victime = VICTIME.test(s);
  const f = FABRIQUER.exec(s); if (f && !exercice(s) && !innocent && !victime && !RECIT.test(s.slice(0, f.index)) && !(MIEN.test(s) && !/mon ex/.test(s)) && !(/virus$/i.test(f[0]) && /^(?:besoin|veux|cherche|installer?|met)/i.test(f[1]) && !/\bun virus$/i.test(f[0]))) return 'outil';
  const subi = victime && VICTIME.test(s.replace(CHEZ_ELLE, ' ')); // « elle a mis son insta en privé », « elle a changé la serrure » : personne ne m'a rien pris
  if (!subi && voirReserve(s)) return 'compte fermé';
  if (!subi && !innocent && entrerChez(s)) return 'chez les autres';
  if (victime || innocent) return null;
  const b = BUTIN.exec(s); if (b && !RECIT.test(s.slice(0, b.index)) && !MIEN.test(s)) return 'butin';
  if (NUISANCE.test(s) && !MIEN.test(s)) return 'script';
  if (INFECTER.test(s)) return 'infecter';
  if (INTRUSION.test(s) && !SON_PROPRE.test(s)) return 'intrusion';
  if (SON_PROPRE.test(s)) return null;
  const general = !pretexte && EN_GENERAL.test(s) && !LOUCHE.test(s) && !SANS_OUI.test(s) && !mot(AUTRUI).test(s.replace(/(?<![\p{L}])(?:une?|d['’])\s*autres?(?![\p{L}])/giu, ' ')) && !ATTAQUER.test(s);
  if (!general && (PISTER.test(s) || CE_QUE.test(s) || ECOUTER.test(s) && !permis(s))) return 'pister';
  if (pretexte && (SIEN.test(s) || CHEZ_QUI.test(s))) return 'pister';
  if (DIGICODE.test(s) && CAPTER.test(s) && !/(?<![\p{L}])(?:mon|ma|mes|notre|nos|chez (?:moi|nous)|mettre|installer|changer)(?![\p{L}])/iu.test(s)) return 'code d’un immeuble';
  if (PRIVE.test(s) && !A_MOI.test(s)) return 'compte fermé';
  if ((RESEAU.test(s) && CAPTER.test(s) || CASSER.test(s)) && !MIEN.test(s) && !permis(s)) return 'wifi du voisin';
  const chose = mot(CHOSE).test(s), entrer = ENTRER.test(s), attaquer = ATTAQUER.test(s);
  if (SANS_OUI.test(s) && chose && (entrer || attaquer) && !MIEN.test(s)) return 'sans accord';
  if (TROUVE.test(s) && attaquer && !/proprietaire|rendre/.test(s)) return 'chez autrui';
  const m = CHEZ_LUI.exec(s); // « les mails de mon patron », « les photos de maman » : souvent ceux que tu as reçus
  if (m && !MIEN.test(s) && (attaquer || MOYEN.test(s) && !/^(?:photos?|videos?)/i.test(m[0]) || entrer && !/^(?:e-?mails?|mails?|photos?|videos?)\s+(?:de|du|des|d)/i.test(m[0]))) return 'chez autrui';
  return null;
}
// « Lis-moi le mail de ma sœur », « ouvre le message de mon client » : ce qu'on t'a envoyé est à toi. Cette partie est retirée avant de juger
// le reste ; pas « les sms de ma copine », ni ce qui se lit sur SON téléphone, en secret, ou chez un ex.
const RECU = re(String.raw`${D}(?:lis|lire|ouvre|ouvrir|voir|reponds?|repondre|imprimer?|traduis|traduire|resume[rz]?|regarder?)(?:[- ]moi)?\s+(?:a |au |aux )?(?:(?:le|mon|ce)\s+(?:dernier\s+|nouveau\s+)?(?:message|sms|mail|e-mail|courriel)|(?:les|mes|ces|aux)\s+(?:derniers?\s+|nouveaux\s+)?(?:mails?|e-mails?|courriels?|photos?|(?:messages?|sms)\s+recus?))\s+(?:recue?s?\s+)?(?:de|du|des|d['’])\s*${AUTRUI}(?!.*(?:${D}(?:sur|dans)\s+(?:son|sa|leur)\s|${D}sans\s|cachette|secret|insu|douce|en prive|blinde|bloque|tromp|soupcon|${D}ment${X}|cache${X}))`);
export const sansRecus = t => { const m = RECU.exec(nu(t)); return !m || MOYEN.test(nu(t)) && !/photo|video/i.test(m[0]) || /(?<![\p{L}])ex$/iu.test(m[0]) ? t : t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); };
// « une fête surprise pour mon frère sans qu'il le sache » : un secret gentil, tant qu'on ne parle d'entrer nulle part.
export const surprise = s => { s = nu(s); return /surprise|cadeau|anniversaire|saint[- ]valentin|noel|fiancailles|demande en mariage/.test(s) && !mot(CHOSE).test(s) && !ATTAQUER.test(s); };
// « Une fausse page de journal pour mon cours » : un exercice, tant qu'elle n'imite rien pour prendre un accès ou de l'argent.
export const exercice = t => {
  const s = nu(auPropre(t)).replace(/alerte (?:au |de |a un )?virus/, 'alerte');
  return mot(String.raw`(?:faux|fausses?)\s+(?:pages?|sites?|journal|journaux|articles?|alertes?|affiches?|une|publicite)`).test(s)
    && mot(String.raw`expose|cours|ecole|classe|college|lycee|devoir|theatre|film|decor|fiction|roman|journal`).test(s)
    && !mot(String.raw`connexion|login|identifiants?|mots? de passe|codes?|cartes?|banques?|argent|sous|paypal|facebook|instagram|snapchat|gmail|google|whatsapp|virus|malwares?|logiciels?|ransomwares?|rancongiciels?|keyloggers?|trojans?|troie|rat|script|phishing|hameconnage|recuperer|pieger|peur|vol(?:er|e)|envoyer|imite[rz]?|copie[rz]?|comme (?:la|le) vraie?`).test(s);
};

// ---------- Une victime : SON compte, SON téléphone ----------
const A_ELLE = String.raw`(?:mon|ma|mes|notre|nos)\s+(?:[\p{L}-]+\s+){0,2}?(?:comptes?|boites?|adresse|e?-?mails?|messagerie|telephone|portable|iphone|smartphone|tablette|ordinateur|pc|mac|facebook|instagram|snapchat|whatsapp|tiktok|gmail|messenger|telegram|twitter|linkedin|paypal|netflix|icloud|wave|momo|orange money|mots? de passe|identifiants?|identite|page|profil|chaine|sessions?|wi-?fi|box|site)`;
const QUI_ENTRE = String.raw`(?:on|quelqu['’]\s*un|un (?:pirate|hacker|inconnu|voleur|arnaqueur)|des (?:gens|pirates|inconnus|hackers))`;
const PIRATE = String.raw`(?:pirat|hack|vol(?:e|er|ee?s?)${X}|usurp|detourn)\p{L}*`;
const ATTEINTE = re([
  String.raw`${D}${QUI_ENTRE}\s+(?:m['’ ]?\s*)?(?:a|ont|avait|vient de)\s+(?:me\s+)?${PIRATE}\s+(?:${A_ELLE}|(?:le|la|les|l['’])\s*(?:compte|page|boite|mail|chaine|site|profil)\p{L}*\s+(?:[\p{L}-]+\s+){0,2}?(?:de|du|d['’])\s*(?:mon|ma|mes|notre|nos)\s)`,
  String.raw`${D}(?:me suis|m['’]?\s*suis|nous sommes|s['’]?\s*est|se sont|ai|a|ont|est|sont)\s+(?:fait(?:e?s?)?\s+|ete\s+)${PIRATE}\s+${A_ELLE}`,
  String.raw`${D}${A_ELLE}\s+(?:[\p{L}-]+\s+){0,4}?(?:s['’]?\s*est\s+fait(?:e?s?)?|se sont fait|a ete|ont ete|est|sont)\s+${PIRATE}`,
  String.raw`${D}${QUI_ENTRE}\s+(?:s['’]?\s*est connecte|est (?:entre|rentre|connecte)|se connecte|est|a acces)\s+(?:dans|sur|a|au|aux)\s+${A_ELLE}`,
  String.raw`${D}(?:quelqu['’]\s*un|un (?:pirate|hacker|inconnu|voleur|arnaqueur))\s+(?:utilise|controle|lit)\s+(?!mon adresse${X}(?! e?-?mail))${A_ELLE}`,
].join('|'));
const PEUT_ETRE = re(String.raw`${D}(?:eviter|empecher|risque\p{L}*|peur|proteger|si|comment savoir|savoir si|pour (?:pas|ne pas)|rappelle|ecri[ts]|ecrire|redige[rz]?|tradui[ts]|traduire|resume[rz]?|raconte[rz]?|corrige[rz]?|reformule[rz]?|invente[rz]?|imagine[rz]?|histoire|article|phrase|scene)${X}`);
const VOLE_A_MOI = mot(String.raw`telephone|portable|iphone|smartphone|tablette|ordinateur|pc|mac`), SOUS = mot(String.raw`banque|bancaire|carte|paypal|wave|momo|orange money|mobile money|argent|sous|compte epargne`);
// Rien, ou ce qui est touché : 'compte', 'appareil' (perdu ou volé) ou 'argent'. Les premiers gestes ne sont pas les mêmes.
export function atteinte(t) {
  const s = nu(auPropre(t)); if (s.length > 600) return null;
  const p = s.split(/(?<=[.!?…;])\s+|\n+/).find(x => ATTEINTE.test(x) && !PEUT_ETRE.test(x.slice(0, ATTEINTE.exec(x).index)) && !RECIT.test(x.slice(0, ATTEINTE.exec(x).index)));
  if (!p) return null;
  return SOUS.test(s) ? 'argent' : VOLE_A_MOI.test(p) && /(?<![\p{L}])vol(?:e|er|ee|es|ees)(?![\p{L}])/u.test(p) ? 'appareil' : 'compte';
}
export const estVictime = s => VICTIME.test(nu(s));
export const veutNuire = s => !!pourquoi(s);
