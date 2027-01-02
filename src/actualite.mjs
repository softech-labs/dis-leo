// Questions d'actualité : Léo cherche d'office, sans laisser le cerveau répondre de mémoire.
// Pourquoi : la mémoire d'un cerveau s'arrête à la date de son entraînement. À « quoi de neuf en IA ces derniers temps ? »,
// un petit cerveau local (qwen3:4b) répondait de mémoire, vaguement, même avec des sources sous les yeux.
//
// - typeDeQuestion(texte)   : « nouvelles » (ce qui vient de se passer), « valable » (ce qui est ouvert, en vigueur ou vrai
//                             aujourd'hui) ou null. Règle fixe, sans réseau ni IA, français et anglais. La différence :
//                             pour une nouvelle, la date de PUBLICATION compte ; pour ce qui est valable, une page publiée il y a
//                             six mois peut être la bonne réponse : ce sont les dates limites qui comptent (validite.mjs).
// - estActualite, estValable : les deux réponses possibles, en oui ou non.
// - requeteValable(texte)   : la phrase nettoyée pour chercher ce qui est valable (« bourses d'études ouvertes en Belgique »).
// - requeteActualite(texte) : la phrase nettoyée pour le moteur (« quoi de neuf ces derniers temps sur l'IA ? » → « l'IA »).
// - dateDePage(html, url)   : la date de publication d'une page (balises meta, JSON-LD, <time>, adresse /2026/12/15/).
// - estRecente(date)        : publiée il y a moins d'un mois (31 jours).
// - dateFr(date)            : « 15 décembre 2026 ».
// La recherche elle-même (5 pages lues, tri par date) est dans recherche.mjs (rechercheActualite).
import { parleDeLeo, sansAppel, questionMonde } from './sources.mjs';

export const JOURS_RECENT = 31;
export const PLUS_SIMPLE = 'Explique plus simplement'; // le bouton sous une réponse d'actualité sourcée (reflexion.mjs)
export const EN_ANIMATION = 'Explication animée détaillée'; // le bouton sous une réponse sourcée : un dessin animé, étape par étape (animation/atelier.mjs). « Montre-moi en animation », tapé, marche toujours.
export const RIEN_DE_RECENT = 'Je n’ai trouvé aucune nouvelle de moins d’un mois que j’ai pu lire et vérifier sur ce sujet. Je préfère te le dire plutôt que de te répondre de mémoire : ma mémoire s’arrête à la date de mon entraînement. Tu peux préciser le sujet (un nom, un produit, un pays) ou réessayer dans un moment.';

const B = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])';
const re = s => new RegExp(`${B}(?:${s})${E}`, 'iu');

