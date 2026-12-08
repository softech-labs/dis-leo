// Rangement : Léo propose de classer un dossier en vrac (Téléchargements, Bureau…).
// Il ne touche qu'au premier niveau du dossier, montre l'avant/après, et tout s'annule en un mot.
import { readdirSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { deplacer, noter, nomLibre } from '../annuler.mjs';

export const besoinReseau = false;

export const CATEGORIES = [
  { nom: 'Documents', ext: ['pdf', 'doc', 'docx', 'odt', 'txt', 'rtf', 'md', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx', 'odp', 'epub'] },
  { nom: 'Images', ext: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'heic', 'tif', 'tiff', 'psd', 'ai', 'xcf', 'kra', 'fig'] },
  { nom: 'Vidéos', ext: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', 'wmv'] },
  { nom: 'Musique', ext: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a'] },
  { nom: 'Archives', ext: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'] },
  { nom: 'Installateurs', ext: ['exe', 'msi', 'msix', 'appx', 'dmg', 'pkg', 'deb', 'apk', 'iso'] },
  { nom: 'Code', ext: ['js', 'mjs', 'ts', 'tsx', 'jsx', 'py', 'java', 'kt', 'php', 'html', 'css', 'json', 'sql', 'sh', 'ps1', 'yml', 'yaml', 'xml', 'ipynb'] },
  { nom: '3D', ext: ['blend', 'obj', 'fbx', 'stl', 'glb', 'gltf'] },
];
const MARQUEURS_PROJET = ['package.json', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'requirements.txt', 'pyproject.toml', 'composer.json', 'app.json', 'angular.json', 'manage.py', 'Cargo.toml', 'go.mod', '.git'];
const RESERVES = new Set([...CATEGORIES.map(c => c.nom), 'Projets', '_corbeille_mandat', 'desktop.ini']);

export function dossierParDefaut() { return join(homedir(), 'Downloads'); }

export function classer(nom, estDossier, contenu = []) {
  if (estDossier) return contenu.some(f => MARQUEURS_PROJET.includes(f)) ? 'Projets' : null;
  const e = extname(nom).slice(1).toLowerCase();
  return CATEGORIES.find(c => c.ext.includes(e))?.nom || null;
}

export async function preparer({ dossier } = {}) {
  const racine = resolve(dossier || dossierParDefaut());
  if (!existsSync(racine)) throw new Error(`Je ne trouve pas le dossier ${racine}.`);
  const groupes = new Map();
  for (const e of readdirSync(racine, { withFileTypes: true })) {
    if (RESERVES.has(e.name) || e.name.startsWith('.') || e.name.startsWith('~$')) continue;
    let contenu = [];
    if (e.isDirectory()) { try { contenu = readdirSync(join(racine, e.name)); } catch { continue; } }
    else if (!e.isFile()) continue;
    const cat = classer(e.name, e.isDirectory(), contenu);
    if (!cat) continue;
    if (!groupes.has(cat)) groupes.set(cat, []);
    groupes.get(cat).push(e.name);
  }
  return [...groupes].filter(([, l]) => l.length).map(([cat, noms]) => ({
    cle: `rangement:${racine}:${cat}:${noms.length}`,
    titre: `Ranger ${noms.length} élément(s) dans « ${cat} »`,
    resume: `Dans ${racine}. Rien n’est supprimé, juste rangé. Dis « annule » et tout revient comme avant.`,
    details: noms.slice(0, 40).map(n => `${n}  →  ${cat}\\${n}`).concat(noms.length > 40 ? [`… et ${noms.length - 40} autre(s)`] : []),
    donnees: { racine, categorie: cat, noms },
  }));
}

export const encoreValable = c => (c.donnees?.noms || []).some(n => existsSync(join(c.donnees.racine, n)));

export async function agir(carte) {
  const { racine, categorie, noms } = carte.donnees;
  if (!RESERVES.has(categorie)) throw new Error('Catégorie inconnue.');
  const mouvements = [];
  for (const n of noms) {
    if (/[\\/]|^\.\.?$/.test(n)) continue; // un nom, jamais un chemin
    const de = join(racine, n);
    if (!existsSync(de)) continue;
    const vers = nomLibre(join(racine, categorie, n));
    await deplacer(de, vers);
    mouvements.push({ de, vers });
  }
  noter(carte.titre, mouvements);
  return { message: `${mouvements.length} élément(s) rangé(s) dans « ${categorie} ». Dis « annule » pour tout remettre.` };
}
