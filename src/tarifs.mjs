// Les prix dans TA monnaie, au taux du jour.
// Léo ne paie jamais rien : il t'aide seulement à savoir combien ça coûte avant de décider.
// Taux : récupéré une fois toutes les 12 h et gardé sur ta machine (~/.disleo/taux.json).
// Hors ligne : Léo utilise le dernier taux connu et te dit de quand il date. Jamais de taux inventé.
import { config, lireJson, ecrireJson } from './store.mjs';
import { qualite, requete } from './reseau.mjs';

// Date à laquelle les prix ci-dessous ont été vérifiés sur les sites officiels. À revoir chaque mois.
export const PRIX_VERIFIES_LE = '2026-12-09';

// ---------- Ta monnaie ----------
const PAR_PAYS = {
  CM: 'XAF', GA: 'XAF', CG: 'XAF', TD: 'XAF', CF: 'XAF', GQ: 'XAF',
  SN: 'XOF', CI: 'XOF', ML: 'XOF', BF: 'XOF', NE: 'XOF', TG: 'XOF', BJ: 'XOF', GW: 'XOF',
  NG: 'NGN', GH: 'GHS', CD: 'CDF', MA: 'MAD', DZ: 'DZD', TN: 'TND', KE: 'KES', RW: 'RWF', MG: 'MGA', GN: 'GNF', HT: 'HTG',
  CA: 'CAD', US: 'USD', FR: 'EUR', BE: 'EUR', LU: 'EUR', DE: 'EUR', ES: 'EUR', IT: 'EUR', PT: 'EUR', NL: 'EUR', CH: 'CHF', GB: 'GBP',
  IN: 'INR', CN: 'CNY', BR: 'BRL',
};
const VILLES = [
  [/yaound|douala|bafoussam|garoua|bamenda|kribi|ngaound|bertoua|ebolowa|maroua/i, 'CM'], [/libreville|port-gentil/i, 'GA'], [/brazzaville|pointe-noire/i, 'CG'],
  [/n.?djamena/i, 'TD'], [/bangui/i, 'CF'], [/malabo/i, 'GQ'], [/dakar|thi[eè]s/i, 'SN'], [/abidjan|yamoussoukro|bouak/i, 'CI'], [/bamako/i, 'ML'],
  [/ouagadougou|bobo/i, 'BF'], [/niamey/i, 'NE'], [/lom[ée]/i, 'TG'], [/cotonou|porto-novo/i, 'BJ'], [/kinshasa|lubumbashi|goma/i, 'CD'],
  [/lagos|abuja/i, 'NG'], [/accra|kumasi/i, 'GH'], [/casablanca|rabat|marrakech/i, 'MA'], [/alger\b|oran/i, 'DZ'], [/tunis/i, 'TN'],
  [/ottawa|montr[ée]al|toronto|qu[ée]bec|gatineau|vancouver|calgary/i, 'CA'], [/paris|lyon|marseille|toulouse|lille|bordeaux/i, 'FR'],
  [/bruxelles|li[eè]ge/i, 'BE'], [/gen[eè]ve|lausanne|zurich/i, 'CH'], [/londres|london/i, 'GB'],
];
const FUSEAUX = {
  'Africa/Douala': 'CM', 'Africa/Libreville': 'GA', 'Africa/Brazzaville': 'CG', 'Africa/Ndjamena': 'TD', 'Africa/Bangui': 'CF', 'Africa/Malabo': 'GQ',
  'Africa/Dakar': 'SN', 'Africa/Abidjan': 'CI', 'Africa/Bamako': 'ML', 'Africa/Ouagadougou': 'BF', 'Africa/Niamey': 'NE', 'Africa/Lome': 'TG',
  'Africa/Porto-Novo': 'BJ', 'Africa/Lagos': 'NG', 'Africa/Accra': 'GH', 'Africa/Kinshasa': 'CD', 'Africa/Lubumbashi': 'CD', 'Africa/Casablanca': 'MA',
  'Africa/Algiers': 'DZ', 'Africa/Tunis': 'TN', 'Africa/Nairobi': 'KE', 'Africa/Kigali': 'RW',
  'America/Toronto': 'CA', 'America/Montreal': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Halifax': 'CA',
  'Europe/Paris': 'FR', 'Europe/Brussels': 'BE', 'Europe/Zurich': 'CH', 'Europe/London': 'GB', 'Europe/Berlin': 'DE', 'Europe/Madrid': 'ES',
};
// Ce que les gens écrivent pour dire leur monnaie.
export const NOMS_DEVISES = [
  [/f\s?cfa.*(ouest|bceao)|\bxof\b/i, 'XOF'], [/f\s?cfa|\bxaf\b|franc cfa/i, 'XAF'], [/dollars? canadiens?|\bcad\b/i, 'CAD'],
  [/euros?|\beur\b|€/i, 'EUR'], [/naira|\bngn\b/i, 'NGN'], [/cedis?|\bghs\b/i, 'GHS'], [/francs? congolais|\bcdf\b/i, 'CDF'],
  [/dirhams?|\bmad\b/i, 'MAD'], [/livres? sterling|\bgbp\b|£/i, 'GBP'], [/francs? suisses?|\bchf\b/i, 'CHF'], [/dollars?( am[ée]ricains?)?|\busd\b|\$/i, 'USD'],
];
const NOM_COURT = { XAF: 'FCFA', XOF: 'FCFA (BCEAO)', USD: 'dollars', EUR: 'euros', CAD: 'dollars canadiens' };

