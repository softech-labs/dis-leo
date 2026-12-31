// Léo réfléchit avec l'IA quand une phrase n'est pas une demande simple.
// Il donne au cerveau : l'échange en cours, la décision qu'il vient de montrer, la liste numérotée
// des décisions en attente, ce qu'il sait de toi. Le cerveau peut demander trois « outils » :
//   CHOIX: a | b | c      → des boutons de réponse proposés sous le message
//   MONTRER: n            → montrer la décision n (jamais la valider : seul ton oui le fait)
//   CHERCHER: requête     → une recherche web, puis une 2e passe qui cite ses sources
//   VALABLE: requête      → ce qui est ouvert, en vigueur ou possible aujourd'hui : Léo lit les pages et compare les dates limites (validite.mjs)
// Sources vérifiables : chaque lien est vérifié (il existe vraiment) AVANT d'être donné au cerveau ;
// après la réponse, tout lien non vérifié (inventé) et tout renvoi [n] sans source sont retirés.
// Les sources citées sont renvoyées à part ({ n, titre, url, site }) : le texte garde seulement les renvois [1], [2].
// Contrat de la réponse : voir en tête de sources.mjs (clé « sources » absente s'il n'y en a aucune).
// Sécurité : avec des extraits web dans le contexte, aucun bouton qui vaudrait « oui », « non » ou un rang,
// qui serait lu comme une leçon à retenir, ou qui parle d'oublier / annuler / remettre comme avant n'est gardé
// (une page ne doit jamais pouvoir valider une carte ni changer ce que Léo retient), et MONTRER est ignoré.
// La boucle est courte (2 passes au plus) pour économiser les jetons.
// repondreLibre fait tout le tour (échange, carte en cours, recherche « actuel », réflexion, carte présentée) pour le chat.
// Séance 28 : avec la liste des actions de Léo (routeur.mjs), le cerveau peut aussi choisir UNE action :
//   ACTION: id            → Léo lance son action (avec TA phrase) ; jamais avec des extraits web dans le contexte,
//                           jamais à la 2e passe (après CHERCHER), et seulement un id de la liste.

import { difficulte, EN_PEU, PLUS_FORT } from './difficulte.mjs';
import { reglesMode, outilFiche, peutFiches, MODES, estMode, estCommande } from './modes.mjs';
import { verifierSources, finaliserReponse, nettoyerReponse, questionMonde, parleDeLeo, sansAppel, MAX_CANDIDATS, MAX_SOURCES, PRUDENCE, AUCUNE_SOURCE } from './sources.mjs';
import { typeDeQuestion, demandeOuverture, requeteActualite, requeteValable, langue, PLUS_SIMPLE } from './actualite.mjs';
import { etape, MOTS_OUTILS, OUTILS_TRADUITS, verifierArret } from './flux.mjs';
import { remettreLignes, surUneLigne } from './lignes.mjs';
export { PRUDENCE, AUCUNE_SOURCE };

