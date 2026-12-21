// Module « Outils proposés » (séance 19) : un agent de l'équipe propose un outil gratuit qui l'aiderait.
// Les cartes ne viennent pas d'ici mais de proposerOutil() (src/propositions.mjs) : preparer() ne propose rien.
// Rien n'est installé sans ton oui, et « Tout accepter » ne touche jamais ces cartes (voir PUBLICS dans moteur.mjs).
import { lancerInstallation } from './boutique.mjs';
import { verifier } from '../propositions.mjs';
import { noter } from '../bureau.mjs';

export const besoinReseau = false; // chaque carte porte son propre besoin d'internet

// Pour les tests : un faux installeur et un faux environnement (aucune vraie commande).
export const essai = { installeur: null, env: null };

export async function preparer() { return []; }

const noterReponse = (carte, statut, texte) => {
  const d = carte?.donnees || {};
  noter({ qui: d.agent || 'leo-chef', nom: d.agentNom || 'Léo', quoi: 'outil-reponse', statut, texte: texte || d.nom || d.id });
};

// Ton oui : on revérifie que l'outil est toujours au registre (et que la fiche n'a pas été changée),
// puis on installe la fiche du CATALOGUE (jamais un champ de la carte).
export async function agir(carte) {
  const v = verifier({ outil: { id: String(carte?.donnees?.id || '') } });
  if (!v.ok) {
    noterReponse(carte, 'oui', 'refusé : plus dans le registre vérifié');
    return { refuse: true, message: 'Je n’ai rien installé : cet outil n’est plus dans le registre vérifié.' };
  }
  noterReponse(carte, 'oui', v.outil.nom);
  const t = lancerInstallation(v.outil.id, { carteId: carte.id, fiche: v.outil, ...(essai.installeur ? { installeur: essai.installeur } : {}), ...(essai.env ? { env: essai.env } : {}) });
  return { enCours: true, travail: t.id, message: `${t.titre} : c’est parti, regarde la progression.` };
}

// Ton non : rien n'est installé, la réponse est seulement notée.
export async function refuser(carte) { noterReponse(carte, 'non'); }
