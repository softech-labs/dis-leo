// Routines : Léo fait tes corvées à heure fixe (ex. chaque matin à 7h30) et te fait le point.
// Il prépare les cartes ; tu décides toujours. Si le PC était éteint à l'heure prévue,
// la routine se fait dès que Léo se réveille, le même jour.
import { lireJson, ecrireJson, cartes } from '../store.mjs';
import { noterErreur } from '../journal.mjs';
import { prochaine } from './rappels.mjs';

export const besoinReseau = false;
const FICHIER = 'routines.json';
// Plafond : au-delà de 20 routines, Léo refuse (trop de corvées automatiques à suivre).
export const MAX_ROUTINES = 20;
const PLAFOND = `Tu as déjà ${MAX_ROUTINES} tâches planifiées, c’est le maximum. Mets-en une en pause ou supprime-la dans « Mes tâches », puis redemande-moi.`;

export const ETAPES = {
  mails: { nom: 'Trier mes nouveaux mails', module: 'mails' },
  emploi: { nom: 'Chercher de nouvelles offres', module: 'emploi' },
  linkedin: { nom: 'Préparer un post LinkedIn', module: 'linkedin' },
  dev: { nom: 'Surveiller mes projets (Git, extensions, place)', module: 'dev' },
  sante: { nom: 'Vérifier la santé du PC', module: 'sante' },
  rangement: { nom: 'Proposer de ranger mes Téléchargements', module: 'rangement' },
  boutique: { nom: 'Vérifier ce qui manque à Léo', module: 'boutique' },
};
const MOTS = { mails: /mail|courriel|boite|boîte/i, emploi: /emploi|offre|job|boulot|candidat/i, linkedin: /linkedin|post|publication/i, dev: /dev|projet|git|code/i, sante: /sant[ée]|antivirus|virus|lent/i, rangement: /rang|t[ée]l[ée]chargement|fichier/i, boutique: /outil|install|besoin/i };
const JOURS = { lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6, dimanche: 7 };

export const liste = () => lireJson(FICHIER, []);
const ecrire = l => ecrireJson(FICHIER, l);
const aujourdhui = (d = new Date()) => d.toLocaleDateString('sv-SE'); // AAAA-MM-JJ local
const jourSemaine = (d = new Date()) => ((d.getDay() + 6) % 7) + 1; // 1 = lundi

