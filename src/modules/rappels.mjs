// Rappels (séance 25) : « rappelle-moi d'appeler maman demain à 18h ».
// Léo propose une carte ; le rappel n'est programmé qu'après ton oui. À l'heure dite, il te prévient
// dans Léo (comme les rapports des routines). Il ne fait rien d'autre : pas d'appel, pas de message, pas de paiement.
import { lireJson, ecrireJson } from '../store.mjs';
import { lireQuand } from './messages.mjs';

export const besoinReseau = false;
const F = 'rappels.json';
export const liste = () => lireJson(F, []);

// « rappelle-moi de… », « rappelle moi d'… », « rappelle-moi que… », « fais-moi penser à… »
const RE_RAPPEL = /^(?:l[ée]o\s*,?\s*)?(?:peux-tu |tu peux |stp |s.il te pla[iî]t )?(?:rappelle[- ]?moi|fais[- ]?moi penser|pense [àa] me rappeler)\s+(?:(de|d['’]|que|qu['’]|[àa])\s*)(.+)$/i;
// Une heure dite clairement : « 18h », « 18 h 30 », « 9:15 », « dans 2 heures », « midi », « ce soir », « ce matin ».
const RE_HEURE = /\b\d{1,2}\s*(?:h|:)\s*\d{0,2}|\bdans\s+\d+\s*(?:min|minute|h|heure)|\bmidi\b|\bminuit\b|\bsoir\b|\bmatin\b/i;
// Ce qu'on enlève du texte du rappel : le jour et l'heure (déjà sur la carte).
const B = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';
const RE_QUAND = new RegExp([
  `${B}(?:(?:[àa]|vers|pour)\\s+)?(?:\\d{1,2}\\s*(?:h|:)\\s*\\d{0,2}|minuit|midi)${E}`,
  `${B}dans\\s+\\d+\\s*(?:minutes?|min|heures?|h)${E}`,
  `${B}(?:(?:apr[eè]s-demain|demain|aujourd.hui)(?:\\s+(?:matin|soir|apr[eè]s-midi))?|ce soir|ce matin|cet apr[eè]s-midi)${E}`,
  `${B}(?:le\\s+)?\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?${E}`,
  `${B}(?:(?:ce|le)\\s+)?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?:\\s+prochain)?${E}`,
].join('|'), 'giu');

export function estRappel(t) {
  const s = String(t || '').trim();
  return RE_RAPPEL.test(s) && !/whats ?app|statut|status/i.test(s);
}

// Lit la phrase : { objet, quand (ISO), heureDite }. null si ce n'est pas une demande de rappel.
export function lirePhrase(t, maintenant = new Date()) {
  const s = String(t || '').trim();
  const m = RE_RAPPEL.exec(s);
  if (!m) return null;
  let objet = m[2].replace(RE_QUAND, ' ').replace(/[\s,.!?;:]+$/, '').replace(/\s{2,}/g, ' ').trim();
  objet = objet.charAt(0).toUpperCase() + objet.slice(1);
  return { objet, heureDite: RE_HEURE.test(s), quand: lireQuand(s, maintenant).toISOString() };
}

// « demain à 18h », « aujourd'hui à 9h30 », « vendredi 24 décembre à 8h »
export function quandTexte(iso, maintenant = new Date()) {
  const d = new Date(iso);
  const heure = `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`;
  const jour = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(d) - jour(maintenant)) / 864e5);
  const quel = ecart === 0 ? 'aujourd’hui' : ecart === 1 ? 'demain' : ecart === 2 ? 'après-demain'
    : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${quel} à ${heure}`;
}

export function proposer(r, maintenant = new Date()) {
  const q = quandTexte(r.quand, maintenant);
  return { module: 'rappels', cle: `rappel:${r.objet.slice(0, 60)}:${r.quand}`, titre: `Rappel ${q} : ${r.objet.slice(0, 80)}`,
    resume: `À l’heure dite, je te préviens dans Léo. Je ne fais rien d’autre à ta place : pas d’appel, pas de message, pas de paiement.`,
    details: [r.objet], besoinReseau: false, donnees: { objet: r.objet, quand: r.quand } };
}

export async function preparer() { return []; }
export async function agir(carte) {
  const { objet, quand } = carte.donnees || {};
  if (!objet || !quand || Number.isNaN(new Date(quand).getTime())) return { refuse: true, message: 'Ce rappel est incomplet : redis-le-moi avec le jour et l’heure.' };
  const l = liste(); l.push({ id: Date.now().toString(36), objet: String(objet).slice(0, 200), quand, etat: 'programme' }); ecrireJson(F, l.slice(-200));
  return { message: `C’est programmé : je te le rappelle ${quandTexte(quand)}. Garde Léo ouvert (ou lancé au démarrage).` };
}

// Appelé chaque minute par le planificateur (via les messages programmés). Il écrit seulement un rapport.
export function echeances(maintenant = new Date()) {
  const l = liste(); const dus = l.filter(r => r.etat === 'programme' && new Date(r.quand) <= maintenant);
  if (!dus.length) return [];
  const rapports = lireJson('rapports.json', []);
  for (const r of dus) {
    r.etat = 'fait';
    rapports.unshift({ routine: 'Rappel', quand: new Date().toISOString(), texte: `⏰ C’est l’heure : ${r.objet}.`, lu: false });
  }
  ecrireJson('rapports.json', rapports.slice(0, 30));
  ecrireJson(F, l);
  return dus;
}
