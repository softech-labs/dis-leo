// Module PC : trouve les doublons et les gros fichiers oubliés. 100 % hors ligne, 0 jeton.
// Pour chaque carte, TU choisis : corbeille de Léo (annulable), corbeille Windows (récupérable),
// ou suppression définitive (deux clics, jamais par défaut).
import { readdir, stat, unlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { deplacer, noter, nomLibre } from '../annuler.mjs';
import { existsSync } from 'node:fs';
import { join, relative, basename, resolve } from 'node:path';
import { dossierInterdit, phraseInterdit, estDans, doublonsSurs, raisonSimple, contientProtege, empreinte } from '../garde-fous.mjs';
import { config } from '../store.mjs';
import { CORBEILLE, CORBEILLES } from '../corbeille.mjs';

export const besoinReseau = false;
const exec = promisify(execFile);
export const OPTIONS = [
  { id: 'corbeille-leo', label: 'Mettre de côté', aide: 'Annulable : dis « annule »' },
  { id: 'corbeille-windows', label: 'Corbeille', aide: 'Récupérable dans la corbeille Windows' },
  { id: 'definitif', label: 'Supprimer', aide: 'Définitif : deux clics', attention: true },
];
const IGNORER = new Set(['node_modules', '.git', ...CORBEILLES, 'AppData', '$RECYCLE.BIN', 'System Volume Information']);
const MIN_DOUBLON = 1024 * 1024; // on ignore les petits fichiers : peu de gain, beaucoup de bruit

async function* parcourir(dir) {
  let entrees;
  try { entrees = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entrees) {
    if (IGNORER.has(e.name) || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!dossierInterdit(p)) yield* parcourir(p); }
    else if (e.isFile()) {
      try { const s = await stat(p); yield { chemin: p, taille: s.size, modifie: s.mtimeMs, ouvert: s.atimeMs }; } catch {}
    }
  }
}

export const taille = o => o >= 1024 ** 3 ? (o / 1024 ** 3).toFixed(1).replace('.', ',') + ' Go'
  : Math.max(1, Math.round(o / 1024 ** 2)) + ' Mo';

export async function preparer({ dossier, lire } = {}) {
  if (!dossier) throw new Error('Indique le dossier à analyser.');
  const racine = resolve(dossier);
  const interdit = dossierInterdit(racine);
  if (interdit) throw new Error(phraseInterdit(interdit));
  const { pc } = config();
  const fichiers = [];
  for await (const f of parcourir(racine)) fichiers.push(f);

  const cartes = [];
  // 1. Doublons : même taille, puis même contenu (OneDrive « en ligne seulement » : jamais lu).
  const groupes = await doublonsSurs(fichiers.filter(f => f.taille >= MIN_DOUBLON), { tailleMax: Infinity, ...(lire ? { lire } : {}) });
  const oneDrive = groupes.nonAnalyses.filter(n => n.onedrive).length;
  const dejaDoublon = new Set();
  for (const copies of groupes) {
    copies.sort((a, b) => b.modifie - a.modifie); // on garde la plus récente
    const [garder, ...autres] = copies;
    autres.forEach(f => dejaDoublon.add(f.chemin));
    cartes.push({
      cle: 'doublon:' + copies.empreinte,
      titre: `${copies.length} copies de « ${basename(garder.chemin)} »`,
      gain: garder.taille * autres.length,
      resume: `Contenu identique, vérifié. Garder la plus récente, mettre ${autres.length} copie(s) de côté. Libère ${taille(garder.taille * autres.length)}. (Je ne compare pas les fichiers de moins de 1 Mo : peu de place à gagner.)`,
      details: copies.map(f => relative(racine, f.chemin)),
      // garder + empreinte : au moment d'agir, on revérifie que rien n'a changé depuis la carte.
      options: OPTIONS, donnees: { racine, deplacer: autres.map(f => f.chemin), garder: garder.chemin, empreinte: copies.empreinte },
    });
  }
  // 2. Gros fichiers pas modifiés depuis longtemps.
  const limite = Date.now() - pc.ageMinJours * 864e5;
  for (const f of fichiers) {
    if (dejaDoublon.has(f.chemin) || f.taille < pc.tailleMinGrosFichierMo * 1024 ** 2 || f.modifie > limite) continue;
    const jours = Math.round((Date.now() - f.modifie) / 864e5);
    cartes.push({
      cle: 'gros:' + f.chemin,
      titre: `« ${basename(f.chemin)} » : ${taille(f.taille)}`,
      gain: f.taille,
      resume: `Pas modifié depuis ${jours} jours. Le mettre de côté ?`,
      details: [relative(racine, f.chemin)],
      options: OPTIONS, donnees: { racine, deplacer: [f.chemin] },
    });
  }
  cartes.sort((a, b) => b.gain - a.gain);
  if (oneDrive && cartes.length) {
    const note = ` (${oneDrive} fichier(s) OneDrive non analysés : je ne les lis pas pour ne pas les télécharger.)`;
    const cibles = cartes.filter(c => c.cle.startsWith('doublon:'));
    for (const c of cibles.length ? cibles : [cartes[0]]) { c.resume += note; c.oneDriveNonAnalyses = oneDrive; }
  }
  return cartes;
}

// Corbeille Windows : les chemins passent par une variable d'environnement, jamais dans le script.
async function versCorbeilleWindows(liste) {
  if (process.platform !== 'win32') throw new Error('La corbeille Windows n’existe que sous Windows.');
  await exec('powershell.exe', ['-NoProfile', '-Command',
    "Add-Type -AssemblyName Microsoft.VisualBasic; foreach($f in (ConvertFrom-Json $env:LEO_FICHIERS)){ [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($f,'OnlyErrorDialogs','SendToRecycleBin') }"],
    { windowsHide: true, timeout: 120000, env: { ...process.env, LEO_FICHIERS: JSON.stringify(liste) } });
}

