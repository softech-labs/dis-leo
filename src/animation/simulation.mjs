// « fait une explication animé de l'évolution d'une personne qui devient milliardaire… il a 25 ans… 48,9milliards de dollars » : comprendre qu'il faut
// SIMULER une personne inventée et son argent, sans Internet et sans cerveau. Les nombres viennent de public/simulation.js, jamais d'ici.
// - lireSimulation(brut)      → null, ou { variante, devise, quoi, hypotheses, moi, sansReponse } : seulement une personne et son argent. « L'inflation »,
//                               « comment on devient riche en histoire », « la vie d'Elon Musk » (une vraie personne) restent des explications ordinaires.
// - scenarioSimulation(lue)   → le scénario complet, passé par la même liste blanche que les autres (scenario.mjs, nettoyer).
import '../../public/simulation.js';
import { distance } from '../comprendre.mjs';
import { lireDemande, questionsDe } from './demande.mjs';
import { nettoyer } from './scenario.mjs';

const L = globalThis.LeoSimulation;
const plat = t => String(t).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/[’`]/g, "'").replace(/[\u00a0\u202f]/g, ' ');
const G = '(?<![a-z0-9])', D = '(?![a-z0-9])', mot = s => new RegExp(`${G}(?:${s})${D}`);

// ---------- Les mots ----------
// Les fautes d'abord : « millairdaire », « eritage », « lotterie », « epagne » deviennent le bon mot.
const JUSTES = 'milliardaire milliardaires millionnaire millionnaires epargne epargner epargnant heritage heriter herite loterie investir investit investissement simulation simuler simule entreprise fortune milliards milliard millions million dollars euros personne quelqu'.split(' ');
const PIEGES = new Set('espagne epaule merite meriter heritier heritiers fortunes personnel personnes entreprises simules millier milliers dollar euro invertir investis simules millions perronne militaire militaires milieu simulateur simulations epargnes heritages'.split(' '));
const redresser = t => t.replace(/[a-z]{5,}/g, m => { if (JUSTES.includes(m) || PIEGES.has(m)) return m; const d = m.length >= 9 ? 2 : m.length >= 6 ? 1 : 0; let bon = m, mieux = d + 1; if (d) for (const j of JUSTES) if (Math.abs(j.length - m.length) <= d && j[0] === m[0]) { const x = distance(m, j); if (x < mieux) { mieux = x; bon = j; } } return bon; })
  .replace(/(?<![a-z])h?erit(?:t?ages?)(?![a-z])/g, 'heritage').replace(/(?<![a-z])lott?eries?(?![a-z])/g, 'loterie');
const SIMULER = mot("(?:re)?simul(?:e|es|er|ez|ons)(?:[- ]moi)?|simulations?|imagin(?:e|es|ons|ez|er)"), NEGATION = /(?<![a-z])(?:ne|n'|arrete\w*|stop|annule\w*|plus de|pas de|supprime\w*)\s*(?:me |la |ma |les |une |de )*(?:simul|imagin)/;
// Créer un programme, un tableau, un jeu, ou simuler autre chose qu'une vie : d'autres chemins.
const AUTRE_CHOSE = /(?:appli\w*|site|script|programme|logiciel|jeu|tableur|excel|code|page|formule|calculatrice|api)\b.{0,30}\bsimul|\b(?:excel|python|javascript|tableur|formulaire)\b|simul\w* (?:un |une |le |la |mon |ma )?(?:pret|credit|emprunt|entretien|examen|vol(?![a-z])|panne|attaque|clic|conversation|appel|reseau|impot|salaire|retraite|aide|apl|caf)|c'est quoi une simulation|(?<![a-z])(?:logo|power ?point|diapo)/;
// L'histoire, un pays, un peuple, la nature : une explication, pas une personne.
// « explication animée d'une personne qui devient riche » : lireDemande laisse « une… qui… » à un dessin ; ici, c'est bien une vie à raconter.
const ANIMEE = /(?<![a-z])(?:explication|explications|video|videos|dessin|film)\b.{0,20}\banime\w*|(?<![a-z])animations?(?![a-z])|(?<![a-z])explications?\b.{0,12}\bvideos?(?![a-z])/, VIE = /(?:montre|raconte|fais)(?:[- ]moi)? (?:la vie|le parcours|l'evolution) (?:de |d')(?:quelqu|une? )/;
const LE_MONDE = /(?<![a-z])(?:histoire (?:de l'argent|du|des|de la)|en histoire|dans l'histoire|antiquite|moyen[- ]age|prehistoire|siecles?|empires?|rois?|reine|pharaons?|colonis\w*|(?:un|les|des|le|ces|quels?|certains) (?:pays|etats?|nations?|villes?|peuples?|riches|pauvres|milliardaires|millionnaires|banques?|gouvernements?)|genetique\w*|genes?|genome|adn|espece|nature|homme (?:prehistorique|moderne)|l'evolution de l'homme|humanite|economie (?:mondiale|du|de)|culturel\w*|patrimoine mondial|architectur\w*|monopoly|minecraft|film|serie|roman|livre)(?![a-z])/;
const VRAIS = /(?<![a-z])(?:musk|gates|bezos|zuckerberg|arnault|dangote|buffett?|trump|jobs|rockefeller|bettencourt|niel|altman|ellison|ambani|adani|soros|carnegie|rihanna|jay-?z|beyonce|oprah|kylie|ronaldo|messi|mbappe|eto'?o|rothschild|vanderbilt|mansa|nabilla|obama|macron|biya|fotso|motsepe|otedola|adenuga|rabiu|sawiris|drake|kardashian|ma yun|jack ma|huang|page et brin|brin|durov|branson|napoleon|picasso)(?![a-z])/;
// Deux mots de suite avec une majuscule, pas en début de phrase : un nom et un prénom.
const LIEUX = /^(?:États|Etats|Côte|Cote|Royaume|Burkina|Afrique|New|San|Los|Silicon|Dis|Bon|Je|Il|Elle|Une?|La|Le|Les|Fais|Simule|Imagine|Montre)$/, vraiNom = t => [...t.matchAll(/(?<=[\p{L}\d,’'] ?(?:d[’']|de )?)(?<!\p{L})(\p{Lu}\p{Ll}{2,}) (\p{Lu}\p{Ll}{2,})(?!\p{L})/gu)].some(m => !LIEUX.test(m[1]));
const PERSONNE = mot("quelqu(?:'| )?un|(?:une?|cette|la|l'|d'une) ?(?:autre )?(?:jeune )?personne|(?:un|une|cet|d'un|d'une) (?:jeune |petit |simple )?(?:homme|femme|gars|mec|fille|garcon|jeune|entrepreneu\\w*|fondateur|fondatrice|developpeu\\w*|etudiante?|salariee?|employee?|ouvriere?|commercante?|agricult\\w*|informaticien\\w*|enfant|adulte|parent|pere|mere|eleve|artisan|freelance|createur|creatrice|investisseur|epargnante?|camerounaise?|gagnante?|heritier|heritiere|prof\\w*|chauffeur|medecin|infirmier\\w*|retraitee?)|noe|un personnage|(?:un|mon) (?:ami|frere|cousin|voisin)|(?:une|ma) (?:amie|soeur|cousine|voisine)");
const MOI = mot("mon argent|mes (?:economies|sous|parts|placements)|mon (?:epargne|entreprise|heritage|capital)|ma (?:fortune|boite|societe)|j'ai \\d[\\d .,]*|j'(?:epargne|economise|investis|herite)|(?:si je|je) (?:gagne|mets|place|vends|recois|touche|herite|economise|verse|garde)");
const RICHE = "(?:devien\\w*|devenir|devenu\\w*|etre|est|sera\\w*|finit|passer?)(?: tres| ultra| super| un| une)? (?:riche|milliardaires?|millionnaires?|multi-?millionnaires?)|faire fortune|fait fortune", STATUT = mot('milliardaires?|(?:multi-?)?millionnaires?');
const SOCIETE = "entreprise|societe|start-?up|boite|appli\\w*|logiciel|produit|plateforme|saas|site|affaire|business|parts|projet|ia|outil|jeune pousse|marque|commerce";
const VENTE = new RegExp(`${G}(?:re)?vend(?:re|u|ue|s|ant|ait|ra|rait|ez)?${D}[^.!?]{0,40}${G}(?:${SOCIETE})${D}|${G}(?:vente|revente|rachat|cession) (?:de |d'|du )?(?:sa |son |ma |mon |l'|la |une? )?(?:${SOCIETE})|${G}(?:${SOCIETE})${D}[^.!?]{0,25}(?:rachete\\w*|vendue?)${D}|${G}(?:${SOCIETE})${D}[^.!?]{0,30}(?:la|le|l'a?) ?(?:re)?vend(?:re|u|ue)?${D}|${G}cede\\w* (?:sa|son|ma|mon) (?:${SOCIETE})`);
const TECH = mot('tech?|techno\\w*|numerique|ia|intelligence artificielle|start-?up|entreprise|entrepreneu\\w*|entreprenant|appli\\w*|logiciel|saas|informatique|societe|boite|business|cree\\w*|lance\\w*|invent\\w*|vend\\w*|vente');
const LOTERIE = mot('lotos?|loterie|jackpot|euro ?-?millions?|tirage|grattage|ticket gagnant|pmu|cagnotte'), HERITE = mot('heritage|herite[rsz]?|heriter[a-z]*|heritee?|heritent|succession'), CONTRAT = mot('(?:gros |grand |enorme |premier )?contrats?'), RECOIT = mot('recoit|recois|recu|recevoir|touche[rs]?|gagne[rs]?|gagnant|remporte\\w*|decroche\\w*|signe[rs]?|obtient|trouve');
const EPARGNE = mot("epargn\\w*|economis\\w*|(?:met\\w*|mis\\w*|garde\\w*|place\\w*|range\\w*)[^.!?]{0,40} de cote|(?:met\\w*|mis\\w*) de cote|livret|tirelire|(?:invest\\w*|place\\w*|verse\\w*|met\\w*)[^.!?]{0,40}(?:par|chaque|tous les|/) ?(?:mois|semaine|jour|an)"), PLACE = mot('invest(?:ir|it|is|i|ie|issant|issement|issements|issent|issons|irait)|plac(?:er|e|es|ent|ement|ements)|faire fructifier|faire grandir|bourse');

// ---------- Les montants ----------
const LETTRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20, trente: 30, cinquante: 50, cent: 100, 'demi-': .5, demi: .5, 'un demi': .5 };
const NOMBRE = `\\d{1,3}(?:[ .]\\d{3})+(?!\\d)(?:,\\d+)?|\\d+(?:[.,]\\d+)?`, FOIS = "milliards?|mds?|mrds?|millions?|mios?|mille|k|m(?=\\s?(?:€|\\$|euros?|dollars?|usd|eur|fcfa|f ?cfa))|m(?![a-z0-9])", MONNAIE = "\\$ ?(?:us|ca)?|usd|dollars?(?: (?:us|americains?|canadiens?))?|€|euros?|eur|f ?\\.?cfa|fcfa|cfa|francs? cfa|xaf|xof|£|livres?(?: sterling)?|chf|francs? suisses?|francs?";
const RE_MONTANT = new RegExp(`(?<![\\d.,a-z])(?:(?<avant>[$€£]) ?)?(?<n>${NOMBRE}|(?<![a-z])(?:un demi|demi|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|cinquante|cent|une?)(?= (?:milliards?|millions?|mille)))\\s?(?<x>${FOIS})?(?:\\s?(?:de |d')?(?<d>${MONNAIE})(?![a-z]))?`, 'g');
const deviseDe = d => (!d ? '' : /^\$|usd|dollar/.test(d) ? '$' : /€|^eur/.test(d) ? '€' : /suisse|chf/.test(d) ? 'CHF' : /cfa|xaf|xof|^francs?$/.test(d) ? 'FCFA' : /£|livre/.test(d) ? '£' : '');
const PAR = /^\s?(?:de cote )?(?:\/|par|chaque|tous les|toutes les|au|le)\s?(?<p>mois|semaine|semaines|jour|jours|ans?|annee)(?![a-z])/, DOUZE = { mois: 1, semaine: 52 / 12, semaines: 52 / 12, jour: 365 / 12, jours: 365 / 12, an: 1 / 12, ans: 1 / 12, annee: 1 / 12 };
// → [{ v, devise, parMois?, i, fin, avant }] : seulement ce qui est clairement de l'argent (une monnaie, « millions », « par mois », ou un nombre écrit 200 000).
function montants(t) {
  const out = [];
  for (const m of t.matchAll(RE_MONTANT)) {
    const g = m.groups, brut = LETTRES[g.n] ?? Number(g.n.replace(/[ .](?=\d{3})/g, '').replace(',', '.')), fin = m.index + m[0].length, suite = t.slice(fin), x = !g.x ? 1 : /^(?:mil?li|md|mr)/.test(g.x) && /^(?:milliard|md|mr)/.test(g.x) ? 1e9 : /^(?:million|mio|m$)/.test(g.x) ? 1e6 : 1e3;
    if (/^\s?(?:%|pour ?cents?|ans?(?![a-z])|annees?|mois(?![a-z])|personnes|vies|fois|jours|clients|utilisateurs)/.test(suite)) continue;
    const devise = deviseDe(g.d) || deviseDe(g.avant), rythme = PAR.exec(suite) || /(?:chaque|par|tous les|toutes les) (?<p>mois|semaines?|jours?|ans?|annee)[ ,:]*(?:il |elle |je |on )?(?:met\w* |epargn\w* |place\w* |verse\w* |invest\w* )?(?:de cote )?$/.exec(t.slice(0, m.index)); let v = brut * x;
    if (!devise && !g.x && !rythme && !/\d[ .]\d{3}/.test(g.n) || !(v > 0) || v > 1e15) continue;
    if (!devise && !g.x && !rythme && v < 5000) continue;
    out.push({ v, devise, ...(rythme ? { parMois: v * DOUZE[rythme.groups.p] } : {}), i: m.index, fin, avant: t.slice(Math.max(0, m.index - 45), m.index), apres: suite.slice(0, 40) });
  }
  return out;
}
// ---------- Les âges ----------
function ages(t) {
  const out = {}, l = [...t.matchAll(/(?<![\d.,])(\d{1,3}) ?ans(?![a-z])/g)].map(m => ({ n: Number(m[1]), avant: t.slice(Math.max(0, m.index - 40), m.index), apres: t.slice(m.index + m[0].length, m.index + m[0].length + 30) })).filter(x => x.n >= 1 && x.n <= 110);
  for (const x of l) {
    if (/(?:jusqu'?a|jusqu'?en|retraite a|meurt a|mort a|fin a|bilan a)(?: ses| l'age de| ces)? $/.test(x.avant)) out.fin ??= x.n;
    else if (/(?:pendant|durant|sur|en|dans|apres|horizon(?: de)?|d'ici|depuis|au bout de|il y a) (?:les )?$/.test(x.avant) || /^ (?:plus tard|apres|de placement)/.test(x.apres)) out.duree ??= x.n;
    else if (/(?:avoir|atteindre|obtenir|objectif|devenir|arriver a)[^.;]{0,45} a (?:ses |l'age de )?$/.test(x.avant)) out.but ??= x.n; // « avoir 50 000 € à 40 ans »
    else if (/(?:cre\w*|lanc\w*|fond\w*|commenc\w*|demarr\w*)[^.,;]{0,35}$/.test(x.avant) && !/vend|gagn|herit/.test(x.avant.split(/cre|lanc|fond|commenc|demarr/).at(-1))) out.creation ??= x.n;
    else (out.autres ||= []).push(x);
  }
  // « à 27 ans il la vend » : l'âge le plus proche de l'événement ; sinon le premier.
  out.main = (out.autres || []).find(x => /vend\w*|gagn\w*|herit\w*|recoi\w*|devien\w*|touche/.test(x.avant.slice(-25)))?.n ?? out.autres?.[0]?.n; return out;
}
const PAYS = [['Cameroun', /cameroun|douala|yaounde/, 'FCFA', 16.5, 9, 'Au Cameroun, une fiche pays donne 16,5 % sur les gains d’actions cotées. Le vrai taux dépend de chaque cas.'], ['Canada', /(?<![a-z])canad\w*|ottawa|quebec|montreal|toronto/, '$', 26.8, 8, 'Au Canada, 26,76 % au plus en Ontario en 2026. Cela change avec la province.'],
  ['France', /(?<![a-z])france|paris(?![a-z])/, '€', 31.4, 7, 'En France, 31,4 % en 2026 : 12,8 % d’impôt et 18,6 % de prélèvements sociaux.'], ['États-Unis', /etats?[- ]unis|(?<![a-z])usa(?![a-z])|amerique|californie|silicon/, '$', 23.8, 5, 'Aux États-Unis, 20 % sur le gain, plus 3,8 % sur les revenus de placements. Certains États ajoutent le leur.']];
const COUVERTES = /investir|plac(?:er|ement)|structur|organis\w* (?:sa|son)|ranger|repart|fortune|en premier|combien (?:il|elle|lui) (?:reste|a|aura)|combien (?:ca|cela) (?:fait|vaut)|impot|taxe|crise|risque|donn(?:er|e)|fondation|garde|epargn|grandi|evolu|vend(?:re|u)|devien|devenir|age/;

export function lireSimulation(brut) {
  const texte = String(brut || '').trim(); if (texte.length < 8 || texte.length > 4000 || /[`{}]/.test(texte.slice(0, 300))) return null;
  const t = redresser(plat(texte)).replace(/\s+/g, ' '), demande = lireDemande(texte);
  if (!SIMULER.test(t) && !demande?.sujet && !(demande?.consignes) && !ANIMEE.test(t) && !VIE.test(t)) return null;
  if (NEGATION.test(t) || AUTRE_CHOSE.test(t) || LE_MONDE.test(t) || VRAIS.test(t) || vraiNom(texte)) return null;
  const moi = MOI.test(t), l = montants(t), riche = mot(RICHE).test(t), personne = PERSONNE.test(t) || moi;
  const vente = VENTE.test(t), loterie = LOTERIE.test(t), herite = HERITE.test(t) && (l.length > 0 || personne && !/herit\w* (?:de |d')(?:l'|la |les? |un |une |des |ses |sa |son )?(?!(?:les?|la|une?|des|ses|sa|son|tres|plus|grosse|gros|grande|petite|belle|jolie|enorme|somme|fortune|argent|million|milliard|oncle|tante|parents?|pere|mere|grand))[a-z]{3,}/.test(t)), mois = l.filter(x => x.parMois);
  const epargne = EPARGNE.test(t) || !!mois.length && PLACE.test(t), gagne = RECOIT.test(t) && l.some(x => !x.parMois), contrat = CONTRAT.test(t) && gagne;
  // De quoi parle-t-on ? Une personne (ou un montant), et un événement d'argent. Sinon, ce n'est pas pour nous.
  let variante = null;
  if (vente && (personne || l.length || riche)) variante = 'vente'; else if (loterie && (personne || l.length || riche)) variante = 'gain'; else if (herite) variante = 'gain'; else if (epargne && (personne || l.length || riche)) variante = 'epargne';
  else if (gagne && (personne || contrat)) variante = 'gain'; else if (riche || STATUT.test(t) && personne) variante = 'vente'; else if (PLACE.test(t) && l.length && (personne || /simul/.test(t))) variante = 'gain'; else if (moi && l.length) variante = 'gain';
  if (!variante) return null;
  if (variante === 'vente' && !vente && !l.length && riche && !personne && /comment|pourquoi/.test(t) && / (?:on|les gens|certains) /.test(t)) return null; // « comment on devient riche » : une question générale
  const pays = PAYS.find(([, re]) => re.test(t)), dite = l.find(x => x.devise)?.devise, grosMois = mois.some(x => x.v >= 20000), devise = dite || pays?.[2] || (variante === 'epargne' && grosMois ? 'FCFA' : variante === 'vente' ? '$' : '€'), K = { FCFA: 600 }[devise] || 1;
  const a = ages(t), toi = (valeur, plus = {}) => ({ valeur, origine: 'toi', ...plus }), choix = (valeur, plus = {}) => ({ valeur, origine: 'choix', ...plus }), source = (valeur, n, plus = {}) => ({ valeur, origine: 'source', source: n, ...plus });
  const H = (id, nom, unite, bornes, x, aide) => ({ id, nom, valeur: x.valeur, unite, min: bornes[0], max: bornes[1], pas: bornes[2], ...(unite === 'argent' && bornes[3] ? { echelle: 'log' } : {}), origine: x.origine, ...(x.source ? { source: x.source } : {}), aide: x.aide || aide });
  const somme = (v, bas, haut) => [Math.min(bas * K, v), Math.max(haut * K, v), bas * K, true];
  const enPct = re => { const m = re.exec(t); return m ? Math.min(100, Number(m[1].replace(',', '.'))) : null; };

  // --- L'argent ---
  const lump = l.filter(x => !x.parMois), argent = []; let montant = 0;
  if (variante === 'epargne') {
    // « gagne 300 000 par mois et en épargne 20 % » ; « veut 1 million à 40 ans » : un but ; « a déjà 2 000 € » : un départ.
    const revenu = mois.find(x => /(?:gagn\w*|salaire\w*|touch\w*|revenus?|paye\w*)[^.;]{0,30}$/.test(x.avant)), part = enPct(/(\d+(?:[.,]\d+)?) ?%/), verse = mois.find(x => x !== revenu), dit = verse ? verse.parMois : revenu && part ? revenu.parMois * part / 100 : revenu?.parMois;
    const but = lump.find(x => /(?:avoir|atteindre|obtenir|but|objectif|arriver|jusqu'?a|veut|devenir|finir|pour)[^.;]{0,25}$/.test(x.avant)), statut = STATUT.exec(t)?.[0], objectif = but?.v || (statut ? /milliard/.test(statut) ? 1e9 : 1e6 : 0), depart = lump.find(x => x !== but)?.v || 0;
    montant = dit || (depart ? 0 : 100 * K); const pm = dit ? toi(Math.round(montant)) : choix(depart ? Math.max(1, Math.round(depart / 20)) : 100 * K);
    argent.push(H('parMois', 'Mis de côté chaque mois', 'argent', somme(pm.valeur, 10, 1e4), pm, 'On suppose qu’il augmente ce versement comme les prix.'), H('depart', 'Argent au départ', 'argent', [0, Math.max(1e5 * K, depart), 100 * K], depart ? toi(depart) : choix(0), 'Ce qu’il a déjà avant de commencer.'),
      ...(objectif ? [H('objectif', 'Son but', 'argent', somme(objectif, 1e3, 1e7), but || statut ? toi(objectif) : choix(objectif), 'La somme qu’il veut atteindre, en argent d’aujourd’hui.')] : []));
  } else {
    const gros = [...lump].sort((x, y) => y.v - x.v), pres = lump.find(x => (variante === 'vente' ? /vend\w*[^.;]{0,60}$|rachet\w*[^.;]{0,40}$/ : /(?:gagn|herit|recoi|recu|touch|contrat|loter|loto|plac|invest|j'ai|ai )\w*[^.;]{0,40}$/).test(x.avant)); montant = (pres || gros[0])?.v || 0;
    const v = montant ? toi(montant) : choix((variante === 'vente' ? /milliardaire/.test(t) || !/millionnaire/.test(t) ? 1e10 : 2e7 : 1e6) * K);
    argent.push(variante === 'vente' ? H('prixVente', 'Prix de vente', 'argent', somme(v.valeur, 1e5, 1e12), v, 'Ce que paie l’acheteur pour toute l’entreprise. Ce n’est pas ce que reçoit Noé.') : H('gain', 'Somme reçue', 'argent', somme(v.valeur, 1e3, 1e9), v, 'Ce que Noé reçoit, avant l’impôt réglé plus bas.'));
  }
  // --- Les âges ---
  const but = variante === 'epargne' ? a.but : undefined; if (variante !== 'epargne') a.main ??= a.but;
  const debut0 = { vente: 30, gain: 30, epargne: Math.min(20, Math.max(5, (but ?? 60) - 10)) }[variante], dit = variante === 'epargne' ? a.creation ?? a.main : a.main ?? (variante === 'gain' ? a.creation : undefined), debut = Math.min(80, Math.max(variante === 'vente' ? 13 : 5, dit ?? (variante === 'vente' && a.creation ? a.creation + 5 : debut0)));
  const finDite = a.fin ?? but ?? (a.duree ? debut + a.duree : undefined), fin = Math.min(100, Math.max(debut + 5, finDite ?? (debut >= 45 ? debut + 25 : 60)));
  const naissance = variante === 'vente' ? (x => H('ageCreation', 'Âge à la création', 'ans', [12, debut - 1, 1], x, 'L’âge où il crée son entreprise.'))(a.creation && a.creation < debut ? toi(a.creation) : choix(Math.max(12, Math.min(21, debut - 1), debut - 10 < 21 ? 0 : debut - 10))) : null;
  const cle = { vente: ['ageVente', 'Âge à la vente'], gain: ['ageGain', 'Âge quand il reçoit'], epargne: ['ageDebut', 'Âge au début'] }[variante], hAge = H(cle[0], cle[1], 'ans', [5, 80, 1], dit ? toi(debut) : choix(debut), 'L’argent est compté en argent de cette année-là.'), hFin = H('ageFin', 'Âge à la fin', 'ans', [debut + 5, 100, 1], finDite ? toi(fin) : choix(fin), 'On s’arrête à cet âge pour faire le bilan.');
  // --- Ce qui lui revient ---
  const h = [...argent, ...(naissance ? [naissance] : []), hAge];
  if (variante !== 'epargne') {
    if (variante === 'vente') {
      const tout = /(?:gard|conserv|deten|posse)\w* (?:tout\w*|100 ?%|toutes? (?:ses|les) parts)|seul (?:proprietaire|actionnaire)|sans (?:aucun )?investisseurs?/.test(t), p = tout ? 100 : enPct(/(?:gard\w*|conserv\w*|detien\w*|deten\w*|possed\w*|reste\w*|a encore)[^.;%]{0,25}?(\d+(?:[.,]\d+)?) ?(?:%|pour ?cents?)/) ?? enPct(/(\d+(?:[.,]\d+)?) ?(?:%|pour ?cents?) (?:de |des |du )(?:son |sa |ses |la |l'|les )?(?:entreprise|societe|boite|start-?up|parts|capital|actions)/), vague = p === null && mot('gard(?:e|er|ait|es)').test(t);
      h.push(H('part', 'Part de Noé à la vente', '%', [1, 100, 1], p ? toi(Math.max(1, p)) : source(16, 3), vague ? 'Tu as écrit « gardé » sans dire combien : on prend 16 %. Mets 100 % s’il a tout gardé.' : p ? 'Le reste est aux investisseurs et à l’équipe.' : 'Carta : 16,1 % pour toute l’équipe fondatrice en série C. Ici, Noé est le seul fondateur.'));
    }
    const p = pays || PAYS.find(x => x[2] === devise && x[0] !== 'Canada'), ditImpot = /sans impot|net d'impot|impots? (?:deja )?paye/.test(t) ? 0 : enPct(/(\d+(?:[.,]\d+)?) ?% (?:d'|de )?(?:impot|taxe)/) ?? enPct(/(?:impots?|taxes?)[^.;%\d]{0,15}(\d+(?:[.,]\d+)?) ?%/);
    h.push(H('impot', 'Impôt', '%', [0, 60, .1], ditImpot !== null ? toi(Math.min(60, ditImpot)) : variante === 'gain' ? choix(0) : p ? source(p[3], p[4]) : choix(20), variante === 'gain' ? 'On suppose que la somme est donnée après l’impôt. Change-le si ce n’est pas le cas.' : p ? p[5] : 'Un choix de l’équipe : chaque pays a le sien.'));
    h.push(H('attente', 'Pause avant de placer', 'mois', [0, 36, 1], /(?:tout de suite|immediatement|sans attendre)/.test(t) ? toi(0) : source(12, 10), 'La FINRA conseille d’attendre 6 à 12 mois. Pendant ce temps, l’argent est sur des bons à 3 mois.'));
  }
  // --- La répartition ---
  const CASES = { actions: "actions?|bourse|entreprises? cotees?", obligations: 'obligations?|prets?', immobilier: 'immobilier|immo|maisons?|terrains?', or: "l'or|or", liquide: 'liquide|cash|livrets?|banque|compte' }, parDefaut = { actions: 55, obligations: 22, immobilier: 12, or: 2, liquide: 9 }, dites = {};
  for (const [id, re] of Object.entries(CASES)) { const v = enPct(new RegExp(`(\\d+(?:[.,]\\d+)?) ?% (?:en |d'|de |des |dans |sur )?(?:les? |la |l'|des |son )?(?:${re})${D}`)) ?? (new RegExp(`(?:tout|100 ?%) (?:mettre |placer |investir )?(?:son argent )?(?:en|dans|sur) (?:les? |la |l'|des )?(?:${re})${D}`).test(t) ? 100 : null); if (v !== null && !/impot/.test(id)) dites[id] = v; }
  const total = Object.values(dites).reduce((x, y) => x + y, 0), libres = L.PARTS.filter(p => !(p in dites)), sl = libres.reduce((s, p) => s + parDefaut[p], 0), parts = {};
  for (const p of L.PARTS) parts[p] = !total ? parDefaut[p] : total >= 100 || !libres.length ? Math.round((dites[p] || 0) / total * 1000) / 10 : p in dites ? dites[p] : Math.round((100 - total) * parDefaut[p] / sl * 10) / 10;
  const grand = L.PARTS.reduce((x, y) => (parts[y] > parts[x] ? y : x)); parts[grand] = Math.round((parts[grand] + 100 - L.PARTS.reduce((s, p) => s + parts[p], 0)) * 10) / 10;
  const AIDE = { actions: 'Des morceaux d’entreprises. Celles qui ne sont pas en Bourse sont calculées comme les autres.', obligations: 'De l’argent prêté à un État, qui le rend avec un petit plus.', immobilier: 'Des maisons et des immeubles.', or: 'De l’or, gardé de côté.', liquide: 'De l’argent disponible tout de suite, sur des bons à 3 mois.' }, NOM = { actions: 'Actions et entreprises', obligations: 'Obligations', immobilier: 'Immobilier', or: 'Or', liquide: 'Liquide' };
  for (const p of L.PARTS) h.push(H(p, NOM[p], '%', [0, 100, 1], total ? (p in dites ? toi(parts[p]) : choix(parts[p])) : source(parts[p], 11), AIDE[p]));
  h.push(H('frais', 'Frais par an', '%', [0, 3, .05], variante === 'vente' ? source(.35, 12) : choix(.5), variante === 'vente' ? 'UBS 2025 : environ 0,35 % par an pour les plus grandes fortunes. Une petite fortune paie souvent plus.' : 'Un choix de l’équipe. Selon le placement, c’est plus ou moins.'));
  if (variante !== 'epargne') {
    const dep = l.find(x => /depens\w*[^.;]{0,25}$/.test(x.avant)), don = enPct(/(?:donn\w*|don(?:s)? de|fondation)[^.;%\d]{0,25}(\d+(?:[.,]\d+)?) ?%/) ?? enPct(/(\d+(?:[.,]\d+)?) ?% (?:a |pour |dans )(?:une |sa |des )?(?:fondation|association|oeuvres?|autres)/);
    const parAn = dep && (dep.parMois ? dep.parMois * 12 : dep.v); if (dep && dep.v === montant && lump.length === 1 && !dep.parMois) { /* « il dépense 2 millions » : c'est la somme reçue */ } else if (parAn) h.push(H('depenses', 'Dépenses par an', 'argent', [0, parAn, 1], toi(Math.round(parAn)), 'Ce qu’il dépense chaque année pour vivre.'));
    if (!h.some(x => x.id === 'depenses')) h.push(H('depenses', 'Dépenses par an', 'argent', [0, 1, 1], choix(0), 'Un choix de l’équipe : un petit morceau de son argent chaque année.'));
    h.push(H('dons', 'Donné à une fondation', '%', [0, 90, 1], don !== null ? toi(Math.min(90, don)) : choix(variante === 'vente' ? 10 : 0), 'Un choix de l’équipe. Une fondation est une caisse qui aide les autres.'));
  }
  h.push(hFin);
  const quoi = variante === 'vente' ? (mot('ia|intelligence artificielle').test(t) ? 'ia' : mot('numerique|tech?|techno\\w*|appli\\w*|logiciel|saas|informatique').test(t) ? 'tech' : 'entreprise') : variante === 'gain' ? (loterie ? 'loterie' : herite ? 'heritage' : contrat ? 'contrat' : 'somme') : 'epargne';
  const sansReponse = questionsDe(demande?.consignes ?? texte).filter(q => !COUVERTES.test(plat(q)));
  return { variante, devise, quoi, hypotheses: L.accorder(h), moi, sansReponse };
}

// La même demande donne la même graine : le film ne change pas quand on le refait. variante ≠ 0 : d'autres tirages.
const graineDe = t => { let n = 2166136261; for (const c of t) n = Math.imul(n ^ c.codePointAt(0), 16777619); return (n >>> 0) % 1e6 + 1; };
export function simulationDe(lue, { question = '', graine = 0 } = {}) {
  const s = { v: 1, genre: 'fortune', variante: lue.variante, quoi: lue.quoi, nom: 'Noé', devise: lue.devise, graine: graine || graineDe(`${lue.variante}|${plat(question)}`), hypotheses: lue.hypotheses }; return { ...s, resume: { ...L.calculer(s.hypotheses, s.graine).resume } };
}
export function scenarioSimulation(lue, { question = '', format = 'large', prive = false, graine = 0 } = {}) {
  if (!lue) return null; const simulation = simulationDe(lue, { question, graine }), quand = new Date().toISOString(), scenes = L.scenes(simulation);
  // Les pages citées ; celle sur les fondations aussi quand rien n'est donné : un curseur peut faire revenir cette scène.
  const citees = new Set([...scenes.map(s => s.fait?.n), ...simulation.hypotheses.map(h => h.source), ...(lue.variante === 'epargne' ? [] : [13])]);
  return nettoyer({ id: '', etat: 'a-valider', titre: L.titre(simulation), question, cree: quand, maj: quand, prive: !!prive || !!lue.moi, format, simulation, sources: L.SOURCES.filter(x => citees.has(x.n)), scenes });
}
