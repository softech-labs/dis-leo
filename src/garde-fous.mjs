// Garde-fous communs avant de toucher aux fichiers :
//  - dossierInterdit : Léo refuse les dossiers du système (Windows, Program Files, AppData…) et le sien.
//  - estDans : « ce chemin est-il bien à l'intérieur de ce dossier ? » (séparateurs et casse Windows compris).
//  - estOneDrive : un fichier OneDrive peut être « en ligne seulement » : on ne le lit pas (sinon il se télécharge).
//  - doublonsSurs : de vraies copies identiques, confirmées par le contenu (empreinte), pas seulement le nom.
//  - raisonSimple : une erreur du disque dite en français simple.
import { realpathSync, createReadStream } from 'node:fs';
import path from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dossier as dossierLeo } from './store.mjs';

const APPLI = path.resolve(fileURLToPath(new URL('..', import.meta.url))); // le dossier où Léo est installé
const outils = plateforme => plateforme === 'win32' ? path.win32 : path.posix;
const insensible = plateforme => plateforme === 'win32' || plateforme === 'darwin';

// Windows : chemins réseau (\\serveur\partage, \\?\UNC\…), chemins d'appareil (\\.\…, \\?\GLOBALROOT\…)
// et flux cachés NTFS (« fichier.txt:secret », « ::$DATA ») : jamais. Seul « \\?\C:\… » (chemin long) est permis.
export function cheminSpecial(chemin, plateforme = process.platform) {
  if (plateforme !== 'win32') return null;
  const c = String(chemin ?? '').trim();
  const long = /^[\\/]{2}\?[\\/][a-z]:([\\/]|$)/i.test(c);
  if (!long && /^[\\/]{2}[?.][\\/]/.test(c)) return /^[\\/]{2}\?[\\/]unc([\\/]|$)/i.test(c) ? 'un chemin réseau' : 'un chemin d’appareil';
  if (!long && /^[\\/]{2}/.test(c)) return 'un chemin réseau';
  const reste = c.replace(/^[\\/]{2}\?[\\/]/, '').replace(/^[a-z]:/i, '');
  if (reste.includes(':')) return 'un flux caché du disque';
  return null;
}

function normaliser(chemin, plateforme) {
  const P = outils(plateforme);
  let c = String(chemin);
  if (plateforme === 'win32') c = c.replace(/^[\\/]{2}\?[\\/](?=[a-z]:([\\/]|$))/i, ''); // « \\?\C:\… » (chemins longs) seulement
  let r = P.resolve(c);
  if (r.length > P.parse(r).root.length) r = r.replace(/[\\/]+$/, '');
  return insensible(plateforme) ? r.toLowerCase() : r;
}

export function estDans(base, chemin, plateforme = process.platform) {
  if (cheminSpecial(base, plateforme) || cheminSpecial(chemin, plateforme)) return false;
  const P = outils(plateforme);
  const rel = P.relative(normaliser(base, plateforme), normaliser(chemin, plateforme));
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + P.sep) && !P.isAbsolute(rel));
}

const SYSTEME_POSIX = ['/usr', '/etc', '/bin', '/sbin', '/lib', '/lib32', '/lib64', '/boot', '/proc', '/sys', '/dev', '/System', '/Library', '/Applications', '/private/etc'];
const SYSTEME_WIN = /^[a-z]:\\(windows|program files|program files \(x86\)|programdata)(\\|$)/i;

// Les dossiers protégés (système + Léo) pour une plateforme donnée.
export function zonesProtegees({ plateforme = process.platform, env = process.env, maison = homedir(), leo } = {}) {
  const P = outils(plateforme);
  const systeme = plateforme === 'win32'
    ? [env.SystemRoot, env.windir, env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432, env.ProgramData, env.ALLUSERSPROFILE,
      env.APPDATA, env.LOCALAPPDATA, P.join(maison, 'AppData')]
    : [...SYSTEME_POSIX, ...(plateforme === 'darwin' ? [P.join(maison, 'Library')] : [])];
  const local = plateforme === process.platform;
  const aLeo = leo ?? (local ? [(() => { try { return dossierLeo(); } catch { return null; } })(), P.join(maison, '.disleo'), P.join(maison, '.mandat'), APPLI] : [P.join(maison, '.disleo'), P.join(maison, '.mandat')]);
  return { systeme: systeme.filter(Boolean), leo: aLeo.filter(Boolean) };
}

