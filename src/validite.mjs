// Ce qui est ouvert, valable ou en vigueur AUJOURD'HUI (bourses, concours, visas, appels, horaires, lois…).
// Pourquoi : « quelles bourses sont ouvertes actuellement en Belgique ? » était traitée comme une nouvelle, et les pages de plus
// d'un mois étaient jetées. Or une page publiée en août peut annoncer un appel ouvert jusqu'en janvier. Et l'inverse arrive :
// une page titrée « Appel à candidatures ouvert » dont la date limite est passée depuis un an.
//
// Ici, Léo compare lui-même les dates avec aujourd'hui : un petit cerveau (qwen3:4b) s'y trompe souvent. Aucun réseau, aucune IA.
// - lireDates(texte)      : les dates écrites (« 15 janvier 2027 », « January 15, 2027 », « 15/01/2027 », « 2027-01-15 »).
// - lireEcheances(texte)  : ouverture et date limite, d'après les mots juste avant la date (« jusqu'au », « à partir du », « deadline »).
// - statut(…)             : 'ouvert' | 'bientot' | 'ferme' | 'a-confirmer'.
// - lirePageValable(html) : les choses dateeses d'une page ({ nom, ouverture, limite, statut }) et les passages utiles.
// - contredit(…)          : la réponse du cerveau dit-elle « ouvert » pour une chose fermée, ou une date absente des sources ?
import { entites } from './sources.mjs';

