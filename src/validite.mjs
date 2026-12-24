// Ce qui est ouvert, valable ou en vigueur AUJOURD'HUI (bourses, concours, visas, appels, horaires, lois…).
// Pourquoi : « quelles bourses sont ouvertes actuellement en Belgique ? » était traitée comme une nouvelle, et les pages de plus
// d'un mois étaient jetées. Or une page publiée en août peut annoncer un appel ouvert jusqu'en janvier. Et l'inverse arrive :
// une page titrée « Appel à candidatures ouvert » dont la date limite est passée depuis un an.
//
// Ici, Léo compare lui-même les dates avec aujourd'hui : un petit cerveau (qwen3:4b) s'y trompe souvent. Aucun réseau, aucune IA.
// - lireDates(texte)      : les dates écrites (« 15 janvier 2027 », « January 15, 2027 », « 15/01/2027 », « 2027-01-15 »).
// - lireEcheances(texte)  : ouverture et date limite, d'après les mots juste avant la date (« jusqu'au », « à partir du », « deadline »).
// - statut(…)             : 'ouvert' | 'bientot' | 'ferme' | 'a-confirmer'.
// - lirePageValable(html) : les choses datées d'une page ({ nom, ouverture, limite, statut }) et les passages utiles.
// - contredit(…)          : la réponse du cerveau dit-elle « ouvert » pour une chose fermée, ou une date absente des sources ?
import { entites } from './sources.mjs';
import { dateFr } from './actualite.mjs';

const JOUR = 86_400_000;
const B = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])';
const plat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- Dates ----------
const NUM_MOIS = { janvier: 0, janv: 0, jan: 0, january: 0, fevrier: 1, fevr: 1, fev: 1, february: 1, feb: 1, mars: 2, march: 2, mar: 2, avril: 3, avr: 3, april: 3, apr: 3,
  mai: 4, may: 4, juin: 5, june: 5, jun: 5, juillet: 6, juil: 6, july: 6, jul: 6, aout: 7, august: 7, aug: 7, septembre: 8, sept: 8, september: 8, sep: 8,
  octobre: 9, oct: 9, october: 9, novembre: 10, november: 10, nov: 10, decembre: 11, december: 11, dec: 11 };