// Renvoie une raison (« la racine d’un disque », « un dossier du système », « le dossier de Léo ») ou null si c'est permis.
export function dossierInterdit(chemin, o = {}) {
  const { plateforme = process.platform, temp = tmpdir() } = o;
  if (!chemin || typeof chemin !== 'string') return 'un chemin vide';
  const special = cheminSpecial(chemin, plateforme);
  if (special) return special;
  if (plateforme === 'win32' && /^[a-z]:[\\/.]*$/i.test(chemin.trim().replace(/^[\\/]{2}\?[\\/]/, ''))) return 'la racine d’un disque'; // « C: » ou « \\?\C: » seul
  const P = outils(plateforme);
  const formes = [normaliser(chemin, plateforme)];
  if (plateforme === process.platform) { try { formes.push(normaliser(realpathSync.native(P.resolve(chemin)), plateforme)); } catch {} }
  const zones = zonesProtegees(o);
  const dedans = liste => liste.some(z => formes.some(f => estDans(z, f, plateforme)));
  if (formes.some(f => P.parse(f).root.toLowerCase() === f.toLowerCase() || /^[a-z]:$/i.test(f))) return 'la racine d’un disque';
  if (dedans(zones.leo)) return 'le dossier de Léo';
  // Le dossier temporaire du système (sous AppData sur Windows) reste permis : rien d'important n'y vit.
  if (plateforme === process.platform && temp) {
    const temps = [temp]; try { temps.push(realpathSync.native(temp)); } catch {}
    if (formes.every(f => temps.some(t => estDans(t, f, plateforme)))) return null;
  }
  if (dedans(zones.systeme)) return 'un dossier du système';
  if (plateforme === 'win32' && formes.some(f => SYSTEME_WIN.test(f) || /\\appdata(\\|$)/i.test(f))) return 'un dossier du système';
  return null;
}

// Le chemin contient-il un dossier protégé (ex. on déplacerait un dossier qui contient Léo) ?
export function contientProtege(chemin, o = {}) {
  const { plateforme = process.platform } = o;
  const z = zonesProtegees(o);
  return [...z.leo, ...z.systeme].some(p => estDans(chemin, p, plateforme));
}

export const phraseInterdit = raison => `Je ne touche pas à ce dossier : c’est ${raison}. Choisis un de tes dossiers, comme Téléchargements ou Bureau.`;

// OneDrive : dossier indiqué par Windows, ou chemin qui passe par « OneDrive » / « OneDrive - Entreprise ».
export function estOneDrive(chemin, { env = process.env, plateforme = process.platform } = {}) {
  const bases = [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial].filter(Boolean);
  if (bases.some(b => estDans(b, chemin, plateforme))) return true;
  return /[\\/]onedrive( - [^\\/]*)?([\\/]|$)/i.test(String(chemin));
}

export function empreinte(chemin) {
  return new Promise((ok, ko) => {
    const h = createHash('sha256');
    createReadStream(chemin).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', ko);
  });
}

const DEUX_GO = 2 * 1024 ** 3;
// Vraies copies : même taille, puis même contenu. On ne lit que les groupes de même taille.
// Renvoie une liste de groupes (comme doublons()) ; groupes.nonAnalyses dit ce qu'on n'a pas lu et pourquoi.
export async function doublonsSurs(liste, { lire = empreinte, tailleMax = DEUX_GO, env = process.env, plateforme = process.platform } = {}) {
  const parTaille = new Map(), vus = new Set();
  for (const f of liste || []) {
    if (!f?.chemin || !(f.taille > 0) || vus.has(f.chemin)) continue;
    vus.add(f.chemin);
    (parTaille.get(f.taille) || parTaille.set(f.taille, []).get(f.taille)).push(f);
  }
  const groupes = [], nonAnalyses = [];
  for (const groupe of parTaille.values()) {
    if (groupe.length < 2) continue;
    const parHash = new Map();
    for (const f of groupe) {
      if (estOneDrive(f.chemin, { env, plateforme })) { nonAnalyses.push({ chemin: f.chemin, onedrive: true, raison: 'fichier OneDrive (peut-être en ligne seulement) : pas lu' }); continue; }
      if (f.taille > tailleMax) { nonAnalyses.push({ chemin: f.chemin, raison: 'fichier de plus de 2 Go : pas lu' }); continue; }
      try { const h = await lire(f.chemin); (parHash.get(h) || parHash.set(h, []).get(h)).push(f); }
      catch (e) { nonAnalyses.push({ chemin: f.chemin, raison: raisonSimple(e) }); }
    }
    for (const [h, copies] of parHash) if (copies.length > 1) groupes.push(Object.assign(copies, { empreinte: h }));
  }
  return Object.assign(groupes, { nonAnalyses });
}

export function raisonSimple(e) {
  switch (e?.code) {
    case 'EBUSY': case 'EPERM': case 'EACCES': return 'fichier ouvert dans un autre programme (ou accès refusé)';
    case 'ENAMETOOLONG': return 'chemin trop long pour Windows';
    case 'ENOENT': return 'fichier disparu entre-temps';
    case 'ENOSPC': return 'disque plein';
    case 'EEXIST': return 'un fichier porte déjà ce nom à cet endroit';
    default: return 'erreur du disque' + (e?.code ? ` (${e.code})` : '');
  }
}