const JOUR = 86_400_000;
const B = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])';
export const plat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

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
// Les mots qui annoncent une date, juste avant elle (texte à plat, sans accents). Deux forces :
// - SÛRS : « date limite », « clôture », « deadline » ne parlent que d'une date limite ;
// - FAIBLES : « jusqu'au », « avant le », « by », « du … au … » servent aussi aux résultats, aux cours, à un contrat, à une fermeture.
//   Ils comptent seulement si la phrase parle de dépôt, ou s'ils ouvrent le morceau (« Jusqu'au 15 janvier 2027 »).
const SURS = new RegExp(`${B}(?:(?:dates?|delais?)(?: et heure)? limites?|limites? de (?:depot|candidature|soumission)|dernier (?:jour|delai)|clotur\\w*|closing|closes?|deadlines?|echeances?|due|no later than|last day|fin des (?:candidatures|inscriptions|depots))${E}`, 'gu');
const FAIBLES = new RegExp(`${B}(?:jusqu.?(?:au|a|en)|au plus tard(?: le)?|avant le|(?:reporte|prolonge|repousse)(?:e|es|s)? au|extended to|ferm(?:e|es|ent|ant|ee|ees|eture)(?: le)?|expire\\w*(?: le)?|prend(?:ra)? fin le|se termine\\w* le|until|till|through|before|by|ends?)${E}`, 'gu');
const DEBUT = new RegExp(`${B}(?:ouvert(?:e|s|es|ure)?|ouvr\\w+|a partir du|a compter du|des le|debut\\w*|lancement|depuis le|opens?|opening|opened|starting|starts?|from|since)${E}`, 'gu');
const DEPOT = /candidat|dossier|postul|inscri|depot|depos|soumis|soumettre|demande|appel|apply|applic|submi|regist|enrol|ouvert|(?<![a-z])(?:open|envoy|transm|remis|remettr|remettez|parvenir|introdui|formulaire|sent(?![a-z])|send(?![a-z]))/;
// Une date de résultats, de cours, de contrat, d'âge, de publication… n'est jamais une date limite.
const AUTRE_DATE = /resultat|entretien|(?<![a-z])cours(?![a-z])|rentree|contrat|diplom|(?<![a-z])ans(?![a-z])|laureat|selection|(?<![a-z])publi|mis a jour|sejour|travaux|passeport|naissance|(?<![a-z])ne(?:e|s)? (?:le|avant|apres)|(?<![a-z])results?|notif|decision|announc|annonc|graduat|degree|interview|(?<![a-z])classes|semester|born|updated|posted|course|versement|versee?s?(?![a-z])|paiement|payment|(?<![a-z])paid|duree|duration|valable|(?<![a-z])valid(?![a-z])/;
const FERME_ETAT = /(?<![a-z])(?:ferme(?:e|s|es)?|closed|suspendue?s?|indisponibles?|en travaux)(?![a-z])/;
const dernier = (re, t) => { let r = null; for (const m of t.matchAll(re)) r = m; return r; };
// Renvoie [{ genre: 'limite' | 'ouverture' | 'reprise', date, sur }]. « reprise » : fermé jusqu'à cette date.
export function lireEcheances(texte, opts = {}) {
  const brut = String(texte || '').normalize('NFC').slice(0, 20_000), t = plat(brut), dates = lireDates(brut, opts), out = [];
  dates.forEach((d, i) => {
    if (d.plage) return; // lue avec la date qui suit
    const plage = i && dates[i - 1].plage && d.debut - dates[i - 1].fin <= 2 ? dates[i - 1] : null;
    // La phrase jusqu'à la date, 260 caractères au plus ; puis seulement ce qui suit la date d'avant.
    const depart = plage ? plage.debut : d.debut;
    let phrase = t.slice(Math.max(0, depart - 260), depart);
    const coupe = Math.max(...['. ', '! ', '? ', ' | ', '; '].map(x => phrase.lastIndexOf(x))); if (coupe >= 0) phrase = phrase.slice(coupe + 1);
    const libre = i && !plage ? t.slice(dates[i - 1].fin, d.debut) : null;
    const avant = libre !== null && libre.length < phrase.length ? libre : phrase;
    const depot = DEPOT.test(phrase), autre = AUTRE_DATE.test(phrase);
    // « du 4 août au 19 septembre 2026 », « du 4 août 2026 au 19 septembre 2026 », « from … to … ».
    const suite = !plage && libre !== null && libre.length < 14 && /^\s*(?:au|to|-|–|until)\s*(?:le\s+)?$/.test(libre) ? dates[i - 1] : null;
    if (plage || suite) {
      if (FERME_ETAT.test(phrase)) { retirer(out, suite); out.push({ genre: 'reprise', debut: (plage || suite).date, date: d.date }); return; }
      if (autre || !depot) { retirer(out, suite); return; }
      retirer(out, suite); out.push({ genre: 'ouverture', date: (plage || suite).date, sur: false }, { genre: 'limite', date: d.date, sur: false }); return;
    }
    // « 15 janvier 2027 : date limite » : le mot est juste après.
    if (/^\s*(?:[:–-]|est la|is the)\s*(?:date limite|deadline|cloture|closing)(?!.{0,30}(?:20\d\d|\d[/.]))/.test(t.slice(d.fin, d.fin + 70))) { out.push({ genre: 'limite', date: d.date, sur: true, de: d }); return; }
    const s = dernier(SURS, avant), f = dernier(FAIBLES, avant), o = dernier(DEBUT, avant);
    const [ks, kf, ko] = [s, f, o].map(m => (m ? m.index : -1));
    if (ks < 0 && kf < 0 && ko < 0) return; // une date sans mot autour (publication, mise à jour) : ignorée
    const entre = m => avant.slice(m.index);
    if (ks > ko && !(kf > ks && AUTRE_DATE.test(entre(s)))) { if (!AUTRE_DATE.test(entre(s))) out.push({ genre: 'limite', date: d.date, sur: true, de: d }); return; }
    if (kf > ko || (kf >= 0 && kf === ko)) {
      // « Le musée est fermé le 25 décembre » : un jour de fermeture, pas une date limite (l'accent fait la différence avec « l'appel ferme le 25 »).
      if (/^ferme/.test(f[0]) && !depot && /ferm(?:é|ée|és|ées|eture)(?!\p{L})[^.]{0,14}$/iu.test(brut.slice(Math.max(0, d.debut - 30), d.debut))) return;
      const colle = avant.length - (f.index + f[0].length) <= 22 && !(/^(?:by|before)$/.test(f[0]) && avant.length - (f.index + f[0].length) > 8);
      if (!colle) return;
      // « prolongé jusqu'au 15 janvier » : la nouvelle date remplace l'ancienne.
      if (/prolong|(?<![a-z])report[ei]|repouss|extend/.test(phrase) && !autre) { out.push({ genre: 'limite', date: d.date, sur: true, remplace: true }); return; }
      if (/^(?:jusqu|until|till|through)/.test(f[0]) && FERME_ETAT.test(phrase.slice(0, phrase.length - avant.length + f.index))) { out.push({ genre: 'reprise', date: d.date }); return; }
      if (!autre && (depot || phrase.trim().length === entre(f).trim().length)) out.push({ genre: 'limite', date: d.date, sur: false, de: d });
      return;
    }
    if (!autre && (depot || /^(?:ouver|ouvr|open)/.test(o[0]))) out.push({ genre: 'ouverture', date: d.date, sur: /^(?:ouver|ouvr|open)/.test(o[0]), de: d });
  });
  return out.map(({ de, ...x }) => x);
}
// La première date d'une plage avait pu être lue seule : elle est relue avec la seconde.
function retirer(out, d) { if (d && out.at(-1)?.de === d) out.pop(); }

