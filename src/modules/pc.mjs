// Module PC : trouve les doublons et les gros fichiers oubliés. 100 % hors ligne, 0 jeton.
// Pour chaque carte, TU choisis : corbeille de Léo (annulable), corbeille Windows (récupérable),
// ou suppression définitive (deux clics, jamais par défaut).
import { readdir, stat, unlink } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { deplacer, noter } from '../annuler.mjs';
import { createReadStream, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, basename, resolve } from 'node:path';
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
    if (e.isDirectory()) yield* parcourir(p);
    else if (e.isFile()) {
      try { const s = await stat(p); yield { chemin: p, taille: s.size, modifie: s.mtimeMs, ouvert: s.atimeMs }; } catch {}
    }
  }
}

function empreinte(chemin) {
  return new Promise((ok, ko) => {
    const h = createHash('sha256');
    createReadStream(chemin).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', ko);
  });
}

export const taille = o => o >= 1024 ** 3 ? (o / 1024 ** 3).toFixed(1).replace('.', ',') + ' Go'
  : Math.max(1, Math.round(o / 1024 ** 2)) + ' Mo';

export async function preparer({ dossier }) {
  if (!dossier) throw new Error('Indique le dossier à analyser.');
  const racine = resolve(dossier);
  const { pc } = config();
  const fichiers = [];
  for await (const f of parcourir(racine)) fichiers.push(f);

  const cartes = [];
  // 1. Doublons : même taille, puis même contenu.
  const parTaille = new Map();
  for (const f of fichiers) if (f.taille >= MIN_DOUBLON) {
    if (!parTaille.has(f.taille)) parTaille.set(f.taille, []);
    parTaille.get(f.taille).push(f);
  }
  const dejaDoublon = new Set();
  for (const groupe of parTaille.values()) {
    if (groupe.length < 2) continue;
    const parHash = new Map();
    for (const f of groupe) {
      try { const h = await empreinte(f.chemin); (parHash.get(h) || parHash.set(h, []).get(h)).push(f); } catch {}
    }
    for (const [h, copies] of parHash) {
      if (copies.length < 2) continue;
      copies.sort((a, b) => b.modifie - a.modifie); // on garde la plus récente
      const [garder, ...autres] = copies;
      autres.forEach(f => dejaDoublon.add(f.chemin));
      cartes.push({
        cle: 'doublon:' + h,
        titre: `${copies.length} copies de « ${basename(garder.chemin)} »`,
        gain: garder.taille * autres.length,
        resume: `Garder la plus récente, mettre ${autres.length} copie(s) de côté. Libère ${taille(garder.taille * autres.length)}.`,
        details: copies.map(f => relative(racine, f.chemin)),
        options: OPTIONS, donnees: { racine, deplacer: autres.map(f => f.chemin) },
      });
    }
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
  return cartes.sort((a, b) => b.gain - a.gain);
}

// Corbeille Windows : les chemins passent par une variable d'environnement, jamais dans le script.
async function versCorbeilleWindows(liste) {
  if (process.platform !== 'win32') throw new Error('La corbeille Windows n’existe que sous Windows.');
  await exec('powershell.exe', ['-NoProfile', '-Command',
    "Add-Type -AssemblyName Microsoft.VisualBasic; foreach($f in (ConvertFrom-Json $env:LEO_FICHIERS)){ [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($f,'OnlyErrorDialogs','SendToRecycleBin') }"],
    { windowsHide: true, timeout: 120000, env: { ...process.env, LEO_FICHIERS: JSON.stringify(liste) } });
}

export const encoreValable = c => (c.donnees?.deplacer || []).some(f => existsSync(f));

export async function agir(carte) {
  const { racine } = carte.donnees;
  const liste = carte.donnees.deplacer.filter(f => existsSync(f));
  if (!liste.length) return { message: 'Ces fichiers ne sont plus là (déjà rangés ou supprimés entre-temps) : rien à faire.' };
  const choix = carte.choix || 'corbeille-leo';
  for (const src of liste) if (relative(racine, src).startsWith('..')) throw new Error('Chemin hors du dossier analysé : refusé.');
  if (choix === 'corbeille-windows') {
    await versCorbeilleWindows(liste);
    return { message: `${liste.length} fichier(s) envoyé(s) dans la corbeille Windows. Tu peux les y récupérer.` };
  }
  if (choix === 'definitif') {
    if (!carte.confirme) throw new Error('Suppression définitive non confirmée.');
    for (const src of liste) await unlink(src);
    return { message: `${liste.length} fichier(s) supprimé(s) définitivement.` };
  }
  const jour = new Date().toISOString().slice(0, 10);
  const mouvements = [];
  for (const src of liste) {
    const dest = join(racine, CORBEILLE, jour, relative(racine, src));
    await deplacer(src, dest);
    mouvements.push({ de: src, vers: dest });
  }
  noter(carte.titre, mouvements);
  return { message: `${mouvements.length} fichier(s) mis de côté dans ${CORBEILLE}. Dis « annule » pour les remettre.`, faits: mouvements.map(m => relative(racine, m.vers)) };
}
