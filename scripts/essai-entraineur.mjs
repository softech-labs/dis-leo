// Essai réel de l'entraîneur : un Léo tout neuf, le vrai cerveau de la machine (Ollama), et la soirée du 24 décembre rejouée.
// On lui parle comme un utilisateur, on le corrige, et on regarde s'il s'en souvient. Usage : node scripts/essai-entraineur.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..'), port = 4890 + Math.floor(Math.random() * 100);
const leo = spawn(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'tableau'], { env: { ...process.env, PORT: String(port), DISLEO_DIR: mkdtempSync(join(tmpdir(), 'leo-essai-')), MANDAT_SANS_NAVIGATEUR: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
const base = `http://127.0.0.1:${port}`; let jeton = '';
for (let i = 0; i < 80 && !jeton; i++) { await new Promise(ok => setTimeout(ok, 500)); try { jeton = /const JETON='([0-9a-f]+)'/.exec(await (await fetch(base)).text())?.[1] || ''; } catch { /* pas encore prêt */ } }
if (!jeton) { console.error('Léo n’a pas démarré.'); leo.kill(); process.exit(1); }
const api = async (chemin, corps) => (await fetch(`${base}/api/${chemin}`, { method: corps ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-mandat': jeton, Origin: base }, ...(corps ? { body: JSON.stringify(corps) } : {}), signal: AbortSignal.timeout(900_000) })).json();
const rates = [], attendre = (nom, ok) => { console.log(`   ${ok ? '✓' : '✗'} ${nom}`); if (!ok) rates.push(nom); };
let session = null;
const dire = async (message, neuve = false) => { const t = Date.now(), r = await api('discuter', { message, session: neuve ? null : session, nouvelle: neuve }); session = r.session || session; console.log(`\nTOI : ${message}\nLÉO (${((Date.now() - t) / 1000).toFixed(0)} s) : ${String(r.texte || r.erreur).slice(0, 700)}${r.choix?.length ? `\n   [${r.choix.join('] [')}]` : ''}`); return r; };
try {
  await dire('regarde les bourses encore ouvertes en Belgique', true);
  const b = await dire('c’est pas bon'); attendre('il reconnaît son erreur et demande ce que je voulais', /je me suis trompé/.test(b.texte));
  await dire('je voulais les bourses d’études');
  const e = await api('entraineur'); attendre('il a appris « bourse » → « bourses d’études »', e.lecons.some(l => l.type === 'sens' && l.etat === 'active' && /études/.test(l.texte)));
  console.log('\nCe qu’il montre dans Progrès de Léo :', JSON.stringify({ resume: e.resume, compteurs: e.compteurs, examen: { avant: e.examen.avant, maintenant: e.examen.maintenant }, lecons: e.lecons.map(l => l.texte), erreurs: e.erreurs.map(x => `${x.question} : ${x.probleme} [${x.etat}]`) }, null, 1));
  const f = await dire('quelles bourses sont ouvertes en France ?', true); attendre('dans une autre discussion, il ne parle plus de la Bourse de Bruxelles', !/Bourse de (?:Bruxelles|Paris|Bruges)|boursier|ne te connais pas/i.test(f.texte));
  const g = await dire('Bonjour Léo, mon disque est saturé, s’il te plaît. Merci d’avance', true); attendre('une phrase polie est comprise', /place|Téléchargements|disque/i.test(g.texte));
  // Les pouces : « pas bon », puis « je voulais … » sous une réponse, comme dans le chat.
  const q = 'fais le grand balai du courrier'; await dire(q, true);
  const a = await api('entraineur/avis', { session, question: q, note: 'pas-bien' }), l = a.erreur?.id ? await api('entraineur/avis', { erreurId: a.erreur.id, attendu: 'trie mes mails' }) : {};
  console.log(`   (pouce vers le bas, « trie mes mails ») → ${l.texte || l.erreur || a.erreur}`);
  const i = await dire(q, true); attendre('ta façon de le dire est comprise la fois d’après', /mail|boîte/i.test(i.texte));
} finally { leo.kill(); }
console.log(rates.length ? `\n${rates.length} raté(s) : ${rates.join(' ; ')}` : '\nTout est bon.'); setTimeout(() => process.exit(rates.length ? 1 : 0), 500);