// La page le dit sans date : « l'appel est clôturé », « candidatures closes », « applications are now open ».
const CHOSE = '(?:appels?(?: [\\w-]+){0,4}|candidatures?|inscriptions?|depots?|sessions?|concours|bourses?(?: [\\w-]+){0,3}|applications?|registrations?|call(?: for \\w+)?|submissions?|position|offre|offer|scholarships?)';
const FERME_DIT = new RegExp(`${B}(?:${CHOSE} (?:(?:est|sont|is|are|has|have|now|desormais|actuellement|currently|been) ){0,3}(?:clotur(?:e|ee|es|ees)|clos(?:e|es|ed)?(?! (?:on|at|in|by))|ferme(?:e|s|es)?|termine(?:e|s|es)?|expire(?:e|s|d)?)|no longer (?:accepting|open|available)|n.est plus (?:ouvert|disponible|possible)|ne sont plus (?:ouvert|accept|disponible)|date limite (?:est )?(?:depassee|passee)|(?:est|sont|a ete|ont ete|is|are|been) (?:annule|epuise|suspendu|supprime|reporte sine die|cancel)\\w*|n.est plus valable|ne sont plus valables|places? epuisees?|budget (?:epuise|consomme)|cloturees?)${E}`, 'u');
const OUVERT_DIT = new RegExp(`${B}(?:${CHOSE} (?:(?:est|sont|is|are|now|desormais|actuellement|officiellement|currently|encore|toujours|still) ){0,3}(?:ouvert(?:e|s|es)?|open)|accepting applications|ouvert(?:e|es)? aux candidatures)${E}`, 'u');
const NEGATION = new RegExp(`${B}(?:pas encore|not yet|pas|not|n.est|ne sont)${E}[^.]{0,40}$`, 'u');
export function ditParLaPage(texte) {
  const t = plat(texte);
  // « Le paiement de la bourse est suspendu pendant un stage » : ce n'est pas l'appel qui est fermé.
  if ((FERME_DIT.test(t) && !/(?<![a-z])(?:paiement|versement|payment)s?(?![a-z])[^.]{0,80}(?:suspend|annul|cancel)/.test(t)) || /(?<!\p{L})clôturé(?:e|s|es)?(?!\p{L})/iu.test(texte)) return 'ferme'; // l'accent sépare « clôturé » de « clôture : 30 mars »
  const m = OUVERT_DIT.exec(t);
  return m && !NEGATION.test(t.slice(Math.max(0, m.index - 50), m.index)) && !/(?:pas encore|not yet)/.test(m[0]) ? 'ouvert' : null;
}

