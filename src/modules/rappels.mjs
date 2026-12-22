// Rappels (séance 25) : « rappelle-moi d'appeler maman demain à 18h ».
// Léo propose une carte ; le rappel n'est programmé qu'après ton oui. À l'heure dite, il te prévient
// dans Léo (comme les rapports des routines). Il ne fait rien d'autre : pas d'appel, pas de message, pas de paiement.
// « chaque matin à 7h » : un rappel répété. « mes rappels » : la liste, avec une carte « Annuler ce rappel » pour chacun.
import { lireJson, ecrireJson } from '../store.mjs';
import { lireQuandDetail, lireHeure } from './messages.mjs';
import { lirePhrase as lireRoutine } from './routines.mjs';
import { debutPoli } from '../politesse.mjs';

export const besoinReseau = false;
const F = 'rappels.json';
export const liste = () => lireJson(F, []);
// Les tests remplacent l'horloge pour figer « maintenant ».
export const horloge = { maintenant: () => new Date() };
const MAX_OBJET = 200;
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

// Le verbe : « rappelle-moi », « rappelles-moi », « (peux-tu) me rappeler », « fais-moi penser », « mets / crée un rappel ».
const VERBE = /^(?:rappelle[sz]?[- ]?moi|(?:me |m['’]\s*)rappeler|fais[- ]?moi penser|pense [àa] me rappeler|n.oublie pas de me rappeler|(?:mets|met|mettre|cr[ée]e[rsz]?|ajoute[rsz]?|programme[rsz]?|fais)(?:[- ]?moi)?\s+un rappel)(?![\p{L}\d])/iu;
// « rappelle-moi de quoi on a parlé », « rappelle-moi où je pars », « … qui est Paul » : un souvenir, pas un rappel.
const SOUVENIR = /^\s*,?\s*(?:de quoi|ce qu|ce que|ce dont|o[uù](?![\p{L}])|qui(?![\p{L}])|quand(?![\p{L}])|comment(?![\p{L}])|pourquoi(?![\p{L}])|combien(?![\p{L}])|quel)/iu;
// Mots de temps qui peuvent venir avant la préposition : « demain », « aujourd'hui à 15h », « ce soir », « le 24/12 »…
const HORLOGE = String.raw`(?:(?:[àa]|vers|pour|d[èe]s)\s+\d{1,2}\s*(?:h|:)\s*(?:\d{2})?|\d{1,2}(?:\s*h\s*\d{2}|:\d{2})|\d{1,2}h(?!\s+(?:de|d['’]))|(?:(?:[àa]|vers)\s+)?(?:midi|minuit))`;
const JOUR = String.raw`(?:apr[eè]s-demain|demain|aujourd['’]\s?hui|ce soir|ce matin|cet apr[eè]s-midi|ce midi|cette nuit|(?:ce |le )?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?(?:\s+prochain)?|(?:le\s+)?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)(?:\s+(?:matin|soir|apr[eè]s-midi))?`;
const REPETE = String.raw`(?:(?:chaque|tous les|toutes les)\s+(?:jours?|matins?|soirs?|nuits?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?|dimanches?)|en semaine|du lundi au (?:vendredi|samedi)|sauf (?:le |les )?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?)`;
const RE_REPETE = new RegExp(String.raw`(?<![\p{L}])(?:(?:chaque|tous les|toutes les)\s+(?:jours?|matins?|soirs?|nuits?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?|dimanches?)|en semaine|du lundi au (?:vendredi|samedi))(?![\p{L}])`, 'iu');
const TEMPS = String.raw`(?:(?:pour|d[èe]s)\s+)?(?:${JOUR}|${HORLOGE}|${REPETE}|dans\s+\d+\s*(?:minutes?|min|heures?|h))`;
const RE_TEMPS_DEBUT = new RegExp(String.raw`^(?:\s*,?\s*${TEMPS}(?![\p{L}\d]))+`, 'iu');
// La préposition, suivie d'une vraie coupure : « de » mais pas le « de » de « demain ».
const RE_PREP = /^\s*,?\s*(?:(de|que|[àa]|pour)\s+|(d|qu)['’]\s*|:\s*)/iu;
// Ce qu'on enlève du texte du rappel : le jour, l'heure, la répétition (déjà sur la carte).
const RE_QUAND = new RegExp(String.raw`(?<![\p{L}\d])(?:${TEMPS})(?![\p{L}\d])`, 'giu');

// Découpe la phrase. null si ce n'est pas une demande de rappel ; { souvenir: true } pour « rappelle-moi de quoi… ».
function decouper(t) {
  const { reste } = debutPoli(t);
  const v = VERBE.exec(reste);
  if (!v) return null;
  let suite = reste.slice(v[0].length);
  if (SOUVENIR.test(suite)) return { souvenir: true };
  suite = suite.replace(RE_TEMPS_DEBUT, '');
  const p = RE_PREP.exec(suite);
  if (!p) return suite.replace(/[\s,.!?;:]+/g, '') ? null : { objetBrut: '', que: false };
  return { objetBrut: suite.slice(p[0].length), que: /^qu/i.test(p[1] || p[2] || '') };
}

export function estRappel(t) {
  const s = String(t || '').trim();
  const d = decouper(s);
  return !!d && !d.souvenir && !/whats ?app|statut|status/i.test(s);
}
export const estSouvenir = t => !!decouper(t)?.souvenir;

// « chaque matin », « tous les lundis », « en semaine », « tous les matins sauf le dimanche » → jours (1 = lundi), sinon null.
export function repetition(t) {
  if (!RE_REPETE.test(String(t || ''))) return null;
  return lireRoutine(t).jours;
}
const joursTexte = j => j.length === 7 ? 'chaque jour' : j.join() === '1,2,3,4,5' ? 'du lundi au vendredi' : j.join() === '1,2,3,4,5,6' ? 'du lundi au samedi'
  : `chaque ${j.map(x => JOURS[x - 1]).join(' et ')}`;
const jourSemaine = d => ((d.getDay() + 6) % 7) + 1;
// Prochaine fois (après « apres ») à h:m un des jours donnés.
export function prochaine(h, m, jours, apres) {
  for (let k = 0; k <= 8; k++) {
    const c = new Date(apres); c.setDate(c.getDate() + k); c.setHours(h, m, 0, 0);
    if (c > apres && jours.includes(jourSemaine(c))) return c;
  }
  return null;
}

// Lit la phrase : { objet, quand (ISO), heureDite, passe, proposition, jours, que }. null si ce n'est pas une demande de rappel.
export function lirePhrase(t, maintenant = horloge.maintenant()) {
  const s = String(t || '').normalize('NFC').trim();
  const d = decouper(s);
  if (!d || d.souvenir) return null;
  let objet = d.objetBrut.replace(/[\s,.!?;:]+$/, '');
  // « rappelle-moi que la réunion est à 15h » : l'heure fait partie du message, on la garde (le rappel sonne à 15h).
  if (!d.que) objet = objet.replace(RE_QUAND, ' ').replace(/\s+(?:pour|de|à|a)\s*$/i, '');
  objet = objet.replace(/[\s,.!?;:]+$/, '').replace(/\s{2,}/g, ' ').trim().slice(0, MAX_OBJET).trim();
  objet = objet.charAt(0).toUpperCase() + objet.slice(1);
  const q = lireQuandDetail(s, maintenant);
  const jours = repetition(s);
  if (jours) {
    const n = prochaine(q.date.getHours(), q.date.getMinutes(), jours, maintenant);
    return { objet, heureDite: q.heureDite, passe: false, jours, que: d.que, quand: n.toISOString(), proposition: n.toISOString() };
  }
  return { objet, heureDite: q.heureDite, passe: q.passe, que: d.que, quand: q.date.toISOString(), proposition: q.proposition.toISOString() };
}

// « demain à 18h », « aujourd'hui à 9h30 », « vendredi 25 décembre à 8h », « mardi 5 janvier 2027 à 8h »
export function quandTexte(iso, maintenant = horloge.maintenant()) {
  const d = new Date(iso);
  const heure = `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : ''}`;
  const jour = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(d) - jour(maintenant)) / 864e5);
  const quel = ecart === 0 ? 'aujourd’hui' : ecart === 1 ? 'demain' : ecart === 2 ? 'après-demain'
    : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== maintenant.getFullYear() ? { year: 'numeric' } : {}) });
  return `${quel} à ${heure}`;
}
const quandCarte = (r, maintenant) => r.jours ? `${joursTexte(r.jours)} à ${quandTexte(r.quand, maintenant).replace(/^.* à /, '')}` : quandTexte(r.quand, maintenant);
export const texteQuand = quandCarte;