const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// Une seule chaîne pour les résultats web (recherche « actuel » ET outil CHERCHER) :
// résultat brut de rechercheWeb → [{titre, url, extrait}] → seulement des liens http(s), 8 candidats au plus
// → vérification → 4 gardés au plus, numérotés par leur position (un « n » entrant est retiré) → bloc pour le cerveau.
export function versSources(res) { return (res?.resultats || []).map(x => ({ titre: x.titre, url: x.url, extrait: (x.phrases || []).join(' ') || x.extrait || '' })); }
export function nettoyerSources(liste, max = MAX_CANDIDATS) { return (Array.isArray(liste) ? liste : []).filter(r => /^https?:\/\//i.test(String(r?.url || ''))).map(({ n, ...r }) => r).slice(0, max); }
export function blocWeb(sources) {
  return sources.length ? 'Résultats web (à citer avec [1], [2]) :\n' + sources.map((r, k) => `[${k + 1}] ${court(r.titre, 120)} — ${r.url}\n${court(r.extrait || '', r.date !== undefined ? 1200 : 600)}`).join('\n') + '\n\n' : '';
}

// Ce que l'IA renvoie : le texte pour toi, et les outils demandés (retirés du texte).
// max : nombre de boutons gardés (4 ; reflechir en lit plus pour filtrer AVANT de couper à 4).
// Les mots d'outils viennent de flux.mjs (une seule liste : le tamis du flux retire les mêmes lignes).
const RE_OUTIL = new RegExp(String.raw`^\s*(?:[-*•]\s+)?[\x60*]*\s*(${MOTS_OUTILS.join('|')})\s*[\x60*]*\s*:\s*(.*?)\x60*\s*$`);
export function lireOutils(texte, { max = 4, fiches = false } = {}) {
  const out = { texte: '', choix: [], montrer: null, chercher: null, valable: null, fiches: [], action: null, actions: [] };
  const garde = [];
  for (const ligne of String(texte || '').split('\n')) {
    const m = RE_OUTIL.exec(ligne); // puce, gras ou `code` tolérés // MAJUSCULES seulement : « Choix : … » reste du texte
    if (!m || (OUTILS_TRADUITS[m[1]] && !m[2].includes('|'))) { garde.push(ligne); continue; }
    const val = m[2], k = OUTILS_TRADUITS[m[1]] || m[1];
    if (k === 'CHOIX') out.choix.push(...val.split('|').map(x => court(x.replace(/^[\s"«»-]+|[\s"«»]+$/g, ''), 40)).filter(Boolean));
    else if (k === 'MONTRER') { const n = parseInt(val, 10); if (n >= 1 && n <= 50) out.montrer = n; }
    // Séance 27 : FICHE (modes apprendre et réviser seulement) ; ailleurs la ligne est retirée sans rien proposer.
    else if (k === 'FICHE') { if (fiches && out.fiches.length < 3) { const m2 = /^(.+?)\s*::\s*(.+)$/.exec(val); if (m2) out.fiches.push({ question: court(m2[1], 300), reponse: court(m2[2], 600) }); } }
    // Séance 28 : un identifiant d'action (minuscules sans accent) ; sa validité est vérifiée par reflechir.
    // « ACTION: santé (vérifier) » → « sante » : le premier mot seulement. Toutes les lignes sont gardées : reflechir prend la première valide.
    else if (k === 'ACTION') { const id = /[a-z-]+/.exec(val.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))?.[0]; if (id) { out.actions.push(id); out.action ??= id; } }
    else if (k === 'CHERCHER' || k === 'VALABLE') { const q = court(val.replace(/^["«\s]+|["»\s]+$/g, ''), 160); if (q.length >= 3) out[k === 'VALABLE' ? 'valable' : 'chercher'] = q; }
  }
  out.choix = [...new Set(out.choix)].slice(0, max);
  out.texte = garde.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return out;
}

// Les graphiques du chat (le bloc « graphique » est dessiné par la page) : seulement des chiffres déjà dans la réponse.
export const GRAPHIQUE = 'Si ta réponse compare des chiffres (3 à 12 valeurs), ajoute à la fin un bloc ```graphique {"type":"barres"|"courbe"|"anneau","titre":"…","unite":"…","valeurs":[{"nom":"…","valeur":12}]}``` avec seulement des chiffres vrais déjà cités dans ta réponse. N’invente jamais de chiffre.';

// Le début de la consigne : tout ce qui ne change pas d'un message à l'autre (qui est Léo, ses outils, ses actions, qui tu es, l'échange
// qui s'allonge). Un cerveau du PC garde en tête ce qu'il a déjà lu tant que le DÉBUT est pareil, mot pour mot : il ne relit que la suite.
// Avant (28 déc. 2026), 372 lettres sur environ 6 000 étaient pareilles d'un message à l'autre : il relisait presque tout, à chaque fois.
// Donc : rien qui dépende du message ici. preparer.mjs fait lire ce même début avant ta première question.
export function debutConsigne({ moi = '', web = '', echanges = '', peutChercher = true, peutValable = false, mode = null, actions = null }) {
  // Séance 28 : les actions de Léo, seulement sans extraits web (une page ne doit rien pouvoir déclencher).
  const agir = Array.isArray(actions) && actions.length && !web;
  return `Tu es Léo, l’assistant personnel de l’utilisateur dans l’application Dis Léo : chaleureux, direct, utile. Tu tiens une vraie conversation : tu te souviens de ce qui vient d’être dit et tu réponds à SA phrase, pas à un mot-clé.
- Réponds en français naturel, au même niveau de langage que lui (expressions familières ou locales comprises).
- Longueur adaptée : question simple → 1 à 3 phrases ; vraie question → réponse complète et structurée.
- Si sa phrase est ambiguë, pose UNE question courte et propose les réponses possibles en boutons.
- S’il te demande de faire ou de créer quelque chose, donne la chose elle-même (texte, code, plan). Ne réponds jamais par une liste d’outils ou de sites, sauf s’il demande des outils.
- HONNÊTETÉ : tu ne peux qu’écrire une réponse. N’affirme JAMAIS avoir fait, envoyé, validé, installé ou programmé quoi que ce soit. Tu ne valides JAMAIS une décision : c’est lui qui dit « oui » ou clique.
- ${GRAPHIQUE}

Outils (une ligne chacun, tout à la fin, seulement si utile) :
CHOIX: réponse 1 | réponse 2 | réponse 3   ← boutons qu’il pourra toucher (4 au plus, courts)
MONTRER: n   ← pour lui montrer la décision n de la liste ci-dessous${agir ? '\nACTION: id   ← pour lancer une des actions de Léo listées ci-dessous' : ''}${outilFiche(mode)}${peutChercher && !web ? '\nCHERCHER: requête   ← si tu as besoin d’une source web vérifiable pour répondre juste (rien d’autre dans ta réponse alors)' : ''}${peutValable && !web ? '\nVALABLE: requête   ← à la place de CHERCHER, si sa question porte sur ce qui est ouvert, en vigueur ou encore possible aujourd’hui (bourse, visa, concours, offre, inscription, horaires, loi, prix) : Léo lit les pages et vérifie les dates limites' : ''}

${agir ? `Actions de Léo (il les fait vraiment ; tout ce qui a un risque passe par une carte qu’il valide) :\n${actions.map(a => `- ${a.id} : ${a.quand}`).join('\n')}\nSi son message demande clairement une de ces actions, écris la ligne ACTION: id (une seule, l’identifiant exact) et au plus une phrase courte. Pour une question, une discussion, un conseil, une explication ou un texte à écrire, réponds toi-même, sans ACTION.\nNe réponds jamais « je ne peux pas » pour une chose de cette liste : Léo sait la faire, écris sa ligne ACTION.\n\n` : ''}${reglesMode(mode)}${moi ? `Ce que tu sais de lui :\n${String(moi).slice(0, 2000)}\n\n` : ''}${echanges ? texteEchange(echanges) : ''}`;
}
const texteEchange = t => `L’échange en cours :\n${t}\n`;
// La consigne donnée au cerveau. decisions = [{titre, module}], carteEnCours = rang (1…) ou null.
// webVerifie : true si web contient des résultats aux liens vérifiés (sinon web dit seulement qu'aucun lien n'a pu l'être).
export function consigne({ message, decisions = [], carteEnCours = null, moi = '', guide = '', web = '', webVerifie = false, echanges = '', peutChercher = true, peutValable = false, mode = null, actions = null, recents = [], actualite = '', indice = null, enPeu = false }) {
  const agir = Array.isArray(actions) && actions.length && !web;
  const liste = decisions.slice(0, 12).map((d, i) => `${i + 1}. ${court(d.titre, 90)} (${d.module})${carteEnCours === i + 1 ? '  ← celle que tu viens de lui montrer' : ''}`).join('\n');
  return `${debutConsigne({ moi, web, echanges, peutChercher, peutValable, mode, actions })}
${liste ? `Décisions qui l’attendent :\n${liste}\n\n` : 'Aucune décision ne l’attend.\n\n'}${agir && recents?.length ? `Ce que Léo a déjà fait récemment, avec son oui (s’il redemande la même chose, dis-le-lui avec la date) :\n${recents.map(f => `- ${f.quand} : ${court(f.titre, 80)} (${f.module})`).join('\n')}\n\n` : ''}${guide}${web}${webVerifie ? actualite : ''}${finConsigne({ message, web, webVerifie, mode, actions, indice, enPeu })}`;
}
// La fin : les dernières règles, puis ta phrase. C'est ce que Léo garde entier, même quand il doit raccourcir le reste (fenetre.mjs).
function finConsigne({ message, web = '', webVerifie = false, mode = null, actions = null, indice = null, enPeu = false }) {
  const agir = Array.isArray(actions) && actions.length && !web;
  return `N’invente aucun fait, chiffre, nom ni lien. ${webVerifie ? 'Appuie-toi sur les résultats web (liens vérifiés) et cite-les avec [1], [2] ; n’écris aucun autre lien.' : web ? 'Aucun lien n’a pu être vérifié : n’affirme rien comme vérifié et n’écris aucun lien (Léo ajoute lui-même la phrase qui le dit).' : 'Si la réponse dépend de l’actualité ou d’un fait que tu n’as pas, dis-le.'}
${agir ? `Si son message demande une action de la liste, écris sa ligne ACTION: id (Léo sait la faire : ne réponds pas « je ne peux pas ») ; sinon réponds-lui toi-même.\n${indice ? `Indice (ce que Léo a appris de demandes semblables, à vérifier avec sa phrase) : ACTION: ${indice}\n` : ''}` : ''}${enPeu && !web && !mode ? EN_PEU : ''}
Son message : ${remettreLignes(message)}`;
}

// La boucle : 1re passe ; si le cerveau demande une recherche, on cherche et on refait UNE passe.
// rediger(consigne) → texte|null ; chercher(requête) → [{titre, url, extrait}].
// verifier(liste) → seulement les sources dont le lien existe vraiment (défaut : verifierSources, remplaçable pour les tests).
// Renvoie null si aucun cerveau n'a répondu, sinon { texte, choix, montrer, sources? } (texte peut être vide ;
// sources absent s'il n'y en a aucune).
// La phrase honnête (AUCUNE_SOURCE) est ajoutée une seule fois par finaliserReponse : le cerveau ne la répète pas.
export const SANS_SOURCE_RECHERCHER = 'Mode rechercher : je n’ai trouvé aucune source vérifiable pour te répondre, alors je ne réponds pas de mémoire. Tu peux reformuler ta question plus précisément (un nom, un lieu, une date), ou dire « mode normal » pour que je réponde en te disant ce qui n’est pas vérifié.';
export const SANS_SOURCE = 'aucun lien vérifié : n’affirme rien comme vérifié, n’écris aucun lien, n’invente aucun fait';
// Un bouton qui parle de retenir, se souvenir, mémoriser, oublier, annuler ou remettre comme avant.
// Boutons lus avant le filtre (puis 4 gardés) : une page ne peut pas évincer les bons boutons en en écrivant beaucoup.
const BOUTONS_LUS = 12;
const BOUTON_MEMOIRE = /(?<![\p{L}])(?:reten\p{L}*|retien\p{L}*|souvien\p{L}*|souvenir\p{L}*|m[ée]moris\p{L}*|oubli\p{L}*|annul\p{L}*|remet\p{L}*|comme avant|d[ée]fai\p{L}*)(?![\p{L}])/iu;
const NB_CHOIX = 4;
const pages = n => n ? `J’ai trouvé ${n} page${n > 1 ? 's' : ''}` : 'Rien trouvé sur le web';
export async function reflechir(entree, { rediger, chercher, verifier = verifierSources }) {
  const decisions = entree.decisions || [];
  // 8 candidats au plus avant la vérification, 4 gardés au plus après.
  const max = entree.maxSources || MAX_SOURCES; // 5 pour une question d'actualité
  // Réponse vivante (flux.mjs) : la page voit « Je vérifie les liens… » puis le nombre gardé. Sans flux : rien.
  const verifiees = async liste => {
    const l = nettoyerSources(liste); if (!l.length) return [];
    etape('liens', `Je vérifie ${l.length} lien${l.length > 1 ? 's' : ''}…`);
    let ok = []; try { ok = nettoyerSources(await verifier(l, { max }), max); } catch { ok = []; }
    verifierArret(); // « Arrêter » pendant la vérification : on s'arrête là
    etape('liens', ok.length ? `${ok.length} lien${ok.length > 1 ? 's' : ''} vérifié${ok.length > 1 ? 's' : ''}` : 'Aucun lien n’a pu être vérifié', 'fait');
    return ok;
  };
  let sources = await verifiees(entree.sources);
  // Une recherche a eu lieu (recherche « actuel ») mais aucun lien n'a pu être vérifié : le cerveau le sait.
  let rechercheFaite = !!entree.recherche || nettoyerSources(entree.sources).length > 0;
  let web = blocWeb(sources) || (rechercheFaite ? `Recherche web : ${SANS_SOURCE}.\n\n` : '');
  // Séance 28 : le cerveau peut choisir une action de Léo, seulement à la 1re passe et sans extraits web.
  const ids = new Set((Array.isArray(entree.actions) ? entree.actions : []).map(a => a.id));
  const peutAgir = ids.size > 0 && !web;
  // Actualité : pas d'auto-relecture (elle doublait le temps ; les liens et renvois sont de toute façon revérifiés après).
  // Pour FreeLLMAPI (en ligne, jamais rien de privé) : la même question, sans ton profil, tes décisions, tes savoir-faire ni la discussion.
  // Un long message est peut-être un texte collé (contrat, mail d'un client) : il n'y va pas.
  const publique = plus => entree.message.length <= 1500 && consigne({ message: entree.message, mode: entree.mode, actualite: entree.actualite, web, webVerifie: sources.length > 0, peutChercher: false, ...plus });
  // debut : la partie qui ne change pas, à garder tout devant (la mémoire de Léo se range juste après) ; sujet : ta phrase seule, pour retrouver les bonnes leçons.
  const demander = (e, options) => rediger(consigne(e), { debut: debutConsigne(e), echanges: e.echanges ? texteEchange(e.echanges) : '', fin: finConsigne(e), sujet: entree.message, sansDerniers: !!e.echanges, ...options });
  let brut = await demander({ ...entree, decisions, web, webVerifie: sources.length > 0, peutChercher: !!chercher, actions: peutAgir ? entree.actions : null },
    { publique: publique({ peutChercher: !!chercher }), ...(peutAgir ? { critique: !!entree.critiqueRouteur } : entree.actualite ? { critique: false } : {}) });
  if (!brut) return null;
  let o = lireOutils(brut, { max: BOUTONS_LUS, fiches: peutFiches(entree.mode) });
  const choisie = peutAgir ? o.actions.find(x => ids.has(x)) : null;
  if (choisie) return { action: choisie, texte: o.texte, choix: [], montrer: null, fiches: [] };
  // Le cerveau a reconnu une question sur ce qui est ouvert ou valable : repondreLibre fait cette recherche-là.
  if (o.valable && entree.peutValable && !web) return { valable: o.valable };
  if (o.chercher && chercher && !web) {
    rechercheFaite = true;
    let res = [];
    etape('web', `Je cherche sur le web : « ${o.chercher} »…`);
    try { res = (await chercher(o.chercher)) || []; } catch { res = []; }
    verifierArret();
    etape('web', pages(res.length), 'fait');
    sources = await verifiees(res);
    web = blocWeb(sources) || `Recherche web « ${o.chercher} » : aucun résultat utilisable, ${SANS_SOURCE}.\n\n`;
    brut = await demander({ ...entree, decisions, web, webVerifie: sources.length > 0, peutChercher: false, actions: null }, { publique: publique() });
    if (!brut) return null;
    o = lireOutils(brut, { max: BOUTONS_LUS, fiches: peutFiches(entree.mode) });
  }
  // MONTRER : seulement une décision de la liste donnée au cerveau (12 au plus).
  // Avec des résultats web dans le contexte, MONTRER est ignoré : une page web ne doit pas pouvoir choisir la carte.
  const plafond = Math.min(12, decisions.length);
  const montrer = !sources.length && o.montrer && o.montrer <= plafond ? o.montrer : null;
  // Avec des extraits web dans le contexte, un bouton écrit par une page (« Oui », « Valide la 2 »…) ne doit jamais
  // pouvoir valider une carte : tout choix que le chat lirait comme une réponse à une carte est retiré.
  // Même chose pour un bouton qui serait lu comme une leçon (« Retiens que… », « Non, c'est faux… ») ou qui parle de
  // retenir / annuler / remettre comme avant. Le filtre passe AVANT la coupe à 4 : un bouton sûr n'est pas perdu.
  // Un bouton écrit par le cerveau ne porte jamais de lien ni de réglage de moteur (un clic l'enverrait comme ta phrase).
  let choix = o.choix.filter(x => !/https?:\/\/|www\.|searxng/i.test(x));
  if (sources.length && choix.length) {
    const { lireReponse } = await import('./conversation.mjs');
    const { detecterLecon } = await import('./memoire.mjs');
    // Séance 27 : ni commande de mode, ni « garde ces fiches », ni note de révision écrite par une page.
    choix = choix.filter(x => lireReponse(x) === null && !detecterLecon(x) && !BOUTON_MEMOIRE.test(x) && !estCommande(x));
  }
  choix = choix.slice(0, NB_CHOIX);
  // Liens inventés et renvois [n] sans source retirés ; seules les sources vraiment citées sont renvoyées (à part du texte).
  // Les liens de son message ou de son profil ne sont pas inventés : ils restent (sans devenir des sources vérifiées).
  const fin = finaliserReponse(o.texte, sources, { rechercheFaite, autorises: [entree.message, entree.moi].filter(Boolean) });
  return { ...fin, choix, montrer, fiches: o.fiches };
}

// ---------- « Explique plus simplement » ----------
// Sous une réponse sourcée (actualité), ce bouton refait la MÊME réponse avec des mots d'enfant de 5 ans et une comparaison
// de la vie de tous les jours. Le cerveau ne reçoit que la réponse d'avant (pas le web) : aucun fait nouveau.
// Garde-fou fixe : un nombre (en chiffres ou en lettres) ou un nom propre absent de la réponse d'avant fait refuser la version simple.
export { PLUS_SIMPLE };
const RE_PLUS_SIMPLE = /^\s*(?:l[ée]o\s*[,:]\s*)?(?:peux-tu |tu peux )?(?:explique|r[ée]explique|redis)(?:[- ](?:le|la|les|moi|nous|[çc]a))*\s+(?:plus|encore plus)\s+simple(?:ment)?\s*(?:stp|svp|s.il te pla[iî]t)?\s*[.!?]*\s*$|^\s*(?:plus simple|en plus simple|simplifie(?:[- ](?:le|la|moi))?)\s*(?:stp|svp)?\s*[.!?]*\s*$/iu;
export const veutPlusSimple = t => RE_PLUS_SIMPLE.test(String(t || ''));
export const SIMPLE_SANS_CERVEAU = 'Pour réexpliquer plus simplement, il me faut un cerveau (local ou en ligne, gratuit). Dis « branche un cerveau en ligne » et je te montre.';
export const SIMPLE_REFUSE = 'Je n’ai pas réussi à la simplifier sans risquer d’ajouter un chiffre ou un nom qui n’était pas dans les sources. Voici la réponse d’avant :';
export const SIMPLE_ECHEC = 'Je n’ai pas réussi à la simplifier cette fois (mon cerveau n’a pas répondu). Voici la réponse d’avant :';
// Exportés : le dessin animé (animation/scenario.mjs) passe par les mêmes garde-fous.
export const nombres = t => new Set((String(t).replace(/\[\d{1,2}\]/g, ' ').match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.')));
// Nombres écrits en lettres (« deux mille vingt-sept », « quarante pour cent ») : refusés s'ils n'étaient pas dans la réponse d'avant.
const EN_LETTRES = /(?<![\p{L}])(?:z[ée]ro|deux|trois|quatre|six|sept|huit|neuf|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cent|cents|mille|millions?|milliards?|pour ?cent|dizaines?|centaines?|milliers?)(?![\p{L}])/giu;
export const motsNombres = t => new Set((String(t).toLowerCase().match(EN_LETTRES) || []));
// Noms propres : un mot à majuscule qui n'ouvre pas une phrase (« Elon », « Google »).
export const nomsPropres = t => new Set([...String(t).matchAll(/(?<![.!?:\n]\s|^)(?<=[\s(«"’'-])(\p{Lu}[\p{L}\p{N}-]+)/gmu)].map(m => m[1].toLowerCase()));
const COURANTS = new Set(['léo', 'leo', 'ia', 'ai']);
// dernier : le message de Léo d'avant ({ texte, sources: [{ n, titre, url, site, image? }] }).
// Renvoie null s'il n'y a rien à simplifier (pas de réponse sourcée juste avant).
export async function simplifier(dernier, { rediger } = {}) {
  const sources = (Array.isArray(dernier?.sources) ? dernier.sources : []).filter(x => /^https?:\/\//i.test(String(x?.url || ''))).sort((a, b) => a.n - b.n);
  if (!dernier?.texte || !sources.length) return null;
  // Renvois renumérotés 1, 2, 3… dans l'ordre des sources (finaliserReponse numérote par position).
  const vers = new Map(sources.map((x, k) => [String(x.n), k + 1]));
  const avant = String(dernier.texte).replace(/\[(\d{1,2})\]/g, (m, n) => (vers.has(n) ? `[${vers.get(n)}]` : ''));
  rediger ??= async (c, o = {}) => (await import('./ia.mjs')).rediger(c, { repli: null, tache: 'general', flux: true, ...o });
  const t = await rediger(`Raconte cette réponse à un enfant de 5 ans. Ce n’est pas un résumé : c’est une vraie explication, comme un grand frère qui explique.
- Commence par UNE phrase qui dit le plus important, avec des mots d’enfant.
- Puis reprends chaque point, dans le même ordre, avec son renvoi [1], [2]… Phrases de 12 mots au plus. Remplace chaque mot difficile par ce qu’il veut dire (« une action, c’est un petit morceau d’une entreprise qu’on peut acheter »).
- Mets UNE comparaison qui colle au sujet et qui aide à comprendre le point le plus important, placée juste après ce point (« C’est comme… »). Elle doit ressembler vraiment à ce qui se passe, pas être une image au hasard collée à la fin.
- Garde exactement les mêmes faits : n’ajoute aucun fait, aucun nom, aucun chiffre, aucune date qui n’est pas dans la réponse.
- N’écris aucun lien. Pas de question à la fin.

La réponse à simplifier :
${avant}`, { memoire: false });
  const garderAvant = () => { const f = finaliserReponse(avant, sources.map(({ n, ...x }) => x)); return f; };
  if (!t) { const f = garderAvant(); return { texte: `${SIMPLE_ECHEC}\n\n${f.texte}`, humeur: 'desole', ...(f.sources?.length ? { sources: f.sources } : {}) }; }
  // Garde-fou : aucun chiffre, nombre en lettres ni nom propre absent de la réponse d'avant (« 5 ans » vient de la consigne).
  const tSansAge = t.replace(/5 ans/g, ' ');
  const permis = nombres(avant), permisMots = motsNombres(avant), permisNoms = new Set([...nomsPropres(avant), ...[...String(avant).matchAll(/\p{Lu}[\p{L}\p{N}-]+/gu)].map(m => m[0].toLowerCase())]);
  const ajoutes = [...[...nombres(tSansAge)].filter(x => !permis.has(x)), ...[...motsNombres(tSansAge)].filter(x => !permisMots.has(x)), ...[...nomsPropres(t)].filter(x => !permisNoms.has(x) && !COURANTS.has(x))];
  const garder = sources.map(({ n, ...x }) => x);
  if (ajoutes.length) { const f = finaliserReponse(avant, garder); return { texte: `${SIMPLE_REFUSE}\n\n${f.texte}`, humeur: 'desole', ...(f.sources?.length ? { sources: f.sources } : {}) }; }
  const f = finaliserReponse(t, garder);
  // Pas de renvoi gardé : le texte reste, avec les sources de la réponse d'avant (c'est la même réponse, simplifiée).
  if (!f.sources?.length) return { texte: nettoyerReponse(t, garder), humeur: 'explique', sources: garder.map((x, k) => ({ ...x, n: k + 1 })) };
  return { texte: f.texte, humeur: 'explique', sources: f.sources };
}

export const TROP_LONG = 'Ton message est très long pour le cerveau de ton PC : j’ai lu le début et la fin, pas tout le milieu. Envoie-le en plusieurs fois si tu veux que je lise tout.';
// L'échange en cours, pour que le cerveau sache de quoi on parle : les derniers messages, coupés, secrets masqués.
// 10 au plus. Quand il y en a trop, Léo en oublie 6 d'un coup, pas un à chaque message : le début reste pareil, le cerveau du PC ne relit que la fin.
const GARDES = 10, OUBLIES = 6;
export function texteEchanges(messages, masquer = t => t) {
  const l = (Array.isArray(messages) ? messages : []).filter(m => m && (m.qui === 'moi' || m.qui === 'lion') && m.texte);
  return l.slice(Math.ceil(Math.max(0, l.length - GARDES) / OUBLIES) * OUBLIES)
    .map(m => `${m.qui === 'moi' ? 'Lui' : 'Léo'} : ${m.prive ? '(réponse tirée d’un document, gardée sur le PC)' : court(masquer(m.lignes || m.texte), 300)}${m.pieces?.length ? ` [fichiers : ${m.pieces.map(p => p.nom).join(', ')}]` : ''}`).join('\n');
}
// Le début que recevra ta prochaine question dans cette discussion (preparer.mjs le fait lire d'avance).
// Le même calcul que repondreLibre : si l'un des deux change, l'autre aussi (un test compare les deux, lettre par lettre).
export async function debutProchain(id) {
  const M = await import('./memoire.mjs'), S = await import('./sessions.mjs'); let moi = '', echanges = '', mode = null;
  try { moi = (await import('./profil.mjs')).texteProfil(); } catch { /* sans profil */ }
  try { id ??= S.courante(); if (id) { // false : une discussion neuve
     echanges = texteEchanges(S.lireSession(id).messages, M.masquer); mode = S.conversation(id).mode; } } catch { /* discussion neuve */ }
  if (!estMode(mode)) mode = null; if (mode === 'rechercher') return null; // une recherche d'abord : ce début ne servirait pas
  return debutConsigne({ moi, echanges, mode, actions: (await import('./routeur.mjs')).pourCerveau(), peutChercher: true, peutValable: mode !== 'reviser' });
}

// Une question sur le monde actuel : Léo cherche sur le web AVANT de demander au cerveau.
// Même règle que la discussion (sources.mjs), en mode large ; jamais pour une phrase qui parle de Léo lui-même.
const SUR_MON_PC = /\b(mon|ma|mes) (fichier|dossier|pc)\b/i;
// L'actualité : ces mots-là ne désignent jamais une action de Léo.
const ACTU = /(?<![\p{L}\p{N}])(?:actus?|actualit[ée]s?|r[ée]cents?|r[ée]centes?|derni[eè]re?s?|nouveaut[ée]s?|202\d|qui est|sur (?:le )?web|internet)(?![\p{L}\p{N}])/iu;
// … sauf si la phrase parle de SES affaires (« trie mes derniers mails ») : elle ne part pas sur le web.
const A_MOI = /(?<![\p{L}])(?:mes|mon|ma)(?![\p{L}])/iu;

// La skill utile à cette phrase (si une est installée), donnée au cerveau comme savoir-faire.
// Séance 27 : dans un mode, la skill du mode passe d'abord (si elle est installée).
async function guidePour(message, mode = null) {
  try {
    const A = await import('./modules/atelier.mjs');
    const duMode = estMode(mode) && A.skills().find(x => x.nom === MODES[mode].skill);
    const sk = duMode || A.skillPour(message); if (!sk) return '';
    (await import('./skills.mjs')).noterUsage(sk.nom);
    return `Savoir-faire utile (skill « ${sk.nom} ») :\n${A.lireSkillInstallee(sk.nom).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n\s*/, '').slice(0, 5000)}\n\n`;
  } catch { return ''; }
}

// La conversation libre, de bout en bout : ce que Léo sait de toi, l'échange en cours, la décision montrée,
// la liste des décisions, une recherche web si la question porte sur le monde actuel, puis la réflexion.
// Imports dynamiques : pas de dépendance circulaire au chargement. Tout est remplaçable pour les tests.
// Renvoie : null (aucun cerveau n'a répondu) | { vide: true } (il a répondu, mais rien d'utilisable)
//           | { action, texte } (séance 28 : avec actions, il a choisi une action de Léo)
//           | la réponse du chat ({ texte, humeur, choix?, carte?, presentee?, sources? }).
export async function repondreLibre({ message, moi, guide, decisions, idSession, sansCartes = false, forcerRecherche = false, mode, actions = null, recents = [], indice = null, rediger, chercher, chercherActu, chercherValable, verifier, maintenant, actualitePermise = true } = {}) {
  const M = await import('./memoire.mjs'), S = await import('./sessions.mjs');
  // flux : true = la réponse s'écrit en direct si la page la suit (/api/discuter/flux) ; sinon rien ne change.
  const redigerDonne = rediger;
  let quiRepond = null, coupe = false; // le dernier cerveau qui a reçu la demande ; ta phrase était trop longue pour lui
  rediger ??= async (c, o = {}) => (await import('./ia.mjs')).rediger(c, { repli: null, tache: 'general', flux: true, surCerveau: m => { quiRepond = m; coupe = false; }, surCoupe: () => { coupe = true; }, ...o });
  const niveau = difficulte(message);
  // Séance 28 : l'appel « routeur » (avec les actions) se fait sans auto-critique, sauf en réflexion approfondie
  // (la relecture pourrait effacer la ligne ACTION, et elle double le temps de réponse).
  let critiqueRouteur = false;
  if (actions) { try { critiqueRouteur = (await import('./store.mjs')).config().ia?.reflexion === 'approfondie'; } catch {} }
  const chercherDonne = chercher;
  chercher ??= async q => versSources(await (await import('./recherche.mjs')).rechercheWeb(q, { pages: 2 }));
  const propre = surUneLigne(M.masquer(remettreLignes(message))); // masqué avec tes lignes : mise bout à bout, une colonne d'années ressemblerait à une carte
  const chercherMasque = async q => chercher(M.masquer(q)); // une clé collée par erreur ne part pas en recherche
  if (moi === undefined) { try { moi = (await import('./profil.mjs')).texteProfil(); } catch { moi = ''; } }
  if (!decisions) { try { decisions = (await import('./store.mjs')).cartes().filter(c => c.statut === 'attente'); } catch { decisions = []; } }
  // La discussion courante : son échange et la carte dont on parle (rang dans la liste en attente).
  let id = idSession, echanges = '', carteEnCours = null;
  try { id ??= S.enCours(); } catch { id = null; }
  if (id) {
    try { echanges = texteEchanges(S.lireSession(id).messages, M.masquer); } catch {}
    const k = decisions.findIndex(x => x.id === S.conversation(id).carte);
    if (k >= 0) carteEnCours = k + 1;
  }
  // Séance 27 : le mode de la discussion (apprendre, réviser, rechercher), sauf s'il est donné.
  if (mode === undefined) { try { mode = id ? S.conversation(id).mode : null; } catch { mode = null; } }
  if (!estMode(mode)) mode = null;
  if (mode === 'rechercher') forcerRecherche = true;
  if (guide === undefined) guide = await guidePour(message, mode);
  let sources = [], recherche = false;
  // « Léo, … » en tête est un appel, pas un mot de la recherche : il est retiré avant de chercher.
  // forcerRecherche : la discussion a déjà reconnu une vraie question (« comment évolue l'IA ? ») : on cherche toujours.
  // Séance 28 : avec les actions (le cerveau décide), seuls les vrais sujets du monde et l'actualité partent chercher
  // d'office ; « cherche », « trouve », « en ligne », « combien »… peuvent être une action de Léo : le cerveau choisit
  // (il garde l'outil CHERCHER). Des extraits web dans le contexte empêcheraient toute action.
  // Question d'actualité (actualite.mjs) : la recherche passe d'office, AVANT le cerveau, et il n'a pas le choix :
  // 5 pages lues et datées, plus d'un mois écartées. Rien de lisible → Léo le dit, sans réponse de mémoire.
  // actualitePermise : false quand Léo a déjà compris à coup sûr une de ses actions (« santé du PC récemment ? »).
  // Deux questions différentes (typeDeQuestion) : « nouvelles » (la date de publication compte) et « valable » (ce qui est ouvert
  // ou vrai aujourd'hui : une page de six mois peut être la bonne, ce sont ses dates limites qui comptent).
  let type = actualitePermise && !SUR_MON_PC.test(message) ? typeDeQuestion(message, maintenant ? { maintenant } : {}) : null;
  // Une action que Léo comprend à coup sûr : le cerveau garde le choix (l'action, ou l'outil VALABLE).
  if (type === 'valable' && actions) {
    try { if ((await import('./routeur.mjs')).actionAvantValable((await import('./comprendre.mjs')).comprendre(message), message, maintenant ? { maintenant } : {})) type = null; } catch {}
  }
  const actu = type === 'nouvelles';
  const repondreSurValable = async (sujet, { repli = false } = {}) => {
    const R = await import('./recherche.mjs'), quand = maintenant || new Date(), temps = {};
    // Ce qui est ouvert (bourses, concours, appels…) : une recherche en plusieurs tours et un dossier classé (approfondie.mjs).
    // chercherValable donné (tests, autre usage) : la recherche courte d'avant.
    let Ap;
    if (!chercherValable && !repli && (demandeOuverture(message) || demandeOuverture(sujet)) && (Ap = await import('./approfondie.mjs')).demandeAppel(`${message} ${sujet}`)) {
      return Ap.repondreApprofondi({ message: propre, sujet, ouverture: true, masquer: M.masquer, echanges, ...(maintenant ? { maintenant } : {}), ...(verifier ? { verifier } : {}), ...(redigerDonne ? { rediger: redigerDonne } : {}) });
    }
    chercherValable ??= async (q, o = {}) => R.rechercheValable(q, { ...o, maintenant: quand });
    const t0 = Date.now();
    etape('web', repli ? 'Rien de récent : je cherche ce qui est valable aujourd’hui…' : 'Je cherche ce qui est ouvert ou valable aujourd’hui…');
    let res; try { res = await chercherValable(M.masquer(sujet), { langue: langue(message), ouverture: demandeOuverture(message) || demandeOuverture(sujet) }); } catch { res = null; }
    verifierArret();
    temps.recherche = Date.now() - t0;
    const lues = res?.resultats?.length || 0;
    etape('web', lues ? `J’ai lu ${lues} page${lues > 1 ? 's' : ''} et comparé les dates` : 'Aucune page lisible', 'fait');
    if (!lues && !res?.nonLues?.length && repli) return null;
    const ecrire = async (regles, pagesSures) => {
      const t1 = Date.now();
      const x = await reflechir({ message: propre, decisions, carteEnCours, moi, guide, echanges, sources: pagesSures, recherche: true, mode, actualite: regles, maxSources: 5 }, { rediger, chercher: null, verifier: async l => l });
      temps.cerveau = Date.now() - t1;
      return x;
    };
    const { sources: citees, ...f } = await R.repondreValable(res, { ecrire, maintenant: quand, repli, ...(verifier ? { verifier } : {}) });
    verifierArret();
    return { ...f, humeur: citees?.length ? 'explique' : 'question', durees: temps, ...(citees?.length ? { sources: citees } : {}) };
  };
  if (type === 'valable') return repondreSurValable(requeteValable(message));
  // Une vraie question, et seulement un petit cerveau sur le PC pour y répondre : Léo lit des pages d'abord (sens.mjs, approfondie.mjs), un seul tour.
  // Ce qui parle de toi ou de quelqu'un ne part pas tout seul : le cerveau du PC répond, et un bouton propose la recherche.
  let proposerWeb = false;
  if (!type && !mode && !redigerDonne && !chercherDonne && !SUR_MON_PC.test(message) && !parleDeLeo(message)) {
    const Se = await import('./sens.mjs'), monde = Se.questionDuMonde(sansAppel(message) || message);
    if (monde) {
      const Ap = await import('./approfondie.mjs'), { comprendre } = await import('./comprendre.mjs'), c = comprendre(message);
      if ((c.certitude === 'faible' || ['capacites', 'aide', 'salut', 'merci'].includes(c.meilleure?.id)) && (await Ap.lesCerveaux((await import('./ia.mjs')).cerveauImpose()).catch(() => ({}))).ou === 'local') {
        if (monde === 'demander') proposerWeb = true;
        else {
          const r = await Ap.repondreApprofondi({ message: propre, sujet: Se.sansFormule(sansAppel(message) || message), ouverture: false, tours: 1, masquer: M.masquer, ...(maintenant ? { maintenant } : {}) });
          if (r && !r.sansDossier && r.dossier) return r; // rien trouvé, ou pas de connexion : le cerveau répond seul, comme avant
        }
      }
    }
  }
  let actualite = '', resActu = null;
  const durees = {}; // temps de chaque étape d'une réponse d'actualité (montré en petit sous la réponse)
  if (actu) {
    recherche = true;
    const R = await import('./recherche.mjs');
    chercherActu ??= async (q, o = {}) => R.rechercheActualite(q, { ...o, ...(maintenant ? { maintenant } : {}) });
    const t0 = Date.now();
    etape('web', 'Je cherche l’actualité sur le web…');
    try { resActu = await chercherActu(M.masquer(requeteActualite(message)), { langue: langue(message) }); } catch { resActu = null; }
    verifierArret();
    durees.recherche = Date.now() - t0;
    const lues = resActu?.resultats?.length || 0;
    etape('web', lues ? `J’ai lu ${lues} page${lues > 1 ? 's' : ''} récente${lues > 1 ? 's' : ''}` : 'Rien de récent trouvé', 'fait');
    if (!resActu?.resultats?.length) {
      // Rien du dernier mois : au lieu de s'arrêter là, Léo cherche ce qui reste vrai aujourd'hui, avec les dates.
      const v = resActu && !resActu.horsLigne && !resActu.moteurEnPanne ? await repondreSurValable(requeteActualite(message), { repli: true }) : null;
      return v?.sources?.length ? v : { texte: R.texteSansActu(resActu), humeur: 'question', durees };
    }
    sources = R.versSourcesActu(resActu);
    actualite = R.reglesActualite({ recentes: resActu.recentes ?? 0, ...(maintenant ? { maintenant } : {}) });
  } else {
    const auto = actions ? questionMonde(message) || (ACTU.test(sansAppel(message)) && !A_MOI.test(message) && !parleDeLeo(message)) : questionMonde(message, { large: true });
    if ((forcerRecherche || auto) && !SUR_MON_PC.test(message)) {
      recherche = true;
      etape('web', 'Je cherche sur le web…');
      try { sources = await chercherMasque(sansAppel(message) || message); } catch { sources = []; }
      verifierArret();
      etape('web', pages(Array.isArray(sources) ? sources.length : 0), 'fait');
    }
  }
  const t1 = Date.now();
  const r = await reflechir({ message: propre, decisions, carteEnCours, moi, guide, echanges, sources, recherche, mode, actions, recents, indice, enPeu: niveau === 'facile', critiqueRouteur, peutValable: !actu && !sources.length && !recherche && mode !== 'reviser', ...(actu ? { actualite, maxSources: 5 } : {}) }, { rediger, chercher: chercherMasque, ...(verifier ? { verifier } : {}) });
  if (actu) durees.cerveau = Date.now() - t1;
  if (!r) return null;
  if (r.valable) return repondreSurValable(r.valable); // le cerveau a reconnu la question lui-même, sans mot-clé
  // Actualité : le cerveau n'a cité aucune source (il a répondu de mémoire) → la liste datée des pages vérifiées, pas sa réponse.
  if (actu && !r.sources?.length) {
    const R = await import('./recherche.mjs');
    let ok = [];
    try { ok = nettoyerSources(await (verifier || verifierSources)(nettoyerSources(sources), { max: 5 }), 5); } catch { ok = []; }
    verifierArret();
    if (!ok.length) return { texte: R.texteSansActu(resActu), humeur: 'question', durees };
    const f = finaliserReponse(R.listeActu(ok), ok, { rechercheFaite: true });
    return { texte: f.texte, humeur: 'explique', durees, ...(f.sources?.length ? { sources: f.sources, choix: [PLUS_SIMPLE] } : {}) };
  }
  // Actualité avec sources citées : le bouton « Explique plus simplement » (même contenu, mots simples).
  if (actu) return { texte: r.texte, humeur: 'explique', choix: [...new Set([...r.choix.slice(0, 3), PLUS_SIMPLE])], sources: r.sources, durees };
  // Séance 28 : le cerveau a choisi une action de Léo (discussion.mjs la lance avec ta phrase).
  if (r.action) return { action: r.action, texte: r.texte };
  // Mode rechercher : sans source vérifiée, Léo ne répond pas de mémoire (même si le cerveau a écrit quelque chose).
  if (mode === 'rechercher' && !r.sources?.length) return { texte: SANS_SOURCE_RECHERCHER, humeur: 'question', choix: ['Mode normal'] };
  // Modes apprendre et réviser : les fiches proposées par le cerveau attendent ton « garde ces fiches ».
  const avecFiches = r.fiches?.length ? { fichesProposees: r.fiches } : {};
  const avecSources = r.sources?.length ? { sources: r.sources } : {}; // liens déjà vérifiés, affichés à part par le chat (clé absente sinon)
  // Depuis l'extension (sansCartes), on ne peut pas répondre aux cartes : l'IA ne montre rien.
  const montree = !sansCartes && r.montrer && decisions[r.montrer - 1];
  if (montree) {
    // La décision est présentée en clair AVANT le texte de l'IA : ce texte (qui peut venir du web)
    // ne peut pas maquiller la carte. Tu sais toujours à quoi tu dirais oui.
    const p = (await import('./conversation.mjs')).presenter(montree, r.montrer, decisions.length);
    return { texte: r.texte ? `${p.texte}\n\n${r.texte}` : p.texte, humeur: 'explique', choix: p.choix, carte: montree.id, presentee: true, ...avecSources, ...avecFiches };
  }
  if (!r.texte) return { vide: true };
  // Une demande difficile, et c'est le cerveau du PC qui a répondu : un bouton pour la redemander à un cerveau en ligne, s'il y en a un.
  let plusFort = false;
  if (niveau === 'difficile' && !redigerDonne && !sansCartes && quiRepond && !quiRepond.enLigne) try { const I = await import('./ia.mjs'); plusFort = !I.cerveauImpose() && I.cerveauxEnLigne('general').some(x => !x.sansPrive); } catch { /* sans bouton */ }
  const choix = [...(plusFort ? [PLUS_FORT] : []), ...(proposerWeb ? [(await import('./sens.mjs')).CHERCHER_WEB] : []), ...r.choix].slice(0, 4);
  return { texte: coupe ? `${TROP_LONG}\n\n${r.texte}` : r.texte, humeur: 'explique', ...(choix.length ? { choix } : {}), ...avecSources, ...avecFiches };
}