// Une date lue est à midi UTC ; « aujourd'hui » est le jour de l'utilisateur (à Ottawa, le 24 au soir n'est pas encore le 25).
const jour = d => Math.floor(d.getTime() / JOUR);
const aujourdhui = d => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / JOUR);
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const ecrire = d => `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
export const joursRestants = (d, maintenant = new Date()) => jour(d) - aujourdhui(maintenant);
// La date limite décide (le jour même est encore ouvert), puis l'ouverture. Sans date, une page qui dit « ouvert » reste à
// confirmer : elle peut être vieille. Une page qui dit « clôturé » est crue.
export function statut({ ouverture = null, limite = null, dit = null, reprise = null, autre = false } = {}, maintenant = new Date()) {
  if (reprise && joursRestants(reprise, maintenant) >= 0) return 'ferme'; // « fermé jusqu'au 15 mars »
  if (limite && joursRestants(limite, maintenant) < 0) return 'ferme';
  if (dit === 'ferme') return limite ? 'a-confirmer' : 'ferme'; // « l'appel est clôturé » et une date à venir : à vérifier
  if (autre) return 'a-confirmer'; // une autre date limite, déjà passée, pour la même chose
  if (ouverture && limite && jour(ouverture) >= jour(limite)) return 'a-confirmer'; // la page se contredit
  if (ouverture && joursRestants(ouverture, maintenant) > 0) return 'bientot';
  if (limite) return 'ouvert';
  return 'a-confirmer';
}

// ---------- Une page ----------
// Retire les blocs qui ne sont pas du contenu. En une passe (indexOf) : une page piégée ne peut pas ralentir Léo.
export function sansBloc(html, balise) {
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
    // Cases vides à la fin d'une ligne de tableau : retirées en reculant, une lettre à la fois (une règle « (…)+$ » gelait Léo 9 s sur 27 cases vides).
    let texte = propre(x), k = texte.length; while (k && /[\s|]/.test(texte[k - 1])) k--; texte = texte.slice(0, k).trim();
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
export const RUBRIQUE = /^(?:(?:les |nos |quelles? sont les )?(?:dates?|calendrier|echeances?|delais?|deadlines?|important dates|key dates|timeline|comment|how to|conditions?|candidatures?|applications?|inscriptions?|procedure|documents?|en bref|resume|informations?|a propos|ouverture|cloture|faq|questions?|sommaire|(?:opportunites?|offres?|bourses?|articles?) similaires?|similar |notifications?|resultats|(?:la bourse|le programme|l.appel|l.offre) en bref|details?|l.essentiel|annonces?|resultats?|apercu|presentation|objectifs?|contexte|contacts?|montants?|admissibilite|eligibilite|qui (?:peut|est)|les \d+ |quand|when|toutes? les|liste)(?![a-z]))/;
const CONDITIONS = /(?<![a-z])(?:conditions?|eligib\w*|criteres?|nationalite\w*|ressortissants?|diplomes?|niveau|ages?|moins de \d+ ans|montant|allocation|bourse complete|frais|documents? (?:requis|a fournir)|gratuit\w*|horaires?|lundi|prix|tarifs?|taux|en vigueur|requirements?|citizens?|degree|covers?|opening hours|monday)(?![a-z])/;
const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
// Jamais de mise en forme venue d'une page, ni de quoi imiter la ligne « Calculé par Léo ».
const sansImitation = t => String(t || '').replace(/calcul[ée]e?s? par l[ée]o/giu, ' ');
export const nomPropre = t => court(sansImitation(t).replace(/[[\]*_`<>|#→;]/g, ' '), 130);

