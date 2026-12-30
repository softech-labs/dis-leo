// Journal des actions réversibles : chaque déplacement (et chaque archivage Gmail) fait par Léo peut être défait.
import { rename, mkdir, copyFile, unlink, rmdir, readdir, link, lstat, utimes } from 'node:fs/promises';
import { existsSync, constants, readFileSync, writeFileSync, realpathSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve, join } from 'node:path';
import { lireJson, ecrireJson, dossier as dossierLeo } from './store.mjs';
import { estDans, dossierInterdit } from './garde-fous.mjs';

const FICHIER = 'annulations.json';

// Déplace sans jamais écraser : si un fichier apparaît à la place entre-temps, on s'arrête (code EEXIST).
// Fichier : lien dur puis retrait de l'original (le lien échoue si la place est prise, sans course possible).
// Si le disque ne sait pas faire de lien (clé USB FAT, OneDrive…) : on renomme comme avant ; copie exclusive seulement vers un autre disque.
// Dossier : on vérifie que la place est libre puis on renomme (un dossier ne peut pas avoir de lien dur).
const occupe = () => Object.assign(new Error('La place est déjà prise.'), { code: 'EEXIST' });
export async function deplacer(src, dest) {
  await mkdir(dirname(dest), { recursive: true });
  const s = await lstat(src);
  if (!s.isFile()) {
    if (existsSync(dest)) throw occupe();
    await rename(src, dest);
    return;
  }
  try { await link(src, dest); }
  catch (e) {
    if (e.code === 'EEXIST') throw occupe();
    if (e.code === 'ENOENT' && !existsSync(src)) throw e;
    // Pas de lien possible ici (clé USB, partage réseau, OneDrive « en ligne seulement »…) : on renomme comme avant,
    // après avoir vérifié que la place est libre (rien n'est téléchargé ni recopié).
    if (existsSync(dest)) throw occupe();
    try { await rename(src, dest); return; }
    catch (e3) { if (e3.code !== 'EXDEV') throw e3; } // autre disque : seule la copie marche
    await copyFile(src, dest, constants.COPYFILE_EXCL); // EEXIST si la place est prise : rien n'est écrasé
    try { await utimes(dest, s.atime, s.mtime); } catch {} // garde la date du fichier
  }
  // Si l'original est verrouillé (fichier ouvert), on retire la copie : pas de doublon caché.
  // Seulement si l'original est toujours là : sinon la destination est la seule copie, on la garde.
  try { await unlink(src); } catch (e2) {
    if (e2.code === 'ENOENT') return;
    if (existsSync(src)) { try { await unlink(dest); } catch {} }
    throw e2;
  }
}

// Choisit un nom libre : « photo.jpg » → « photo (2).jpg » si besoin.
export function nomLibre(dest) {
  if (!existsSync(dest)) return dest;
  const m = /^(.*?)(\.[^.\\/]*)?$/.exec(dest);
  for (let i = 2; ; i++) { const p = `${m[1]} (${i})${m[2] || ''}`; if (!existsSync(p)) return p; }
}