// Indices FORTS : à eux seuls, ils disent « je veux du récent ».
// « quoi de neuf » seul est un bonjour (« salut, quoi de neuf ? ») : il lui faut un sujet (« quoi de neuf en IA »).
const FORT = re([
  'quoi de neuf (?:en|sur|dans|du|de|d|des|c[oô]t[ée]|chez|avec|au|aux|[àa])',
  'actus?', 'actualit[ée]s?', 'nouveaut[ée]s?', 'news', 'infos? du jour',
  '(?:derni[eè]res|les|quelles|des) nouvelles',
  '(?:ces|les) derniers? (?:temps|jours|semaines|mois|heures)', 'dernier temps',
  'derni(?:er|[eè]re)s? (?:nouvelles|infos?|informations?|annonces?|sorties?|versions?|tendances?|avanc[ée]es?|actus?|actualit[ée]s?|mises? [àa] jour|r[ée]sultats?|[ée]volutions?|d[ée]couvertes?|innovations?|mod[eè]les?|progr[eè]s)',
  'derni[eè]rement', 'r[ée]cemment', 'r[ée]cents?', 'r[ée]centes?',
  'cette semaine', 'ce mois(?:-ci| ci)?', 'cette ann[ée]e', 'ce week-?end',
  // anglais
  'what.?s new (?:in|with|on|about|at)', 'latest', 'recent(?:ly)?', 'lately', 'this (?:week|month|year)', 'these days', 'nowadays',
  '(?:past|last) (?:few )?(?:days|weeks|months)', 'breaking',
].join('|'));
// Des nouvelles demandées en toutes lettres : même « les nouvelles des bourses ouvertes » veut du récent.
const NOUVELLE_DITE = re([
  'quoi de neuf (?:en|sur|dans|du|de|d|des|c[oô]t[ée]|chez|avec|au|aux|[àa])', 'actus?', 'actualit[ée]s?', 'nouveaut[ée]s?', 'news', 'infos? du jour',
  '(?:derni[eè]res|les|quelles|des) nouvelles', 'what.?s new (?:in|with|on|about|at)', 'breaking',
].join('|'));
// Un ÉVÉNEMENT (quelque chose s'est passé, un résultat du jour) : dans une vraie question, c'est une nouvelle.
const EVENEMENT = re([
  'hier', 'avant-?hier', 'cette nuit',
  's.est pass[ée]e?s?', 's.est-il pass[ée]', 'se passe(?:-t-il)?', 'y a-t-il eu', 'depuis (?:un|une|quelques) (?:mois|semaines?|jours)', 'tendances? actuelles?',
  '[ée]lections?', 'scrutin', 'pr[ée]sidentielles?', 'l[ée]gislatives?', 'tirage', 'loto',
  'r[ée]sultats? (?:du|des|de la|de l) ?(?:match|matchs|[ée]lections?|vote|bac|concours|loto|tirage|championnat)',
  '(?:score|classement) (?:du|de la|des|de l)', 'cours (?:du|de la|de l) ?(?:bitcoin|dollar|euro|naira|franc|or|p[ée]trole|baril|bourse)',
  // anglais
  'yesterday', 'what happened', 'going on', 'elections?', 'lottery', 'stock price',
].join('|'));
// « en ce moment », « aujourd'hui » : un simple repère de temps. Seul, il ne dit pas « nouvelle » : « quelles bourses sont
// ouvertes en ce moment ? » demande un ÉTAT, « qui a gagné aujourd'hui ? » un événement. C'est le verbe qui tranche (PASSE).
// Ce qui change chaque jour (cours, météo, match, grève…) : une page du jour ou rien, comme une nouvelle.
const DU_JOUR = re('(?:prix|valeur|taux) (?:du|de la|de l|des) ?(?:bitcoin|btc|ethereum|cryptos?|dollar|euro|naira|franc|yuan|livre|or|p[ée]trole|baril|actions?|change)|taux de change|m[ée]t[ée]o|quel temps|matchs?|situation|gr[èe]ves?|trafic|bouchons|exchange rate|weather|bitcoin price|price of (?:bitcoin|gold|oil)');
const MAINTENANT = re('en ce moment(?: m[êe]me)?|actuellement|aujourd.?hui|maintenant|ce soir|ce matin|[àa] l.heure actuelle|[àa] pr[ée]sent|ces jours-ci|today|right now|current(?:ly)?|tonight|at the moment|as of now');
// Le passé composé d'un événement : « a gagné », « ont annoncé », « est sorti », « has won ». « Est ouvert », « est fermé » restent des états.
const PASSE = new RegExp(`${B}(?:(?:a|ont|a-t-(?:il|elle|on)|ont-(?:ils|elles)) (?:[ée]t[ée] )?(?:\\p{L}{2,}[ée](?:e|s|es)?|eu|fait|dit|pris|mis|perdu|vendu|re[çc]u|ouvert|sorti|fini|choisi|[ée]lu|battu|permis|promis|sign[ée]|construit|produit)|(?:est|sont|s.est|se sont) (?:sortie?s?|arriv[ée]e?s?|morte?s?|d[ée]c[ée]d[ée]e?s?|n[ée]e?s?|devenue?s?|partie?s?|tomb[ée]e?s?|[ée]lue?s?|nomm[ée]e?s?|produite?s?)|(?:has|have) \\p{L}+(?:ed|en|won|n|t)|did|died|won|happened|released|announced)${E}`, 'iu');
// « Comment évolue l'IA en ce moment ? » : ce qui change, donc des nouvelles.
const EVOLUE = /(?<![\p{L}])[ée]volu/iu;
// L'ÉTAT demandé (ouvert, en vigueur, encore possible, une date limite) : des mots sur la VALIDITÉ, jamais sur le sujet
// (bourse, visa, concours, loi, magasin… : Léo n'a pas besoin d'en connaître la liste).
const ETAT = re([
  '(?<!source |code |sources |esprit |plaie |c[oœ]e?ur |ciel |lettre |bouche |yeux |portes? |\\ba |\\bont )ouvert(?:e|s|es)?(?! source| d.esprit)', 'en vigueur', '(?:encore|toujours) (?:valables?|valides?|possibles?|ouverte?s?|disponibles?|autoris[ée]e?s?|temps|d.actualit[ée]|en cours)',
  '(?:peux|peut|puis-je|peut-on|pouvons|can (?:i|we|you)) (?:encore|toujours|still)', 'dates? limites?', '[ée]ch[ée]ances?', 'jusqu.[àa] quand', 'jusqu.[àa] quelle (?:date|heure)', '(?:date|heure)s? de cl[ôo]ture', 'fin des (?:inscriptions|candidatures|d[ée]p[ôo]ts)', 'quand (?:ouvre|ouvrent|ferme|ferment)', '(?:ouvre|ouvrent|ferme|ferment) (?:[àa] quelle heure|quand)',
  'appels? (?:[àa]|d) ?(?:projets?|candidatures?|offres|manifestations?|communications?|contributions?)', 'conditions? (?:d.(?:obtention|admission|acc[èe]s|[ée]ligibilit[ée]|entr[ée]e|attribution)|pour (?:avoir|obtenir|demander|entrer|postuler|b[ée]n[ée]ficier|recevoir))',
  '(?:ai-je|a-t-on|as-t-on|on a|j.ai|avons-nous) (?:encore |toujours )?(?:le )?droit',
  '[ée]ligibles?',
].join('|'));
// En anglais seulement (« explique-moi la fonction open en Python » n'est pas une question sur ce qui est ouvert).
const ETAT_EN = re([
  '(?<!open )open(?![- ]?(?:source|ai|data|office|air|weights?|router|street))', 'deadlines?', 'closing dates?', 'in force', 'still (?:valid|open|available|possible|allowed|accepting)', 'accepting applications?', 'eligible', 'eligibility', 'call for (?:applications?|proposals?|papers?)',
].join('|'));
// Ouvert, encore possible, une date limite : Léo doit alors dire, pour chaque chose, « ouvert », « fermé » ou « à confirmer ».
// (« Qui est le président actuellement ? » demande aussi ce qui est vrai aujourd'hui, mais rien n'y ouvre ni n'y ferme.)
const OUVERTURE = re('ouvert(?:e|s|es)?|ferm[ée]e?s?|encore|toujours|dates? limites?|[ée]ch[ée]ances?|jusqu.[àa] quand|jusqu.[àa] quelle (?:date|heure)|cl[ôo]tur\\p{L}*|fin des \\p{L}+|appels? (?:[àa]|d) ?\\p{L}+|open|deadlines?|closing dates?|still|accepting|call for \\p{L}+');
// « Quels fichiers sont ouverts ? » : son ordinateur, pas le monde.
// Une date limite à lui (projet, dette, client), une PR, un téléchargement : pas le monde non plus.
const OBJET_PC = re('logiciels?|wi-?fi|bluetooth|spotify|chrome|firefox|whatsapp|word|excel|vs ?code|pr|pull requests?|issues?|tickets?|branches?|discussions?|r[ée]unions?|d[ée]sinstall\\p{L}*|installation|dettes?|loyers?|devis|(?:du|le|au|ce) (?:projet|client|contrat)|fichiers?|fen[êe]tres?|onglets?|ports?|sessions?|terminal|navigateur|files?|windows?|tabs?');

