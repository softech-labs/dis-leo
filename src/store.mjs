// Stockage local : tout reste sur la machine, dans ~/.mandat (ou MANDAT_DIR).
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';

export function dossier() {
  const d = process.env.MANDAT_DIR || join(homedir(), '.mandat');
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