// options.crees : ce que Léo a créé pendant l'action ({ chemin, dossier: true } ou { chemin, empreinte }).
// Une entrée qui a « crees » ne retire, à l'annulation, que ces dossiers-là (s'ils sont vides) et ces fichiers-là (s'ils n'ont pas changé).
// options.remplaces : les fichiers dont Léo a changé le contenu, avec la copie d'avant ({ chemin, copie, empreinte }) : l'annulation la remet,
// seulement si le fichier n'a pas été modifié depuis.
export function noter(titre, mouvements, racine, { crees, remplaces } = {}) {
  if (!mouvements.length && !crees?.length && !remplaces?.length) return;
  const j = lireJson(FICHIER, []);
  j.unshift({ titre, quand: new Date().toISOString(), mouvements, ...(racine ? { racine } : {}), ...(crees ? { crees } : {}), ...(remplaces?.length ? { remplaces } : {}) });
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

// Seul chemin pour défaire un archivage Gmail. Si Gmail échoue, l'entrée reste notée (on pourra réessayer),
// et on dit comment annuler d'abord les fichiers, pour que la panne de Gmail ne bloque rien.
async function annulerMails(i, j) {
  const r = await annulerEntreeMails(i);
  if (!r.erreur) return { message: `Annulé : « ${r.titre} ». ${r.remis} mail(s) remis dans ta boîte de réception.`, ok: r.remis, rates: [], nonRevenus: [], restants: 0 };
  const pourquoi = String(r.erreur.message || '').trim();
  const fichiers = j.some(e => e.type !== 'mails') ? ' Pour annuler d’abord le rangement de tes fichiers, dis « annule les fichiers ».' : '';
  const message = r.remis
    ? `J’ai remis ${r.remis} mail(s) sur ${r.total} dans ta boîte, puis Gmail a bloqué. ${pourquoi} Les ${r.reste} autres restent archivés : redis « annule » pour réessayer.${fichiers}`
    : `Gmail a refusé : aucun mail n’a été remis dans ta boîte. ${pourquoi} Je garde « ${r.titre} » de côté : redis « annule » pour réessayer.${fichiers}`;
  return { message, ok: r.remis, rates: [], nonRevenus: [], restants: r.reste, erreurMails: true };
}

// Remet à leur place les éléments de la dernière action (fichiers ou mails archivés).
// cible : 'fichiers' ou 'mails' pour viser la dernière action de ce type seulement (« annule les fichiers »).
// Ceux qui ne peuvent pas revenir (fichier ouvert, place prise, Gmail en panne) restent notés : on pourra redire « annule ».
export async function annulerDernier({ cible } = {}) {
  const j = lireJson(FICHIER, []);
  const k = cible === 'mails' ? j.findIndex(e => e.type === 'mails')
    : cible === 'fichiers' ? j.findIndex(e => e.type !== 'mails') : (j.length ? 0 : -1);
  if (k < 0) return { message: cible === 'mails' ? 'Il n’y a aucun archivage de mails à annuler.' : cible === 'fichiers' ? 'Il n’y a aucun rangement de fichiers à annuler.' : 'Il n’y a rien à annuler.' };
  if (j[k].type === 'mails') return annulerMails(k, j);
  const [derniere] = j.splice(k, 1);
  let ok = 0; const rates = [], restants = [], aRemettre = [];
  for (const m of [...derniere.mouvements].reverse()) {
    const { de, vers } = m;
    // Journal modifié à la main ? On ne remet jamais rien dans un dossier protégé (système, dossier de Léo…).
    if (!de || !vers || dossierInterdit(de)) { rates.push({ chemin: de || '?', raison: 'dossier protégé, je n’y touche pas' }); continue; }
    if (!existsSync(vers)) { rates.push({ chemin: de, raison: 'introuvable (déplacé ou supprimé entre-temps)' }); continue; }
    if (existsSync(de)) { rates.push({ chemin: de, raison: 'un autre fichier a pris sa place' }); restants.unshift(m); continue; }
    try { await deplacer(vers, de); ok++; }
    catch (e) { rates.push({ chemin: de, raison: e?.code === 'EEXIST' ? 'un autre fichier a pris sa place' : e?.code === 'EBUSY' || e?.code === 'EPERM' || e?.code === 'EACCES' ? 'fichier ouvert dans un autre programme' : 'erreur du disque' }); restants.unshift(m); }
  }
  // Fichiers créés par Léo (README, PLAN…) : retirés seulement s'ils n'ont pas changé depuis ; sinon on les laisse et on le dit.
  const retires = [], laisses = [], refuses = [];
  if (Array.isArray(derniere.crees) && derniere.racine) {
    const base = resolve(derniere.racine);
    // Défense en plus : le journal pourrait avoir été modifié. Jamais dans un dossier protégé,
    // et chaque élément doit être VRAIMENT dans le dossier (un raccourci qui mène ailleurs est refusé).
    let vraieBase = null;
    if (!dossierInterdit(base)) { try { vraieBase = realpathSync.native(base); } catch {} }
    const sur = c => {
      if (!vraieBase || !c.chemin || !estDans(base, c.chemin) || estDans(c.chemin, base)) return false;
      try { if (lstatSync(c.chemin).isSymbolicLink()) return false; const v = realpathSync.native(c.chemin); return estDans(vraieBase, v) && !estDans(v, vraieBase) && !dossierInterdit(v); } catch { return false; }
    };
    const copies = join(dossierLeo(), 'avant-equipe');
    for (const c of derniere.remplaces || []) {
      if (!c.chemin || !c.copie || !estDans(copies, c.copie) || !existsSync(c.chemin) || !sur(c)) { refuses.push(c.chemin || '?'); continue; }
      try { if (createHash('sha256').update(readFileSync(c.chemin)).digest('hex') !== c.empreinte) { laisses.push(c.chemin); continue; } writeFileSync(c.chemin, readFileSync(c.copie)); ok++; }
      catch { rates.push({ chemin: c.chemin, raison: 'fichier ouvert dans un autre programme' }); aRemettre.push(c); }
    }
    for (const c of derniere.crees.filter(c => !c.dossier)) {
      if (!c.chemin || !existsSync(c.chemin)) continue;
      if (!sur(c)) { refuses.push(c.chemin); continue; }
      let pareil = false; try { pareil = createHash('sha256').update(readFileSync(c.chemin)).digest('hex') === c.empreinte; } catch {}
      if (!pareil) { laisses.push(c.chemin); continue; }
      try { await unlink(c.chemin); retires.push(c.chemin); } catch { laisses.push(c.chemin); }
    }
    const dossiers = [...new Set(derniere.crees.filter(c => c.dossier && c.chemin).map(c => c.chemin))].sort((a, b) => b.length - a.length);
    for (const d of dossiers) {
      if (!existsSync(d)) continue;
      if (!sur({ chemin: d })) { refuses.push(d); continue; }
      try { if ((await readdir(d)).length) { laisses.push(d); continue; } await rmdir(d); retires.push(d); } catch {}
    }
  }
  // Ancien format : les dossiers que Léo avait créés et qui sont redevenus vides disparaissent (jamais au-dessus du dossier rangé).
  else if (derniere.racine && !dossierInterdit(resolve(derniere.racine))) {
    const base = resolve(derniere.racine);
    const dossiers = [...new Set(derniere.mouvements.map(m => dirname(m.vers)))].sort((a, b) => b.length - a.length);
    for (let d of dossiers) { while (estDans(base, d) && !estDans(d, base) && !dossierInterdit(d)) { try { if (lstatSync(d).isSymbolicLink() || (await readdir(d)).length) break; await rmdir(d); } catch { break; } d = dirname(d); } }
  }
  // Ce qui n'a pas pu revenir reste noté, avec les dossiers créés encore là (retirés au prochain « annule » s'ils sont vides).
  if (restants.length || aRemettre.length) { const { crees, remplaces, ...reste } = derniere; j.splice(k, 0, { ...reste, mouvements: restants, ...(aRemettre.length ? { remplaces: aRemettre } : {}), ...(crees ? { crees: crees.filter(c => c.dossier && existsSync(c.chemin)) } : {}) }); }
  ecrireJson(FICHIER, j);
  const nom = c => c.split(/[\\/]/).pop();
  const detail = rates.length ? ` ${rates.length} n’ont pas pu revenir : ${rates.slice(0, 3).map(r => `« ${nom(r.chemin)} » (${r.raison})`).join(', ')}${rates.length > 3 ? '…' : ''}.` : '';
  const encore = restants.length || aRemettre.length ? ` Je les garde de côté : redis « annule » quand ils seront libres.` : '';
  const crees = retires.length ? ` J’ai retiré ${retires.length} élément(s) que j’avais créé(s).` : '';
  const garde = laisses.length ? ` Je laisse ${laisses.slice(0, 3).map(c => `« ${nom(c)} »`).join(', ')}${laisses.length > 3 ? '…' : ''} : modifié(s) ou plus vide(s) depuis.` : '';
  const horsDossier = refuses.length ? ` Je ne touche pas à ${refuses.slice(0, 3).map(c => `« ${nom(c)} »`).join(', ')}${refuses.length > 3 ? '…' : ''} : ce n’est plus vraiment dans le dossier rangé.` : '';
  const remis = ok ? ` ${ok} élément(s) remis à leur place.` : derniere.mouvements.length ? ' Rien n’a pu revenir à sa place.' : '';
  return { message: `Annulé : « ${derniere.titre} ».${remis}${detail}${encore}${crees}${garde}${horsDossier}`, ok, retires: retires.length, laisses, refuses, rates: rates.map(r => r.chemin), nonRevenus: rates, restants: restants.length };
}