export function proposer(r, maintenant = horloge.maintenant()) {
  const q = quandCarte(r, maintenant);
  const objet = String(r.objet).slice(0, MAX_OBJET);
  return { module: 'rappels', cle: `rappel:${objet.slice(0, 60)}:${r.quand}${r.jours ? ':' + r.jours.join('') : ''}`, titre: `Rappel ${q} : ${objet.slice(0, 80)}`,
    resume: `${r.jours ? 'Rappel répété : ' : ''}À l’heure dite, je te préviens dans Léo. Je ne fais rien d’autre à ta place : pas d’appel, pas de message, pas de paiement.`,
    details: [objet], besoinReseau: false, donnees: { objet, quand: r.quand, ...(r.jours ? { jours: r.jours } : {}) } };
}

export const programmes = () => liste().filter(r => r.etat === 'programme').sort((a, b) => new Date(a.quand) - new Date(b.quand));

// Une carte « Annuler ce rappel » par rappel programmé : le oui l'annule, le non le garde.
export async function preparer() {
  const maintenant = horloge.maintenant();
  return programmes().map(r => ({ module: 'rappels', cle: `annuler-rappel:${r.id}`, titre: `Annuler ce rappel : ${String(r.objet).slice(0, 80)} (${quandCarte(r, maintenant)})`,
    resume: 'Dis oui pour annuler ce rappel. Dis non pour le garder.', details: [r.objet], besoinReseau: false, donnees: { type: 'annuler-rappel', annuler: r.id } }));
}

