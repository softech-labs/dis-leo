// Quatre demandes que les gens tapent à Léo de cent façons, souvent en abrégé : ce qu'il lui manque, ce qu'il coûte, ce qu'il a à faire,
// et l'aide pour réviser. La phrase est lue au son (« c kil te fo », « c payan », « tu fé koi »), puis par familles :
// de qui on parle (Léo, moi, un objet), et de quoi. Une phrase qui parle d'autre chose (« ton frigo », « mon CV ») n'y entre pas.
import { auPropre } from '../gardes.mjs';

const SONS = [
  [/\b(?:se|ce|c|s)\s*(?:qu?|k)\s*(?:il|i|y)\b|\b(?:s|c)kil\b/g, 'ce qu il'], [/\b(?:s|c|se|ce)\s?(?:ke|que|q|k)\b/g, 'ce que'], [/\bkil\b/g, 'qu il'], [/\bkon\b/g, 'qu on'], [/\b(?:ke|k|q|qe)\b/g, 'que'], [/\bs(?:k|qu?) tu\b|\b(?:sk|squ|ck|cke)tu\b/g, 'ce que tu'],
  [/\b(?:keske|kesk|qesque|qu est ce que?|qu est ceque|kes ke)\b/g, 'qu est ce que'], [/\b(?:koi|quoa|kwa|koa)\b/g, 'quoi'], [/\b(?:kestion|kesion|question|qestion)s?\b/g, 'questions'], [/\b(?:kan|kand|qand)\b/g, 'quand'],
  [/\b(?:fo|fau|faux|faud?t|fot)\b/g, 'faut'], [/\bfaudrai[st]?\b/g, 'faudrait'], [/\b(?:manke?|mank|manques|manquent|manqe)\b/g, 'manque'], [/\b(?:tou|tt|tous|toute?s?)\b/g, 'tout'], [/\b(?:fe|fai|fais|fait|fés)\b/g, 'fais'],
  [/\b(?:payan|payent|paillant|payante?s?)\b/g, 'payant'], [/\b(?:gratos|gratis|gratui|gratuite?s?)\b/g, 'gratuit'], [/\b(?:cb|cmb|combi1|conbien|kombien|combiens?)\b/g, 'combien'], [/\b(?:coutes?|coutent|kout|coutera[st]?|couter)\b/g, 'coute'], [/\bpar moi\b/g, 'par mois'], [/\bd? ?ab(?:o|on|onn)e?e?m[ae]nt?s?\b/g, ' abonnement'], [/\b(?:peye|payer|paier|payes?|paie|paye|paies|payez)\b/g, 'payer'],
  [/\b(?:otl|outils?|outi|outill?age)\b/g, 'outil'], [/\b(?:logiciel+e?s?|logisiel)\b/g, 'logiciel'], [/\bprogram+e?s?\b/g, 'programme'], [/\bappli(?:cation)?s?\b|\bapps?\b/g, 'appli'], [/\b(?:truk|truc|trucs|machin|machins|chose|choses)\b/g, 'truc'], [/\be(?:k|q|qu)r?ip(?:e|er|es|ee|eur|eure?s)?\b/g, 'equipe'], [/\boutill?ee?s?\b/g, 'equipe'], [/\bnecess?aires?\b/g, 'necessaire'], [/\bbe(?:s|z)[wo]?(?:oi|w?i|oua)n\b|\bbeswin\b/g, 'besoin'],
  [/\b(?:taches?|tash|tach|taf|taff)\b/g, 'tache'], [/\bocc?upations?\b/g, 'occupation'], [/\bmom?en\b/g, 'moment'], [/\ben cours?\b|\bencours?\b/g, 'en cours'], [/\bfeux\b/g, 'feu'], [/\bboss(?:e|es|er)?\b|\btravailles?\b/g, 'travailler'], [/\bdoi[st]?\b/g, 'dois'],
  [/\brev[iy](?:s|z)(?:e|er|es|é|ions?|ion|ons)?\b/g, 'reviser'], [/\bint?t?er+oges?\b|\binteroj\w*\b|\binterroger\b|\binterogé?\b/g, 'interroge'], [/\bexam(?:en|ens|s|in)?\b|\begzam\w*\b/g, 'examen'], [/\bcont?rol+es?\b/g, 'examen'], [/\b(?:interro|interros|partiels?|bts|bac|brevet|concour[st]?|permis|oral|cap|bep|master|diplome|epreuves?|kon?cour)\b/g, 'examen'], [/\bquiz+e?s?\b|\bkwiz\b/g, 'quiz'],
  [/\bt\s?utilis(?:er|é|e)\b|\btutilis(?:er|é|e)\b/g, 't utiliser'], [/\bt\s?aid(?:er|é|e)\b|\btaider\b/g, 't aider'], [/\b(?:pe|peu|peus|peut|peux)\b/g, 'peux'], [/\bestce\b/g, 'est ce'], [/\bpr\b/g, 'pour'], [/\bmwa\b/g, 'moi'], [/\bplu\b/g, 'plus'], [/\bvre\b/g, 'vrai'], [/\b(?:ma|la|en) licence\b(?! (?:de|d) )/g, 'mon examen'], [/\btarifaires?\b/g, 'tarif'], [/\bcouts?\b/g, 'coute'], [/\bto do(?: ?list)?\b|\btodo(?: ?list)?\b/g, 'todo'], [/\bou pa\b/g, 'ou pas'], [/\bta (?=(?:a faire|au programme|o programme|en cours|sur le feu|quoi a|tout ce|besoin)\b)/g, 'tu as '], [/\bt (?=en train)/g, 'tu es '],
];
export function auSon(texte) {
  let s = ` ${auPropre(texte).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ')} `;
  for (const [r, par] of SONS) s = s.replace(r, par);
  return s.replace(/\s+/g, ' ').trim();
}
const un = (...l) => new RegExp(l.map(x => `(?:${x})`).join('|'), 'u');

