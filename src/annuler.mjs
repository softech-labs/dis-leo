// Journal des actions réversibles : chaque déplacement fait par Léo peut être défait.
import { rename, mkdir, copyFile, unlink, rmdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { lireJson, ecrireJson } from './store.mjs';

const FICHIER = 'annulations.json';

export async function deplacer(src, dest) {
  await mkdir(dirname(dest), { recursive: true });
  try { await rename(src, dest); }
  catch (e) { if (e.code !== 'EXDEV') throw e; await copyFile(src, dest); await unlink(src); }
}

// Choisit un nom libre : « photo.jpg » → « photo (2).jpg » si besoin.
export function nomLibre(dest) {
  if (!existsSync(dest)) return dest;
  const m = /^(.*?)(\.[^.\\/]*)?$/.exec(dest);
  for (let i = 2; ; i++) { const p = `${m[1]} (${i})${m[2] || ''}`; if (!existsSync(p)) return p; }
}

export function noter(titre, mouvements, racine) {
  if (!mouvements.length) return;
  const j = lireJson(FICHIER, []);
  j.unshift({ titre, quand: new Date().toISOString(), mouvements, ...(racine ? { racine } : {}) });
  ecrireJson(FICHIER, j.slice(0, 50));
}

export function historique() { return lireJson(FICHIER, []); }

// Remet les fichiers de la dernière action à leur place d'origine.
export async function annulerDernier() {
  const j = lireJson(FICHIER, []);
  const derniere = j.shift();
  if (!derniere) return { message: 'Il n’y a rien à annuler.' };
  let ok = 0; const rates = [];
  for (const { de, vers } of [...derniere.mouvements].reverse()) {
    try { if (existsSync(de)) { rates.push(de); continue; } await deplacer(vers, de); ok++; }
    catch { rates.push(vers); }
  }
  // Les dossiers que Léo avait créés et qui sont redevenus vides disparaissent (jamais au-dessus du dossier rangé).
  if (derniere.racine) {
    const base = resolve(derniere.racine);
    const dossiers = [...new Set(derniere.mouvements.map(m => dirname(m.vers)))].sort((a, b) => b.length - a.length);
    for (let d of dossiers) { while (resolve(d) !== base && resolve(d).startsWith(base)) { try { if ((await readdir(d)).length) break; await rmdir(d); } catch { break; } d = dirname(d); } }
  }
  ecrireJson(FICHIER, j);
  return { message: `Annulé : « ${derniere.titre} ». ${ok} élément(s) remis à leur place.${rates.length ? ` ${rates.length} n’ont pas pu revenir (déjà déplacés ou supprimés entre-temps).` : ''}`, ok, rates };
}