function pays() {
  const p = config().profil || {};
  if (/^[A-Z]{2}$/.test(p.pays || '')) return p.pays;
  const v = VILLES.find(([re]) => re.test(p.ville || ''));
  if (v) return v[1];
  try { const z = FUSEAUX[Intl.DateTimeFormat().resolvedOptions().timeZone]; if (z) return z; } catch {}
  try { const r = new Intl.Locale(Intl.NumberFormat().resolvedOptions().locale).maximize().region; if (r) return r; } catch {}
  return null;
}

export function deviseLocale() {
  const d = config().profil?.devise;
  if (/^[A-Z]{3}$/.test(d || '')) return d;
  return PAR_PAYS[pays()] || 'USD';
}

export function choisirDevise(texte) {
  const d = NOMS_DEVISES.find(([re]) => re.test(String(texte || '')))?.[1];
  if (!d) return null;
  const c = lireJson('config.json', {});
  ecrireJson('config.json', { ...c, profil: { ...(c.profil || {}), devise: d } });
  return d;
}

// ---------- Taux du jour ----------
const SOURCES = [
  { nom: 'open.er-api.com', url: 'https://open.er-api.com/v6/latest/USD',
    lire: j => j?.result === 'success' ? { taux: j.rates, date: j.time_last_update_utc ? new Date(j.time_last_update_utc).toISOString().slice(0, 10) : null } : null },
  { nom: 'fawazahmed0/currency-api', url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
    lire: j => j?.usd ? { taux: Object.fromEntries(Object.entries(j.usd).map(([k, v]) => [k.toUpperCase(), v])), date: j.date } : null },
];
const DOUZE_HEURES = 12 * 3600e3;

export async function taux({ force = false } = {}) {
  const connu = lireJson('taux.json', null);
  if (connu && !force && Date.now() - Date.parse(connu.recu) < DOUZE_HEURES) return connu;
  if ((await qualite()) === 'hors-ligne') return connu;
  for (const s of SOURCES) {
    try {
      const r = await requete(s.url, {}, { essais: 1, delaiMs: 8000 });
      const lu = s.lire(await r.json());
      if (!lu?.taux?.EUR) continue;
      const v = { recu: new Date().toISOString(), date: lu.date || new Date().toISOString().slice(0, 10), source: s.nom, taux: { ...lu.taux, USD: 1 } };
      ecrireJson('taux.json', v);
      return v;
    } catch { /* source suivante */ }
  }
  return connu;
}

// Le franc CFA est arrimé à l'euro (1 € = 655,957 FCFA) : si la source ne donne pas le FCFA, on le déduit de l'euro.
function tauxPour(devise, t) {
  if (devise === 'USD') return 1;
  const x = t?.taux?.[devise];
  if (x) return x;
  if ((devise === 'XAF' || devise === 'XOF') && t?.taux?.EUR) return t.taux.EUR * 655.957;
  return null;
}

