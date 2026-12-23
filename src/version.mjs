// La version de Dis Léo : une seule source, package.json.
import { readFileSync, statSync } from 'node:fs';

export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

// La date du code installé : l'archive de GitHub donne à chaque fichier la date du dernier changement de main,
// et l'installation la garde. « leo version » la montre : on sait ainsi si la dernière correction est arrivée.
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function dateDuCode() {
  try {
    const d = statSync(new URL('../package.json', import.meta.url)).mtime;
    return `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()} à ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
  } catch { return null; }
}
export const texteVersion = () => { const d = dateDuCode(); return `Dis Léo ${VERSION}${d ? `\nCode du ${d}` : ''}`; };
