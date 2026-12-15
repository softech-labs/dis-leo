// Rangement : Léo propose de classer un dossier en vrac (Téléchargements, Bureau…).
// Il ne touche qu'au premier niveau du dossier, montre l'avant/après, et tout s'annule en un mot.
import { readdirSync, existsSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { deplacer, noter, nomLibre } from '../annuler.mjs';
import { CORBEILLES } from '../corbeille.mjs';
import { dossierInterdit, phraseInterdit, estDans, contientProtege, raisonSimple } from '../garde-fous.mjs';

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
const RESERVES = new Set([...CATEGORIES.map(c => c.nom), 'Projets', ...CORBEILLES, 'desktop.ini']);

export function dossierParDefaut() { return join(homedir(), 'Downloads'); }

export function classer(nom, estDossier, contenu = []) {
  if (estDossier) return contenu.some(f => MARQUEURS_PROJET.includes(f)) ? 'Projets' : null;
  const e = extname(nom).slice(1).toLowerCase();
  return CATEGORIES.find(c => c.ext.includes(e))?.nom || null;
}

export async function preparer({ dossier } = {}) {
  const racine = resolve(dossier || dossierParDefaut());
  const interdit = dossierInterdit(racine);
  if (interdit) throw new Error(phraseInterdit(interdit));
  if (!existsSync(racine)) throw new Error(`Je ne trouve pas le dossier ${racine}.`);
  const { planifier } = await import('./rangement-intelligent.mjs');
  const plan = planifier(racine);
  // Les projets de code (dossiers avec package.json, .git…) vont dans « Projets », sans toucher à leur contenu.
  for (const e of readdirSync(racine, { withFileTypes: true })) {
    if (!e.isDirectory() || RESERVES.has(e.name) || e.name.startsWith('.')) continue;
    let contenu = []; try { contenu = readdirSync(join(racine, e.name)); } catch { continue; }
    if (classer(e.name, true, contenu) === 'Projets') { plan.mouvements.push({ de: join(racine, e.name), vers: join(racine, 'Projets', e.name) }); plan.arbre.push(['Projets', 1]); }
  }
  if (!plan.mouvements.length) return [];
  const n = plan.mouvements.length;
  return [{
    cle: `rangement:${racine}:${n}:${plan.mouvements.slice(0, 3).map(m => m.vers).join('|')}`,
    titre: `Ranger intelligemment ${n} fichier(s) de « ${racine.split(/[\\/]/).pop()} »`,
    resume: `Je regroupe ce qui se ressemble : séries par saison, films, factures, CV, cours, captures d’écran… Rien n’est supprimé. Dis « remets comme avant » et tout revient.`,
    details: plan.arbre.map(([d, k]) => `${d}  ·  ${k} fichier(s)`),
    donnees: { racine, mouvements: plan.mouvements.map(m => ({ de: m.de, vers: m.vers })) },
  }];
}

export const encoreValable = c => (c.donnees?.mouvements || []).some(m => existsSync(m.de));

// options : { deplacer } pour les tests (simuler un fichier ouvert, un chemin trop long…).
export async function agir(carte, { deplacer: bouger = deplacer } = {}) {
  const { racine, mouvements: plan } = carte.donnees;
  const interdit = dossierInterdit(racine);
  if (interdit) throw new Error(phraseInterdit(interdit)); // défense en profondeur : revérifié après le oui
  const fait = [], nonDeplaces = [];
  try {
    for (const { de, vers } of plan || []) {
      // sécurité : on ne bouge que des éléments à l'intérieur du dossier choisi (séparateurs et casse Windows compris)
      const dedans = estDans(racine, de) && estDans(racine, vers) && !estDans(de, racine) && !estDans(de, vers);
      if (!dedans || dossierInterdit(de) || dossierInterdit(vers) || contientProtege(de)) { nonDeplaces.push({ chemin: de, raison: 'hors du dossier choisi ou protégé' }); continue; }
      if (!existsSync(de)) continue;
      try {
        const dest = nomLibre(vers);
        await bouger(de, dest);
        fait.push({ de, vers: dest });
      } catch (e) { nonDeplaces.push({ chemin: de, raison: raisonSimple(e) }); }
    }
  } finally { noter(carte.titre, fait, racine); } // toujours noté : ce qui a bougé peut être remis
  const base = `${fait.length} fichier(s) rangé(s) dans des dossiers clairs.${fait.length ? ' Dis « remets comme avant » pour tout remettre.' : ''}`;
  if (!nonDeplaces.length) return { message: base };
  const nom = c => c.split(/[\\/]/).pop();
  const liste = nonDeplaces.slice(0, 3).map(n => `« ${nom(n.chemin)} » (${n.raison})`).join(', ');
  return { message: `${base} ${nonDeplaces.length} non déplacé(s) : ${liste}${nonDeplaces.length > 3 ? '…' : ''}.`, nonDeplaces, aVerifier: true };
}
