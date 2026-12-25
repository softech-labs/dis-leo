// Essai réel : un Léo tout neuf, dans un dossier à part, avec le vrai web et le vrai cerveau local s'il est là.
// On lui parle comme un utilisateur, dans l'ordre, et on montre exactement ce qu'il répond.
// Usage : node scripts/essai-reel.mjs ["question 1" "question 2" …]
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUESTIONS = process.argv.length > 2 ? process.argv.slice(2) : [
  'regarde les bourses encore ouvertes en Belgique',
  '@couper', // une vraie coupure : Windows bloque la sortie de Léo sur internet
  'regarde les bourses encore ouvertes en Belgique',
  '@retablir',
  'la connexion est disponible',
  'utilise ollama pour répondre : regarde les bourses encore ouvertes en Belgique',
  'et au Canada ?',
  'et en France ?',
  'comment savoir si un avocat est mûr',
  'comment enlever une tache de vin rouge sur un tapis',
  'je cherche un avocat à Yaoundé pour un contrat',
];
const port = 4790 + Math.floor(Math.random() * 100), dir = process.env.DISLEO_DIR || mkdtempSync(join(tmpdir(), 'leo-essai-'));
const leo = spawn(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'tableau'], { env: { ...process.env, PORT: String(port), DISLEO_DIR: dir, MANDAT_SANS_NAVIGATEUR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
leo.stdout.on('data', () => {}); leo.stderr.on('data', d => console.error('[Léo]', String(d).trim()));
const base = `http://127.0.0.1:${port}`;
let jeton = '';
for (let i = 0; i < 60 && !jeton; i++) { await new Promise(ok => setTimeout(ok, 500)); try { jeton = /const JETON='([0-9a-f]+)'/.exec(await (await fetch(base)).text())?.[1] || ''; } catch { /* pas encore prêt */ } }
if (!jeton) { console.error('Léo n’a pas démarré.'); leo.kill(); process.exit(1); }
let session = null;
// Couper et remettre internet pour ce programme seulement (essai sous Windows, sur une machine jetable) ; le PC lui-même (127.0.0.1) reste joignable.
const regle = (...a) => { if (process.platform !== 'win32' || !process.env.CI) return console.log('  (coupure essayée seulement sur la machine jetable de GitHub)'); const r = spawnSync('netsh', ['advfirewall', 'firewall', ...a], { encoding: 'utf8' }); console.log(' ', String(r.stdout).trim()); };
const couper = () => regle('add', 'rule', 'name=essai-leo', 'dir=out', 'action=block', `program=${process.execPath}`, 'enable=yes'), retablir = () => regle('delete', 'rule', 'name=essai-leo');
try { const r = await fetch('https://html.duckduckgo.com/html/?q=bourse', { signal: AbortSignal.timeout(8000) }); const t = await r.text(); console.log(`DuckDuckGo, depuis cette machine : code ${r.status}${/anomaly|challenge/i.test(t) || r.status !== 200 ? ' (il refuse Léo)' : ''}`); } catch (e) { console.log('DuckDuckGo, depuis cette machine : pas de réponse', e.message); }
for (const [k, message] of QUESTIONS.entries()) {
  if (message === '@couper' || message === '@retablir') { console.log(`\n[essai] internet ${message === '@couper' ? 'coupé' : 'remis'} pour Léo`); (message === '@couper' ? couper : retablir)(); await new Promise(ok => setTimeout(ok, 1500)); continue; }
  console.log(`\n${'='.repeat(100)}\nTOI (${k + 1}) : ${message}\n${'-'.repeat(100)}`);
  const t0 = Date.now(), s = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + ' s';
  const r = await fetch(`${base}/api/discuter/flux`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-mandat': jeton, Origin: base }, body: JSON.stringify({ message, session }) });
  if (!r.ok) { console.log('ERREUR', r.status, await r.text()); continue; }
  let reste = '', premierDossier = 0, fin = null; const dec = new TextDecoder();
  for await (const m of r.body) {
    reste += dec.decode(m, { stream: true });
    let i; while ((i = reste.indexOf('\n\n')) >= 0) {
      const bloc = reste.slice(0, i); reste = reste.slice(i + 2);
      const nom = /^event: (.+)$/m.exec(bloc)?.[1], data = /^data: (.+)$/m.exec(bloc)?.[1]; if (!nom || !data) continue;
      const v = JSON.parse(data);
      if (nom === 'etape') console.log(`  ${s()}  ${v.etat === 'fait' ? '✓' : '…'} ${v.texte}`);
      if (nom === 'dossier' && !premierDossier) { premierDossier = 1; console.log(`  ${s()}  ★ premiers résultats à l’écran`); }
      if (nom === 'fin') fin = v; if (nom === 'erreur') console.log('  ERREUR :', v.erreur);
    }
  }
  session = fin?.session || session;
  console.log(`\nLÉO (${s().trim()}) :\n${fin?.texte ?? '(rien)'}`);
  for (const g of fin?.dossier?.groupes || []) { console.log(`\n  ── ${g.titre || g.nom || g.id}`); for (const f of g.fiches || []) { console.log(`   • ${f.nom}`); for (const [c, x] of Object.entries(f)) if (!['nom', 'sources', 'id'].includes(c) && x && (!Array.isArray(x) || x.length)) console.log(`       ${c} : ${JSON.stringify(x).slice(0, 260)}`); } }
  if (fin?.dossier) { console.log('\n  Bilan :', JSON.stringify(fin.dossier.bilan)); for (const x of fin.dossier.sources || []) console.log(`   [${x.n}] ${x.url}`); }
  else for (const x of fin?.sources || []) console.log(`   [${x.n}] ${x.titre} — ${x.url}`);
  if (fin?.choix?.length) console.log('  Boutons :', fin.choix.join(' | ')); if (fin?.bouton) console.log('  Lien :', fin.bouton.label, '→', fin.bouton.url);
  if (fin?.durees) console.log('  Temps :', JSON.stringify(fin.durees));
}
leo.kill(); setTimeout(() => process.exit(0), 500);
