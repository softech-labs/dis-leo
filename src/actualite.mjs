// Questions d'actualité : Léo cherche d'office, sans laisser le cerveau répondre de mémoire.
// Pourquoi : la mémoire d'un cerveau s'arrête à la date de son entraînement. À « quoi de neuf en IA ces derniers temps ? »,
// un petit cerveau local (qwen3:4b) répondait de mémoire, vaguement, même avec des sources sous les yeux.
//
// - estActualite(texte)     : la phrase demande-t-elle des nouvelles récentes ? Règle fixe, sans réseau ni IA, français et anglais.
// - requeteActualite(texte) : la phrase nettoyée pour le moteur (« quoi de neuf ces derniers temps sur l'IA ? » → « l'IA »).
// - dateDePage(html, url)   : la date de publication d'une page (balises meta, JSON-LD, <time>, adresse /2026/12/15/).
// - estRecente(date)        : publiée il y a moins d'un mois (31 jours).
// - dateFr(date)            : « 15 décembre 2026 ».
// La recherche elle-même (5 pages lues, tri par date) est dans recherche.mjs (rechercheActualite).
import { parleDeLeo, sansAppel } from './sources.mjs';

export const JOURS_RECENT = 31;
export const PLUS_SIMPLE = 'Explique plus simplement'; // le bouton sous une réponse d'actualité sourcée (reflexion.mjs)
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
// Indices FAIBLES : seulement dans une vraie question, et pas une question sur toi ou sur Léo (« comment tu vas aujourd'hui ? »).
const FAIBLE = re([
  'en ce moment', 'actuellement', 'aujourd.?hui', 'maintenant', 'hier', 'avant-?hier', 'ce soir', 'ce matin', 'cette nuit',
  's.est pass[ée]e?s?', 's.est-il pass[ée]', 'se passe(?:-t-il)?', 'y a-t-il eu', 'depuis (?:un|une|quelques) (?:mois|semaines?|jours)', 'tendances? actuelles?',
  '[ée]lections?', 'scrutin', 'pr[ée]sidentielles?', 'l[ée]gislatives?', 'tirage', 'loto',
  'r[ée]sultats? (?:du|des|de la|de l) ?(?:match|matchs|[ée]lections?|vote|bac|concours|loto|tirage|championnat)',
  '(?:score|classement) (?:du|de la|des|de l)', 'cours (?:du|de la|de l) ?(?:bitcoin|dollar|euro|naira|franc|or|p[ée]trole|baril|bourse)',
  // anglais
  'today', 'right now', 'currently', 'tonight', 'yesterday', 'what happened', 'going on', 'elections?', 'lottery', 'stock price',
].join('|'));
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

export function estActualite(texte, { maintenant = new Date() } = {}) {
  const t = sansAppel(texte).trim();
  if (t.length < 4 || t.length > 600) return false;
  if (ORDRE.test(t) || A_MOI.test(t) || PERSO.test(t) || SUR_MON_PC.test(t) || parleDeLeo(t)) return false;
  if (BAVARDAGE.test(t)) return false;
  // « qu'est-ce que tu as fait récemment ? », « dernière version de Léo ? » : une question sur Léo, pas sur le monde.
  if (A_TOI.test(t.replace(DEMANDE_A_TOI, ' '))) return false;
  // « récemment j'ai acheté un PC », « qu'est-ce que j'ai dépensé ce mois-ci ? » : il parle de lui. Seul « je veux savoir… » demande une info.
  if (JE.test(t) && !DEMANDE_INFO.test(t)) return false;
  const question = QUESTION.test(t.replace(SALUT, '').replace(/^[\s,!.]+/, ''));
  // Une salutation ou un merci en tête (« bonjour, il fait beau aujourd'hui ? ») : seulement avec une vraie demande de nouvelles.
  if (SALUT.test(t) && !(question && FORT.test(t))) return false;
  if (FORT.test(t) || (question && anneeRecente(t, maintenant))) return true;
  return question && FAIBLE.test(t);
}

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

// La langue de la question, pour la requête du moteur (« AI news », pas « AI actualités »).
const FR = /[àâçéèêëîïôûùœ]|(?<![\p{L}])(?:le|la|les|des|du|de|quoi|quel(?:le)?s?|est|sur|en|qui|que|ce|cette|dans|nouvelles)(?![\p{L}])/iu;
export const langue = texte => (FR.test(sansAppel(texte)) ? 'fr' : 'en');

// ---------- Dates ----------
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const dateFr = d => `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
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