// « chaque matin à 7h30 : mails, offres et linkedin » = tous les jours ;
// « … du lundi au vendredi » ou « en semaine » = lundi-vendredi ; « chaque lundi » = le lundi ; sans précision : lundi-vendredi.
export function lirePhrase(texte) {
  const t = String(texte || '');
  const h = /(\d{1,2})\s*(?:h|:)\s*(\d{2})?/i.exec(t);
  const heure = h ? `${String(Math.min(23, +h[1])).padStart(2, '0')}:${h[2] || '00'}` : /soir/i.test(t) ? '19:00' : /midi/i.test(t) ? '12:30' : '07:30';
  let jours = [1, 2, 3, 4, 5];
  const semaine = /semaine|du lundi au vendredi/i.test(t);
  // « sauf le dimanche », « sauf le samedi et le dimanche » : ces jours sont retirés, ils ne sont pas « cités ».
  const sauf = /\bsauf\s+((?:(?:le|les|et|ni|,)\s*)*(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?(?:\s*(?:(?:le|les|et|ni|,)\s*)+(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?)*)/i.exec(t);
  const exclus = sauf ? Object.entries(JOURS).filter(([n]) => new RegExp(n, 'i').test(sauf[1])).map(([, v]) => v) : [];
  const sansSauf = sauf ? t.replace(sauf[0], ' ') : t;
  const cites = Object.entries(JOURS).filter(([n]) => new RegExp(n, 'i').test(sansSauf)).map(([, v]) => v);
  if (/tous les jours|chaque jour|quotidien|7\s*j/i.test(t)) jours = [1, 2, 3, 4, 5, 6, 7];
  else if (cites.length && !semaine) jours = cites;
  // « chaque matin / soir », « tous les matins » = tous les jours, sauf si la phrase parle de la semaine ou cite des jours.
  else if (!semaine && /chaque (matin|soir|nuit)|tous les (matins|soirs)/i.test(t)) jours = [1, 2, 3, 4, 5, 6, 7];
  else if (exclus.length) jours = [1, 2, 3, 4, 5, 6, 7];
  if (exclus.length) jours = jours.filter(j => !exclus.includes(j));
  const etapes = Object.keys(MOTS).filter(k => MOTS[k].test(t));
  return { heure, jours, etapes: etapes.length ? etapes : ['mails', 'emploi', 'dev', 'linkedin'] };
}

export function decrire(r) {
  const j = r.jours.length === 7 ? 'tous les jours' : r.jours.join() === '1,2,3,4,5' ? 'du lundi au vendredi' : r.jours.map(x => Object.keys(JOURS)[x - 1]).join(', ');
  return `${r.nom} : ${j} à ${r.heure.replace(':', 'h')}. ${r.etapes.map(e => ETAPES[e]?.nom).filter(Boolean).join(' · ')}.`;
}

// Carte de création : rien n'est programmé sans ton oui.
export function proposer({ nom = 'Routine du matin', heure, jours, etapes }, parQui = 'toi') {
  etapes = (etapes || []).filter(e => ETAPES[e]);
  if (!/^\d{2}:\d{2}$/.test(heure || '') || !etapes.length) throw new Error('Il faut une heure (ex. 07:30) et au moins une étape connue : ' + Object.keys(ETAPES).join(', '));
  jours = (jours || [1, 2, 3, 4, 5]).filter(x => x >= 1 && x <= 7);
  const r = { nom: String(nom).slice(0, 60), heure, jours, etapes };
  return { module: 'routines', cle: `routine:${r.nom}:${heure}:${jours.join('')}:${etapes.join(',')}`, titre: `Programmer « ${r.nom} »`, resume: `${decrire(r)} Léo prépare tout, tu décides le matin. Proposé par ${parQui}.`, details: etapes.map(e => '• ' + ETAPES[e].nom), donnees: { routine: r } };
}

export async function preparer() {
  if (liste().length) return [];
  return [proposer({ nom: 'Routine du matin', heure: '07:30', jours: [1, 2, 3, 4, 5], etapes: ['mails', 'emploi', 'dev', 'linkedin'] }, 'Léo')];
}

export async function agir(carte) {
  const r = carte.donnees.routine;
  const l = liste().filter(x => x.nom !== r.nom);
  if (l.length >= MAX_ROUTINES) return { refuse: true, message: PLAFOND };
  l.push({ ...r, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), actif: true, derniere: null });
  ecrire(l);
  return { message: `C’est programmé. ${decrire(r)} Garde Léo ouvert (ou lancé au démarrage de Windows).` };
}

export function supprimer(nom) {
  const l = liste(); const reste = l.filter(x => x.nom.toLowerCase() !== String(nom).toLowerCase());
  ecrire(reste); return l.length - reste.length;
}

// ---------- Page « Tâches » (séance Léo collègue) ----------
export const plafondAtteint = () => liste().length >= MAX_ROUTINES;
export const messagePlafond = () => PLAFOND;

// Les n prochaines fois où la routine tournera (dates ISO), après « apres ». Routine en pause : aucune.
export function prochaines(r, n = 3, apres = new Date()) {
  if (!r || r.actif === false || !/^\d{2}:\d{2}$/.test(r.heure || '') || !r.jours?.length) return [];
  const [h, m] = r.heure.split(':').map(Number);
  const res = []; let d = new Date(apres);
  for (let i = 0; i < n; i++) {
    d = prochaine(h, m, r.jours, d);
    if (!d) break;
    res.push(d.toISOString());
  }
  return res;
}

// « lundi 28 décembre à 9 h », « mardi 29 décembre à 7 h 30 » (heure du PC).
export function dateTexte(iso) {
  const d = new Date(iso);
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return `${jour} à ${d.getHours()} h${d.getMinutes() ? ' ' + String(d.getMinutes()).padStart(2, '0') : ''}`;
}

// Un nom court tiré de la phrase : « Tri des mails du lundi », « Santé du PC du vendredi », « Routine du matin ».
const NOMS = { mails: 'Tri des mails', emploi: 'Recherche d’offres', linkedin: 'Post LinkedIn', dev: 'Suivi des projets', sante: 'Santé du PC', rangement: 'Rangement des Téléchargements', boutique: 'Outils de Léo' };
export function nomDe({ heure = '07:30', jours = [1, 2, 3, 4, 5], etapes = [] } = {}) {
  const base = etapes.length === 1 ? NOMS[etapes[0]] || 'Routine' : 'Routine';
  const h = Number(String(heure).slice(0, 2));
  const moment = h < 12 ? 'du matin' : h < 17 ? 'de l’après-midi' : 'du soir';
  if (jours.length === 1) return `${base} du ${Object.keys(JOURS)[jours[0] - 1]}`;
  if (jours.length === 7) return `${base} ${moment}`;
  if (jours.join() === '1,2,3,4,5') return base === 'Routine' ? `Routine ${moment}` : `${base} de la semaine`;
  return base === 'Routine' ? `Routine ${moment}` : base;
}

// Une demande de routine dite en clair : une fréquence (« chaque lundi », « tous les matins »)
// ET une heure, ou un verbe pour programmer ou agir (« programme », « trie », « vérifie »).
// Un rappel (« rappelle-moi chaque lundi… ») et une question (« combien de mails chaque jour ? ») n'en sont pas.
const FREQ = /(?<![\p{L}])(?:(?:chaque|tous les|toutes les)\s+(?:jours?|matins?|soirs?|nuits?|semaines?|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?|dimanches?)|en semaine|du lundi au vendredi)(?![\p{L}])/iu;
const VERBE = /(?<![\p{L}])(?:programme[rsz]?|planifie[rsz]?|automatise[rsz]?|trie[rsz]?|v[ée]rifie[rsz]?|cherche[rsz]?|pr[ée]pare[rsz]?|range[rsz]?|surveille[rsz]?|fais|lance[rsz]?)(?![\p{L}])/iu;
const QUESTION = /^\s*(?:combien|quel(?:le)?s?|pourquoi|comment|est-ce|qu['’]|que\s|o[uù]\s|qui\s|quand\s)/iu;
export function estDemandeRoutine(texte) {
  const t = String(texte || '').trim();
  if (!FREQ.test(t) || /rappel/i.test(t) || QUESTION.test(t)) return false;
  return /\d{1,2}\s*(?:h|:)/i.test(t) || VERBE.test(t);
}

// Mettre en pause (actif = false) ou reprendre (actif = true). null si l'id est inconnu.
export function basculer(id, actif) {
  const l = liste(); const r = l.find(x => x.id === id);
  if (!r) return null;
  r.actif = !!actif; ecrire(l);
  return r;
}

// Supprimer une routine par son id (la page demande confirmation avant). true si elle existait.
export function supprimerParId(id) {
  const l = liste(); const reste = l.filter(x => x.id !== id);
  if (reste.length === l.length) return false;
  ecrire(reste); return true;
}

// Exécute une routine : chaque étape prépare ses cartes, puis Léo résume.
export async function lancer(r, { preparer: prep } = {}) {
  prep = prep || (await import('../moteur.mjs')).preparer;
  const lignes = [];
  for (const e of r.etapes) {
    const etape = ETAPES[e]; if (!etape) continue;
    try { const res = await prep(etape.module); lignes.push(`• ${etape.nom} : ${res.ajoutees?.length ? res.ajoutees.length + ' proposition(s)' : res.message?.startsWith('Hors ligne') ? 'en attente de connexion' : 'rien de neuf'}`); }
    catch (err) { lignes.push(`• ${etape.nom} : pas possible (${String(err.message || err).slice(0, 90)})`); }
  }
  const attente = cartes().filter(c => c.statut === 'attente').length;
  const rapport = { routine: r.nom, quand: new Date().toISOString(), texte: `${r.nom} faite.\n${lignes.join('\n')}\n${attente} décision(s) t’attendent.`, lu: false };
  const rapports = lireJson('rapports.json', []); rapports.unshift(rapport); ecrireJson('rapports.json', rapports.slice(0, 30));
  const l = liste(); const x = l.find(y => y.nom === r.nom); if (x) { x.derniere = aujourdhui(); ecrire(l); }
  return rapport;
}

export function aFaire(maintenant = new Date()) {
  const hm = maintenant.toTimeString().slice(0, 5);
  return liste().filter(r => r.actif && r.jours.includes(jourSemaine(maintenant)) && r.heure <= hm && r.derniere !== aujourdhui(maintenant));
}

let minuteur = null;
export function demarrerPlanificateur(intervalle = 60000) {
  if (minuteur) return;
  let occupe = false;
  const tic = async () => { if (occupe) return; occupe = true; try { for (const r of aFaire()) await lancer(r); await (await import('./messages.mjs')).echeances(); } catch (e) { noterErreur('routines', e); } finally { occupe = false; } };
  minuteur = setInterval(tic, intervalle); minuteur.unref?.();
  setTimeout(tic, 5000).unref?.();
}

export function rapportNonLu() {
  const r = lireJson('rapports.json', []);
  const n = r.find(x => !x.lu);
  if (n) { n.lu = true; ecrireJson('rapports.json', r); }
  return n;
}
