// Le moteur : les modules préparent des cartes, Mandat n'agit qu'après ton "oui".
// Si une action a besoin d'internet et que tu es hors ligne, elle part en file d'attente.
import { ajouterCartes, cartes, majCarte } from './store.mjs';
import { qualite, reglages } from './reseau.mjs';
import { noterErreur } from './journal.mjs';
import * as pc from './modules/pc.mjs';
import * as emploi from './modules/emploi.mjs';
import * as mails from './modules/mails.mjs';
import * as ia from './outils.mjs';
import * as applis from './modules/applis.mjs';
import * as boutique from './modules/boutique.mjs';
import * as sante from './modules/sante.mjs';
import * as profil from './modules/profil.mjs';
import * as reglagesMachine from './modules/reglages.mjs';
import * as rangement from './modules/rangement.mjs';
import * as dev from './modules/dev.mjs';
import * as routines from './modules/routines.mjs';
import * as linkedin from './modules/linkedin.mjs';
import * as atelier from './modules/atelier.mjs';
import * as messages from './modules/messages.mjs';
import * as rappels from './modules/rappels.mjs';
import * as publications from './modules/publications.mjs';
import * as projets from './modules/projets.mjs';
import * as reunion from './modules/reunion.mjs';
import * as outilsProposes from './modules/outils-proposes.mjs';

export const MODULES = { pc, emploi, mails, ia, applis, boutique, sante, profil, reglages: reglagesMachine, rangement, dev, routines, linkedin, atelier, messages, rappels, publications, projets, reunion, 'outils-proposes': outilsProposes };

export async function preparer(nom, options = {}) {
  const mod = MODULES[nom];
  if (!mod) throw new Error(`Module inconnu : ${nom}`);
  const q = await qualite();
  if (mod.besoinReseau && q === 'hors-ligne') {
    return { ajoutees: [], message: `Hors ligne : le module ${nom} attendra la connexion.` };
  }
  const propositions = await mod.preparer({ ...options, reseau: q, reglages: reglages(q) });
  const ajoutees = ajouterCartes(propositions.map(p => ({ ...p, module: nom })));
  try { const { noterActivite } = await import('./discussion.mjs'); noterActivite(nom); } catch {}
  return { ajoutees, message: `${ajoutees.length} nouvelle(s) carte(s) ${nom}.` };
}

async function executer(carte) {
  const mod = MODULES[carte.module];
  const q = await qualite();
  if (carte.besoinReseau && q === 'hors-ligne') {
    return majCarte(carte.id, { statut: 'file' }); // relancée quand la connexion revient
  }
  try {
    const resultat = await mod.agir(carte, { reseau: q, reglages: reglages(q) });
    // Le module a refusé d'agir après ton oui (ex. relance devenue interdite) : la carte n'est pas « faite ».
    // Ce n'est pas une panne : pas de leçon d'erreur, juste le message du module.
    if (resultat?.refuse) return majCarte(carte.id, { statut: 'echec', erreur: String(resultat.message || 'Je n’ai rien fait.'), resultat });
    // Travail long (installation, commande) : la carte passe « en cours », le travail la mettra à jour.
    return majCarte(carte.id, { statut: resultat?.enCours ? 'en-cours' : resultat?.aVerifier ? 'verifier' : 'fait', resultat });
  } catch (e) {
    noterErreur(`module:${carte.module}`, e);
    try { const { ajouterLecon } = await import('./memoire.mjs'); ajouterLecon(`Attention : « ${carte.titre} » a échoué (${String(e.message || e).slice(0, 140)}). Vérifier avant de reproposer.`, { source: 'echec', sujet: carte.module }); } catch {}
    return majCarte(carte.id, { statut: 'echec', erreur: String(e.message || e) });
  }
}