// Une vraie question ou une demande d'information.
const QUESTION = /\?\s*$|^\s*(?:qui|que|quoi|quel(?:le)?s?|quand|o[uù]|comment|combien|pourquoi|est-ce|y a-t-il|qu.est|c.est quoi|dis[- ]moi|donne[- ]moi|raconte[- ]moi|parle[- ]moi|explique[- ]moi|informe[- ]moi|fais[- ]moi le point|r[ée]sume|cherche|trouve|who|what|when|where|how|why|is|are|did|does|tell me|give me|any)(?![\p{L}])|(?:je veux|j.aimerais|je voudrais|je cherche) (?:savoir|conna[iî]tre|les|des|un point|le point)/iu;
// Ses affaires à lui (« quoi de neuf dans mes mails ») : jamais sur le web.
const A_MOI = re('mes|mon|ma|nos|notre|my|mine|our');
// Ses affaires dans Léo (« ce qui m'attend sur le tableau aujourd'hui ») et son PC (« état du disque en ce moment ? ») :
// Léo répond lui-même, sans le web.
const PERSO = re('m.attend|me concerne|d[ée]pens\\p{L}*|budgets?|factures?|rapports?|soldes?|tableau|cartes?|d[ée]cisions?|rappels?|t[aâ]ches?|agenda|planning|emploi du temps|mails?|e-?mails?|courriels?|messages?|inbox|calendar|reminders?|tasks?|routines?|disques?|stockage|(?:place|espace) libre|ram|m[ée]moire vive|processeur|cpu|batterie|t[ée]l[ée]chargements|corbeille|applis?|programmes? ouverts?|pc|ordi(?:nateur)?|disk space|battery');
const SUR_MON_PC = re('(?:mon|ma|mes) (?:fichiers?|dossiers?|pc|ordi(?:nateur)?|disque)');
// Une demande d'écriture ou d'action (« écris un poème sur 2026 », « trie les mails récents ») : ce n'est pas une question d'actualité.
const ORDRE = /^\s*(?:[ée]cri[st]?|r[ée]dige|traduis|corrige|reformule|invente|imagine|calcule|range|trie|nettoie|supprime|efface|vide|d[ée]place|organise|cr[ée]e|programme|rappelle|planifie|envoie|publie|ouvre|lance|installe|montre|affiche|liste|exporte|fais|mets|bilan|sant[ée]|write|translate|draft|compose|create|remind|send|delete|open)(?![\p{L}])/iu;
const A_TOI = re('tu|te|toi|tes|ton|ta|vous|vos|votre|you|your|l[ée]o');
// Les tournures qui s'adressent à Léo pour demander une info (« tu sais ce qui s'est passé hier ? ») ne font pas une question SUR lui.
const DEMANDE_A_TOI = /(?:est-ce que |est ce que )?(?:tu sais|tu peux(?: me dire)?|peux-tu(?: me dire)?|pourrais-tu|tu pourrais|tu connais|tu as vu|tu as entendu|as-tu vu|can you(?: tell me)?|could you|do you know)(?![\p{L}])/giu;
// Une salutation ou un merci en tête.
const SALUT = /^\s*(?:salut|bonjour|bonsoir|coucou|hello|hey|yo|cc|merci|super|cool|ok|d.accord|top|g[ée]nial|parfait|thanks|thank you|[çc]a va)(?![\p{L}])/iu;
// Le bavardage : l'heure ou la date du jour, « quoi de neuf » + un simple mot de temps.
const BAVARDAGE = /quelle heure|quel jour (?:sommes|on est|est-on)|on est quel jour|quelle date (?:sommes|on est)|what time is it|what day is (?:it|today)|^\s*(?:(?:salut|bonjour|hey|coucou|hello)[\s,!]+)?quoi de neuf(?:\s+(?:aujourd.?hui|ce matin|ce soir|cette semaine|ici|de bon))?\s*[?!.]*\s*$/iu;
const JE = /(?:^|[\s,;])(?:j[’']|je\s|ai-je|suis-je)/iu;
const DEMANDE_INFO = /(?:je veux|j.aimerais|je voudrais|je cherche|j.ai besoin d) (?:savoir|conna[iî]tre|les|des|un point|le point|d.un point)/iu;

// L'année en cours ou la précédente citée (« en 2026 ») compte comme un indice fort.
function anneeRecente(t, maintenant) {
  const a = maintenant.getFullYear();
  return [...t.matchAll(/(?<![\p{N}])(20\d\d)(?![\p{N}])/gu)].some(m => Number(m[1]) >= a - 1 && Number(m[1]) <= a + 1);
}

// Ce qu'il demande pour lui au monde entier (« je cherche une bourse encore ouverte », « est-ce que je peux encore m'inscrire à… ? ») :
// permis pour une question de validité. Ses propres papiers (« mon visa est encore valable ? ») restent chez lui (A_MOI).
// Un ordre à Léo, un rappel, une routine : jamais une recherche sur ce qui est ouvert.
const ORDRE_LEO = /^\s*(?:note|ajoute|prends|surveille|pr[ée]viens|avertis|aide|annule|n.oublie|pr[ée]pare|garde|retiens|add|note|watch|notify|help|cancel|save|remember)(?![\p{L}])|(?<![\p{L}])(?:chaque|tou(?:s|tes) les|every) (?:jours?|matins?|soirs?|semaines?|mois|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?|dimanches?|day|week|month|morning|\p{L}+day)(?![\p{L}])/iu;
const DEMANDE_JE = /(?:je (?:cherche|veux|voudrais)|est-ce que je (?:peux|dois)|j.aimerais|j.ai besoin|puis-je|dois-je|ai-je (?:encore |toujours )?(?:le )?droit|can i|i need|i.m looking for|i want)(?![\p{L}])/iu;
// Une phrase qui affirme (« la boutique est ouverte ») n'est pas une question.
const AFFIRME = /(?<![\p{L}])(?:est|sont|[ée]tait|sera|seront|c.est|is|are|was)(?![\p{L}])/iu;

// « Il y a des bourses pour étudier au Canada » : ce qui existe change chaque mois, un cerveau n'en sait rien.
const OFFRE = /(?<![\p{L}])(?:(?:il )?y[- ]a(?:[- ]t[- ]il)?|existe[- ]t[- ]il|est[- ]ce qu.il existe)\s+(?:encore |toujours )?(?:des|une?|quelles?|d.autres)\s+(?:\p{L}+ )?(?:bourses?|aides? (?:pour|[àa])|subventions?|concours|stages?|formations? gratuites?|appels? [àa] projets?)(?![\p{L}])/iu;
// « Voilà mon problème. Le concours est ouvert ? » : la question est dans la dernière phrase, le début la cachait.
const finDe = texte => { const b = String(texte || '').split(/(?<=[.!?…])\s+/u).filter(x => /\p{L}{3}/u.test(x)); return b.length > 1 && b.at(-1).length > 14 ? b.at(-1) : null; };
export function typeDeQuestion(texte, o = {}) { const n = typeDUnePhrase(texte, o); if (n) return n; const fin = finDe(texte); return fin && typeDUnePhrase(fin, o) === 'valable' ? 'valable' : null; }
function typeDUnePhrase(texte, { maintenant = new Date() } = {}) {
  const t = sansAppel(texte).trim();
  if (t.length < 4 || t.length > 600) return null;
  // « Montre-moi les concours ouverts » : montrer, c'est chercher, quand il s'agit de ce qui est ouvert dans le monde.
  const montrer = /^\s*(?:montre|affiche|liste)(?![\p{L}])/iu.test(t) && ETAT.test(t) && !OBJET_PC.test(t) && !/^\s*\p{L}+(?:[- ]moi)?\s+(?:l[ea]s?|toutes les|tous les)?\s*(?:applications|projets|connexions|comptes|programmes)(?![\p{L}])/iu.test(t);
  if ((ORDRE.test(t) && !montrer) || A_MOI.test(t) || PERSO.test(t) || SUR_MON_PC.test(t) || parleDeLeo(t)) return null;
  if (BAVARDAGE.test(t)) return null;
  // « qu'est-ce que tu as fait récemment ? », « dernière version de Léo ? » : une question sur Léo, pas sur le monde.
  if (A_TOI.test(t.replace(DEMANDE_A_TOI, ' '))) return null;
  const etat = (ETAT.test(t) || OFFRE.test(t) || (langue(t) === 'en' && ETAT_EN.test(t))) && !OBJET_PC.test(t) && !ORDRE_LEO.test(t) && !/^\s*(?:pourquoi|why)(?![\p{L}])/iu.test(t);
  // « récemment j'ai acheté un PC », « qu'est-ce que j'ai dépensé ce mois-ci ? » : il parle de lui. Seul « je veux savoir… » demande une info.
  if (JE.test(t) && !DEMANDE_INFO.test(t) && !(etat && DEMANDE_JE.test(t))) return null;
  const question = montrer || QUESTION.test(t.replace(SALUT, '').replace(/^[\s,!.]+/, '')) || (etat && DEMANDE_JE.test(t));
  // Une salutation ou un merci en tête (« bonjour, il fait beau aujourd'hui ? ») : seulement avec une vraie demande.
  if (SALUT.test(t) && !etat && !(question && FORT.test(t))) return null;
  if (NOUVELLE_DITE.test(t)) return 'nouvelles';
  // Ce qui est ouvert ou en vigueur : une question, ou juste le sujet (« bourses ouvertes en Belgique »).
  if (etat && (question || (!AFFIRME.test(t) && t.split(/\s+/).length <= 12)) && motsUtiles(t) > 0) return 'valable';
  if (FORT.test(t)) return 'nouvelles';
  if (!question) return null;
  if (EVENEMENT.test(t) || (DU_JOUR.test(t) && MAINTENANT.test(t))) return 'nouvelles';
  if (MAINTENANT.test(t) || anneeRecente(t, maintenant)) return PASSE.test(t) || EVOLUE.test(t) || /^\s*(?:pourquoi|why)(?![\p{L}])/iu.test(t) ? 'nouvelles' : (OBJET_PC.test(t) && !questionMonde(t)) || ORDRE_LEO.test(t) || !motsUtiles(t) ? null : 'valable';
  return null;
}
export const estActualite = (texte, opts) => typeDeQuestion(texte, opts) === 'nouvelles';
export const estValable = (texte, opts) => typeDeQuestion(texte, opts) === 'valable';
export const demandeOuverture = texte => OUVERTURE.test(sansAppel(texte));
// Reste-t-il un sujet une fois les mots de question et de temps retirés ? (« c'est ouvert en ce moment ? » : non)
const CREUX = re('programmes?|candidatures?|offres?|inscriptions?|programs?|applications?|est|sont|que|quoi|qui|quand|comment|combien|faire|fait|fais|on|il|elle|encore|toujours|temps|possible|peut|peux|est-ce|cela|what|who|when|how|can|still|now|time|there|the|are');
const motsUtiles = t => requeteValable(t).split(/\s+/).filter(m => !CREUX.test(m) && m.replace(/[^\p{L}\p{N}]/gu, '').length > 2 && !ETAT.test(m) && !ETAT_EN.test(m) && !MAINTENANT.test(m)).length;
// Un mot de temps ou l'année : « quelles offres sont ouvertes en ce moment ? ». Sans lui, une action que Léo a comprise à coup sûr
// (« trouve-moi un stage ouvert ») garde la main sur la recherche.
export const ditMaintenant = (texte, { maintenant = new Date() } = {}) => MAINTENANT.test(texte) || FORT.test(texte) || anneeRecente(texte, maintenant);

// Ce qu'on garde pour le moteur : le sujet, sans les mots qui disent seulement « du récent » (le moteur filtre déjà par date).
const BRUIT = [
  /quoi de neuf/giu, /c[’']est(?: quoi)?/giu, /qu[’']est-ce (?:qui|que)/giu, /est-ce que/giu, /(?:ces|les) derniers? (?:temps|jours|semaines|mois)/giu,
  /dernier temps/giu, /derni[eè]rement/giu, /r[ée]cemment/giu, /en ce moment/giu, /actuellement/giu, /aujourd[’']?hui/giu,
  /dis[- ]moi|donne[- ]moi|raconte[- ]moi|parle[- ]moi|informe[- ]moi|explique[- ]moi|fais[- ]moi le point|tu sais|tu peux|sur ?tout|surtout|en particulier/giu, /quelles? sont les/giu, /y a-t-il/giu,
  /what[’']?s new|these days|lately|recently|nowadays|tell me|give me/giu, /(?<![\p{L}])(?:les |des )?(?:derni[eè]res? )?(?:actus?|actualit[ée]s?|nouvelles|nouveaut[ée]s?|news|latest)(?![\p{L}])/giu, /[?!«»"]|\.(?=\s|$)/g,
];
const BORDS = /^(?:sur|en|dans|de|du|des|d[’']|le|la|les|l[’']|c[oô]t[ée]|[àa] propos (?:de|d[’'])|concernant|pour|au|aux|[àa]|about|in|on|with|of|et|,)\s+/iu;
export function requeteActualite(texte) {
  let t = sansAppel(texte);
  for (const r of BRUIT) t = t.replace(r, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4 && BORDS.test(t); i++) t = t.replace(BORDS, '').trim();
  return (t.length >= 2 ? t : sansAppel(texte).replace(/[?!]/g, '').trim()).slice(0, 160);
}

// Même idée pour ce qui est valable : on garde « ouvertes » (le moteur s'en sert), on retire l'habillage et « en ce moment ».
const BRUIT_VALABLE = [
  /(?<![\p{L}])est[- ]ce qu(?:e(?![\p{L}])|[’' ])\s*(?:il|elle|on|y)?(?: y)?(?: a(?: encore| toujours)?(?: des| une?| du| de la)?(?![\p{L}]))?/giu,
  /^\s*(?:(?:alors|bon|ok|stp|et)[\s,]+)*(?:regarde[rz]?|montre[rz]?|v[ée]rifie[rz]?|liste[rz]?|trouve[rz]?|cherche[rz]?|recherche[rz]?|donne[rz]?|dis|vois|voir)(?:[- ](?:moi|nous|voir))?(?: (?:s.il y a|si|quoi comme))?(?= )/iu, /qu[’']est-ce qu[ie’'] ?/giu, /(?:peux-tu|tu peux|pourrais-tu|tu pourrais)(?: me)?(?: dire| trouver| donner| chercher)?/giu, /tu (?:sais|connais)/giu, /(?<![\p{L}])(?:je peux|puis-je|peut-on|can (?:i|we))(?= (?:encore|toujours|still))/giu,
  /(?:dis|donne|trouve|cherche|parle|explique|informe)[- ]moi/giu, /(?<![\p{L}])(?:je (?:cherche|veux|voudrais)(?: savoir| conna[iî]tre)?|j[’']aimerais(?: savoir| conna[iî]tre)?|j[’']ai besoin d[e’'])(?![\p{L}])/giu,
  /(?<![\p{L}])quel(?:le)?s? (?:sont|est|[ée]taient) (?:les |la |le |l[’'])?/giu, /(?<![\p{L}])quel(?:le)?s?(?! temps)(?![\p{L}])/giu, /(?<![\p{L}])y a-t-il(?: encore)?(?: des| une?)?(?![\p{L}])/giu, /(?<![\p{L}])il y a (?:quoi comme |des )?/giu,
  /en ce moment(?: m[êe]me)?|actuellement|aujourd[’']?hui|(?<![\p{L}])maintenant(?![\p{L}])|[àa] l[’']heure actuelle|ces jours-ci/giu, /(?<![\p{L}])(?:sont|est)(?= (?:encore |toujours )?(?:ouvert|ferm|en vigueur|valable|valide))/giu,
  /(?<![\p{L}])(?:what|which)(?: (?:are|is))?(?: the)?(?![\p{L}])/giu, /(?<![\p{L}])(?:are|is) there(?: any)?(?![\p{L}])/giu, /(?<![\p{L}])(?:currently|right now|at the moment|today|as of now)(?![\p{L}])/giu, /(?<![\p{L}])(?:are|is)(?=\s+(?:still\s+|now\s+)?(?:open|valid|available|in force))/giu, /^\s*(?:is|are) (?:the )?/iu,
  /(?:can you|could you)(?: tell me| find)?|do you know|tell me|find me|i(?:[’']m| am) looking for|i need/giu, /(?<![\p{L}])(?:stp|svp|please|s[’']il te pla[iî]t)(?![\p{L}])/giu, /[?!«»"]|\.(?=\s|$)/g,
];
export function requeteValable(texte) {
  { const fin = finDe(texte); if (fin && !typeDUnePhrase(texte) && typeDUnePhrase(fin)) texte = fin; }
  let t = sansAppel(texte).replace(SALUT, '').replace(/^[\s,!.]+/, '');
  for (const r of BRUIT_VALABLE) t = t.replace(r, ' ');
  t = t.replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4 && BORDS.test(t); i++) t = t.replace(BORDS, '').trim();
  return (t.length >= 2 ? t : sansAppel(texte).replace(/[?!]/g, '').trim()).slice(0, 160);
}

// La langue de la question, pour la requête du moteur (« AI news », pas « AI actualités »).
const FR = /[àâçéèêëîïôûùœ]|(?<![\p{L}])(?:le|la|les|des|du|de|quoi|quel(?:le)?s?|est|sur|en|qui|que|ce|cette|dans|nouvelles)(?![\p{L}])/iu;
export const langue = texte => (FR.test(sansAppel(texte)) ? 'fr' : 'en');

// ---------- Dates ----------
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const dateFr = d => `${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
export const moisFr = d => `${MOIS[d.getMonth()]} ${d.getFullYear()}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const moisEn = d => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

// Une date lisible, ni avant 2000, ni plus de 2 jours dans le futur.
export function lireDate(v, maintenant = new Date()) {
  const s = String(v ?? '').trim();
  if (!s || s.length > 40) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00Z`) : new Date(s);
  const t = d.getTime();
  if (!Number.isFinite(t) || d.getUTCFullYear() < 2000 || t > maintenant.getTime() + 2 * 86_400_000) return null;
  return d;
}

// Les noms qui disent vraiment « publié le », puis les noms génériques (« date »), moins sûrs.
const NOMS_PUBLIE = new Set(['article:published_time', 'og:published_time', 'og:article:published_time', 'datepublished', 'publishdate', 'publish-date', 'publish_date',
  'published_date', 'published-date', 'pubdate', 'dc.date.issued', 'sailthru.date', 'parsely-pub-date', 'article.published']);
const NOMS_GENERIQUES = new Set(['date', 'dc.date', 'dcterms.date', 'dcterms.created']);
// La date de publication d'une page, ou null. Seulement la publication (pas la « mise à jour », qui rajeunit une vieille page).
// <time> n'est lu que dans <article> (en haut de page, c'est souvent l'horloge du jour).
export function dateDePage(html, url = '', maintenant = new Date()) {
  const h = String(html || '').slice(0, 300_000);
  const metas = [];
  for (const m of h.matchAll(/<meta\b[^>]{0,600}>/gi)) {
    const attr = k => new RegExp(`\\b${k}\\s*=\\s*(["'])(.{0,200}?)\\1`, 'i').exec(m[0])?.[2];
    metas.push({ nom: (attr('property') || attr('name') || attr('itemprop') || '').toLowerCase(), valeur: attr('content') });
  }
  for (const x of metas) if (NOMS_PUBLIE.has(x.nom)) { const d = lireDate(x.valeur, maintenant); if (d) return d; }
  const ld = /"datePublished"\s*:\s*"([^"]{8,40})"/i.exec(h);
  if (ld) { const d = lireDate(ld[1], maintenant); if (d) return d; }
  for (const x of metas) if (NOMS_GENERIQUES.has(x.nom)) { const d = lireDate(x.valeur, maintenant); if (d) return d; }
  const debut = h.search(/<article\b/i);
  if (debut >= 0) {
    const tm = /<time\b[^>]{0,300}?\bdatetime\s*=\s*(["'])(.{0,60}?)\1/i.exec(h.slice(debut, debut + 50_000));
    if (tm) { const d = lireDate(tm[2], maintenant); if (d) return d; }
  }
  const u = /\/(20\d\d)[/-](\d{1,2})[/-](\d{1,2})(?:[/-]|$)/.exec(String(url || ''));
  if (u) { const d = lireDate(`${u[1]}-${u[2].padStart(2, '0')}-${u[3].padStart(2, '0')}`, maintenant); if (d) return d; }
  return null;
}

// L'image d'aperçu que la page donne pour les partages (og:image, twitter:image) : une adresse https complète, sinon null.
// Elle n'est jamais recopiée : Léo la montre en petit, à côté du lien, chargée depuis le site par Léo lui-même.
const NOMS_IMAGE = ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src'];
export function imageDePage(html, url = '') {
  const h = String(html || '').slice(0, 300_000);
  const trouvees = new Map();
  for (const m of h.matchAll(/<meta\b[^>]{0,600}>/gi)) {
    const attr = k => new RegExp(`\\b${k}\\s*=\\s*(["'])(.{0,2000}?)\\1`, 'i').exec(m[0])?.[2];
    const nom = (attr('property') || attr('name') || '').toLowerCase();
    if (NOMS_IMAGE.includes(nom) && !trouvees.has(nom)) trouvees.set(nom, attr('content'));
  }
  for (const nom of NOMS_IMAGE) {
    const v = String(trouvees.get(nom) || '').replace(/&amp;/g, '&').trim();
    if (!v) continue;
    let abs; try { abs = new URL(v, url || undefined).href; } catch { continue; }
    if (/^https:\/\//i.test(abs) && abs.length <= 2000) return abs;
  }
  return null;
}

// Deux dates (la page et le moteur) : on garde la plus ancienne, la plus prudente.
export const plusAncienne = (a, b) => (a && b ? (a < b ? a : b) : a || b || null);

export function estRecente(date, maintenant = new Date(), jours = JOURS_RECENT) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return false;
  const age = maintenant.getTime() - date.getTime();
  return age <= jours * 86_400_000 && age >= -2 * 86_400_000;
}