export const encoreValable = c => (c.donnees?.deplacer || []).some(f => existsSync(f));

// Carte « doublons » : l'empreinte attendue (notée sur la carte, ou dans sa clé pour les anciennes cartes).
function empreinteAttendue(carte) {
  if (carte.donnees?.empreinte) return carte.donnees.empreinte;
  if (String(carte.cle || '').startsWith('doublon:')) return carte.cle.slice('doublon:'.length);
  return null;
}
const estCarteDoublon = c => !!c.donnees?.empreinte || /^doublons?(-choisis)?:/.test(String(c.cle || ''));

// Juste avant d'agir : l'original gardé existe toujours avec le même contenu, et chaque copie est encore identique.
// Une copie modifiée après la carte n'est jamais touchée.
async function reverifierCopies(carte, liste, lire, nonDeplaces) {
  const attendue = empreinteAttendue(carte), garder = carte.donnees?.garder;
  if (!attendue) return { refus: 'Cette carte est trop ancienne pour que je revérifie les copies. Relance « fais de la place » : je ne touche à rien.' };
  // Sans original noté (anciennes cartes), on ne peut pas vérifier qu'une copie reste : on ne touche à rien.
  if (!garder) return { refus: 'Cette carte est trop ancienne pour que je vérifie le fichier gardé. Relance « fais de la place » : je ne touche à rien.' };
  {
    let ok = false;
    try { ok = !liste.includes(garder) && existsSync(garder) && await lire(garder) === attendue; } catch {}
    if (!ok) return { refus: 'Le fichier que je devais garder a changé ou a disparu depuis la carte : je ne touche à aucune copie. Relance l’analyse si tu veux.' };
  }
  const sures = [];
  for (const src of liste) {
    try {
      if (await lire(src) === attendue) sures.push(src);
      else nonDeplaces.push({ chemin: src, raison: 'modifié depuis la carte, plus une copie : je n’y touche pas' });
    } catch (e) { nonDeplaces.push({ chemin: src, raison: raisonSimple(e) }); }
  }
  return { sures };
}

// options : { deplacer, lire } pour les tests (simuler un fichier ouvert, un chemin trop long, un contenu changé…).
export async function agir(carte, { deplacer: bouger = deplacer, lire = empreinte } = {}) {
  const { racine } = carte.donnees;
  const interdit = dossierInterdit(racine);
  if (interdit) throw new Error(phraseInterdit(interdit));
  const liste = carte.donnees.deplacer.filter(f => existsSync(f));
  if (!liste.length) return { message: 'Ces fichiers ne sont plus là (déjà rangés ou supprimés entre-temps) : rien à faire.' };
  const choix = carte.choix || 'corbeille-leo';
  for (const src of liste) if (!estDans(racine, src) || estDans(src, racine)) throw new Error('Chemin hors du dossier analysé : refusé.');
  const nonDeplaces = [];
  let permis = liste.filter(src => {
    if (dossierInterdit(src) || contientProtege(src)) { nonDeplaces.push({ chemin: src, raison: 'dossier protégé' }); return false; }
    return true;
  });
  if (estCarteDoublon(carte)) { // corbeille de Léo, corbeille Windows ou suppression définitive : toujours revérifié
    const v = await reverifierCopies(carte, permis, lire, nonDeplaces);
    if (v.refus) return { message: v.refus, aVerifier: true };
    permis = v.sures;
  }
  if (choix === 'corbeille-windows') {
    if (permis.length) await versCorbeilleWindows(permis);
    return bilan(`${permis.length} fichier(s) envoyé(s) dans la corbeille Windows. Tu peux les y récupérer.`, nonDeplaces, racine);
  }
  if (choix === 'definitif') {
    if (!carte.confirme) throw new Error('Suppression définitive non confirmée.');
    let n = 0;
    for (const src of permis) { try { await unlink(src); n++; } catch (e) { nonDeplaces.push({ chemin: src, raison: raisonSimple(e) }); } }
    return bilan(`${n} fichier(s) supprimé(s) définitivement.`, nonDeplaces, racine);
  }
  const jour = new Date().toISOString().slice(0, 10);
  const mouvements = [];
  try {
    for (const src of permis) {
      try {
        // nomLibre : un 2e passage le même jour n'écrase jamais ce qui est déjà dans la corbeille.
        const dest = nomLibre(join(racine, CORBEILLE, jour, relative(racine, src)));
        await bouger(src, dest);
        mouvements.push({ de: src, vers: dest });
      } catch (e) { nonDeplaces.push({ chemin: src, raison: raisonSimple(e) }); }
    }
  } finally { noter(carte.titre, mouvements); } // toujours noté : ce qui a bougé peut être annulé
  const r = bilan(`${mouvements.length} fichier(s) mis de côté dans ${CORBEILLE}.${mouvements.length ? ' Dis « annule » pour les remettre.' : ''}`, nonDeplaces, racine);
  return { ...r, faits: mouvements.map(m => relative(racine, m.vers)) };
}

function bilan(message, nonDeplaces, racine) {
  if (!nonDeplaces.length) return { message };
  const liste = nonDeplaces.slice(0, 3).map(n => `« ${relative(racine, n.chemin) || basename(n.chemin)} » (${n.raison})`).join(', ');
  return { message: `${message} ${nonDeplaces.length} non déplacé(s) : ${liste}${nonDeplaces.length > 3 ? '…' : ''}.`, nonDeplaces, aVerifier: true };
}