// options : { choix, confirme } quand la carte propose plusieurs façons de faire.
export async function decider(id, decision, options = {}) {
  if (!['oui', 'non', 'plus-tard'].includes(decision)) throw new Error('Décision invalide');
  const carte = cartes().find(c => c.id === id);
  if (!carte) throw new Error('Carte introuvable');
  if (carte.statut !== 'attente' && carte.statut !== 'plus-tard') return carte;
  if (decision === 'non' && MODULES[carte.module]?.refuser) await MODULES[carte.module].refuser(carte);
  if (decision !== 'oui') return majCarte(id, { statut: decision });
  const choix = options.choix && carte.options?.some(o => o.id === options.choix) ? options.choix : undefined;
  if (choix && carte.options.find(o => o.id === choix).attention && options.confirme !== true) throw new Error('Ce choix demande une confirmation.');
  majCarte(id, { statut: 'oui', ...(choix ? { choix } : {}) });
  return executer({ ...carte, statut: 'oui', choix, confirme: options.confirme === true });
}

// Cartes que « Tout accepter » ne touche jamais : chacune demande son propre clic
// (désabonnement, carte dont tous les choix demandent une confirmation, et toute publication
// publique : posts Postiz et cartes LinkedIn demandent chacune leur propre oui ; et les questions d'une
// réunion d'équipe : c'est TA décision, Léo ne répond jamais à ta place ; l'annulation d'un rappel ; et les outils proposés par un agent,
// ou conseillés par une IA hors catalogue : chaque installation demande son propre oui).
// « Organiser un projet » n'en fait pas partie : rien n'est supprimé ni écrasé, le plan est figé sur la carte,
// et tout s'annule avec « remets comme avant » (comme le rangement).
export const PUBLICS = ['publications', 'linkedin', 'reunion', 'outils-proposes'];
// Tout conseil d'une IA extérieure (carte boutique avec proposePar ou horsCatalogue) demande aussi son propre oui ;
// les cartes boutique ordinaires, suggérées par Léo lui-même, restent en « Tout accepter ».
export const aPart = c => PUBLICS.includes(c.module) || c.donnees?.type === 'desabo' || c.donnees?.type === 'annuler-rappel' || c.donnees?.horsCatalogue === true
  || (c.module === 'boutique' && !!(c.donnees?.proposePar || c.donnees?.horsCatalogue))
  || (c.options?.length > 0 && c.options.every(o => o.attention));

// "Tout accepter" d'un module : exécution en cascade, une carte après l'autre (choix par défaut, le plus sûr).
export async function cascade(nom) {
  const resultats = [];
  for (const c of cartes().filter(c => c.module === nom && c.statut === 'attente' && !aPart(c))) {
    resultats.push(await decider(c.id, 'oui'));
  }
  return resultats;
}

// Relance les actions mises en file pendant une coupure.
export async function relancerFile() {
  if ((await qualite({ force: true })) === 'hors-ligne') return [];
  const enFile = cartes().filter(c => c.statut === 'file');
  const res = [];
  for (const c of enFile) res.push(await executer(c));
  return res;
}

// « Effacer » : retire les cartes du tableau sans rien faire. Léo ne les repropose pas.
export function effacer(nom) {
  const l = cartes().filter(c => ['attente', 'plus-tard', 'echec', 'verifier', 'file'].includes(c.statut) && (!nom || nom === 'tout' || c.module === nom));
  for (const c of l) majCarte(c.id, { statut: 'efface' });
  return { effacees: l.length };
}

// Cartes devenues sans objet (fichier déjà déplacé ou supprimé) : retirées toutes seules.
let derniereVerif = 0;
export function retirerPerimees({ force = false } = {}) {
  if (!force && Date.now() - derniereVerif < 30000) return 0;
  derniereVerif = Date.now();
  let n = 0;
  for (const c of cartes().filter(c => ['attente', 'plus-tard', 'echec', 'verifier'].includes(c.statut))) {
    const valable = MODULES[c.module]?.encoreValable;
    if (valable && !valable(c)) { majCarte(c.id, { statut: 'efface', resultat: { message: 'Plus d’objet : les fichiers ont changé entre-temps.' } }); n++; }
  }
  return n;
}
