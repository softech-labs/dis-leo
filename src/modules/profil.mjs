// Cartes « ton profil a été mis à jour » : Oui garde, Non annule.
import { restaurer } from '../profil.mjs';
export const besoinReseau = false;
export async function preparer() { return []; }
export async function agir() { return { message: 'Profil gardé. Léo s’en servira pour mieux t’aider.' }; }
export async function refuser(carte) { restaurer(carte.donnees.avant); }
