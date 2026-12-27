// Stockage local : tout reste sur la machine, dans ~/.disleo (ou DISLEO_DIR).
// L'ancien nom MANDAT_DIR marche encore. Au premier démarrage, l'ancien dossier
// ~/.mandat est renommé en ~/.disleo (rien n'est copié, rien n'est supprimé).
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, statSync, readdirSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';

// Choisit le dossier de données. Fonction pure : on lui passe de quoi tester.
// Renvoie { chemin, migre, erreur }.
const estDossier = f => { try { return statSync(f).isDirectory(); } catch { return false; } };
const dossierVide = f => { try { return readdirSync(f).length === 0; } catch { return false; } };
const retirerVide = f => { try { rmdirSync(f); } catch { /* pas vide ou déjà parti : on laisse */ } };

export function choisirDossier({ env = process.env, maison = homedir(), existe = existsSync, renommer = renameSync,
  estDossier: dossierOk = estDossier, vide = dossierVide, retirer = retirerVide } = {}) {
  if (env.DISLEO_DIR) return { chemin: env.DISLEO_DIR, migre: false, erreur: null };
  if (env.MANDAT_DIR) return { chemin: env.MANDAT_DIR, migre: false, erreur: null };
  const nouveau = join(maison, '.disleo');
  const ancien = join(maison, '.mandat');
  // Rien à migrer : pas d'ancien dossier (un FICHIER .mandat n'est pas à nous : on n'y touche pas).
  if (!existe(ancien) || !dossierOk(ancien)) return { chemin: nouveau, migre: false, erreur: null };
  // Un .disleo vide (créé trop tôt) ne doit pas cacher les anciennes données : on l'enlève (rmdir refuse s'il n'est pas vide).
  if (existe(nouveau) && dossierOk(nouveau) && vide(nouveau)) retirer(nouveau);
  // Déjà migré : les deux existent, on ne touche à rien.
  if (existe(nouveau)) return { chemin: nouveau, migre: false, erreur: null };
  try {
    renommer(ancien, nouveau); // même disque : instantané, jamais à moitié fait
    return { chemin: nouveau, migre: true, erreur: null };
  } catch (e) {
    // Un autre Léo, lancé en même temps, vient de faire le renommage : on le suit.
    if (existe(nouveau) && !existe(ancien)) return { chemin: nouveau, migre: false, erreur: null };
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
  const tmp = `${f}.${process.pid}.tmp`; // un nom par Léo : deux lancements au même instant (double-clic) se volaient le même fichier
  writeFileSync(tmp, JSON.stringify(valeur, null, 2));
  remplacer(tmp, f); // écriture atomique : pas de fichier à moitié écrit
}
// Windows refuse un court instant de remplacer un fichier qu'un autre programme lit (deux Léo lancés d'un double-clic,
// un antivirus) : on réessaie pendant une seconde environ, au lieu d'arrêter Léo. Mesuré sur un vrai Windows : 3 écritures sur 10
// refusées quand un autre lit sans arrêt, aucune lecture ratée. Tout fichier de Léo passe par ici, jamais par renameSync seul.
export function remplacer(tmp, f, { renommer = renameSync, essais = 12 } = {}) {
  for (let i = 1; ; i++) try { return renommer(tmp, f); } catch (e) {
    if (i >= essais || !['EPERM', 'EACCES', 'EBUSY'].includes(e?.code)) throw e;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, i * 15);
  }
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
