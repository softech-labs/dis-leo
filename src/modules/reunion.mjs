// Module « Réunions » : les questions posées pendant une réunion d'équipe (« Ajouter X à l'équipe ? »).
// Les cartes ne viennent pas d'ici mais de reunir() (src/reunions.mjs) : preparer() ne propose rien.
// Rien ne change sans ton oui, et « Tout accepter » ne répond jamais à ta place (voir PUBLICS dans moteur.mjs).
import * as Ag from '../agents.mjs';
import { lireJson } from '../store.mjs';
import { repondre } from '../reunions.mjs';

export const besoinReseau = false;

export async function preparer() { return []; }

// Ton oui : l'agent rejoint l'équipe, puis la réponse est notée dans la réunion et son compte rendu.
export async function agir(carte) {
  const d = carte?.donnees || {};
  if (d.type !== 'ajouter-agent') return { refuse: true, message: 'Je n’ai rien fait.' };
  const id = String(d.agent || '');
  const duCatalogue = Ag.CATALOGUE.find(a => a.id === id);
  const perso = (lireJson('agents.json', {})?.perso || []).find(a => a?.id === id);
  if (!duCatalogue && !perso) return { refuse: true, message: 'Je n’ai rien fait.' };
  let message;
  if (duCatalogue) { Ag.ajouter(id); message = `${duCatalogue.nom} rejoint l’équipe.`; }
  else message = `${perso.nom} fait déjà partie de l’équipe.`; // un agent créé par toi est toujours dans l'équipe
  await repondre(carte, 'oui');
  return { message };
}

// Ton non : rien ne change dans l'équipe, la réponse est notée.
export async function refuser(carte) { await repondre(carte, 'non'); }