// mots : les mots du sujet, sans accents (pour choisir les passages utiles).
// Renvoie { elements: [{ nom, ouverture, limite, statut }], dit, passages: [texte], titre }.
export function lirePageValable(html, { mots = [], maintenant = new Date(), langue = 'fr', titre = '' } = {}) {
  const page = nomPropre(titreDePage(html) || titre), blocs = morceaux(html);
  const elements = []; let rubrique = '', premier = '', colonne = null;
  const dits = new Map(); // ce que la page dit de chaque chose ; « ouvert » et « clôturé » à la fois : on ne la croit sur aucun des deux
  const passages = [];
  const trouver = nom => elements.find(e => e.nom === nom);
  const noter = (nom, ech, texte = '') => {
    for (const x of ech) {
      let e = trouver(nom);
      if (!e) { e = { nom, ouverture: null, limite: null }; elements.push(e); }
      if (x.genre === 'reprise') { if (!x.debut || joursRestants(x.debut, maintenant) <= 0) e.reprise = x.date; continue; }
      if (x.genre === 'ouverture') { if (!e.ouverture || x.date < e.ouverture) e.ouverture = x.date; continue; }
      if (!e.limite || x.remplace || (x.sur && !e.sur)) { e.limite = x.date; e.sur = x.sur; continue; } // un mot sûr remplace un mot faible, jamais l'inverse
      if (e.limite.getTime() === x.date.getTime() || (e.sur && !x.sur)) continue;
      const [n, m] = [joursRestants(e.limite, maintenant), joursRestants(x.date, maintenant)];
      if (n >= 0 && m >= 0) { if (m < n) e.limite = x.date; } // deux dates à venir : la plus proche, la plus prudente
      else if (n < 0 && m < 0) { if (m > n) e.limite = x.date; }
      else { // une passée, une à venir : une 2e session si c'est écrit, sinon Léo ne tranche pas
        const venir = m >= 0 ? x.date : e.limite;
        if (!/session|vague|phase|round|cohort|(?:2|deux)(?:e|eme|ieme)|second/.test(plat(`${texte} ${nom}`))) e.autre = true; else e.ouverture = null;
        e.limite = venir;
      }
    }
  };
  for (const b of blocs) {
    if (elements.length >= 60) break;
    const t = plat(b.texte);
    if (b.titre) { rubrique = RUBRIQUE.test(t) || /\?$/.test(t) ? '' : nomPropre(b.texte); premier ||= rubrique; colonne = null; }
    const nom = rubrique || page;
    let ech = lireEcheances(b.texte, { langue });
    if (b.ligne) {
      const cases = b.texte.split(/\s*\|\s*/), datees = cases.map(x => lireDates(x, { langue })[0]?.date || null);
      if (!datees.some(Boolean)) { const k = cases.findIndex(x => dernier(SURS, plat(x))); colonne = k >= 0 ? { k, n: cases.length } : null; } // l'en-tête : « Programme | Date limite | Résultats »
      else if (colonne) ech = colonne.n === cases.length && datees[colonne.k] ? [{ genre: 'limite', date: datees[colonne.k], sur: true }] : []; // seulement la colonne de la date limite
      if (ech.length && cases.length > 1) { const c = cases.find((x, k) => x.length > 3 && !datees[k] && !dernier(SURS, plat(x))); noter(c ? nomPropre(c) : nom, ech, b.texte); continue; }
    }
    // Un titre daté (« … avant le 15 janvier 2027 ») nomme sa chose, sauf si c'est une simple rubrique.
    if (ech.length) noter(nom, ech, b.texte);
    if (!b.titre) { const d = ditParLaPage(b.texte.slice(0, 600)); if (d) dits.set(nom, dits.has(nom) && dits.get(nom) !== d ? null : d); }
    if (!b.titre && b.texte.length >= 30) {
      const n = mots.reduce((s, m) => s + (t.includes(m) ? 1 : 0), 0);
      const note = n + (CONDITIONS.test(t) ? 2 : 0) + (ech.length ? 2 : 0);
      if (note >= 2) passages.push({ texte: court(sansImitation(b.texte), 320), note, rang: passages.length });
    }
  }
  // Le résumé en tête d'une liste (« 6 bourses, la plus proche ferme le… ») n'est pas une bourse de plus.
  const detail = elements.filter(e => e.nom !== page && e.nom !== premier);
  const liste = (detail.length >= 2 ? detail : elements).filter(e => e.limite || e.ouverture || e.reprise)
    .map(e => { const dit = dits.get(e.nom) ?? (elements.length === 1 ? unique(dits) : null); return { nom: e.nom, ouverture: e.ouverture, limite: e.limite, ...(e.reprise ? { reprise: e.reprise } : {}), statut: statut({ ...e, dit }, maintenant) }; });
  const ordre = { ouvert: 0, bientot: 1, ferme: 2, 'a-confirmer': 3 };
  liste.sort((a, b) => ordre[a.statut] - ordre[b.statut] || (a.statut === 'ferme' ? 1 : -1) * ((b.limite || b.reprise || b.ouverture) - (a.limite || a.reprise || a.ouverture)));
  return { titre: page, elements: liste, dit: unique(dits), passages: passages.sort((a, b) => b.note - a.note || a.rang - b.rang).slice(0, 5).sort((a, b) => a.rang - b.rang).map(p => p.texte) };
}
const unique = m => { const v = new Set(m.values()); return v.size === 1 ? [...v][0] : null; };

