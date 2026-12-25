// Affiche le dernier rapport de l'entraînement (npm run dernier-rapport). Il est relu dans le journal de l'exécution, avec « gh ».
//   npm run dernier-rapport -- --rapide     celui de la dernière fusion (sans cerveau)
//   npm run dernier-rapport -- --run 123    celui d'une exécution précise
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Le journal de GitHub → le rapport seul, sans l'heure devant chaque ligne ni les couleurs.
export function extraire(journal) {
  const l = String(journal).replace(/^\uFEFF/, '').split(/\r?\n/).map(x => x.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z ?/, ''));
  const a = l.lastIndexOf('===RAPPORT'), z = l.indexOf('===FIN', a + 1); return a < 0 || z < 0 ? null : l.slice(a + 1, z).join('\n');
}
const gh = chemin => execFileSync('gh', ['api', chemin], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), voulu = a.includes('--run') ? Number(a[a.indexOf('--run') + 1]) : 0, evenement = a.includes('--rapide') ? ['push'] : ['schedule', 'workflow_dispatch'];
  try {
    const depot = 'repos/{owner}/{repo}/actions', l = voulu ? [{ id: voulu }] : JSON.parse(gh(`${depot}/workflows/entrainement-nuit.yml/runs?branch=main&status=completed&per_page=30`)).workflow_runs.filter(r => evenement.includes(r.event));
    for (const r of l.slice(0, 5)) {
      const j = JSON.parse(gh(`${depot}/runs/${r.id}/jobs?per_page=50`)).jobs.find(x => x.name === 'rapport' && x.conclusion === 'success'), t = j && extraire(gh(`${depot}/jobs/${j.id}/logs`));
      if (t) { console.log(t); process.exit(0); }
    }
    console.log('Pas encore de rapport : l’entraînement passe chaque nuit, vers 2 h 30 (heure de Paris).');
  } catch (e) { console.error(e.code === 'ENOENT' ? 'Il me faut l’outil « gh » de GitHub. Sinon, ouvre la page Actions › « Entraînement de Léo ».' : `GitHub ne répond pas : ${String(e.stderr || e.message).split('\n')[0]}`); process.exit(1); }
}
