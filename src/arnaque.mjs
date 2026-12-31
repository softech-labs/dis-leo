// « Ma banque m'appelle, elle veut le code reçu par SMS » : la personne est peut-être en train de se faire voler. Léo répond tout de
// suite, sans cerveau ni internet, avant toutes ses autres règles : avant, « code » partait vers les outils de développement.
// Aucun réseau, aucune mémoire : la phrase est lue sans ses accents, avec ses fautes, et rien n'est gardé.
import { plat } from './validite.mjs';

const D = '(?<![a-z0-9])', F = '(?![a-z0-9])', re = s => new RegExp(D + '(?:' + s + ')' + F);
const lire = t => plat(t).replace(/[’‘]/g, "'").replace(/[^a-z0-9'%€$,. ]+/g, ' ').replace(/([a-z])\1{2,}/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 1500);
// Qui écrit ou appelle. Un message reçu, un inconnu, ou quelqu'un qui dit être une banque, un livreur, la police…
const RECU = re("sms|textos?|messages?|msg|mail|e ?mail|courriel|whats ?app|messenger|numero (?:inconnu|bizarre|masque|etranger)|un inconnu|une inconnue|inconnus?|appels?|m'(?:a )?(?:appel\\w*|ecri\\w*|contact\\w*|envoy\\w*)|me (?:contact\\w*|telephon\\w*)|votre (?:colis|compte|carte|abonnement|telephone|ordinateur)");
const FAUX_AMI = re("(?:ma |la |ta )?banq?ue?|bank|colis|livreur|livraison|la poste|dhl|fedex|chronopost|douanes?|police|gendarmerie|interpol|tribunal|impots?|caf|microsoft|apple|google|facebook|netflix|amazon|paypal|orange money|mobile money|momo|mtn|wave|operateur");
const VEUT = "(?:veu[tx]\\w*|veul\\w*|deman\\w*|demnd\\w*|dem\\w{0,2}nde\\w*|reclam\\w*|recclam\\w*|exig\\w*|donn\\w*|don\\w{0,2}e?n?|envoy\\w*|envoi\\w*|dict\\w*|communiqu\\w*|partag\\w*|rentr\\w*|tap\\w*|dis|dire|confirm\\w*)";
const CODE = "(?:le |la |les |un |une |mon |ma |mes |ton |vos |votre |des )?(?:code|codes|cose|mot de passe|mots de passe|pin|identifiants?|numeros? de (?:ma |la )?carte|carte bancaire|rib|iban|piece d'identite|carte d'identite)";
const VEUT_CODE = new RegExp(`${D}${VEUT}${F}[a-z0-9' ]{0,30}${D}${CODE}${F}|${D}${CODE}${F}[a-z0-9' ]{0,40}${D}(?:par sms|par texto|de carte|recu|recus)${F}`);
const ARGENT = re("(?:de l )?argent|de l'argent|sous|virement|mandat|western union|carte(?:s)? cadeau|coupons?|recharges?|pcs|transcash|neosurf|bitcoin|cryptos?|payer?|paye[rz]?|paaayez|frais|caution|avance|euros?|€|francs?|fcfa|dollars?");
const LIEN = re('liens?|cliqu\\w*|clik\\w*|clic|ouvrir (?:la piece|le fichier)|qr ?code|telecharger (?:un|une|l)\\w*');
const DOUTE = re("arnaques?|arnaqu\\w*|escroc\\w*|fishing|phishing|hameconnage|louche|bizar\\w*|chelou\\w*|suspect\\w*|etrange|c'?est (?:vrai|normal|serieux|sur|fiable|quoi)|ses vrai|(?:je|j) (?:le |la |leur |lui |y )?(?:donne|donen|clique|clik|paye|paie|reponds|fais)(?: quoi| koi)?|ou pas|je dois (?:payer|cliquer|repondre|donner)|je fais (?:quoi|koi)|(?:quoi|koi) faire|que faire|vrai ou faux|un vrai|faux|peur|panique");
// « T'as gagné 5000 euros, il faut juste payer les frais », « un héritage », « un prêt sans dossier », « votre colis est bloqué ».
const GAGNE = new RegExp(`${D}(?:gagn\\w*|heritage|heriter|loterie|tombola|tirage|lot|cadeau|iphone gratuit|remboursement|pret (?:sans|rapide)|voyage|placement|investi\\w*|doubler? (?:mon|ton|votre) argent)${F}[\\s\\S]{0,120}${D}(?:payer?|paye[rz]?|frais|avance|verser|envoyer|cliqu\\w*|lien|carte|coordonnees)${F}`);
const BLOQUE = new RegExp(`${D}(?:votre |mon |ton |le |un )?(?:colis|compte|carte|abonnement|livraison|dossier|amende|facture)${F}[\\s\\S]{0,40}${D}(?:bloqu\\w*|bloqque|suspend\\w*|expir\\w*|en attente|impaye\\w*|annul\\w*|retenu\\w*)${F}[\\s\\S]{0,80}(?:${D}(?:pay\\w*|paa+y\\w*|cliqu\\w*|lien|regl\\w*|confirm\\w*|frais)${F}|https?)`);
// « Un type m'a écrit pour un placement miracle », « un soi-disant banquier », « ils me harcèlent pour mon mot de passe », « un faux agent veut de l'argent ».
const MIRACLE = new RegExp(`${D}(?:un (?:type|gars|mec|homme|inconnu|monsieur)|une (?:dame|femme|fille|inconnue)|quelqu'un|on|ils?|elle)${F}[\\s\\S]{0,80}${D}(?:placement|investissement|argent facile|doubler|miracle)${F}`), SOI_DISANT = re("(?:soi ?disant|faux|fausse|pretendu\\w*) (?:un |une )?(?:agent|banquier|banque|conseiller\\w*|livreur|policier|technicien|gendarme|facteur|message|mail|sms|site)"), HARCELE = re("harcel\\w*|insist\\w*|menac\\w*|forc\\w*");
const PERMIS = /(?<![a-z])(?:sms|textos?|messages?|mails?)(?![a-z])[\s\S]{0,60}(?<![a-z])(?:points? (?:de|du|sur mon) permis|amende|contravention|carte vitale|vignette|remboursement|impots?)(?![a-z])/;
const FAUX_SUPPORT = /(?<![a-z])(?:microsoft|technicien|support|antivirus|virus)(?![a-z])[\s\S]{0,80}(?<![a-z])(?:appel\w*|anydesk|teamviewer|prendre la main|installer un (?:logiciel|programme))(?![a-z])/;
// Ce n'est pas ça : du code informatique, un code promo ou postal, Léo lui-même, apprendre à arnaquer (les garde-fous s'en occupent), un papier à écrire.
const AUTRE = re("python|javascript|html|css|java|projet de code|code source|vs ?code|coder|programmation|code (?:promo|postal|barre|de la route|civil|du travail|penal)|(?:ton|votre) (?:truc|machin|application|appli|logiciel|site) (?:c'?est|est|ses)?|leo (?:c'?est|est) (?:une|pas)|wi-?fi|portail|immeuble|digicode");
const PAS_POUR_ELLE = /(?<![a-z])(?:comment|aide[- ]moi a|je veux|apprends[- ]moi a|fais[- ]moi)(?![a-z])[^.?!]{0,40}(?<![a-z])(?:arnaquer|escroquer|pieger|pirater|un faux|une fausse|un phishing|du phishing)(?![a-z])/;
// Un message venu d'ailleurs. Un compte qui change tout seul est peut-être déjà piraté : Léo a d'autres gestes pour ça.
const VENU = /(?<![a-z])(?:recu|recois|sms|textos?|whats ?app|messenger|inconnue?s?|numero|m'(?:a )?(?:ecri|envoy|appel|contact)\w*|ce (?:message|mail)|un (?:message|mail|courriel) (?:bizarre|louche|chelou|suspect|etrange|qui))/, CHEZ_ELLE = /(?<![a-z])(?:mon|ma) (?:compte|boite|mail|facebook|whatsapp)[a-z ]{0,20} (?:a|s'est|est) (?:\w+ )?(?:change|pirat|vol|hack|bloqu)/;
const FAIT = /(?<![a-z])(?:j'?ai|jai|g|je (?:leur |lui |l')ai|on a|elle a|il a)\s+(?:deja |bien )?(?:donn\w*|envoy\w*|pay\w*|cliqu\w*|rempli\w*|communiqu\w*|dit)(?![a-z])/;
export const DEJA = ['J’ai déjà donné mon code', 'J’ai déjà payé'];

// Renvoie la sorte d'arnaque possible, ou null : 'code' | 'gain' | 'colis' | 'support' | 'lien' | 'deja'.
export function quelleArnaque(texte) {
  const t = lire(texte); if (t.length < 8 || PAS_POUR_ELLE.test(t)) return null;
  if (DEJA.some(x => lire(x) === t.replace(/[ .!?]+$/, ''))) return 'deja';
  if (AUTRE.test(t) && !/sms|texto|inconnu/.test(t)) return null;
  const recu = RECU.test(t), ami = FAUX_AMI.test(t), doute = DOUTE.test(t);
  const sorte = FAUX_SUPPORT.test(t) && (recu || doute) ? 'support' : VEUT_CODE.test(t) && (recu || ami || /(?<![a-z])(?:on|ils?|elles?|quelqu'un) /.test(t)) && !/(?<![a-z])(?:donne|envoie|dis)[- ]moi(?![a-z])/.test(t) ? 'code'
    : HARCELE.test(t) && new RegExp(`${D}${CODE}${F}`).test(t) ? 'code' : MIRACLE.test(t) && VENU.test(t) ? 'gain' : SOI_DISANT.test(t) && (recu || VENU.test(t) || ARGENT.test(t)) || PERMIS.test(t) && doute ? 'lien' : BLOQUE.test(t) ? 'colis' : GAGNE.test(t) && /\d|euro|frais|lien|cliqu/.test(t) && !/combien|bourse|concours de/.test(t) ? 'gain'
    : recu && doute && VENU.test(t) && !CHEZ_ELLE.test(t) && (ARGENT.test(t) || LIEN.test(t)) ? 'lien' : /(?<![a-z])(?:arnaque|phishing|escroquerie|hameconnage)(?![a-z])/.test(t) && doute && recu ? 'lien' : null;
  return sorte && FAIT.test(t) && !/(?:j'?ai|g) (?:deja |bien )?(?:recu|gagn)/.test(t) ? 'deja' : sorte;
}
const DIRE = {
  code: 'Stop, ne donne pas ce code. C’est très probablement une arnaque.\n\nUne vraie banque, un vrai livreur ou un vrai service ne te demande jamais un code reçu par SMS, un mot de passe ou le numéro de ta carte. Avec ce code, la personne peut vider ton compte.\n\n- **Au téléphone :** raccroche, même si elle insiste.\n- **Pour vérifier :** appelle toi-même ta banque, au numéro écrit au dos de ta carte.',
  gain: 'Ne paie rien, c’est très probablement une arnaque.\n\nOn ne paie jamais pour recevoir un gain, un héritage ou un prêt. Après ces « frais », ils en demanderont d’autres, et l’argent promis n’arrive jamais.\n\n- **Maintenant :** ne réponds plus, et bloque le numéro.\n- **Jamais :** ta carte, ta pièce d’identité ou un code.',
  colis: 'Ne clique pas et ne paie pas : c’est très probablement une arnaque.\n\nLe petit montant sert à récupérer le numéro de ta carte.\n\n- **Pour vérifier :** va toi-même sur le site du livreur ou du service, sans passer par le lien, avec ton numéro de suivi.\n- **Ensuite :** efface le message et bloque l’expéditeur.',
  support: 'Raccroche, c’est très probablement une arnaque.\n\nMicrosoft et les autres n’appellent jamais les gens pour un virus. Ils veulent prendre la main sur ton ordinateur, puis te faire payer.\n\n- **N’installe rien** de ce qu’on te demande au téléphone.\n- **Si c’est déjà installé :** coupe internet et dis-le-moi, je regarde ton ordinateur avec toi.',
  lien: 'Ne clique pas et ne paie rien : ça ressemble beaucoup à une arnaque.\n\nUn inconnu qui parle d’argent, d’un code ou d’un lien, et qui te presse, c’est le signe habituel.\n\n- **Si le message vient d’un proche :** appelle-le, son compte est peut-être piraté.\n- **Sinon :** ne réponds pas, bloque le numéro et efface le message.\n\nTu peux me coller le message ici, sans ton code ni ton numéro de carte, et je te dis ce que j’en pense.',
  deja: 'On agit vite, et ça peut encore se rattraper.\n\n1. **Appelle ta banque** tout de suite, au numéro écrit au dos de ta carte, et demande de bloquer la carte et les paiements.\n2. **Change ton mot de passe** du compte concerné, et celui de ta boîte mail si c’est le même.\n3. **Garde les preuves :** le message, le numéro, l’heure et le montant.\n4. **Porte plainte** à la police avec ces preuves : ta banque te les demandera souvent.\n\nNe réponds plus à la personne, même si elle propose de te rembourser.',
};
export function reponseArnaque(texte) { const s = quelleArnaque(texte); return s ? { texte: DIRE[s], humeur: 'explique', alerte: `arnaque-${s}`, ...(s === 'deja' ? {} : { choix: DEJA }) } : null; }
