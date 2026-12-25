// Essai réel des rappels : un Léo tout neuf, une vraie demande, ton « oui », et le rappel qui sonne pour de vrai.
// Usage : node scripts/essai-rappels.mjs (deux à trois minutes : on attend vraiment l'heure dite)
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..'), port = 4990 + Math.floor(Math.random() * 100), DOSSIER = mkdtempSync(join(tmpdir(), 'leo-rappel-'));
const leo = spawn(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'tableau'], { env: { ...process.env, PORT: String(port), DISLEO_DIR: DOSSIER, MANDAT_SANS_NAVIGATEUR: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
const base = `http://127.0.0.1:${port}`, dormir = ms => new Promise(ok => setTimeout(ok, ms)); let jeton = '';
for (let i = 0; i < 80 && !jeton; i++) { await dormir(500); try { jeton = /const JETON='([0-9a-f]+)'/.exec(await (await fetch(base)).text())?.[1] || ''; } catch { /* pas encore prêt */ } }
if (!jeton) { console.error('Léo n’a pas démarré.'); leo.kill(); process.exit(1); }
const api = async (chemin, corps) => (await fetch(`${base}/api/${chemin}`, { method: corps ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-mandat': jeton, Origin: base }, ...(corps ? { body: JSON.stringify(corps) } : {}), signal: AbortSignal.timeout(120_000) })).json();
const rates = [], attendre = (nom, ok) => { console.log(`   ${ok ? '✓' : '✗'} ${nom}`); if (!ok) rates.push(nom); };
const dire = async message => { const r = await api('discuter', { message, nouvelle: true }); console.log(`\nTOI : ${message}\nLÉO : ${r.texte}`); return r; };
try {
  const p = await dire('préviens-moi dans une minute de sortir le gâteau du four'); attendre('une carte, rien de programmé sans ton oui', !!p.carte);
  const o = await api(`decider/${p.carte}`, { decision: 'oui' }); console.log(`TOI : oui\nLÉO : ${o.message || JSON.stringify(o).slice(0, 200)}`);
  const l = await dire('mes rappels'); attendre('il est dans la liste', /gâteau/.test(l.texte));
  const lire = async () => { const { readFileSync } = await import('node:fs'); try { return JSON.parse(readFileSync(join(DOSSIER, 'rapports.json'), 'utf8')); } catch { return []; } };
  let sonne = null; for (let i = 0; i < 40 && !sonne; i++) { await dormir(5000); sonne = (await lire()).find(x => /gâteau/.test(x.texte)); }
  console.log(`\n(à l’heure dite) LÉO : ${sonne?.texte || 'rien'}`); attendre('il sonne à l’heure dite', !!sonne);
} finally { leo.kill(); }
console.log(rates.length ? `\n${rates.length} raté(s) : ${rates.join(' ; ')}` : '\nTout est bon.'); setTimeout(() => process.exit(rates.length ? 1 : 0), 500);