// Le même travail sur l'extrait du moteur, quand la page n'a pas pu être ouverte ou ne donne aucune date.
export function lireExtrait(titre, extrait, { maintenant = new Date(), langue = 'fr' } = {}) {
  const e = { nom: nomPropre(titre), ouverture: null, limite: null };
  for (const x of lireEcheances(`${titre}. ${extrait}`, { langue })) if (!e[x.genre] || (x.genre === 'limite' && x.sur && !e.sur)) { e[x.genre] = x.date; if (x.genre === 'limite') e.sur = x.sur; }
  const dit = ditParLaPage(extrait);
  return { elements: e.limite || e.ouverture || e.reprise ? [{ nom: e.nom, ouverture: e.ouverture, limite: e.limite, ...(e.reprise ? { reprise: e.reprise } : {}), statut: statut({ ...e, dit }, maintenant) }] : [], dit };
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
// Des organismes publics et des universités dont l'adresse ne se reconnaît pas à sa fin (liste tenue à la main, domaines vérifiés à l'usage).
const CONNUS = new Set(('wbi.be studyinbelgium.be vliruos.be ares-ac.be studyinflanders.be kuleuven.be ulb.be uclouvain.be uliege.be ugent.be umons.be unamur.be vub.be uantwerpen.be uhasselt.be '
  + 'campusfrance.org daad.de study-in-germany.de educanada.ca ulaval.ca umontreal.ca uqam.ca mcgill.ca uottawa.ca utoronto.ca ubc.ca epfl.ch ethz.ch unige.ch unil.ch swissuniversities.ch '
  + 'britishcouncil.org chevening.org studyinnl.org nuffic.nl si.se studyinsweden.se studyinnorway.no studyinfinland.fi auf.org francophonie.org unesco.org un.org worldbank.org afdb.org').split(' '));
export const estOfficiel = url => { try { const h = new URL(url).hostname.replace(/\.$/, '').toLowerCase(); return PUBLIC.test(h) || CONNUS.has(h.split('.').slice(-2).join('.')); } catch { return false; } };

// ---------- Écrire ----------
export function phraseStatut(e, maintenant = new Date()) {
  const n = e.limite ? joursRestants(e.limite, maintenant) : null;
  const reste = n === 0 ? 'dernier jour aujourd’hui' : `encore ${n} jour${n > 1 ? 's' : ''}`;
  if (e.statut === 'ouvert') return `ouvert jusqu’au ${ecrire(e.limite)} (${reste})`;
  if (e.statut === 'bientot') return `pas encore ouvert : ouverture le ${ecrire(e.ouverture)}${e.limite ? `, date limite le ${ecrire(e.limite)}` : ''}`;
  if (e.statut === 'ferme') return e.reprise ? `fermé jusqu’au ${ecrire(e.reprise)}` : e.limite ? `fermé depuis le ${ecrire(e.limite)}` : 'fermé, d’après la page';
  if (e.limite) return `à confirmer : date limite le ${ecrire(e.limite)}, mais la page dit aussi autre chose`;
  return e.ouverture ? `à confirmer : ouvert depuis le ${ecrire(e.ouverture)}, date limite non trouvée` : 'à confirmer : date limite non trouvée';
}

// Le cerveau a-t-il dit « ouvert » pour une chose fermée (ou l'inverse), ou écrit une date qui n'est dans aucune source ?
// sources : [{ titre, extrait, statutPage, elements }] numérotées par leur position. Renvoie une raison (texte) ou null.
// Dans le doute, la réponse est refusée : Léo écrit alors sa propre liste, qui est juste.
const DIT_OUVERT = new RegExp(`${B}(?:ouvert(?:e|s|es)?(?! a la| a l)|open|accepte\\w*|accepting|disponibles?|available|encore possible|(?:peux|peut|pouvez|can) (?:encore |toujours |still )?(?:t.|s.|vous )?(?:inscrire|postuler|candidater|apply|register)|encore (?:t.|s.|vous )?(?:inscrire|postuler|candidater))${E}`, 'u');
const DIT_FERME = new RegExp(`${B}(?:ferme(?:e|s|es)?|clotur(?:e|ee|es|ees)|clos(?:e|es|ed)?|(?:n.est|ne sont|n.accepte\\w*|n.a|ne|n.ont|not|no longer) (?:plus |pas |encore |yet ){0,2}(?:ouvert\\w*|open|disponibles?|available|possible|accepting|les candidatures|de candidatures)|pas encore ouvert\\w*|pris fin|termine(?:e|s|es)?|expire(?:e|s|es)?|depasse(?:e|s|es)?|passee)${E}`, 'u');
const INCERTAIN = /a confirmer|a verifier|bientot|prochain|rouvr|ouvrir[ao]|etai(?:t|ent)|to be confirmed|will open/;
const HORAIRES = /(?<!\d)\d{1,2} ?(?:h(?:eures?)?|:\d\d|am|pm)(?![a-z])/;
const VIDES_NOM = new Set(['bourse', 'bourses', 'etude', 'etudes', 'scholarship', 'scholarships', 'programme', 'program', 'master', 'masters', 'concours', 'appel', 'candidature', 'candidatures', 'pour', 'avec', 'dans', 'annee', 'international', 'internationale', 'internationales']);
const jetons = t => plat(t).match(/[a-z0-9]{3,}/g)?.filter(m => !VIDES_NOM.has(m) && !/^\d+$/.test(m)) || [];
export function contredit(texte, sources = [], maintenant = new Date()) {
  const permises = new Set([aujourdhui(maintenant)]), tous = sources.flatMap((s, k) => (s.elements || []).map(e => ({ ...e, k })));
  for (const s of sources) for (const d of lireDates(`${s.titre || ''} . ${s.extrait || ''}`)) permises.add(jour(d.date));
  for (const e of tous) for (const d of [e.limite, e.ouverture, e.reprise]) if (d) permises.add(jour(d));
  const inventee = lireDates(texte).find(d => !permises.has(jour(d.date)));
  if (inventee) return `date absente des sources : ${ecrire(inventee.date)}`;
  // Un mot présent dans plusieurs noms (« Belgique ») ne désigne personne.
  const compte = new Map(); for (const e of tous) for (const m of new Set(jetons(e.nom))) compte.set(m, (compte.get(m) || 0) + 1);
  const vises = (phrase, parmi) => {
    const p = new Set(jetons(phrase));
    const notes = parmi.map(e => ({ e, n: jetons(e.nom).filter(m => p.has(m) && (tous.length === 1 || compte.get(m) < tous.length)).reduce((x, m) => x + 1 / compte.get(m), 0) }));
    const max = Math.max(0, ...notes.map(x => x.n)); return max > 0 ? notes.filter(x => x.n === max).map(x => x.e) : [];
  };
  let sousTitre = null; // « **Ouvert** » seul sur sa ligne : les puces dessous sont dites ouvertes
  for (const ligne of String(texte || '').split('\n')) {
    if (!ligne.trim()) continue;
    const l = plat(ligne), renvois = t => [...t.matchAll(/\[(\d{1,2})\]/g)].map(m => m[1] - 1).filter(k => sources[k]);
    if (!renvois(ligne).length && l.split(/\s+/).length <= 6 && !/^\s*[-•\d]/.test(l)) { sousTitre = DIT_FERME.test(l) || INCERTAIN.test(l) ? null : DIT_OUVERT.test(l) ? 'ouvert' : null; continue; }
    if (!/^\s*[-•*\d]/.test(l)) sousTitre = null;
    for (const phrase of l.split(/(?<=[.!?])\s+(?!\[)/)) {
      const ferme = DIT_FERME.test(phrase), ouvert = !ferme && !INCERTAIN.test(phrase) && (DIT_OUVERT.test(phrase) || sousTitre === 'ouvert');
      if (!ferme && !ouvert) continue;
      const k = renvois(phrase).length ? renvois(phrase) : renvois(ligne), parmi = k.length ? tous.filter(e => k.includes(e.k)) : tous, noms = vises(phrase, parmi);
      if (ferme) { if (noms.length && !lireDates(phrase).some(d => joursRestants(d.date, maintenant) >= 0) && noms.every(e => e.statut === 'ouvert') && !DIT_OUVERT.test(phrase.replace(new RegExp(DIT_FERME.source, 'gu'), ' '))) return 'dit « fermé » pour une chose ouverte'; continue; }
      if (noms.length ? !noms.some(e => e.statut === 'ouvert') : k.length && !k.some(x => sources[x].statutPage === 'ouvert')) {
        // Un lieu qui a des horaires (musée, bureau) : « ouvert de 9 h à 17 h » est une vraie réponse.
        if (!noms.length && HORAIRES.test(phrase) && k.some(x => sources[x].statutPage === 'a-confirmer' && HORAIRES.test(plat(sources[x].extrait)))) continue;
        return 'dit « ouvert » pour une chose qui ne l’est pas, ou pas sûr';
      }
      const limites = new Set((noms.length ? noms : parmi).filter(e => e.statut === 'ouvert').map(e => jour(e.limite)));
      if (tous.length && lireEcheances(phrase).some(x => x.genre === 'limite' && !limites.has(jour(x.date)))) return 'dit « ouvert » avec une autre date limite';
    }
  }
  return null;
}
export const horairesLus = passages => (passages || []).find(p => HORAIRES.test(plat(p))) || null;
