// Stockage local : tout reste sur la machine, dans ~/.disleo (ou DISLEO_DIR).
// L'ancien nom MANDAT_DIR marche encore. Au premier démarrage, l'ancien dossier
// ~/.mandat est renommé en ~/.disleo (rien n'est copié, rien n'est supprimé).
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';

// Choisit le dossier de données. Fonction pure : on lui passe de quoi tester.
// Renvoie { chemin, migre, erreur }.
export function choisirDossier({ env = process.env, maison = homedir(), existe = existsSync, renommer = renameSync } = {}) {
  if (env.DISLEO_DIR) return { chemin: env.DISLEO_DIR, migre: false, erreur: null };
  if (env.MANDAT_DIR) return { chemin: env.MANDAT_DIR, migre: false, erreur: null };
  const nouveau = join(maison, '.disleo');
  const ancien = join(maison, '.mandat');
  // Déjà migré, ou nouvel utilisateur : on ne touche à rien.
  if (existe(nouveau) || !existe(ancien)) return { chemin: nouveau, migre: false, erreur: null };
  try {
    renommer(ancien, nouveau); // même disque : instantané, jamais à moitié fait
    return { chemin: nouveau, migre: true, erreur: null };
  } catch (e) {
    // Fichier verrouillé (Windows : EPERM, EBUSY…) : on garde l'ancien dossier
    // pour cette fois, et on réessaiera au prochain démarrage.
    return { chemin: ancien, migre: false, erreur: e?.code || String(e?.message || e) };
  }
}

let dossierChoisi = null; // décidé une seule fois par processus

export function dossier() {
  let d;
  if (process.env.DISLEO_DIR || process.env.MANDAT_DIR) d = choisirDossier().chemin; // relu à chaque appel (tests)
  else d = dossierChoisi ??= choisirDossier().chemin;
  mkdirSync(d, { recursive: true });
  return d;
}

function lireJson(nom, defaut) {
  const f = join(dossier(), nom);
  if (!existsSync(f)) return defaut;
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return defaut; }
}

function ecrireJson(nom, valeur) {
  const f = join(dossier(), nom);
  const tmp = f + '.tmp';
  writeFileSync(tmp, JSON.stringify(valeur, null, 2));
  renameSync(tmp, f); // écriture atomique : pas de fichier à moitié écrit
}

export const CONFIG_DEFAUT = {
  profil: { nom: '', ville: '', site: '', competences: [], exclure: [], langues: ['fr'] },
  ia: { fournisseur: 'auto' }, // auto (moteur local détecté) | aucune | workers-ai
  pc: { tailleMinGrosFichierMo: 200, ageMinJours: 90 },
};

export function config() {
  const c = lireJson('config.json', null);
  if (!c) { ecrireJson('config.json', CONFIG_DEFAUT); return structuredClone(CONFIG_DEFAUT); }
  return { ...CONFIG_DEFAUT, ...c, profil: { ...CONFIG_DEFAUT.profil, ...c.profil }, pc: { ...CONFIG_DEFAUT.pc, ...c.pc } };
}

// Une carte = une décision. Statuts : attente -> oui | non | plus-tard ; oui -> fait | echec
export function cartes() { return lireJson('cartes.json', []); }

export function ajouterCartes(nouvelles) {
  const toutes = cartes();
  const cles = new Set(toutes.filter(c => c.statut === 'attente' || c.statut === 'non' || c.statut === 'verifier' || c.statut === 'efface').map(c => c.cle)); // déjà proposée, ou refusée : Léo ne revient pas à la charge
  const ajoutees = [];
  for (const n of nouvelles) {
    if (n.cle && cles.has(n.cle)) continue; // même proposition déjà en attente : pas de doublon
    const carte = { id: randomUUID(), statut: 'attente', creee: new Date().toISOString(), ...n };
    toutes.push(carte); ajoutees.push(carte);
  }
  ecrireJson('cartes.json', toutes);
  return ajoutees;
}

export function majCarte(id, changements) {
  const toutes = cartes();
  const c = toutes.find(x => x.id === id);
  if (!c) return null;
  Object.assign(c, changements, { maj: new Date().toISOString() });
  ecrireJson('cartes.json', toutes);
  return c;
}

export { lireJson, ecrireJson };