const SANS_CENTIMES = new Set(['XAF', 'XOF', 'RWF', 'GNF', 'MGA', 'CDF', 'NGN', 'KES', 'DZD']);
export function formater(montant, devise) {
  const gros = SANS_CENTIMES.has(devise) || montant >= 100;
  let m = montant;
  if (SANS_CENTIMES.has(devise)) m = montant >= 1000 ? Math.round(montant / 50) * 50 : montant >= 50 ? Math.round(montant / 5) * 5 : Math.round(montant);
  const f = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: devise, minimumFractionDigits: gros ? 0 : 2, maximumFractionDigits: gros ? 0 : 2 });
  return f.format(m).replace(/ | /g, ' ');
}
const dollars = usd => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(usd) ? 0 : 2 }).format(usd).replace(/\u202f|\u00a0/g, ' ')} $`;

// Monnaie de l'utilisateur + taux, à passer à prix().
export async function monnaie() {
  const devise = deviseLocale();
  const t = devise === 'USD' ? null : await taux();
  const ok = devise === 'USD' || !!tauxPour(devise, t);
  const ancien = t && Date.now() - Date.parse(t.recu) > 2 * 864e5;
  return {
    devise, nom: NOM_COURT[devise] || devise, t, disponible: ok,
    explication: devise === 'USD' ? 'Prix en dollars.'
      : ok ? `Prix en ${NOM_COURT[devise] || devise}, au taux du ${new Date(t.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}${ancien ? ' (dernier taux connu : reconnecte-toi pour l’actualiser)' : ''}. 1 $ ≈ ${formater(tauxPour(devise, t), devise)}.`
        : `Prix en dollars : je convertirai en ${NOM_COURT[devise] || devise} dès que tu seras connecté à internet.`,
  };
}

// 20 (dollars) -> « ≈ 11 300 FCFA (20 $) »
export function prix(usd, m) {
  if (usd === 0) return 'gratuit';
  const tx = m && tauxPour(m.devise, m.t);
  if (!m || m.devise === 'USD' || !tx) return dollars(usd);
  return `≈ ${formater(usd * tx, m.devise)} (${dollars(usd)})`;
}

const PERIODES = { mois: 'par mois', an: 'par an', unique: 'une seule fois, à vie' };
// Le tarif d'un outil (catalogue de l'équipement) en une phrase.
export function texteTarif(o, m) {
  if (o.prix === 'gratuit' || !o.tarif) return o.prix === 'gratuit' ? 'Gratuit' : o.prix === 'freemium' ? 'Gratuit au début, payant ensuite' : 'Payant';
  const t = o.tarif;
  const base = `${t.offre ? t.offre + ' : ' : ''}${prix(t.montant, m)} ${PERIODES[t.periode] || ''}`.trim();
  return o.prix === 'freemium' ? `Version gratuite. Version payante (${base})` : `Payant : ${base}`;
}

// ---------- Les IA : combien de questions pour 5 $ ? ----------
// Une question typique à Léo : ta demande, ton profil et l'historique (≈ 2 000 jetons lus) + sa réponse (≈ 600 jetons écrits).
export const QUESTION = { entree: 2000, sortie: 600 };
export const coutQuestion = t => (QUESTION.entree * t.entree + QUESTION.sortie * t.sortie) / 1e6;
const arrondi = n => { if (n < 100) return Math.floor(n); const p = 10 ** (Math.floor(Math.log10(n)) - 1); return Math.floor(n / p) * p; };
export const questionsPour = (usd, t) => arrondi(usd / coutQuestion(t));
const nombre = n => new Intl.NumberFormat('fr-FR').format(n).replace(/ | /g, ' ');

// Abonnements « tout compris » (prix mensuels sans engagement, vérifiés le PRIX_VERIFIES_LE).
export const ABONNEMENTS = [
  { id: 'chatgpt-go', nom: 'ChatGPT Go', montant: 8, pour: 'discuter avec ChatGPT, avec publicités' },
  { id: 'chatgpt-plus', nom: 'ChatGPT Plus', montant: 20, pour: 'ChatGPT complet (images, recherche, Codex)' },
  { id: 'claude-pro', nom: 'Claude Pro', montant: 20, pour: 'Claude complet, Claude Code (17 $/mois si payé à l’année)' },
  { id: 'glm-coding', nom: 'GLM Coding Plan (Z.ai)', montant: 18, aPartirDe: true, pour: 'GLM pour coder' },
  { id: 'kimi-membre', nom: 'Kimi (abonnement)', montant: 19, aPartirDe: true, pour: 'l’appli Kimi' },
];

const MODES = { gratuit: 'Gratuit', solde: 'Solde à recharger (pas d’abonnement)', essai: 'Essai gratuit, puis solde à recharger' };

export function tarifCerveau(f, m) {
  const t = f.tarif || { mode: 'gratuit' };
  const r = { id: f.id, nom: f.nom, mode: t.mode, modeTexte: MODES[t.mode] || t.mode, modele: t.modele || f.marque, note: t.note || '', verifieLe: PRIX_VERIFIES_LE };
  if (t.mode === 'gratuit') {
    r.prixTexte = f.quota;
    r.pour5 = t.recharge ? `Rien à payer. Une recharge unique de ${prix(t.recharge, m)} passe à ${t.apresRecharge}.` : 'Rien à payer.';
    r.questions5 = null;
    return r;
  }
  r.questions5 = questionsPour(5, t);
  r.coutQuestion = coutQuestion(t);
  r.prixTexte = `${prix(t.entree, m)} par million de jetons lus, ${prix(t.sortie, m)} par million écrits`;
  r.pour5 = `≈ ${nombre(r.questions5)} questions pour ${prix(5, m)}${t.minimum ? ` (recharge minimum ${prix(t.minimum, m)})` : ''}`;
  if (t.offert) r.note = [t.offert, r.note].filter(Boolean).join(' ');
  return r;
}

export function tarifAbonnement(a, m) {
  return { ...a, mode: 'abonnement', modeTexte: 'Abonnement (même prix chaque mois, utilisé ou non)', prixTexte: `${a.aPartirDe ? 'à partir de ' : ''}${prix(a.montant, m)} par mois`, verifieLe: PRIX_VERIFIES_LE };
}

// L'avis de Léo sur la qualité des réponses (sur 10), pour départager. À revoir quand les modèles changent.
export const QUALITE = { nvidia: 9, openrouter: 8, groq: 6.5, freellmapi: 6, deepseek: 9, zai: 8, qwen: 8, kimi: 9.5 };
const RAISON = {
  gratuit: { nvidia: 'les cerveaux les plus forts sans payer (Nemotron, DeepSeek, Kimi, GLM)', openrouter: 'un seul compte, beaucoup de cerveaux gratuits', groq: 'le plus rapide, beaucoup de questions par jour', freellmapi: 'réunit beaucoup d’IA gratuites' },
  pasCher: { deepseek: 'très bon et fiable, des milliers de questions pour 5 $', zai: 'le plus de questions pour 5 $, bon en code', qwen: 'bon en français, 90 jours offerts', kimi: 'le plus fort pour les longues tâches' },
};
// Meilleur choix gratuit : la meilleure qualité sans payer. Pas cher : qualité × nombre de questions pour 5 $.
export function meilleursCerveaux(cerveaux) {
  const gratuits = cerveaux.filter(c => c.mode === 'gratuit');
  const payants = cerveaux.filter(c => c.questions5);
  const g = gratuits.sort((a, b) => (QUALITE[b.id] || 0) - (QUALITE[a.id] || 0))[0];
  const p = payants.sort((a, b) => (QUALITE[b.id] || 0) * Math.log10(b.questions5) - (QUALITE[a.id] || 0) * Math.log10(a.questions5))[0];
  return { gratuit: g ? { id: g.id, nom: g.nom, raison: RAISON.gratuit[g.id] || '' } : null, pasCher: p ? { id: p.id, nom: p.nom, raison: RAISON.pasCher[p.id] || '', pour5: p.pour5 } : null };
}

export async function tarifsIA(enLigne) {
  const m = await monnaie();
  const cerveaux = enLigne.map(f => tarifCerveau(f, m));
  const choix = meilleursCerveaux([...cerveaux]);
  for (const c of cerveaux) c.choix = c.id === choix.gratuit?.id ? 'gratuit' : c.id === choix.pasCher?.id ? 'pas-cher' : null;
  return {
    choix,
    monnaie: { devise: m.devise, nom: m.nom, explication: m.explication },
    hypothese: `Une « question » = environ ${nombre(QUESTION.entree)} jetons lus + ${nombre(QUESTION.sortie)} écrits (un message normal à Léo). Prix vérifiés le ${new Date(PRIX_VERIFIES_LE).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.`,
    cerveaux,
    abonnements: ABONNEMENTS.map(a => tarifAbonnement(a, m)),
  };
}

// Version texte, pour la discussion et pour les autres IA (MCP).
export async function texteTarifsIA(enLigne) {
  const x = await tarifsIA(enLigne);
  const l = [x.monnaie.explication, ''];
  if (x.choix.gratuit) l.push(`★ Meilleur choix gratuit : ${x.choix.gratuit.nom} — ${x.choix.gratuit.raison}.`);
  if (x.choix.pasCher) l.push(`★ Meilleur choix pas cher : ${x.choix.pasCher.nom} — ${x.choix.pasCher.raison}. ${x.choix.pasCher.pour5}.`, '');
  l.push('EN LIGNE, SANS ABONNEMENT :');
  for (const c of x.cerveaux) l.push(`• ${c.nom}${c.mode !== 'gratuit' ? ` · ${c.modele}` : ''} — ${c.modeTexte}. ${c.mode === 'gratuit' ? c.prixTexte.charAt(0).toUpperCase() + c.prixTexte.slice(1) + '. ' : ''}${c.pour5.replace(/\.?$/, '.')}${c.note ? ` ${c.note}` : ''}`);
  l.push('', 'ABONNEMENTS (prix fixe chaque mois) :');
  for (const a of x.abonnements) l.push(`• ${a.nom} : ${a.prixTexte} — ${a.pour}`);
  l.push('', x.hypothese);
  return l.join('\n');
}
