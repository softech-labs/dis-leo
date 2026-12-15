// Journal des actions réversibles : chaque déplacement (et chaque archivage Gmail) fait par Léo peut être défait.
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

// Archivage Gmail : noté dans le même journal, pour que « annule » le défasse comme un déplacement.
export function noterMails(titre, ids) {
  if (!ids?.length) return;
  const j = lireJson(FICHIER, []);
  j.unshift({ type: 'mails', titre, quand: new Date().toISOString(), ids: [...ids] });
  ecrireJson(FICHIER, j.slice(0, 50));
}

export function historique() { return lireJson(FICHIER, []); }

// Défait l'entrée « mails » n° i : remet les mails dans la boîte de réception (réponse de Gmail vérifiée).
// Ce que Gmail refuse reste noté : on pourra redire « annule ».
export async function annulerEntreeMails(i, { reglages } = {}) {
  const e = lireJson(FICHIER, [])[i];
  if (e?.type !== 'mails') throw new Error('Pas un archivage de mails.');
  const { remettreDansBoite } = await import('./modules/mails.mjs');
  const { faits, erreur } = await remettreDansBoite(e.ids || [], reglages);
  const revenus = new Set(faits);
  const reste = (e.ids || []).filter(id => !revenus.has(id));
  const j = lireJson(FICHIER, []); // relu : autre chose a pu être noté pendant l'appel à Gmail
  const k = j.findIndex(x => x.type === 'mails' && x.quand === e.quand && x.titre === e.titre);
  if (k >= 0 && faits.length) { if (reste.length) j[k] = { ...e, ids: reste }; else j.splice(k, 1); ecrireJson(FICHIER, j); }
  return { titre: e.titre, total: (e.ids || []).length, remis: faits.length, reste: reste.length, erreur };
}

async function annulerMailsEnTete() {
  const r = await annulerEntreeMails(0);
  if (!r.erreur) return { message: `Annulé : « ${r.titre} ». ${r.remis} mail(s) remis dans ta boîte de réception.`, ok: r.remis, rates: [], nonRevenus: [], restants: 0 };
  const pourquoi = String(r.erreur.message || '').trim();
  const message = r.remis
    ? `J’ai remis ${r.remis} mail(s) sur ${r.total} dans ta boîte, puis Gmail a bloqué. ${pourquoi} Les ${r.reste} autres restent archivés : redis « annule » pour réessayer.`
    : `Gmail a refusé : aucun mail n’a été remis dans ta boîte. ${pourquoi} Je garde « ${r.titre} » de côté : redis « annule » pour réessayer.`;
  return { message, ok: r.remis, rates: [], nonRevenus: [], restants: r.reste };
}

// Remet les fichiers de la dernière action à leur place d'origine.
// Ceux qui ne peuvent pas revenir (fichier ouvert, place prise) restent notés : on pourra redire « annule ».
export async function annulerDernier() {
  const j = lireJson(FICHIER, []);
  if (j[0]?.type === 'mails') return annulerMailsEnTete();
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
