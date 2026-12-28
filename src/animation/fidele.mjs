// La relecture d'un dessin animé : une phrase redite plus simplement dit-elle encore la même chose que le fait lu ?
// Tout se joue sur les mots, sans cerveau : c'est un filet, pas un juge. Il préfère refuser une bonne phrase (le fait lui-même la remplace)
// que laisser passer un contresens. La page montre de toute façon le fait lu, mot pour mot, sous chaque phrase.
// - fidele(phrase, fait) : null si rien ne cloche ; sinon la raison (pour les tests et le journal).
import { motsNombres, nomsPropres } from '../reflexion.mjs';
import { plat } from '../validite.mjs';

// ---------- Une même écriture pour comparer ----------
const LETTRES = { zero: 0, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };
const EN_CHIFFRES = new RegExp(`(?<![a-z-])(?:${Object.keys(LETTRES).join('|')})(?![a-z])`, 'g');
const DUREE = 'seconde|minute|heure|jour|semaine|mois|an(?:nee)?|siecle';
const PAREIL = [ // [écriture, la même chose autrement] : passe dans l'ordre, sur un texte sans accent ni majuscule
  [/(?<![a-z])(?:dans|pour) (?:1|une?) (?=(?:litre|kilo|gramme|metre|heure|minute|seconde|personne|habitant)(?![a-z]))/g, 'par '], [/(?<![a-z])(?:dioxyde de carbone|co[2₂])(?![a-z\d])/g, 'gaz carbonique'], [/(?<![a-z])dioxygene(?![a-z])/g, 'oxygene'],
  [/km\/h/g, 'km par heure'], [/pour ?cents?(?![a-z])/g, '%'], [/\s*°\s?c?(?![a-z])|\sdegres?(?: celsius)?(?![a-z])/g, ' °'], [/(?<=\d )(?:kilometres?)(?![a-z])/g, 'km'], [/(?<=\d )(?:kilogrammes?|kilos?)(?![a-z])/g, 'kg'], [/(?<=\d )grammes?(?![a-z])/g, 'g'], [/(?<=\d )metres?(?![a-z])/g, 'm'], [/(?<=[\ds] )(?:d')?euros?(?![a-z])/g, '€'], [/(?<=[\ds] )(?:de )?dollars?(?![a-z])/g, '$'],
  [new RegExp(`(?<![a-z])(?:chaque|tous les|toutes les|par) (${DUREE})s?(?![a-z])`, 'g'), (m, u) => `par ${u === 'annee' ? 'an' : u}`], [/quotidien\w*/g, 'par jour'], [/(?<![a-z])annuel\w*/g, 'par an'], [/mensuel\w*/g, 'par mois'],
  [/(?<!(?:au|de|pas|et|ou|plus) )(?<![a-z])moins (?=\d+(?:\.\d+)? °)/g, '−'],
  [/(?<![a-z])(?:a peu pres|pres d(?:e |')|plus ou moins |approximativement|quasiment|presque|quelque|aux alentours de|autour de|dans les)\s*(?=\d)/g, 'environ '], [/(?<![a-z])a peu pres(?![a-z])/g, 'environ'],
  [/(?<![a-z])(?:sans (?:aucun |le moindre )?(?:danger|risque|peril)|inoffensi\w*|en (?:toute )?securite)(?![a-z])/g, 'securise'], [/(?<![a-z])(?:n'existe(?:nt)? plus|(?:a|ont) (?:completement )?disparue?s?|(?:a|ont) ete eradique\w*|eradi(?:qu|c)\w*|(?:a|ont) (?:ete )?elimine\w*|elimination)(?![a-z])/g, 'disparu'],
  [/(?<=, )pas (?=(?:contre|pour|a|aux?|dans) )/g, 'sauf '], [/(?<![a-z])(?:excepte\w*|hormis|a part|a l'exception d(?:e|u|es)|mais pas|en dehors d(?:e|u|es))(?![a-z])/g, 'sauf'],
  [/(?<![a-z])n(?:e |')(?!(?:\S+ ){0,3}(?:pas|jamais|plus|rien|aucune?) )((?:\S+ ){1,3}?)qu(?:e |')/g, '$1seulement '],
  [/(?<![a-z])ne peu(?:t|vent)(?![a-z])/g, 'ne'], // « rien ne peut sortir » : c'est sûr, pas un « peut-être »
];
export function pareil(t) {
  let s = String(t || '').normalize('NFC').toLowerCase().replace(/[’`´]/g, "'").replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/\[\d{1,3}\]/g, ' ').replace(/bien sûr/g, ' ').replace(/(?<!\p{L})sûre?s?(?!\p{L})/gu, 'securise').replace(/(?<!\p{L})dès (?=\d|l[ea'])/gu, 'a partir de ').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
  s = plat(s).replace(/(?<![\d.,])(\d{1,3})((?: \d{3})+|(?:\.\d{3})+)(?!\d)/g, (m, a, b) => a + b.replace(/\D/g, '')).replace(/(\d),(?=\d)/g, '$1.').replace(EN_CHIFFRES, m => LETTRES[m]).replace(/(\d+) mille(?![a-z])/g, (m, n) => `${n}000`).replace(/(?<![a-z\d] ?)mille(?![a-z])/g, '1000').replace(/(?<![a-z\d.)])[-−–](?=\d)/g, '−');
  for (const [re, par] of PAREIL) s = s.replace(re, par);
  return s.replace(/\s+/g, ' ').trim();
}

// ---------- Les mots de sens ----------
const VIDES = new Set(('les des une est son ses mes tes nos vos que qui pas par sur aux ces ton mon car ont dit fut eux ils lui toi moi ici peu ans non oui ete cet leur leurs dans avec comme plus pour elle elles etre fait font faire sont tout tous toute toutes beaucoup quand apres avant chaque aussi encore mais ceux celle parce entre pourrait pourraient pourra peuvent peut devrait devra seule seulement tres sans sous vers ainsi enfin puis alors petit petite petits petites grand grande grands grandes gros grosse nous vous notre votre etait etaient avait avaient ont sera seront dont cela cette meme donc ensuite environ moins sauf selon autre autres bien ceci chez contre depuis pendant voici voila imagine regarde rien jamais aucun aucune toi avoir plusieurs million millions milliard milliards millier milliers quelque quelques certain certains certaine certaines parfois souvent surtout presque vraiment juste chose choses truc trucs sorte genre jusqu lorsque lors ' + 'wow super bravo hop attention retiens savais').split(' '));
// Des mots de tous les jours pour la même idée.
const FAMILLES = [['lumiere', 'lumi\\w*'], ['rejet', 'rejet\\w*|liber\\w*|relach\\w*'], ['prix', 'cout\\w*|chere?s?|tarifs?'], ['fabri', 'fabri\\w*|produi\\w*|cree\\w*|creation'], ['montr', 'montr\\w*|present\\w{1,3}'], ['garde', 'gard\\w*|conserv\\w*|stock\\w*'], ['gens', 'gens|personnes?|habitants?|individus?'], ['mange', 'mang\\w*|avale\\w*|croqu\\w*'], ['utili', 'utilis\\w*|servent|sert'], ['voyag', 'voyag\\w*|deplac\\w*|vite|rapid\\w*'], ['debut', 'debut\\w*|commenc\\w*|demarr\\w*'], ['fini', 'fini\\w*|termin\\w*'], ['medec', 'medecins?|docteurs?'], ['voitu', 'voitures?|autos?'], ['pren', 'pren\\w*'], ['possed', 'poss?ed\\w*'], ['retir', 'retir\\w*|enlev\\w*']].map(([r, m]) => [r, new RegExp(`^(?:${m})$`)]);
const racine = m => FAMILLES.find(([, re]) => re.test(m))?.[0] || m;
const debutCommun = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
const TROMPEURS = /^(?:inter|trans|contr|compr|super|consi|const)/; // « interdit » n'est pas « internet »
const proche = (a, b) => { if (a === b) return true; const n = Math.min(a.length, b.length); return n >= 4 && debutCommun(a, b) >= (TROMPEURS.test(a) ? Math.min(8, n - 1) : Math.max(4, Math.min(5, n - 2))); };
const DET = new Set('le la les l un une des du de d ce cet cette ces son sa ses leur leurs mon ma mes ton ta tes notre nos votre vos au aux chaque plusieurs'.split(' '));
const OUTIL = /(?<![a-z])(?:avec|dans|sur|sous|chez) (?:(?:un|une|des|du|le|la|les|son|sa|ses|leurs?|de) |l'|d')*(?:(?:petit|grand|gros|tout|bon|nouveau|nouvel)\w* )?([a-z]{3,})/g;
const PREP = new Set('de d du a au aux dans par pour sur sous avec sans chez vers en entre contre depuis pendant grace apres avant'.split(' '));
// Chaque mot de sens, avec sa place, ce qui le précède, et s'il suit une préposition (« autour de la Terre »).
function jetons(t) {
  const l = t.match(/[a-z]+|\d+(?:\.\d+)?|[,;:.!?]/g) || [], out = [];
  l.forEach((m, i) => {
    if (!/^[a-z]{3,}$/.test(m) || VIDES.has(m)) return;
    let k = i - 1, det = '', prep = '', p = x => { if (PREP.has(x)) prep = x; }; while (k >= 0 && (DET.has(l[k]) || /^\d/.test(l[k]))) { det ||= l[k]; p(l[k]); k--; } p(l[k]);
    // lieu : « dans le jardin » peut passer devant sans changer le sens ; « de l’oxygène » est un complément comme un autre.
    out.push({ r: racine(m), i, det, prep: !!prep, lieu: !!prep && !/^d[eu]?$/.test(prep), avant: l[k] || '' });
  });
  return out;
}
const dans = (r, liste) => liste.some(x => proche(r, x.r ?? x));
// « comme une petite cuisine » : une comparaison a le droit d'amener ses propres mots.
const sansComparaison = t => t.replace(/(?<![a-z])(?:(?:c'est |un peu |tout )?comme|on dirait|pareil a|ressemblent? a)(?![a-z])[^,.;:!?]*/g, ' ');

// ---------- Les contraires et les réserves ----------
const HAUT = 'hauss\\w*|augment\\w*|mont(?:e|ent|ait)|progress\\w*|grimp\\w*|croissance|gagn\\w*|acceler\\w*|(?<!(?:au|de|ou|et) )plus(?! (?:de|d\'|que)? ?\\d| ou moins)', BAS = 'baiss?\\w*|diminu\\w*|chut\\w*|recul\\w*|tomb\\w*|perd\\w*|ralenti\\w*|(?<!(?:au|a|ou|de) )moins(?! (?:de|d\'|que)? ?\\d)';
// [un côté, l'autre, fort] : fort = la phrase ne peut pas amener ce mot si le fait ne le dit pas du tout.
const CONTRAIRES = [
  [HAUT, BAS, 1], ['interdi\\w*|illega\\w*|prohib\\w*|defendu\\w*|bann\\w*', 'autoris\\w*|permis\\w*|legal\\w*|permet\\w*', 0], ['dangereu\\w*|toxique\\w*|nocif\\w*|nocive\\w*|nuisible\\w*|mortel\\w*', 'securise|sain\\w{0,2}', 1], ['gratuit\\w*', 'payant\\w*', 1], ['ouver\\w*|ouvr\\w*', 'ferme\\w*', 0], [`minim\\w*|(?:au moins|a partir d(?:e|u))(?= \\d)`, `maxim\\w*|(?:jusqu'(?:a|aux?|en)|au plus)(?= \\d)`, 1], ['premi\\w*', 'derni\\w*', 1],
  ['avant', 'apres', 0], ['avec', 'sans', 0], ['tot', 'tard', 0], ['vite|rapid\\w*', 'lent\\w*', 0], ['grande?s?|gros\\w*|enorme\\w*|geant\\w*|immense\\w*', 'petite?s?|minuscule\\w*', 0], ['longue?\\w*|longs?', 'courte?s?', 0], ['chaud\\w*|brulant\\w*', 'froid\\w*|glac\\w*', 0], ['forte?s?|puissan\\w*', 'faible\\w*', 0], ['facile\\w*|simple\\w*', 'difficile\\w*|complique\\w*', 0], ['bon|bonne\\w*|meilleur\\w*|bienfai\\w*', 'mauvais\\w*|pire\\w*', 0],
  ['nouve\\w*|recent\\w*|jeune\\w*', 'ancien\\w*|vieux|vieil\\w*', 0], ['riche\\w*', 'pauvre\\w*', 0], ['nord', 'sud', 0], ['gauche', 'droite', 0], ['jour', 'nuit', 0], ['haute?s?', 'bas|basses?', 0], ['debut\\w*|commenc\\w*', 'fin|fini\\w*|termin\\w*|arret\\w*', 0], ['accept\\w*|signe\\w*|approuv\\w*', 'refus\\w*|rejet\\w*', 0], ['gagn\\w*|victoire\\w*', 'perd\\w*|defaite\\w*', 0], ['achet\\w*|achat\\w*', 'vend\\w*|vente\\w*', 0], ['absorb\\w*|aval\\w*|inspir\\w*|prenn?\\w*', 'rejet\\w*|liber\\w*|relach\\w*|expir\\w*|emet\\w*', 0],
  ['gard\\w*|conserv\\w*|stock\\w*|retien\\w*|reten\\w*', 'effac\\w*|oubli\\w*|jett?e\\w*|gaspill\\w*', 0], ['printemps', 'automne', 0], ['matin\\w*', 'soir\\w*', 0], ['vrai\\w*', 'faux|fausse\\w*', 0], ['viv\\w*|vie', 'mort\\w*|mour\\w*|meur\\w*', 0], ['obligatoire\\w*|oblig\\w*', 'facultati\\w*|optionnel\\w*', 1], ['beaucoup|nombreu\\w*', 'peu', 0], ['proteg\\w*|soulag\\w*|guer\\w*|soign\\w*|evit\\w*|empech\\w*|combat\\w*', 'aggrav\\w*|provoqu\\w*|caus\\w*|abim\\w*|detrui\\w*|entrain\\w*|declench\\w*', 0], ['inclu\\w*|compris\\w*', 'exclu\\w*', 0], ['hommes?|garcons?', 'femmes?|filles?', 0], ['public\\w*|publique\\w*', 'prive\\w*', 0],
  ['en dessous|au-dessous|inferieur\\w*', 'au-dessus|superieur\\w*', 0], ['proche\\w*', 'loin\\w*', 0], ['lourd\\w*', 'leger\\w*', 0], ['ajout\\w*', 'enlev\\w*|retir\\w*|supprim\\w*', 0], ['entr(?:e|ent|ee|ees)', 'sort\\w*|quitt\\w*', 0], ['reuss\\w*|succes', 'echou\\w*|echec\\w*|rat(?:e|ent)', 0], ['utile\\w*', 'inutile\\w*', 0], ['efficace\\w*', 'inefficace\\w*', 0], ['possible\\w*', 'impossible\\w*', 0], ['allum\\w*', 'etei\\w*', 0], ['plein\\w*', 'vide\\w*', 0], ['ete', 'hiver', 0],
].map(([a, b, fort]) => [new RegExp(`(?<![a-z])(?:${a})(?![a-z])`), new RegExp(`(?<![a-z])(?:${b})(?![a-z])`), fort]);
const contraire = (p, f) => CONTRAIRES.some(([a, b]) => { const pa = a.test(p), pb = b.test(p), fa = a.test(f), fb = b.test(f); return pa && !pb && fb && !fa || pb && !pa && fa && !fb; });
const amene = (p, f) => CONTRAIRES.some(([a, b, fort]) => fort && (a.test(p) && !a.test(f) || b.test(p) && !b.test(f)));
// « La bourse donne… » = « L'étudiant reçoit… », mais pas « La bourse reçoit… ».
const DONNE = /(?<![a-z])(?:donn|offr|envoi|vers)\w*/, RECOIT = /(?<![a-z])(?:recoi|recu|recev)\w*/;
const mot = l => new RegExp(`(?<![a-z])(?:${l})(?![a-z])`);
const NEG = mot("ne|n'[a-z]*|pas|jamais|aucune?s?|rien|ni|sans|nul(?:le)?|non");
const POSSIBLE = "pourrai\\w*|peut-etre|peu(?:t|vent)|serai(?:t|ent)|aurai(?:t|ent)|devrai\\w*|sembl\\w*|probabl\\w*|possibl\\w*|risqu\\w*|confirmer";
// Une réserve du fait doit rester, dite avec les mêmes mots ou des mots voisins : [ce que dit le fait, ce qui convient dans la phrase].
const RESERVES = [
  ['sauf', "sauf|sans|pas"], ['seule?s?|seulement|uniquement|exclusivement|a condition|sous reserve|reserv\\w*', 'seule?s?|seulement|uniquement|exclusivement|a condition|sous reserve|reserv\\w*|juste|que si|il faut'], ["si|s'ils?", "si|s'ils?|quand|lorsque|a condition|il faut"], [POSSIBLE, POSSIBLE], ["selon|d'apres", "selon|d'apres|dit|disent|affirm\\w*|annonc\\w*|expliqu\\w*|indiqu\\w*|estim\\w*|assur\\w*|declar\\w*|pour"], ['estim\\w*|previ\\w*|prevoi\\w*|prevu\\w*', `estim\\w*|previ\\w*|prevoi\\w*|prevu\\w*|environ|${POSSIBLE}`],
  ['certaine?s|parfois|quelques|rarement|en partie|quelquefois', 'certaine?s|parfois|quelques|rarement|en partie|quelquefois|peu|de temps en temps'], ['la plupart|souvent|surtout|generalement|en general|principalement|majorite|presque', 'la plupart|souvent|surtout|generalement|en general|principalement|majorite|presque|beaucoup|environ'],
].map(([a, b]) => [mot(a), mot(b)]);
// Des mots trop forts, ou graves, que le fait ne dit pas.
const EXAGERE = ['gueri\\w*', 'toujours|permanen\\w*|constamment|tout le temps|par jour|eternel\\w*', 'tous|toutes|tout le monde|chacune?|ensemble|entiere?s?|mondia\\w*|100 %|chaque', 'garanti\\w*|prouv\\w*|certainement|assur\\w*', "doi(?:t|vent|s)|oblig\\w*|faut|exig\\w*|besoin|necessaire\\w*|indispensable\\w*", 'jamais|disparu', 'partout|mondia\\w*|monde|toute? l[ea]', 'seule?s?|uniques?|seulement|uniquement', 'mort\\w*|mour\\w*|meur\\w*|tue\\w*|deces|cancer\\w*|guerre\\w*|poison\\w*|toxi\\w*|danger\\w*|mortel\\w*|suicid\\w*|violen\\w*|epidemi\\w*'].map(mot);
// « impossible » pour « possible », « inefficace » pour « efficace », « déconseillé » pour « conseillé ».
const retourne = (p, f) => { const mp = p.match(/[a-z]{5,}/g) || [], mf = f.match(/[a-z]{5,}/g) || [], seul = (l, x) => !l.includes(x), envers = (a, b) => a.some(x => b.some(y => /^(?:in|im|il|ir|de|des|mal|anti|non)$/.test(x.slice(0, x.length - y.length)) && x.length > y.length && x.endsWith(y) && y.length >= 5)); return envers(mp.filter(x => seul(mf, x)), mf.filter(x => seul(mp, x))) || envers(mf.filter(x => seul(mp, x)), mp.filter(x => seul(mf, x))); };

// ---------- Les nombres : leur unité, leur borne, leur intervalle, et de quoi ils parlent ----------
const NOMBRE = /−?\d+(?:\.\d+)?/g, tousNombres = t => new Set(t.match(NOMBRE) || []);
const UNITE = new RegExp(`(−?\\d+(?:\\.\\d+)?(?: (?:millions?|milliards?))?) ?(%|€|\\$|£|°|km|kg|mg|ml|cm|mm|m|g|l|fcfa|francs?|millions?|milliards?|milliers?|ans|annees|jours?|mois|semaines?|heures?|minutes?|secondes?|siecles?|fois|litres?|tonnes?|h)(?![a-z])`, 'g');
const mesures = t => new Set([...t.matchAll(UNITE)].map(m => `${m[1]} ${m[2].replace(/(?<=.{3})s$/, '').replace(/^annee$/, 'an')}`));
const ICI = "\\s*(?:les? |la |l'|un |une |\\d{1,2}(?:er)? [a-z]+ |(?:fin|debut) )?$";
const MAX_AVANT = new RegExp(`(?:(?<!pas )moins d(?:e|')|pas plus d(?:e|')|jusqu'(?:a|en|aux?)|au (?:plus|maximum)|maximum(?: de)?|(?<![a-z])sous|dessous d(?:e|u)|inferieure?s? a|(?<![a-z])avant|plafonn\\w* a|ne depass\\w+ pas)${ICI}`);
const MIN_AVANT = new RegExp(`(?:(?<!pas )plus d(?:e|')|pas moins d(?:e|')|au (?:moins|minimum)|minimum(?: de)?|a partir d(?:e|u)|au-dela d(?:e|u)|dessus d(?:e|u)|superieure?s? a|(?<![a-z])apres|(?<!ne )depass\\w+)${ICI}`);
const MAX_APRES = /^(?: ?[a-z€$%°]+){0,3}? (?:au plus|au maximum|maximum|ou moins)(?![a-z])/, MIN_APRES = /^(?: ?[a-z€$%°]+){0,3}? (?:au moins|au minimum|minimum|ou plus|et plus)(?![a-z])/;
// → pour chaque nombre : 'max' (« moins de 5 »), 'min' (« plus de 5 »), 'environ' ou '' (le nombre tel quel).
export function bornes(t) {
  const out = new Map();
  for (const m of t.matchAll(NOMBRE)) {
    const avant = t.slice(Math.max(0, m.index - 40), m.index).split(/[,;:!?(]|\. /).at(-1), apres = t.slice(m.index + m[0].length, m.index + m[0].length + 45).split(/[,;:!?)]|\. /)[0];
    const b = MAX_AVANT.test(avant) || MAX_APRES.test(apres) ? 'max' : MIN_AVANT.test(avant) || MIN_APRES.test(apres) ? 'min' : /(?<![a-z])environ $/.test(avant) || /^(?: ?[a-z€$%°]+)? environ(?![a-z])/.test(apres) ? 'environ' : '';
    if (!out.has(m[0])) out.set(m[0], new Set()); out.get(m[0]).add(b);
  }
  return out;
}
const intervalles = t => [...t.matchAll(/(entre )?(−?\d+(?:\.\d+)?)(?: ?[a-z€$%°]+)? ?(a|et|ou|-|–) ?(−?\d+(?:\.\d+)?)/g)].filter(m => m[3] !== 'et' || m[1]).map(m => [m[2], m[4]]);
// Les propositions, chacune avec ses nombres. « En 2020, 30 pays ont signé et 12 ont refusé » : 2020 vaut pour les deux.
function propositions(t) {
  const out = []; let tete = [];
  for (const texte of t.split(/[;:!?]|\.(?!\d)|,|(?<![a-z])(?:et|puis|mais|tandis que|alors que|quand|car)(?![a-z])/)) {
    const mots = jetons(texte), n = [...tousNombres(texte)]; if (!mots.length) { if (n.length) tete = n; continue; }
    out.push({ texte: ` ${texte} `, mots, nombres: new Set([...n, ...(n.some(x => /^\d{4}$/.test(x)) ? [] : tete)]) });
  }
  return out;
}
function malAttribue(p, f) {
  const lp = propositions(p), lf = propositions(f); if (lf.length < 2) return false;
  for (const x of lp) for (const n of x.nombres) {
    const ici = lf.filter(y => y.nombres.has(n)), ailleurs = lf.filter(y => !y.nombres.has(n) && y.nombres.size); if (!ici.length) continue;
    if (contraire(x.texte, ici.map(y => y.texte).join(' '))) return true;
    const mi = ici.flatMap(y => y.mots), ma = ailleurs.flatMap(y => y.mots), aMoi = mi.filter(m => !dans(m.r, ma)), aEux = ma.filter(m => !dans(m.r, mi));
    if (aMoi.length && x.mots.some(m => dans(m.r, aEux)) && !x.mots.some(m => dans(m.r, aMoi))) return true;
  }
  return false;
}
// Un fait qui dit oui d'un côté et non de l'autre : chaque morceau de la phrase garde le sens du morceau qui lui ressemble le plus.
// → 'négation', 'rôles' (le contraire, ailleurs dans le fait) ou null.
function deplace(p, f) {
  const lf = propositions(f); if (lf.length < 2) return null; const mele = new Set(lf.map(y => NEG.test(y.texte))).size > 1;
  for (const x of propositions(p)) {
    const l = lf.map(y => ({ y, k: x.mots.filter(m => dans(m.r, y.mots)).length })), k = Math.max(...l.map(z => z.k)), mieux = l.filter(z => z.k === k).map(z => z.y.texte); if (!k) continue;
    if (mele && mieux.every(y => NEG.test(y) !== NEG.test(x.texte))) return 'négation'; if (mieux.every(y => contraire(x.texte, y))) return 'rôles';
  }
  return null;
}

// ---------- Qui fait quoi à qui ----------
const PASSIF = /(?<![a-z])(?:est|sont|ete|fut|furent|etait|etaient|sera|seront) (?:[a-z]+ )?([a-z]+(?:es?|is?|ies?|us?|ues?|ts?|tes?)) par(?![a-z])/;
function rolesInverses(p, f) {
  const jp = jetons(p), jf = jetons(f), une = (l, r) => { const x = l.filter(m => proche(m.r, r)); return x.length === 1 ? x[0] : null; };
  const paires = jf.map(m => ({ f: une(jf, m.r), p: une(jp, m.r) })).filter(x => x.f && x.p), pp = PASSIF.exec(p)?.[1], pf = PASSIF.exec(f)?.[1], bascule = !!pp !== !!pf, verbe = racine(pp || pf || '');
  for (const v of paires) {
    if (v.f.det || v.p.det) continue; // un nom n'est pas le pivot
    const tourne = bascule && proche(v.f.r, verbe), a = paires.filter(x => x.f.i < v.f.i), b = paires.filter(x => x.f.i > v.f.i);
    for (const x of a) for (const y of b) {
      const inverse = y.p.i < v.p.i && x.p.i > v.p.i, droit = x.p.i < v.p.i && y.p.i > v.p.i;
      if (tourne ? droit && (y.f.avant === 'par' || y.p.avant === 'par' || y.f.det) : inverse && !(x.f.lieu && x.p.lieu) && !(y.f.lieu && y.p.lieu)) return true;
    }
  }
  // Un autre verbe, mais celui qui agissait subit (« Le lapin dévore le renard »).
  const sf = jf[0], sp = jp[0], libre = m => m && !m.prep && m.det !== 'des' && !['et', 'ou', ','].includes(m.avant); if (bascule || !libre(sf) || !libre(sp) || proche(sf.r, sp.r)) return false;
  const objet = une(jf, sp.r), subit = une(jp, sf.r); return !!(libre(objet) && libre(subit) && objet.i > sf.i && subit.i > sp.i && objet.det && subit.det);
}
// « provoque des insomnies » → « provoque le cancer », « Le café réveille » → « Le thé réveille » : la même phrase, avec autre chose dedans.
function remplace(jp, jf, autour) {
  const apres = (l, k) => ((l[k + 1]?.det || l[k + 1]?.prep) && l[k + 1].i - l[k].i <= 4 ? l[k + 1] : null), [sp, vp] = jp, [sf, vf] = jf;
  if (sp?.det && sf?.det && vp && vf && !vp.det && !sp.lieu && !dans(sp.r, autour) && !dans(sf.r, jp) && proche(vp.r, vf.r)) return true;
  return jp.some((v, k) => { const o = apres(jp, k); if (!o || dans(o.r, autour)) return false; const i = jf.findIndex(m => proche(m.r, v.r)); if (i < 0) return false; const avant = apres(jf, i); return !!avant && !dans(avant.r, jp); });
}

// ---------- La relecture ----------
const mots = t => new Set((String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []));
// Les mots qui ouvrent une phrase sans être un nom propre. Un autre mot à majuscule en tête doit être dans le fait.
const DEBUTS = new Set('le la les l un une des du de d ce c cet cette ces ça cela il ils elle elles on nous tu je imagine pense regarde quand si chaque beaucoup plusieurs quelques certains certaines tout tous toute toutes avec pour dans sur en au aux et mais donc alors voilà voici grâce comme même aujourd maintenant avant après depuis parce plus moins presque environ là leur leurs son sa ses mon ma mes ton ta tes notre nos sans y s qu quel quelle quels quelles où comment pourquoi oui non bien attention retiens abord ensuite enfin puis à a sais savais dis petit petite grand grande petits grands selon jusqu entre seulement parfois souvent rien aucun aucune personne peut pourtant super bravo wow hop deux trois quatre cinq six sept huit neuf dix cent mille'.split(' '));
const DE_LA_TROUPE = new Set(['léo', 'leo', 'robi', 'sam', 'ia', 'ai']);
const lisse = t => pareil(t).replace(/[^a-z\d%€$£°−]+/g, ' ').trim();
const BUT = /(?<![a-z])(?:pour|afin d[e'] ?)(?: (?:ne pas|mieux|bien|se|s'|le|la|les|l'|y|en))* ?[a-z']+(?:er|ir|re|oir)(?![a-z])/, BUT_DIT = /(?<![a-z])(?:pour|afin|perm[ei]t|ser[tv]|destin|but|besoin|doi[tv]|aide|charge|utilis|necess|faut|vise|cherch|essa[iy])/;
const RAISON = /(?<![a-z])(?:car|parce qu)/, RAISON_DITE = /(?<![a-z])(?:car|parce|puisqu|raison|caus|grace|donc|ainsi|du fait|du a|due|dus|comme|en effet|provoqu|entrain|quand|lorsqu|si|par|a cause|fait|rend)/;
// La phrase dit-elle la même chose que le fait, sans rien ajouter ? null : oui ; sinon la raison.
// contexte : d'autres faits du même scénario, seulement pour juger si l'on parle bien du sujet (« Elles prennent l'eau » → « La plante boit »).
export function fidele(phrase, fait, contexte = '') {
  if (!String(phrase || '').trim() || !String(fait || '').trim()) return 'vide';
  [phrase, fait] = [phrase, fait].map(t => String(t).replace(/(?<!\p{L})CO[2₂](?![\p{L}\d])/gu, 'gaz carbonique')); // un sigle, pas un nom propre ni un nombre
  [phrase, fait] = [phrase, fait].map(t => t.replace(/,?\s*(?:qui |et )?(?:ne présente(?:nt)?|n[’']offre(?:nt)?|ne pose(?:nt)?|n[’']ont|n[’']a) aucun (danger|risque)/giu, ' sans $1').replace(/,\s*(?=sans (?:danger|risque))/giu, ' ')); // « qui ne présente aucun danger » = « sans danger »
  const p = pareil(phrase), f = pareil(fait); if (lisse(phrase) === lisse(fait)) return null;
  const a = tousNombres(f), n = tousNombres(p); if ([...n].some(x => !a.has(x))) return 'nombre';
  const b = motsNombres(f); if ([...motsNombres(p)].some(x => !b.has(x))) return 'nombre';
  const c = mesures(f); if ([...mesures(p)].some(x => !c.has(x))) return 'mesure';
  const rythme = t => new Set([...t.matchAll(new RegExp(`(?<![a-z])par (${DUREE})(?![a-z])`, 'g'))].map(m => m[1])), rf = rythme(f), rp = rythme(p); if ([...rp].some(x => !rf.has(x)) || rf.size && !rp.size && [...f.matchAll(new RegExp(`(−?\\d+(?:\\.\\d+)?)(?: ?[a-z€$%°]+){0,2} par (?:${DUREE})(?![a-z])`, 'g'))].some(m => n.has(m[1]))) return 'mesure';
  const connus = mots(fait), noms = [...nomsPropres(phrase), ...[...String(phrase).matchAll(/(?:^|[.!?:…]\s+)[«"“(\s]*(\p{Lu}[\p{L}\p{N}]*)/gu)].map(m => m[1].toLowerCase()).filter(m => !DEBUTS.has(m) && !dans(racine(plat(m)), jetons(f)))];
  if (noms.some(x => !DE_LA_TROUPE.has(x) && !x.split('-').every(y => connus.has(y)))) return 'nom';
  if (NEG.test(p) !== NEG.test(f)) return 'négation';
  const direct = sansComparaison(p); if (contraire(direct, f) || amene(direct, f) || retourne(direct, f)) return 'sens';
  if ((DONNE.test(f) && RECOIT.test(direct) && !RECOIT.test(f) || RECOIT.test(f) && DONNE.test(direct) && !DONNE.test(f)) && jetons(direct)[0]?.r === jetons(f)[0]?.r) return 'sens';
  if (RESERVES.some(([x, y]) => x.test(f) && !y.test(p))) return 'nuance';
  const bf = bornes(f), bp = bornes(p); for (const [x, l] of bp) for (const y of l) if (!bf.get(x).has(y) && !(y === 'environ' && bf.get(x).has(''))) return 'nuance';
  // « dans les années 1970 » n'est pas « en 1970 ».
  const dizaines = t => new Set([...t.matchAll(/(?<![a-z])(?:annees|decennies?) (\d{2,4})/g)].map(m => m[1])), df = dizaines(f), dp = dizaines(p); if ([...n].some(x => df.has(x) !== dp.has(x) && (df.has(x) || dp.has(x)))) return 'nuance';
  if (intervalles(f).some(([x, y]) => n.has(x) !== n.has(y))) return 'nuance';
  const parts = t => new Set([...t.matchAll(/(\d+)(?: [a-z]+){0,3} sur (\d+)/g)].map(m => `${m[1]}/${m[2]}`)), sf = parts(f); if ([...parts(p)].some(x => !sf.has(x))) return 'nombre';
  const jp = jetons(direct), jf = jetons(f), autour = [...jf, ...(contexte ? jetons(pareil(contexte)) : [])], neufs = jp.filter(m => !dans(m.r, autour)).length;
  if (jf.length && jp.length === neufs) return 'hors sujet';
  const ailleurs = deplace(direct, f); if (ailleurs) return ailleurs;
  if (malAttribue(direct, f) || rolesInverses(direct, f)) return 'rôles';
  // « … pour vendre plus vite », « … car il a froid » : un but ou une raison que le fait ne donne pas.
  for (const [re, dit] of [[BUT, BUT_DIT], [RAISON, RAISON_DITE]]) { const m = re.exec(direct); if (m?.index > 0 && !dit.test(f) && jetons(direct.slice(m.index).split(/[,;.]/)[0]).some(x => !dans(x.r, jf))) return 'ajout'; }
  if (EXAGERE.some(re => re.test(p) && !re.test(f)) || remplace(jp, jf, autour) || neufs > jp.length - neufs || neufs >= 3 && neufs >= jp.length * .4
    || [...direct.matchAll(OUTIL)].some(([, m]) => !VIDES.has(m) && !dans(racine(m), autour))) return 'ajout'; // « on regarde les prix avec un petit livre » : un outil ou un lieu que le fait ne connaît pas
  return null;
}