// ---------- 1. Ce qu'il manque à Léo ----------
const OUTIL = '(?:outil|logiciel|programme|appli|plugin|extension|truc|quelque truc|materiel|matos|equipement|module|donnees)';
const SUITE = String.raw`(?= *$| (?:ou|pour (?:t|m|nous) |pour (?:travailler|fonctionner|marcher|avancer|commencer|demarrer|tourner|bien|le boulot|ton|faire|etre|repondre)|sur (?:mon|ce) (?:pc|ordi)|leo|la|en plus|deja|maintenant|stp|svp))`;
const MANQUE = un(
  String.raw`\b(?:tu|t|vous) (?:as|a|avez) (?:deja |bien |vraiment )?tout (?:ce )?(?:que? |qu il |qui )?(?:il )?(?:te |t |vous )?faut${SUITE}`,
  String.raw`\b(?:il |y |i )?(?:te|t|vous) (?:en )?(?:manque|faut|faudrait)(?: (?:il|t il))? (?:pas |encore |vraiment )*(?:(?:un|une|des|de|d|quel|quels|le|les|autre|autres|nouveau|plus) )*(?:${OUTIL}|rien|quoi)`,
  String.raw`\b(?:il |y )?(?:te|t|vous) manque(?: quelque)? ?${SUITE}`,
  String.raw`\b(?:tu|vous) (?:ne |n )?manque (?:pas )?(?:de |d )?(?:rien|quelque truc|${OUTIL})`,
  String.raw`\b(?:tu as|as tu|t as|tu a|vous avez) (?:pas |encore )?(?:besoin|envie) (?:de |d )(?:(?:un|une|autre|nouveau) )*(?:rien|quoi|quelque truc|${OUTIL})`,
  String.raw`\b(?:quoi|que|quel|quels|qu est ce que)\b.*\b(?:tu as|as tu) besoin${SUITE}`,
  String.raw`\b(?:tu|t|vous) (?:es |est |etes )?(?:bien |assez |deja )?equipe${SUITE}`,
  String.raw`\b(?:tu|t|vous) (?:as|a|avez) (?:bien )?(?:tout )?(?:le |l |les )?(?:${OUTIL} )?(?:necessaire|matos|materiel|logiciel|outil)${SUITE}`,
  String.raw`\bmanque (?:t il|t y|il) (?:un|des|quelque) ?${OUTIL}(?! (?:sur|dans|a) (?:mon|ma|mes))`,
  String.raw`\b(?:faut|dois|doit)(?: il)?(?: on| je| qu on| que je)? (?:rajouter|ajouter|installer|t installer|telecharger|mettre|metre) (?:(?:un|une|des|d|autre|autres) )*${OUTIL}(?: en plus)?(?= *$| pour (?:toi|t |que tu))`,
);

