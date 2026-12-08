// Sécurité : une IA ne touche qu'aux dossiers que TU as déclarés dans config.json -> "espaces".
import { realpathSync, existsSync } from 'node:fs';
import { resolve, relative, isAbsolute, dirname } from 'node:path';
import { config } from './store.mjs';

export function espaces() {
  return (config().espaces || []).map(e => { try { return realpathSync(resolve(e)); } catch { return null; } }).filter(Boolean);
}

// Renvoie le chemin réel s'il est dans un espace autorisé, sinon lève une erreur claire.
export function autoriser(chemin) {
  const liste = espaces();
  if (!liste.length) throw new Error('Aucun espace autorisé. Ajoute "espaces": ["C:\\\\chemin\\\\du\\\\dossier"] dans config.json.');
  const cible = isAbsolute(chemin) ? resolve(chemin) : resolve(liste[0], chemin);
  // Le fichier peut ne pas exister encore (création) : on vérifie le premier parent existant.
  let reel = cible, reste = '';
  while (!existsSync(reel)) { reste = relative(dirname(reel), reel) + (reste ? '/' + reste : ''); reel = dirname(reel); }
  const base = resolve(realpathSync(reel), reste);
  if (!liste.some(e => { const r = relative(e, base); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); })) {
    throw new Error(`Refusé : « ${chemin} » est hors de tes espaces autorisés.`);
  }
  return base;
}
