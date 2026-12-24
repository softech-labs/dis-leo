// Page « Tâches » (séance Léo collègue) : tout ce que Léo fait pour toi, en trois onglets.
// - Planifiées : les routines (et les rappels programmés), avec leurs prochaines fois ;
// - En cours : les travaux qui tournent en ce moment (installations…) ;
// - À valider : les cartes qui attendent ton oui ou ton non.
// Lecture seule, sans réseau. Une tâche planifiée ne fait que PRÉPARER (cartes, rapports) :
// elle n'envoie, ne supprime, ne publie et ne paie rien.
import { cartes } from './store.mjs';
import * as R from './modules/routines.mjs';
import * as Rp from './modules/rappels.mjs';
import * as travaux from './travaux.mjs';

const heureDe = iso => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// Une routine, telle que la page l'affiche.
function routineVue(r, maintenant) {
  return { id: r.id, type: 'routine', nom: r.nom, description: R.decrire(r), heure: r.heure, jours: r.jours, etapes: r.etapes,
    etapesNoms: r.etapes.map(e => R.ETAPES[e]?.nom).filter(Boolean), actif: r.actif !== false, derniere: r.derniere || null, prochaines: R.prochaines(r, 3, maintenant) };
}

// Un rappel programmé (une fois, ou répété). On ne peut pas le mettre en pause : seulement l'annuler (carte « Annuler ce rappel »).
function rappelVue(r, maintenant) {
  const q = new Date(r.quand), jours = r.jours?.length ? r.jours : [];
  let prochaines = q > maintenant ? [q.toISOString()] : [];
  if (jours.length) prochaines = [...prochaines, ...R.prochaines({ heure: heureDe(r.quand), jours, actif: true }, 3, prochaines.length ? q : maintenant)].slice(0, 3);
  return { id: r.id, type: 'rappel', nom: r.objet, description: `Rappel ${Rp.texteQuand(r, maintenant)} : ${r.objet}`, heure: heureDe(r.quand), jours,
    etapes: [], etapesNoms: [], actif: true, derniere: null, repete: jours.length > 0, prochaines };
}

export function toutes(maintenant = new Date()) {
  const planifiees = [
    ...R.liste().map(r => routineVue(r, maintenant)),
    ...Rp.programmes().map(r => rappelVue(r, maintenant)),
  ].sort((a, b) => (a.actif === b.actif ? 0 : a.actif ? -1 : 1) || String(a.prochaines[0] || '9').localeCompare(String(b.prochaines[0] || '9')));
  const enCours = travaux.liste().filter(t => t.statut === 'en-cours')
    .map(t => ({ id: t.id, titre: t.titre, depuis: new Date(t.debut).toISOString(), etape: t.etape || null, pourcent: t.pourcent ?? null }));
  const aValider = cartes().filter(c => c.statut === 'attente')
    .map(c => ({ id: c.id, titre: c.titre, module: c.module, resume: c.resume || '' }));
  return { planifiees, enCours, aValider, compte: { planifiees: planifiees.length, enCours: enCours.length, aValider: aValider.length } };
}

// « Montre mes tâches », « quelles sont mes tâches planifiées », le bouton « Voir mes tâches ».
export const RE_TACHES = /^\s*(?:(?:montre|affiche|liste|donne|voir|vois)(?:[- ]moi)?\s+|quelles? sont\s+|c.est quoi\s+)?(?:mes|tes|les|nos) t[âa]ches(?:\s+(?:planifi[ée]es|programm[ée]es|en cours|[àa] valider|automatiques))?\s*[?.!]*\s*$/iu;

// Un texte court pour le chat.
export function resumeTexte(maintenant = new Date()) {
  const t = toutes(maintenant), c = t.compte;
  if (!c.planifiees && !c.enCours && !c.aValider) return 'Tu n’as aucune tâche pour l’instant. Dis par exemple : « chaque lundi à 9 h, trie mes mails ».';
  const lignes = t.planifiees.slice(0, 5).map(p => `• ${p.nom}${p.actif ? (p.prochaines[0] ? ` : prochaine fois ${R.dateTexte(p.prochaines[0])}` : '') : ' (en pause)'}`);
  const plus = t.planifiees.length > 5 ? `\n… et ${t.planifiees.length - 5} autre(s).` : '';
  if (!lignes.length) lignes.push(...t.aValider.slice(0, 3).map(a => `• À valider : ${a.titre}`));
  return `Tes tâches : ${c.planifiees} planifiée(s), ${c.enCours} en cours, ${c.aValider} à valider.${lignes.length ? '\n' + lignes.join('\n') + plus : ''}`;
}