// « Ton arsenal est complet ? », « tu es privé d'un composant ? », « tu galères par manque de ressources ? » : un manque, chez Léo, d'une chose technique.
const PIECES = String.raw`\b(?:outils?|logiciels?|briques?|composants?|modules?|ressources?|accessoires?|carences?|arsenal|attirail|inventaire|coffre a outil|boite a outil|kit|materiel|matos|equipements?|programme|appli|plugin|extensions?)\b`;
const LACUNE = /\bmanqu\w*|\bbesoins?\b|\bcarences?\b|\bcomplet\b|\bprive d\w*|\b(?:serais|es) prive\b/, CHEZ_LEO = /\b(?:te|tu|t|ton|ta|tes)\b/, CHEZ_MOI = /\b(?:me|mon|ma|mes|moi (?:il|j)|je (?:cherche|veux|voudrais)|j ai besoin|il me faut)\b(?! (?:demande|pose|dire|dis|dise|donner))/;

// ---------- 2. Ce que coûte Léo ----------
const SOUS = String.raw`\b(?:payant|gratuit|coute|payer|tarif|tarifs|prix|abonnement|thune|cher|facture|combien|raquer|licence)\b`;
const LUI = String.raw`\bt utiliser\b|\bde t avoir\b|\bavec toi\b|\bte parler\b|\b(?:ton|ta|tes) (?:truc|appli|ia|intelligence|services?|abonnement|logiciel|programme|utilisation|aide|licence|capacites|grille|tarifs?|prix|version)\b|\btu vaux\b|\bt acheter\b|\bt avoir\b|\btu (?:coute|es (?:gratuit|payant|cher)|fais payer|vas me)\b|\bt es (?:gratuit|payant)\b|\bce que tu fais\b|\b(?:ce|cette) (?:service|assistant|ia|appli|logiciel)\b|\bl utilisation\b|\bdis leo (?:est|coute|c est)\b|\bcombien (?:ca )?(?:coute|vaut)\b.*\bcomme toi\b|\bton (?:petit )?cerveau\b|\b(?:de|pour) (?:dis )?leo$`;
// Une question d'argent qui ne dit pas de quoi, au tout début d'une discussion : elle parle de Léo. Tous ses mots doivent être de cette liste.
const NUS = new Set('c est ca sa ce que combien coute payant gratuit payer ou pas vrai bon con mais non oui par mois an jour semaine le la les l du de d des tarif tarifs prix abonnement argent thune fric sous frais cher on me dit di je vais dois devoir faut faudra il va falloir pour continuer t utiliser tu ton truc stp svp au fait et un en euros fcfa vraiment tout completement qu si dis moi peux savoir quel quels sont'.split(' '));

// ---------- 3. Ce que Léo a à faire ----------
const TACHES = un(
  String.raw`\b(?:ta|tes|ton|vos|votre) (?:(?:liste|programme|planning|etat|bilan|detail|agenda) )?(?:de |des |d )?(?:prochaines? |autres? )?(?:tache|en cours|occupation|todo|to do|planning|programme(?= (?:de |du |d )|$))(?! menageres?)`,
  String.raw`\b(?:ce que|quoi|qu est ce que|liste|montre|dis)\b.*\btu (?:dois|as a|as encore a|vas devoir) faire${SUITE}`, String.raw`\btu dois faire quoi${SUITE}`, String.raw`\btu dois faire$`,
  String.raw`\btu (?:as|a) (?:quoi |encore )?(?:a faire|sur le feu|au programme|o programme|en cours|sur (?:ta liste|ton bloc|ton agenda))`,
  String.raw`\b(?:ta|tes|ton|vos|votre) (?:todo|agenda|emploi du temps|feuille de route|attributions?|missions?|corvees|calepin|carnet de (?:route|bord)|dossiers en cours|programme pour|programme (?:du|de la|d) )`,
  String.raw`\b(?:agenda|liste|programme|planning|detail) de tes (?:tache|occupation|attributions?|missions?|activites|travaux|projets)`,
  String.raw`\btu (?:dois|as a|vas) faire (?:avant|d ici|aujourd|demain|ce (?:soir|matin)|cette (?:semaine|journee)|ensuite|apres)`,
  String.raw`\btu (?:as|a) (?:comme|quoi comme) (?:boulot|tache|travail|programme)${SUITE}`,
  String.raw`\b(?:montre|voir|vois|liste|affiche|donne)\b.*\btache\b(?: (?:que|qu)? ?tu (?:as|a) (?:deja )?(?:fais|faite|planifie\p{L}*|prevu\p{L}*|programme\p{L}*|en cours)| (?:du jour|de la semaine|de leo|en cours))`,
  String.raw`\btu (?:es|est) en train de faire${SUITE}`, String.raw`\btu travailler sur quoi`, String.raw`\bsur quoi tu travailler`,
  String.raw`\b(?:ce que|quoi|qu est ce que)\b.*\btu fais en [sc]e moment|\btu fais quoi (?:en [sc]e moment|la|maintenant)\b`,
  String.raw`\bliste\b.*\bce que tu fais$|\bliste des truc que tu fais$`,
);
const AGIR = /\b(?:supprime|efface|annule|arrete|stop|ajoute|cree|lance|mets|modifie|change|deplace|rappelle|retire|enleve|fais (?:moi )?(?:une|la) tache)\w*\b/;