const MOTS_MOIS = Object.keys(NUM_MOIS).sort((a, b) => b.length - a.length).join('|');
const RE_JMA = new RegExp(`${B}(\\d{1,2})(?:er|st|nd|rd|th)?(?:\\s+of)?\\s+(${MOTS_MOIS})\\.?,?\\s+(20\\d\\d)${E}`, 'gu');
const RE_MJA = new RegExp(`${B}(${MOTS_MOIS})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d\\d)${E}`, 'gu');
const RE_ISO = /(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/g;
const RE_CHIFFRES = /(?<![\d/.])(\d{1,2})[/.](\d{1,2})[/.](20\d\d)(?!\d)/g;
// « du 4 août au 19 septembre 2027 » : la première date prend l'année de la seconde.
const RE_JM = new RegExp(`${B}(\\d{1,2})(?:er)?(?:\\s+(${MOTS_MOIS})\\.?)?\\s+(?:au|to|-|–)\\s+(?=\\d{1,2}(?:er)?\\s+(${MOTS_MOIS})\\.?\\s+(20\\d\\d))`, 'gu');
const faire = (a, m, j) => { const d = new Date(Date.UTC(a, m, j, 12)); return d.getUTCMonth() === m && d.getUTCDate() === j ? d : null; };

// Les positions sont celles du texte mis à plat (sans accents, en minuscules).
export function lireDates(texte, { langue = 'fr' } = {}) {
  const t = plat(String(texte || '').slice(0, 20_000)), out = [];
  const garder = (m, d) => { if (d) out.push({ date: d, debut: m.index, fin: m.index + m[0].length }); };
  for (const m of t.matchAll(RE_JMA)) garder(m, faire(+m[3], NUM_MOIS[m[2]], +m[1]));
  for (const m of t.matchAll(RE_MJA)) garder(m, faire(+m[3], NUM_MOIS[m[1]], +m[2]));
  for (const m of t.matchAll(RE_ISO)) garder(m, faire(+m[1], +m[2] - 1, +m[3]));
  // « 05/01/2027 » : jour/mois en français ; en anglais on ne devine pas si les deux sont possibles.
  for (const m of t.matchAll(RE_CHIFFRES)) { const [a, b] = [+m[1], +m[2]]; if (langue === 'en' && a <= 12 && b <= 12 && a !== b) continue; garder(m, b > 12 ? faire(+m[3], a - 1, b) : faire(+m[3], b - 1, a)); }
  for (const m of t.matchAll(RE_JM)) { const mois = NUM_MOIS[m[2] || m[3]], fin = NUM_MOIS[m[3]]; const d = faire(+m[4] - (mois > fin ? 1 : 0), mois, +m[1]); if (d) out.push({ date: d, debut: m.index, fin: m.index + m[0].length, plage: true }); }
  return out.sort((a, b) => a.debut - b.debut);
}

// ---------- Échéances ----------
// Les mots qui annoncent une date limite ou une ouverture, juste avant la date (texte à plat, sans accents).
const LIMITE = new RegExp(`${B}(?:jusqu.?(?:au|a|en)|(?:dates?|delais?)(?: et heure)? limites?|limites? de (?:depot|candidature|soumission)|avant le|au plus tard|clotur\\w*|closes?|clos|ferm(?:e|es|ent|ant|ee|ees|eture)|echeances?|expire\\w*|prend(?:ra)? fin|se termine|dernier jour|deadlines?|until|till|before|by|closing|due|no later than|ends?|last day)${E}`, 'gu');
const DEBUT = new RegExp(`${B}(?:ouvert(?:e|s|es|ure)?|ouvr\\w+|a partir du|a compter du|des le|debut\\w*|lancement|depuis le|opens?|opening|opened|starting|starts?|from|since)${E}`, 'gu');
const dernier = (re, t) => { let k = -1; for (const m of t.matchAll(re)) k = m.index; return k; };
export function lireEcheances(texte, opts = {}) {
  const t = plat(String(texte || '').slice(0, 20_000)), dates = lireDates(texte, opts), out = [];
  dates.forEach((d, i) => {
    if (d.plage) { out.push({ genre: 'ouverture', date: d.date }); return; }
    if (i && dates[i - 1].plage && d.debut - dates[i - 1].fin <= 2) { out.push({ genre: 'limite', date: d.date }); return; }
    // Les mots entre la date d'avant et celle-ci, 90 caractères au plus, sans remonter avant la fin de la phrase d'avant.
    let avant = t.slice(Math.max(i ? dates[i - 1].fin : 0, d.debut - 90), d.debut);
    const coupe = Math.max(avant.lastIndexOf('. '), avant.lastIndexOf('! '), avant.lastIndexOf('? ')); if (coupe >= 0) avant = avant.slice(coupe + 1);
    // « du 4 août 2026 au 19 septembre 2026 », « from … to … » : la seconde date ferme, la première ouvre.
    if (i && /^\s*(?:au|to|-|–|until)\s*(?:le\s+)?$/.test(avant) && t.slice(dates[i - 1].fin, d.debut).length < 14) {
      const p = out.at(-1); if (p && p.index === i - 1) p.genre = 'ouverture'; else out.push({ genre: 'ouverture', date: dates[i - 1].date });
      out.push({ genre: 'limite', date: d.date, index: i }); return;
    }
    const l = dernier(LIMITE, avant), o = dernier(DEBUT, avant);
    if (l < 0 && o < 0) return; // une date sans mot autour (publication, mise à jour) : ignorée
    out.push({ genre: l > o ? 'limite' : 'ouverture', date: d.date, index: i });
  });
  return out.map(({ index, ...x }) => x);
}

// La page le dit sans date : « l'appel est clôturé », « candidatures closes », « applications are now open ».
const CHOSE = '(?:appels?(?: [\\w-]+){0,4}|candidatures?|inscriptions?|depots?|sessions?|concours|bourses?(?: [\\w-]+){0,3}|applications?|registrations?|call(?: for \\w+)?|submissions?|position|offre|offer|scholarships?)';
const FERME_DIT = new RegExp(`${B}(?:${CHOSE} (?:(?:est|sont|is|are|has|have|now|desormais|actuellement|currently|been) ){0,3}(?:clotur(?:e|ee|es|ees)|clos(?:e|es|ed)?|ferme(?:e|s|es)?|termine(?:e|s|es)?|expire(?:e|s|d)?)|no longer (?:accepting|open|available)|n.est plus (?:ouvert|disponible|possible)|ne sont plus (?:ouvert|accept|disponible)|date limite (?:est )?(?:depassee|passee)|cloturee?s?)${E}`, 'u');
const OUVERT_DIT = new RegExp(`${B}(?:${CHOSE} (?:(?:est|sont|is|are|now|desormais|actuellement|officiellement|currently|encore|toujours|still) ){0,3}(?:ouvert(?:e|s|es)?|open)|accepting applications|ouvert(?:e|es)? aux candidatures)${E}`, 'u');
const NEGATION = new RegExp(`${B}(?:pas encore|not yet|pas|not|n.est|ne sont)${E}[^.]{0,40}$`, 'u');
export function ditParLaPage(texte) {
  const t = plat(texte);
  if (FERME_DIT.test(t)) return 'ferme';
  const m = OUVERT_DIT.exec(t);
  return m && !NEGATION.test(t.slice(Math.max(0, m.index - 50), m.index)) && !/(?:pas encore|not yet)/.test(m[0]) ? 'ouvert' : null;
}

const jour = d => Math.floor(d.getTime() / JOUR);
export const joursRestants = (d, maintenant = new Date()) => jour(d) - jour(maintenant);
// La date limite décide (le jour même est encore ouvert), puis l'ouverture. Sans date, une page qui dit « ouvert » reste à
// confirmer : elle peut être vieille. Une page qui dit « clôturé » est crue.
export function statut({ ouverture = null, limite = null, dit = null } = {}, maintenant = new Date()) {
  if (limite && joursRestants(limite, maintenant) < 0) return 'ferme';
  if (dit === 'ferme' && !limite) return 'ferme';
  if (ouverture && limite && jour(ouverture) >= jour(limite)) return 'a-confirmer'; // la page se contredit
  if (ouverture && joursRestants(ouverture, maintenant) > 0) return 'bientot';
  if (limite) return 'ouvert';
  return 'a-confirmer';
}

// ---------- Une page ----------
// Retire les blocs qui ne sont pas du contenu. En une passe (indexOf) : une page piégée ne peut pas ralentir Léo.
function sansBloc(html, balise) {
  const bas = html.toLowerCase(), ouvre = `<${balise}`, ferme = `</${balise}`;
  let out = '', i = 0;
  for (;;) {
    let a = bas.indexOf(ouvre, i);
    while (a >= 0 && /[a-z0-9-]/.test(bas[a + ouvre.length] || '')) a = bas.indexOf(ouvre, a + 1);
    if (a < 0) return out + html.slice(i);
    const b = bas.indexOf(ferme, a); if (b < 0) return out + html.slice(i); // jamais fermé : on garde le reste
    const c = bas.indexOf('>', b); out += html.slice(i, a) + ' '; i = c < 0 ? html.length : c + 1;
  }
}
const propre = s => entites(String(s).replace(/<[^<>]{0,2000}>/g, ' ')).replace(/\s+/g, ' ').trim();
// La page en morceaux lisibles : titres, paragraphes, puces, lignes de tableau (« Programme | 15 janvier 2027 »).
export function morceaux(html) {
  let h = String(html || '').slice(0, 300_000);
  for (const b of ['title', 'script', 'style', 'noscript', 'svg', 'nav', 'footer', 'aside', 'select']) h = sansBloc(h, b);
  h = h.replace(/<h([1-6])\b[^<>]{0,2000}>/gi, '\u0001').replace(/<\/t[dh]\s*>/gi, ' | ').replace(/<\/?(?:h[1-6]|p|li|ul|ol|tr|table|div|br|dt|dd|dl|article|section|main|header|blockquote|summary|details)\b[^<>]{0,2000}>/gi, m => (/^<\/h/i.test(m) ? '\u0002' : '\u0003'));
  const out = [];
  let titre = false;
  for (const x of h.split(/([\u0001-\u0003])/)) {
    if (x === '\u0001') { titre = true; continue; }
    if (x === '\u0002') { titre = false; continue; }
    if (x === '\u0003') continue;
    const texte = propre(x).replace(/(?:\s*\|\s*)+$/, '').trim();
    if (texte.length > 2) out.push({ titre, texte: texte.slice(0, 1500), ligne: texte.includes(' | ') });
    if (out.length >= 3000) break;
  }
  return out;
}
export const titreDePage = html => { const m = /<title\b[^>]{0,500}>([^<]{1,300})/i.exec(String(html || '').slice(0, 100_000)); return m ? propre(m[1]).split(/\s+[|–—]\s+/)[0].trim() : ''; };

// Une page « vérification anti-robot » ou « requête refusée », servie comme une page normale : elle ne dit rien du sujet.
const ROBOT = /requete non autorisee|acces (?:refuse|interdit)|access denied|robot challenge|captcha|being verified|just a moment|one moment, please|checking (?:your browser|the site)|are you (?:a )?human|unusual traffic|enable (?:javascript|cookies)|verif\w+ que vous etes|request blocked/;
export function estPageRobot(html) {
  const t = plat(`${titreDePage(html)} ${morceaux(html).map(m => m.texte).join(' ')}`);
  return t.length < 1200 && ROBOT.test(t);
}

// Un titre de rubrique ne nomme rien : on prend alors le titre de la page.
const RUBRIQUE = /^(?:(?:les |nos |quelles? sont les )?(?:dates?|calendrier|echeances?|delais?|deadlines?|important dates|key dates|timeline|comment|how to|conditions?|candidatures?|applications?|inscriptions?|procedure|documents?|en bref|resume|informations?|a propos|ouverture|cloture|faq|questions?|quand|when|toutes? les|liste)(?![a-z]))/;
const CONDITIONS = /(?<![a-z])(?:conditions?|eligib\w*|criteres?|nationalite\w*|ressortissants?|diplomes?|niveau|ages?|moins de \d+ ans|montant|allocation|bourse complete|frais|documents? (?:requis|a fournir)|gratuit\w*|horaires?|lundi|prix|tarifs?|taux|en vigueur|requirements?|citizens?|degree|covers?|opening hours|monday)(?![a-z])/;
const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const nomPropre = t => court(String(t || '').replace(/[[\]*_`<>|#]/g, ' '), 130); // jamais de mise en forme venue d'une page

// mots : les mots du sujet, sans accents (pour choisir les passages utiles).
// Renvoie { elements: [{ nom, ouverture, limite, statut }], dit, passages: [texte], titre }.
export function lirePageValable(html, { mots = [], maintenant = new Date(), langue = 'fr', titre = '' } = {}) {
  const page = nomPropre(titreDePage(html) || titre), blocs = morceaux(html);
  const elements = []; let rubrique = '', premier = '', colonneLimite = false;
  const dits = new Set(); // la page dit à la fois « ouvert » et « clôturé » (deux sessions) : on ne la croit sur aucun des deux
  const passages = [];
  const trouver = nom => elements.find(e => e.nom === nom);
  const noter = (nom, ech) => {
    for (const x of ech) {
      let e = trouver(nom);
      if (e && x.genre === 'limite' && e.limite && e.limite.getTime() !== x.date.getTime()) { // deux sessions du même nom : la prochaine compte
        if (joursRestants(e.limite, maintenant) < 0 && x.date > e.limite) { e.limite = x.date; e.ouverture = null; }
        else if (joursRestants(x.date, maintenant) >= 0 && x.date < e.limite) e.limite = x.date;
        continue;
      }
      if (!e) { e = { nom, ouverture: null, limite: null }; elements.push(e); }
      if (x.genre === 'limite') e.limite = x.date;
      else if (!e.ouverture || x.date < e.ouverture) e.ouverture = x.date;
    }
  };
  for (const b of blocs) {
    if (elements.length >= 60) break;
    const t = plat(b.texte);
    if (b.titre) { rubrique = RUBRIQUE.test(t) ? '' : nomPropre(b.texte); premier ||= rubrique; colonneLimite = false; }
    const nom = rubrique || page;
    let ech = lireEcheances(b.texte, { langue });
    if (b.ligne) {
      const dates = lireDates(b.texte, { langue }), cases = b.texte.split(' | ');
      if (!dates.length) colonneLimite = dernier(LIMITE, t) >= 0; // la ligne d'en-tête du tableau : « Programme | Date limite »
      else if (!ech.length && colonneLimite) ech = [{ genre: 'limite', date: dates.at(-1).date }];
      if (ech.length && cases.length > 1) { const c = cases.find(x => x.length > 3 && !lireDates(x, { langue }).length); noter(c && !dernierMot(c) ? nomPropre(c) : nom, ech); continue; }
    }
    // Un titre daté (« … avant le 15 janvier 2027 ») nomme sa chose, sauf si c'est une simple rubrique.
    if (ech.length) noter(nom, ech);
    if (!b.titre) { const d = ditParLaPage(b.texte.slice(0, 600)); if (d) dits.add(d); }
    if (!b.titre && b.texte.length >= 30) {
      const n = mots.reduce((s, m) => s + (t.includes(m) ? 1 : 0), 0);
      const note = n + (CONDITIONS.test(t) ? 2 : 0) + (ech.length ? 2 : 0);
      if (note >= 2) passages.push({ texte: court(b.texte, 320), note, rang: passages.length });
    }
  }
  // Le résumé en tête d'une liste (« 6 bourses, la plus proche ferme le… ») n'est pas une bourse de plus.
  const detail = elements.filter(e => e.nom !== page && e.nom !== premier);
  const liste = (detail.length >= 2 ? detail : elements).map(e => ({ ...e, statut: statut(e, maintenant) }));
  const ordre = { ouvert: 0, bientot: 1, ferme: 2, 'a-confirmer': 3 };
  liste.sort((a, b) => ordre[a.statut] - ordre[b.statut] || (a.statut === 'ferme' ? b.limite - a.limite : (a.limite || a.ouverture) - (b.limite || b.ouverture)));
  return { titre: page, elements: liste, dit: dits.size === 1 ? [...dits][0] : null, passages: passages.sort((a, b) => b.note - a.note || a.rang - b.rang).slice(0, 5).sort((a, b) => a.rang - b.rang).map(p => p.texte) };
}
const dernierMot = c => dernier(LIMITE, plat(c)) >= 0;

// Le même travail sur l'extrait du moteur, quand la page n'a pas pu être ouverte ou ne donne aucune date.
export function lireExtrait(titre, extrait, { maintenant = new Date(), langue = 'fr' } = {}) {
  const e = { nom: nomPropre(titre), ouverture: null, limite: null };
  for (const x of lireEcheances(`${titre}. ${extrait}`, { langue })) if (!e[x.genre]) e[x.genre] = x.date;
  const dit = ditParLaPage(extrait);
  return { elements: e.limite || e.ouverture ? [{ ...e, statut: statut({ ...e, dit }, maintenant) }] : [], dit };
}

// Le statut d'une page entière : une seule chose ouverte suffit pour la garder en tête.
export function statutPage({ elements = [], dit = null }) {
  for (const s of ['ouvert', 'bientot']) if (elements.some(e => e.statut === s)) return s;
  return elements.some(e => e.statut === 'ferme') || dit === 'ferme' ? 'ferme' : 'a-confirmer';
}
// « Bourses 2024-2025 » en 2026 : l'édition d'avant, pas celle d'aujourd'hui.
export function anciennEdition(titre, maintenant = new Date()) {
  const a = [...String(titre || '').matchAll(/(?<!\d)(20\d\d)(?:\s*[-/–]\s*(20\d\d|\d\d))?(?!\d)/g)].map(m => (m[2] ? (m[2].length === 2 ? 2000 + +m[2] : +m[2]) : +m[1]));
  return a.length > 0 && Math.max(...a) < maintenant.getFullYear();
}
// Un site public ou officiel, reconnu à son adresse (gouvernement, université, organisation internationale).
const PUBLIC = /(?:^|\.)(?:gov|gouv|gob|govt|mil|int|edu|ac)(?:\.[a-z]{2,3})?$|(?:^|\.)(?:europa\.eu|belgium\.be|fgov\.be|vlaanderen\.be|admin\.ch|canada\.ca|quebec\.ca|ontario\.ca|service-public\.fr|bund\.de|gc\.ca)$/i;
export const estOfficiel = url => { try { return PUBLIC.test(new URL(url).hostname.replace(/\.$/, '')); } catch { return false; } };

// ---------- Écrire ----------
export function phraseStatut(e, maintenant = new Date()) {
  const n = e.limite ? joursRestants(e.limite, maintenant) : null;
  const reste = n === 0 ? 'dernier jour aujourd’hui' : `encore ${n} jour${n > 1 ? 's' : ''}`;
  if (e.statut === 'ouvert') return `ouvert jusqu’au ${dateFr(e.limite)} (${reste})`;
  if (e.statut === 'bientot') return `pas encore ouvert : ouverture le ${dateFr(e.ouverture)}${e.limite ? `, date limite le ${dateFr(e.limite)}` : ''}`;
  if (e.statut === 'ferme') return e.limite ? `fermé depuis le ${dateFr(e.limite)}` : 'fermé, d’après la page';
  if (e.limite) return `à confirmer : date limite le ${dateFr(e.limite)}, mais la page se contredit`;
  return e.ouverture ? `à confirmer : ouvert depuis le ${dateFr(e.ouverture)}, date limite non trouvée` : 'à confirmer : date limite non trouvée';
}

// Le cerveau a-t-il dit « ouvert » pour une chose fermée, ou écrit une date qui n'est dans aucune source ?
// sources : [{ statutPage, extrait }] numérotées par leur position. Renvoie une raison (texte) ou null.
const DIT_OUVERT = new RegExp(`${B}(?:ouvert(?:e|s|es)?|open|encore possible|postule\\w*)${E}`, 'iu');
const DIT_PAS = new RegExp(`${B}(?:ferm[ée]e?s?|cl[ôo]tur[ée]e?s?|clos(?:e|es|ed)?|pas|plus|non|not|no longer|closed|bient[ôo]t|confirmer|expir[ée]e?s?|prochaine?|rouvr\\p{L}*|d[ée]pass[ée]e?s?|[ée]tai(?:t|ent))${E}`, 'iu');
export function contredit(texte, sources = [], maintenant = new Date()) {
  const permises = new Set([jour(maintenant)]);
  for (const s of sources) for (const d of lireDates(`${s.titre || ''} . ${s.extrait || ''}`)) permises.add(jour(d.date));
  const inventee = lireDates(texte).find(d => !permises.has(jour(d.date)));
  if (inventee) return `date absente des sources : ${dateFr(inventee.date)}`;
  for (const ligne of String(texte || '').split('\n')) {
    if (!DIT_OUVERT.test(ligne) || DIT_PAS.test(ligne)) continue;
    const citees = [...ligne.matchAll(/\[(\d{1,2})\]/g)].map(m => sources[m[1] - 1]).filter(Boolean);
    if (citees.length && citees.every(s => s.statutPage === 'ferme')) return 'dit « ouvert » pour une page fermée';
    const dates = lireEcheances(ligne).filter(x => x.genre === 'limite');
    if (dates.length && dates.every(x => joursRestants(x.date, maintenant) < 0)) return 'dit « ouvert » avec une date limite passée';
  }
  return null;
}
