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
  's.est pass[ée]e?s?', 'se passe', 'tendances? actuelles?',
  '[ée]lections?', 'scrutin', 'pr[ée]sidentielles?', 'l[ée]gislatives?', 'tirage', 'loto',
  'r[ée]sultats? (?:du|des|de la|de l) ?(?:match|matchs|[ée]lections?|vote|bac|concours|loto|tirage|championnat)',
  '(?:score|classement) (?:du|de la|des|de l)', 'cours (?:du|de la|de l) ?(?:bitcoin|dollar|euro|naira|franc|or|p[ée]trole|baril|bourse)',
  // anglais
  'today', 'right now', 'currently', 'tonight', 'yesterday', 'what happened', 'going on', 'elections?', 'lottery', 'stock price',
].join('|'));
// Une vraie question ou une demande d'information.
const QUESTION = /\?\s*$|^\s*(?:qui|que|quoi|quel(?:le)?s?|quand|o[uù]|comment|combien|pourquoi|est-ce|y a-t-il|qu.est|c.est quoi|dis[- ]moi|donne[- ]moi|raconte[- ]moi|fais[- ]moi le point|r[ée]sume|cherche|trouve|who|what|when|where|how|why|is|are|did|does|tell me|give me|any)(?![\p{L}])|(?:je veux|j.aimerais|je voudrais|je cherche) (?:savoir|conna[iî]tre|les|des|un point|le point)/iu;
// Ses affaires à lui (« quoi de neuf dans mes mails ») : jamais sur le web.
const A_MOI = re('mes|mon|ma|nos|notre|my|mine|our');
// Ses affaires dans Léo (« ce qui m'attend sur le tableau aujourd'hui ») : Léo répond lui-même, sans le web.
const PERSO = re('m.attend|me concerne|tableau|cartes?|d[ée]cisions?|rappels?|t[aâ]ches?|agenda|planning|emploi du temps|mails?|e-?mails?|courriels?|messages?|inbox|calendar|reminders?|tasks?');
const SUR_MON_PC = re('(?:mon|ma|mes) (?:fichiers?|dossiers?|pc|ordi(?:nateur)?|disque)');
// Une demande d'écriture ou d'action (« écris un poème sur 2026 », « trie les mails récents ») : ce n'est pas une question d'actualité.
const ORDRE = /^\s*(?:[ée]cri[st]?|r[ée]dige|traduis|corrige|reformule|invente|imagine|calcule|range|trie|nettoie|supprime|efface|d[ée]place|organise|cr[ée]e|programme|rappelle|planifie|envoie|publie|ouvre|lance|installe|write|translate|draft|compose|create|remind|send|delete|open)(?![\p{L}])/iu;
const A_TOI = re('tu|te|t|toi|vous|you');
const JE = /(?:^|[\s,;])(?:j[’']|je\s)/iu;

// L'année en cours ou la précédente citée (« en 2026 ») compte comme un indice fort.
function anneeRecente(t, maintenant) {
  const a = maintenant.getFullYear();
  return [...t.matchAll(/(?<![\p{N}])(20\d\d)(?![\p{N}])/gu)].some(m => Number(m[1]) >= a - 1 && Number(m[1]) <= a + 1);
}

export function estActualite(texte, { maintenant = new Date() } = {}) {
  const t = sansAppel(texte).trim();
  if (t.length < 4 || t.length > 600) return false;
  if (ORDRE.test(t) || A_MOI.test(t) || PERSO.test(t) || SUR_MON_PC.test(t) || parleDeLeo(t)) return false;
  const question = QUESTION.test(t);
  // « récemment j'ai acheté un PC » : il raconte, il ne demande rien.
  if (!question && JE.test(t)) return false;
  if (FORT.test(t) || anneeRecente(t, maintenant)) return true;
  return question && FAIBLE.test(t) && !A_TOI.test(t);
}

// Ce qu'on garde pour le moteur : le sujet, sans les mots qui disent seulement « du récent » (le moteur filtre déjà par date).
const BRUIT = [
  /quoi de neuf/giu, /c[’']est(?: quoi)?/giu, /qu[’']est-ce (?:qui|que)/giu, /est-ce que/giu, /(?:ces|les) derniers? (?:temps|jours|semaines|mois)/giu,
  /dernier temps/giu, /derni[eè]rement/giu, /r[ée]cemment/giu, /en ce moment/giu, /actuellement/giu, /aujourd[’']?hui/giu,
  /dis[- ]moi|donne[- ]moi|raconte[- ]moi|fais[- ]moi le point|tu sais|tu peux/giu, /quelles? sont les/giu, /y a-t-il/giu,
  /what[’']?s new|these days|lately|recently|nowadays|tell me|give me/giu, /[?!«»"]|\.(?=\s|$)/g,
];
const BORDS = /^(?:sur|en|dans|de|du|des|d[’']|c[oô]t[ée]|[àa] propos (?:de|d[’'])|concernant|pour|au|aux|[àa]|about|in|on|with|of|et|,)\s+/iu;
export function requeteActualite(texte) {
  let t = sansAppel(texte);
  for (const r of BRUIT) t = t.replace(r, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 4 && BORDS.test(t); i++) t = t.replace(BORDS, '').trim();
  return (t.length >= 2 ? t : sansAppel(texte).replace(/[?!]/g, '').trim()).slice(0, 160);
}

// ---------- Dates ----------
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const dateFr = d => `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
export const moisFr = d => `${MOIS[d.getMonth()]} ${d.getFullYear()}`;

// Une date lisible, ni avant 2000, ni plus de 2 jours dans le futur.
export function lireDate(v, maintenant = new Date()) {
  const s = String(v ?? '').trim();
  if (!s || s.length > 40) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00Z`) : new Date(s);
  const t = d.getTime();
  if (!Number.isFinite(t) || d.getUTCFullYear() < 2000 || t > maintenant.getTime() + 2 * 86_400_000) return null;
  return d;
}

const NOMS_DATE = new Set(['article:published_time', 'og:published_time', 'og:article:published_time', 'datepublished', 'publishdate', 'publish-date', 'publish_date',
  'published_date', 'published-date', 'pubdate', 'date', 'dc.date', 'dc.date.issued', 'dcterms.date', 'dcterms.created', 'sailthru.date', 'parsely-pub-date', 'article.published']);
// La date de publication d'une page, ou null. Seulement la publication (pas la « mise à jour », qui rajeunit une vieille page).
export function dateDePage(html, url = '', maintenant = new Date()) {
  const h = String(html || '').slice(0, 300_000);
  for (const m of h.matchAll(/<meta\b[^>]*>/gi)) {
    const attr = k => new RegExp(`\\b${k}\\s*=\\s*(["'])(.*?)\\1`, 'i').exec(m[0])?.[2];
    const nom = (attr('property') || attr('name') || attr('itemprop') || '').toLowerCase();
    if (NOMS_DATE.has(nom)) { const d = lireDate(attr('content'), maintenant); if (d) return d; }
  }
  const ld = /"datePublished"\s*:\s*"([^"]{8,40})"/i.exec(h);
  if (ld) { const d = lireDate(ld[1], maintenant); if (d) return d; }
  const tm = /<time\b[^>]*\bdatetime\s*=\s*(["'])(.*?)\1/i.exec(h);
  if (tm) { const d = lireDate(tm[2], maintenant); if (d) return d; }
  const u = /\/(20\d\d)[/-](\d{1,2})[/-](\d{1,2})(?:[/-]|$)/.exec(String(url || ''));
  if (u) { const d = lireDate(`${u[1]}-${u[2].padStart(2, '0')}-${u[3].padStart(2, '0')}`, maintenant); if (d) return d; }
  return null;
}

export function estRecente(date, maintenant = new Date(), jours = JOURS_RECENT) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return false;
  const age = maintenant.getTime() - date.getTime();
  return age <= jours * 86_400_000 && age >= -2 * 86_400_000;
}