export async function agir(carte) {
  const d = carte.donnees || {};
  if (d.annuler) {
    const l = liste(); const r = l.find(x => x.id === d.annuler && x.etat === 'programme');
    if (!r) return { refuse: true, message: 'Ce rappel n’est plus programmé : rien à annuler.' };
    r.etat = 'annule'; ecrireJson(F, l);
    return { message: `Rappel annulé : « ${r.objet} ».` };
  }
  const { objet, quand, jours } = d;
  if (!objet || !quand || Number.isNaN(new Date(quand).getTime())) return { refuse: true, message: 'Ce rappel est incomplet : redis-le-moi avec le jour et l’heure.' };
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), objet: String(objet).slice(0, MAX_OBJET), quand, etat: 'programme',
    ...(Array.isArray(jours) && jours.length ? { jours: jours.filter(x => x >= 1 && x <= 7) } : {}) };
  const l = liste(); l.push(r); ecrireJson(F, l.slice(-200));
  return { message: `C’est programmé : je te le rappelle ${quandCarte(r, horloge.maintenant())}. Garde Léo ouvert (ou lancé au démarrage).` };
}

// Appelé chaque minute par le planificateur (via les messages programmés). Il écrit seulement un rapport.
export function echeances(maintenant = horloge.maintenant()) {
  const l = liste(); const dus = l.filter(r => r.etat === 'programme' && new Date(r.quand) <= maintenant);
  if (!dus.length) return [];
  const rapports = lireJson('rapports.json', []);
  for (const r of dus) {
    rapports.unshift({ routine: 'Rappel', quand: new Date().toISOString(), texte: `C’est l’heure : ${r.objet}.`, lu: false });
    const q = new Date(r.quand);
    const suivant = r.jours?.length ? prochaine(q.getHours(), q.getMinutes(), r.jours, maintenant) : null;
    if (suivant) r.quand = suivant.toISOString(); else r.etat = 'fait';
  }
  ecrireJson('rapports.json', rapports.slice(0, 30));
  ecrireJson(F, l);
  return dus;
}

export { lireHeure };
