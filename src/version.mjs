// La version de Dis Léo : une seule source, package.json.
import { readFileSync, statSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, relative, sep, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { trouver } from './lancer.mjs';

export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

// De quand date le code qui tourne, et d'où il vient : { date (ms), numero, branche }. On sait ainsi, d'un coup d'œil,
// si la dernière correction est arrivée. Trois sources, de la plus sûre à la moins sûre :
//   1. src/date-code.txt : l'archive de GitHub (celle qu'on installe) y écrit la date exacte (.gitattributes, export-subst) ;
//   2. git, si ce dossier est un dépôt : la date du dernier changement de la branche ouverte ;
//   3. le fichier modifié en dernier dans bin, src et public.
const RACINE = fileURLToPath(new URL('..', import.meta.url));
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOSSIERS = ['bin', 'src', 'public'];

function fichiersDuCode(racine) {
  const liste = [join(racine, 'package.json'), join(racine, 'vitrine', 'schema.mjs')];
  for (const d of DOSSIERS) {
    let noms = []; try { noms = readdirSync(join(racine, d), { recursive: true, withFileTypes: true }); } catch { continue; }
    for (const f of noms) if (f.isFile()) liste.push(join(f.parentPath ?? f.path, f.name));
  }
  return liste;
}

function parGit(racine) {
  if (!existsSync(join(racine, '.git'))) return null; // jamais le dépôt d'un dossier parent
  const git = trouver('git'); // sous Windows : le git du PATH, jamais un « git.exe » du dossier courant
  if (process.platform === 'win32' && !isAbsolute(git)) return null;
  try {
    const s = execFileSync(git, ['-C', racine, 'log', '-1', '--format=%ct%x09%h%x09%D'], { encoding: 'utf8', timeout: 4000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const [t, numero, refs = ''] = s.split('\t');
    if (!/^\d{9,11}$/.test(t)) return null;
    return { date: Number(t) * 1000, numero, branche: /HEAD -> ([^,]+)/.exec(refs)?.[1]?.trim() || null };
  } catch { return null; }
}

export function infosCode(racine = RACINE) {
  try {
    const m = /^(\d{9,11}) ([0-9a-f]{4,40})\s*$/.exec(readFileSync(join(racine, 'src', 'date-code.txt'), 'utf8'));
    if (m) return { date: Number(m[1]) * 1000, numero: m[2], branche: null };
  } catch { /* pas de fichier : on continue */ }
  const g = parGit(racine);
  if (g) return g;
  let date = 0;
  for (const f of fichiersDuCode(racine)) { try { date = Math.max(date, statSync(f).mtimeMs); } catch { /* fichier parti */ } }
  return { date: Math.floor(date) || null, numero: null, branche: null };
}

// L'empreinte du code : deux copies de Léo au contenu identique ont la même, où qu'elles soient rangées.
// Les fins de ligne ne comptent pas (git peut les changer sous Windows), ni les images et les polices.
export function empreinteCode(racine = RACINE) {
  const h = createHash('sha256');
  for (const f of fichiersDuCode(racine).filter(x => /\.(mjs|js|json|html|jsx|css)$/.test(x)).sort()) {
    try { h.update(relative(racine, f).split(sep).join('/') + '\0' + readFileSync(f, 'utf8').replace(/\r\n/g, '\n') + '\0'); } catch { /* fichier parti */ }
  }
  return h.digest('hex');
}

export function dateLisible(ms) {
  const d = new Date(ms);
  if (!ms || isNaN(d)) return null;
  return `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()} à ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
}
export const dateDuCode = () => dateLisible(infosCode().date);
// La 1re ligne (« Dis Léo x.y.z ») reste seule sur la sortie normale : les scripts et la CI la comparent telle quelle.
// La date part sur la sortie d'erreur : elle s'affiche dans la fenêtre, mais ne change pas ce que les scripts lisent.
export const texteDateDuCode = () => { const d = dateDuCode(); return d ? `Code du ${d}` : ''; };
