// Mesure de vitesse : où part le temps quand Léo parle avec le vrai Ollama. Lecture seule, aucune clé, aucun document personnel.
// Un petit relais local se place entre Léo et Ollama : il note chaque appel (premier mot, durée, chargement) sans rien changer.
// Usage : node scripts/mesure-vitesse.mjs conversation|pause|long <modele>
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir, cpus, totalmem } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [, , quoi = 'conversation', modele = 'qwen3:4b'] = process.argv;
const OLLAMA = 'http://127.0.0.1:11434', RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const s = ms => (ms / 1000).toFixed(1).padStart(6) + ' s', ns = n => s((n || 0) / 1e6), dormir = ms => new Promise(ok => setTimeout(ok, ms));
console.log(`Machine : ${process.platform}, ${cpus().length} cœurs (${cpus()[0].model.trim()}), ${Math.round(totalmem() / 2 ** 30)} Go. Modèle : ${modele}. Essai : ${quoi}`);
console.log('Ollama', (await (await fetch(OLLAMA + '/api/version')).json()).version);
const post = (chemin, corps) => fetch(OLLAMA + chemin, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
const decharger = async () => { await (await post('/api/generate', { model: modele, keep_alive: 0 })).text(); for (let i = 0; i < 40; i++) { if (!(await enMemoire())) return; await dormir(250); } };
const enMemoire = async () => ((await (await fetch(OLLAMA + '/api/ps')).json()).models || []).find(m => m.name === modele) || null;
const direMemoire = async t => { const m = await enMemoire(); console.log(`  [mémoire ${t}] ${m ? `chargé, restera ${Math.round((Date.parse(m.expires_at) - Date.now()) / 1000)} s sans demande, fenêtre ${m.context_length ?? '?'} jetons, ${(m.size / 2 ** 30).toFixed(1)} Go` : 'PAS chargé'}`); };
// Un appel direct, avec les chiffres d'Ollama lui-même.
async function appel(nom, prompt, extra = {}, options = {}) {
  const t0 = performance.now(); let premier = 0, fin = {}, texte = '', reste = '';
  const r = await post('/api/generate', { model: modele, prompt, raw: true, stream: true, options: { temperature: 0, seed: 7, num_predict: 60, ...options }, ...extra });
  if (!r.ok) { console.log(`  ${nom} : ERREUR ${r.status} ${(await r.text()).slice(0, 200)}`); return {}; }
  const dec = new TextDecoder();
  for await (const b of r.body) { reste += dec.decode(b, { stream: true }); let i; while ((i = reste.indexOf('\n')) >= 0) { const l = reste.slice(0, i); reste = reste.slice(i + 1); if (!l.trim()) continue; const j = JSON.parse(l); if (j.response && !premier) premier = performance.now() - t0; texte += j.response || ''; if (j.done) fin = j; } }
  const total = performance.now() - t0;
  console.log(`  ${nom.padEnd(46)} 1er mot ${s(premier)} | total ${s(total)} | chargement ${ns(fin.load_duration)} | lecture ${String(fin.prompt_eval_count).padStart(5)} jetons ${ns(fin.prompt_eval_duration)} | écriture ${String(fin.eval_count).padStart(4)} jetons à ${(fin.eval_count / (fin.eval_duration / 1e9)).toFixed(1)}/s`);
  return { premier, total, fin, texte };
}
const tour = q => `<|im_start|>user\n${q}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`;

if (quoi === 'pause') {
  console.log('\n=== Après 5 minutes et 20 secondes sans rien dire (réglage d’aujourd’hui) ===');
  await decharger(); await appel('première demande, modèle endormi', tour('Dis bonjour.')); await direMemoire('après'); await appel('deuxième, tout de suite', tour('Dis bonsoir.'));
  await dormir(320_000); await direMemoire('après la pause'); await appel('après la pause', tour('Dis bonne nuit.'));
  console.log('\n=== La même pause, avec keep_alive 30 minutes ===');
  await appel('demande avec keep_alive 30m', tour('Dis bonjour.'), { keep_alive: '30m' }); await direMemoire('après');
  await dormir(320_000); await direMemoire('après la pause'); await appel('après la pause', tour('Dis bonne nuit.'), { keep_alive: '30m' });
  process.exit(0);
}
if (quoi === 'long') {
  console.log('\n=== Un long texte : Ollama le lit-il en entier ? Le code secret est à la première ligne. ===');
  const lignes = Array.from({ length: 260 }, (_, i) => `Ligne ${i + 2} : le dossier numéro ${1000 + i} a été reçu, vérifié puis rangé.`).join('\n');
  const p = tour(`Le code du coffre est BAOBAB.\n${lignes}\n\nQuel est le code du coffre ? Réponds en un mot.`);
  for (const ctx of [undefined, 16384]) { const r = await appel(`fenêtre ${ctx || 'par défaut'}`, p, {}, { num_predict: 20, ...(ctx ? { num_ctx: ctx } : {}) }); console.log('    réponse :', JSON.stringify((r.texte || '').trim().slice(0, 100))); await direMemoire(''); }
  process.exit(0);
}

// ---------- Une vraie conversation avec Léo, à travers le relais ----------
const captures = [], lignes = [];
const relais = createServer(async (req, res) => {
  const corps = []; for await (const b of req) corps.push(b); const brut = Buffer.concat(corps), t0 = performance.now();
  const compte = req.method === 'POST' && /generate|chat/.test(req.url); let premier = 0, n = 0, dernier = '';
  const c = new AbortController(); res.on('close', () => c.abort());
  try {
    const r = await fetch(OLLAMA + req.url, { method: req.method, headers: { 'Content-Type': 'application/json' }, ...(brut.length ? { body: brut } : {}), signal: c.signal });
    res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json' });
    for await (const b of r.body) { const t = Buffer.from(b).toString('utf8'); if (!premier && /"(?:response|content)":"[^"]/.test(t)) premier = performance.now() - t0; n++; dernier = (dernier + t).slice(-1500); res.write(b); }
    res.end();
  } catch { try { res.end(); } catch { /* fermé */ } }
  if (!compte) return;
  let j = null; try { j = JSON.parse(brut); } catch { /* illisible */ }
  const texte = j?.prompt || (j?.messages || []).map(m => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n';
  const st = k => Number(new RegExp(`"${k}":(\\d+)`).exec(dernier)?.[1] || 0);
  captures.push(texte); lignes.push(`     → ${req.url} ${String(texte.length).padStart(6)} caractères lus | 1er mot ${s(premier || performance.now() - t0)} | total ${s(performance.now() - t0)}${c.signal.aborted ? ' (coupé par Léo)' : ''}${st('eval_count') ? ` | chargement ${ns(st('load_duration'))}, lecture ${st('prompt_eval_count')} jetons ${ns(st('prompt_eval_duration'))}, écriture ${st('eval_count')} jetons ${ns(st('eval_duration'))}` : ''}`);
}).listen(11500, '127.0.0.1');
const maison = mkdtempSync(join(tmpdir(), 'leo-vitesse-')), port = 4790;
writeFileSync(join(maison, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', modele, priorite: 'local' } }));
const leo = spawn(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'tableau'], { env: { ...process.env, PORT: String(port), DISLEO_DIR: maison, MANDAT_SANS_NAVIGATEUR: '1', OLLAMA_HOST: '127.0.0.1:11500' }, stdio: ['ignore', 'ignore', 'pipe'] });
leo.stderr.on('data', d => console.error('[Léo]', String(d).trim().slice(0, 300)));
const base = `http://127.0.0.1:${port}`; let jeton = '', session = null;
for (let i = 0; i < 120 && !jeton; i++) { await dormir(250); try { jeton = /const JETON='([0-9a-f]+)'/.exec(await (await fetch(base)).text())?.[1] || ''; } catch { /* pas prêt */ } }
async function dire(message) {
  lignes.length = 0; const t0 = performance.now(); let premier = 0, fin = null, reste = ''; const dec = new TextDecoder();
  const r = await fetch(`${base}/api/discuter/flux`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-mandat': jeton, Origin: base }, body: JSON.stringify({ message, session }) });
  for await (const b of r.body) { reste += dec.decode(b, { stream: true }); let i; while ((i = reste.indexOf('\n\n')) >= 0) { const bloc = reste.slice(0, i); reste = reste.slice(i + 2); const nom = /^event: (.+)$/m.exec(bloc)?.[1], d = /^data: (.+)$/m.exec(bloc)?.[1]; if (!d) continue; if (/morceau|texte/.test(nom) && !premier) premier = performance.now() - t0; if (nom === 'fin') fin = JSON.parse(d); } }
  session = fin?.session || session;
  console.log(`\nTOI : ${message}\n  LÉO : 1er mot à l’écran ${premier ? s(premier) : '   rien'} | fini ${s(performance.now() - t0)} | ${JSON.stringify(String(fin?.texte || '(rien)').replace(/\s+/g, ' ').slice(0, 140))}`);
  for (const l of lignes) console.log(l);
}
await decharger();
console.log('\n=== 1. Une conversation avec Léo, tel qu’il est aujourd’hui (modèle endormi au départ) ===');
const avant = [];
for (const q of ['j’ai trois choses à faire demain et je suis fatigué, aide-moi à m’organiser', 'je préfère commencer par la plus dure', 'propose-moi un petit programme pour la matinée', 'et l’après-midi ?']) { const n = captures.length; await dire(q); if (captures.length > n) avant.push(captures[n]); }
await direMemoire('après la conversation');
console.log('\n=== 2. Les mêmes textes redonnés à Ollama : l’ordre d’aujourd’hui, puis la partie fixe mise en premier ===');
// La liste des actions ne change jamais : placée avant l'échange, Ollama la garde en tête au lieu de la relire à chaque message.
const ranger = p => { const m = /Actions de Léo \([\s\S]*?\n\n/.exec(p), k = p.search(/Ce que tu sais de lui :|L’échange en cours :|Aucune décision ne l’attend\.|Décisions qui l’attendent :/); return m && k > 0 && k < m.index ? p.slice(0, k) + m[0] + p.slice(k, m.index) + p.slice(m.index + m[0].length) : p; };
console.log('  textes gardés :', avant.map(x => x.length).join(', '), '| déplacés :', avant.map(x => ranger(x) !== x).join(', '));
for (const [nom, f] of [['ordre d’aujourd’hui', x => x], ['partie fixe en premier', ranger]]) {
  await decharger(); console.log(' ', nom);
  for (const [i, p] of avant.entries()) await appel(`message ${i + 1}`, f(p), { keep_alive: '30m' }, { num_predict: 24 });
}
leo.kill(); relais.close(); setTimeout(() => process.exit(0), 300);