// ---------- 4. Réviser ----------
const EPREUVE = String.raw`\b(?:examen|cours?|lecons?|code de la route|code|test|chapitre|revisions?|acquis|connaissances|maths?|mathematiques|physique|chimie|histoire|geo|geographie|svt|biologie|anglais|allemand|espagnol|francais|philo\w*|grammaire|economie|compta\w*|anatomie)\b`;
const ECRIT = /\b(?:mon|ma|mes|ce|cet|cette|le|la|un|une|notre) (?:\w+ )?(?:texte|cv|expose|rapport|memoire|article|lettre|mail|contrat|copie|document|discours|dossier|devis|traduction|livre|these|phrase|voiture|moto|chaudiere|site|projet|code (?:python|java|javascript|php|html|css|c|source))\b/;
const QUESTIONNE = String.raw`\binterroge\b|\b(?:pose|poser|posant|posez)\b.*\bquestions\b|\bquestions\b.*\b(?:pour|sur)\b|\bquiz\b|\b(?:me|m) (?:teste|test|testant|faire passer|examines?|cuisiner)\b|\bteste (?:mes|moi)\b|\bquestionnaire\b|\bexaminateur\b|\bquestions? d entrainement\b|\bentrainement\b|\b(?:fais|faire|faites) (?:moi |me )?(?:passer|faire|reviser)\b|\bexamen blanc\b|\ben me testant\b|\b(?:tu me|me|moi) (?:fais |faire )(?:une?|des) (?:examen|quiz|test)\b|\bfais (?:moi )(?:une?|des) (?:examen|quiz|test)\b`;
const AIDE = String.raw`\b(?:aide|aider|aides|coup de main|ensemble|entraine|entrainer|prepare|preparer|avec moi)\b`;

// → 'boutique', 'prix-ia', 'taches', 'reviser' ou null. debut : la discussion commence, « c'est combien » ne peut pas parler d'autre chose.
export function famille(texte, { debut = false } = {}) {
  const brut = String(texte || ''); if (brut.length > 220) return null;
  const s = auSon(brut), mots = s.split(' '); if (mots.length > 34) return null;
  if (/\brappel\w*\b/.test(s)) return null;
  if (!ECRIT.test(s)) {
    const revise = /\breviser\b/.test(s), epreuve = new RegExp(EPREUVE).test(s), questionne = new RegExp(QUESTIONNE).test(s), aide = new RegExp(AIDE).test(s);
    if (revise && (questionne || aide) || epreuve && questionne || epreuve && aide && /\b(?:examen|code|test)\b/.test(s) && !/\bentretien\b/.test(s) && /\b(?:entraine|entrainer|prepare|preparer)\b/.test(s)) return 'reviser';
  }
  if (/\b(?:interroge moi|moi interroge|me interroge|m interroge|questionne moi) (?:sur|en|pour)\b/.test(s)) return 'reviser';
  if (MANQUE.test(s) || LACUNE.test(s) && CHEZ_LEO.test(s) && !CHEZ_MOI.test(s) && new RegExp(PIECES).test(s)) return 'boutique';
  if (new RegExp(SOUS).test(s) && !/\b(?:billet|baguette|voiture|cinema|essence|medecin|plombier|cafe|loyer|internet|forfait|netflix|spotify)\b/.test(s)) {
    if (new RegExp(LUI).test(s) && /\b(?:payant|gratuit|coute|tarif|tarifs|prix|abonnement|thune|cher|payer|raquer|combien)\b/.test(s)) return 'prix-ia';
    if (debut && mots.every(m => NUS.has(m)) && /\b(?:payant|gratuit|coute|tarif|tarifs|prix|payer|abonnement|combien)\b/.test(s)) return 'prix-ia';
  }
  if (TACHES.test(s) && !AGIR.test(s) && !/\b(?:pour moi|tu sais|tu peux(?! (?:m|me|nous) )|si je|quand je)\b/.test(s)) return 'taches';
  return null;
}
