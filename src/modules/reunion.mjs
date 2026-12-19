// Module « Réunions » : les questions posées pendant une réunion d'équipe (« Ajouter X à l'équipe ? »,
// ou la question courte d'un agent au tour de table).
// Les cartes ne viennent pas d'ici mais de reunir() (src/reunions.mjs) : preparer() ne propose rien.
// Rien ne change sans ton oui, et « Tout accepter » ne répond jamais à ta place (voir PUBLICS dans moteur.mjs).
import * as Ag from '../agents.mjs';
import { lireJson } from '../store.mjs';
import { repondre } from '../reunions.mjs';

export const besoinReseau = false;

export async function preparer() { return []; }

// Ton oui.
//  - question d'un agent : ta réponse est seulement notée (journal + compte rendu), rien d'autre ne se passe ;
//  - ajouter un agent : il rejoint l'équipe (sauf s'il y est déjà), puis la réponse est notée.
export async function agir(carte) {
  const d = carte?.donnees || {};
  if (d.type === 'question-agent') { await repondre(carte, 'oui'); return { message: 'Réponse notée : oui.' }; }
  if (d.type !== 'ajouter-agent') return { refuse: true, message: 'Je n’ai rien fait.' };
  const id = String(d.agent || '');
  const etat = lireJson('agents.json', {}) || {};
  const duCatalogue = Ag.CATALOGUE.find(a => a.id === id);
  const p = etat.perso;
  const perso = (Array.isArray(p) ? p : []).find(a => a?.id === id);
  if (!duCatalogue && !perso) return { refuse: true, message: 'Je n’ai rien fait.' };
  const dejaLa = !duCatalogue || (Array.isArray(etat.equipe) && etat.equipe.includes(id)); // un agent créé par toi est toujours dans l'équipe
  const nom = duCatalogue?.nom || perso?.nom || id;
  let message;
  if (dejaLa) message = `${nom} fait déjà partie de l’équipe.`; // pas de 2e « embauche » au journal
  else { Ag.ajouter(id); message = `${nom} rejoint l’équipe.`; }
  await repondre(carte, 'oui');
  return { message };
}

// Ton non : rien ne change dans l'équipe, la réponse est notée.
export async function refuser(carte) { await repondre(carte, 'non'); }
