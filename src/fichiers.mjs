// Les fichiers de l'utilisateur : chercher, montrer (aperçu dans Léo), ouvrir l'emplacement, renommer, mettre à la corbeille.
// Léo ne cherche que dans tes dossiers personnels (Téléchargements, Documents, Bureau, Images, Vidéos, Musique) et tes espaces.
// Rien n'est jamais supprimé pour de bon : la « corbeille » de Léo est un dossier _corbeille_leo (l'ancien _corbeille_mandat reste reconnu), et tout s'annule.
import { readdir, stat } from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, dirname, basename, extname } from 'node:path';
import { homedir } from 'node:os';
import { execFile } from 'node:child_process';
import { espaces } from './espaces.mjs';
import { normaliser } from './comprendre.mjs';
import { deplacer, noter, nomLibre } from './annuler.mjs';
import { CORBEILLE, CORBEILLES } from './corbeille.mjs';
import { dossier as dossierLeo } from './store.mjs';
import { dossierInterdit, contientProtege, phraseInterdit } from './garde-fous.mjs';
// Garde-fous communs (dossiers du système interdits, OneDrive, vraies copies) : voir garde-fous.mjs
export { dossierInterdit, phraseInterdit, estDans, estOneDrive, doublonsSurs } from './garde-fous.mjs';

const PERSO = [['Téléchargements', 'Downloads'], ['Documents', 'Documents'], ['Bureau', 'Desktop'], ['Images', 'Pictures'], ['Vidéos', 'Videos'], ['Musique', 'Music']];
const IGNORER = new Set(['node_modules', '.git', 'AppData', '$RECYCLE.BIN', ...CORBEILLES, '__pycache__', '.venv', 'venv', 'dist', 'build', 'target']);
const TYPES = { image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'], video: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'avi'], audio: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'], pdf: ['pdf'],
  texte: ['txt', 'md', 'csv', 'json', 'js', 'mjs', 'ts', 'py', 'java', 'html', 'css', 'xml', 'yml', 'yaml', 'sql', 'log', 'ini'] };
export const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', mkv: 'video/x-matroska',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', aac: 'audio/aac', pdf: 'application/pdf' };
export const typeDe = f => { const e = extname(f).slice(1).toLowerCase(); return Object.keys(TYPES).find(t => TYPES[t].includes(e)) || 'autre'; };

