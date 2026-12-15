// Journal des actions réversibles : chaque déplacement fait par Léo peut être défait.
import { rename, mkdir, copyFile, unlink, rmdir, readdir } from 'node:fs/promises';
import { existsSync, constants } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { lireJson, ecrireJson } from './store.mjs';

const FICHIER = 'annulations.json';

export async function deplacer(src, dest) {
  await mkdir(dirname(dest), { recursive: true });
  try { await rename(src, dest); }
  catch (e) {
    if (e.code !== 'EXDEV') throw e;
    // Autre disque : copier puis effacer l'original. Si l'original est verrouillé, on retire la copie (pas de doublon caché).
    await copyFile(src, dest, constants.COPYFILE_EXCL);
    try { await unlink(src); } catch (e2) { try { await unlink(dest); } catch {} throw e2; }
  }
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
// Ceux qui ne peuvent pas revenir (fichier ouvert, place prise) restent notés : on pourra redire « annule ».
export async function annulerDernier() {
  const j = lireJson(FICHIER, []);
  const derniere = j.shift();
  if (!derniere) return { message: 'Il n’y a rien à annuler.' };
  let ok = 0; const rates = [], restants = [];
  for (const m of [...derniere.mouvements].reverse()) {
    const { de, vers } = m;
    if (!existsSync(vers)) { rates.push({ chemin: de, raison: 'introuvable (déplacé ou supprimé entre-temps)' }); continue; }
    if (existsSync(de)) { rates.push({ chemin: de, raison: 'un autre fichier a pris sa place' }); restants.unshift(m); continue; }
    try { await deplacer(vers, de); ok++; }
    catch (e) { rates.push({ chemin: de, raison: e?.code === 'EBUSY' || e?.code === 'EPERM' || e?.code === 'EACCES' ? 'fichier ouvert dans un autre programme' : 'erreur du disque' }); restants.unshift(m); }
  }
  // Les dossiers que Léo avait créés et qui sont redevenus vides disparaissent (jamais au-dessus du dossier rangé).
  if (derniere.racine) {
    const base = resolve(derniere.racine);
    const dossiers = [...new Set(derniere.mouvements.map(m => dirname(m.vers)))].sort((a, b) => b.length - a.length);
    for (let d of dossiers) { while (resolve(d) !== base && resolve(d).startsWith(base)) { try { if ((await readdir(d)).length) break; await rmdir(d); } catch { break; } d = dirname(d); } }
  }
  if (restants.length) j.unshift({ ...derniere, mouvements: restants });
  ecrireJson(FICHIER, j);
  const nom = c => c.split(/[\\/]/).pop();
  const detail = rates.length ? ` ${rates.length} n’ont pas pu revenir : ${rates.slice(0, 3).map(r => `« ${nom(r.chemin)} » (${r.raison})`).join(', ')}${rates.length > 3 ? '…' : ''}.` : '';
  const encore = restants.length ? ` Je les garde de côté : redis « annule » quand ils seront libres.` : '';
  return { message: `Annulé : « ${derniere.titre} ». ${ok} élément(s) remis à leur place.${detail}${encore}`, ok, rates: rates.map(r => r.chemin), nonRevenus: rates, restants: restants.length };
}