// Où Léo a le droit de chercher
export function racines() {
  const l = PERSO.map(([nom, d]) => ({ nom, chemin: join(homedir(), d) })).filter(x => existsSync(x.chemin));
  for (const e of espaces()) if (!l.some(x => x.chemin.toLowerCase() === e.toLowerCase())) l.push({ nom: basename(e), chemin: e });
  return l;
}
export function autorise(chemin) {
  let p; try { p = realpathSync(resolve(chemin)); } catch { throw new Error('Fichier introuvable.'); }
  const ok = [...racines(), { chemin: join(dossierLeo(), 'pieces') }].some(r => { let b; try { b = realpathSync(r.chemin); } catch { return false; } const x = relative(b, p); return x === '' || (!x.startsWith('..') && !isAbsolute(x)); });
  if (!ok) throw new Error('Ce fichier est hors de tes dossiers personnels : je n’y touche pas.');
  return p;
}
// « dans mes téléchargements », « sur le bureau », un chemin collé…
export function lieuDans(texte) {
  const t = String(texte || '');
  const chemin = /([a-z]:\\[^\n"«»]+|\/[\w./ -]{3,})/i.exec(t)?.[1]?.trim();
  if (chemin && existsSync(chemin)) return [{ nom: basename(chemin), chemin }];
  const n = normaliser(t).join(' ');
  if (/partout|tous mes|tout mon (pc|ordi)/.test(n)) return racines();
  const r = racines().filter(x => n.includes(normaliser(x.nom).join(' ')) || (x.nom === 'Téléchargements' && /telecharg|download/.test(n)));
  return r.length ? r : null;
}

const VIDES = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'fichier', 'fichiers', 'document', 'documents', 'dossier', 'cherche', 'recherche', 'trouve', 'retrouve', 'je', 'moi', 'stp', 'svp', 'ou', 'est', 'dans', 'sur', 'partout', 'pc', 'ordi', 'telechargements', 'bureau', 'images', 'videos', 'musique', 'qui', 'que', 'appelle', 'nomme', 'parle', 'concerne']);
export const motsRecherche = q => [...new Set(normaliser(String(q).replace(/«|»|"/g, ' ')).filter(m => m.length > 1 && !VIDES.has(m)))];

// Recherche rapide par le nom (budget de temps : jamais plus de quelques secondes)
export async function chercher(question, lieux = racines(), { max = 8, budgetMs = 4000 } = {}) {
  const mots = motsRecherche(question);
  if (!mots.length) return { mots, resultats: [], vus: 0 };
  const fin = Date.now() + budgetMs, trouves = []; let vus = 0;
  const file = lieux.map(l => [l.chemin, 0]);
  while (file.length && Date.now() < fin) {
    const [d, prof] = file.shift();
    let e; try { e = await readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const x of e) {
      if (IGNORER.has(x.name) || x.name.startsWith('.')) continue;
      const p = join(d, x.name);
      if (x.isDirectory()) { if (prof < 7) file.push([p, prof + 1]); continue; }
      if (!x.isFile()) continue;
      vus++;
      const nom = normaliser(basename(x.name, extname(x.name))).join(' ');
      const score = mots.reduce((s, m) => s + (nom.includes(m) ? 2 : normaliser(dirname(p)).join(' ').includes(m) ? .5 : 0), 0);
      if (score >= Math.max(2, mots.length * 1.2)) trouves.push({ p, score });
    }
  }
  const resultats = [];
  for (const t of trouves.sort((a, b) => b.score - a.score).slice(0, 40)) { try { resultats.push(await infos(t.p, t.score)); } catch {} }
  resultats.sort((a, b) => b.score - a.score || b.modifie - a.modifie);
  return { mots, resultats: resultats.slice(0, max), total: resultats.length, vus, complet: Date.now() < fin };
}

export async function infos(p, score = 0) {
  const s = await stat(p);
  return { chemin: p, nom: basename(p), dossier: dirname(p), taille: s.size, modifie: s.mtimeMs, type: typeDe(p), score };
}

// Doublons « probables » parmi des résultats : même taille et même nom sans « (2) » / « - Copie ».
// Pour dire « copies identiques », confirmer avec doublonsSurs() (compare le contenu).
export function doublons(liste) {
  const g = new Map();
  for (const f of liste) { const k = f.taille + ':' + basename(f.nom, extname(f.nom)).toLowerCase().replace(/\s*(\(\d+\)|- copie|copie|copy)\s*$/i, '') + extname(f.nom).toLowerCase(); g.set(k, [...(g.get(k) || []), f]); }
  return [...g.values()].filter(x => x.length > 1);
}

// ---------- Actions (déclenchées par un clic de l'utilisateur) ----------
const ouvrirAvec = (exe, args) => new Promise(ok => execFile(exe, args, { windowsHide: false }, () => ok()));
export async function montrerEmplacement(chemin) {
  const p = autorise(chemin);
  if (process.platform === 'win32') await ouvrirAvec('explorer.exe', [`/select,${p}`]);
  else await ouvrirAvec(process.platform === 'darwin' ? 'open' : 'xdg-open', [process.platform === 'darwin' ? '-R' : dirname(p), ...(process.platform === 'darwin' ? [p] : [])]);
  return { message: `J’ai ouvert le dossier, le fichier est sélectionné.` };
}
export async function ouvrir(chemin) {
  const p = autorise(chemin);
  if (process.platform === 'win32') await ouvrirAvec('explorer.exe', [p]); else await ouvrirAvec(process.platform === 'darwin' ? 'open' : 'xdg-open', [p]);
  return { message: `J’ai ouvert « ${basename(p)} ».` };
}
// Un seul fichier, choisi par l'utilisateur : deux clics (« Mettre à la corbeille » puis « Confirmer ? »).
// Sans confirmation, rien ne bouge. Annulable avec « remets comme avant ».
export async function corbeille(chemin, { confirme = false } = {}) {
  if (confirme !== true) throw new Error('Pour mettre ce fichier à la corbeille, clique sur « Mettre à la corbeille » puis sur « Confirmer ? ». Rien n’a bougé.');
  const p = autorise(chemin);
  const interdit = dossierInterdit(p) || (contientProtege(p) ? 'un dossier protégé' : null);
  if (interdit) throw new Error(phraseInterdit(interdit));
  const vers = nomLibre(join(dirname(p), CORBEILLE, basename(p)));
  await deplacer(p, vers);
  noter(`Mettre « ${basename(p)} » à la corbeille`, [{ de: p, vers }], dirname(p));
  return { message: `« ${basename(p)} » est dans ma corbeille. Dis « remets comme avant » pour le récupérer.` };
}
export async function renommer(chemin, nouveau) {
  const p = autorise(chemin);
  const nom = String(nouveau || '').trim();
  if (!nom || /[<>:"/\\|?*]/.test(nom) || nom.length > 180) throw new Error('Ce nom n’est pas valable (évite < > : " / \\ | ? *).');
  const final = extname(nom) ? nom : nom + extname(p);
  const vers = join(dirname(p), final);
  if (existsSync(vers)) throw new Error('Un fichier porte déjà ce nom ici.');
  await deplacer(p, vers);
  noter(`Renommer « ${basename(p)} » en « ${final} »`, [{ de: p, vers }]);
  return { message: `Renommé en « ${final} ». Dis « remets comme avant » pour annuler.`, chemin: vers };
}
