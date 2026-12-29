#!/usr/bin/env node
// Essai de vitesse : un Léo tout neuf, le vrai Ollama, une vraie discussion. On mesure ce que la personne attend.
//   node scripts/essai-vitesse.mjs                          ce Léo-ci
//   node scripts/essai-vitesse.mjs --racine ../avant        un autre Léo, rangé ailleurs (pour comparer avant et après sur la même machine)
//   --modele qwen3:4b   --pause 10 (secondes entre deux messages, le temps de lire)   --ouverture 25 (secondes entre l'ouverture de la page et le 1er message)
//   --resultat fichier.json   --faux (un faux Ollama, pour essayer l'essai lui-même)
// Léo parle à un petit passe-plat qui note chaque demande faite à Ollama : combien il a lu, combien il a gardé en tête, combien il a écrit.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (nom, defaut = null) => { const i = process.argv.indexOf('--' + nom); return i < 0 ? defaut : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const RACINE = resolve(String(arg('racine', join(dirname(fileURLToPath(import.meta.url)), '..')))), MODELE = String(arg('modele', 'qwen3:4b'));
const PAUSE = Number(arg('pause', 10)) * 1000, OUVERTURE = Number(arg('ouverture', 25)) * 1000, FAUX = arg('faux'), VRAI = 'http://127.0.0.1:11434';
const dormir = ms => new Promise(ok => setTimeout(ok, ms));

// Des phrases qui demandent vraiment le cerveau : ni une fonction que Léo reconnaît seul, ni une question qui part sur internet.
// bon : ce qu'une réponse juste contient forcément (contrôle simple, pour voir si aller plus vite abîme quelque chose).
export const DISCUSSION = [
  { dit: 'je me sens un peu perdu avec tous mes projets, tu me conseilles de commencer par quoi ?', bon: /projet|commenc|priorit|liste/i },
  { dit: 'et si je n’ai qu’une heure par jour ?', bon: /heure|jour|temps|minute/i },
  { dit: 'donne-moi trois idées de cadeau pour ma mère qui aime le jardin', bon: /plante|fleur|jardin|graine|pot|livre|outil/i },
  { dit: 'écris un petit mot gentil pour aller avec la première idée', bon: /maman|mère|m[eè]re|jardin|plaisir|aime/i },
  { dit: 'plus court', bon: /./ },
  { dit: 'j’hésite entre garder mon travail et me lancer à mon compte, aide-moi à réfléchir', bon: /risque|revenu|client|travail|compte|épargne|argent|temps/i },
  { dit: 'quel est le premier petit pas que je peux faire cette semaine ?', bon: /./ },
  { dit: 'merci, résume-moi ce qu’on vient de dire en deux phrases', bon: /./ },
];

// ---------- Le passe-plat ----------
const appels = [];
let cible = VRAI;
const passePlat = createServer(async (req, res) => {
  const morceaux = []; for await (const c of req) morceaux.push(c);
  const corps = Buffer.concat(morceaux), ecrit = req.method === 'POST' && /\/(generate|chat|completions)$/.test(req.url);
  let j = null; if (ecrit) try { j = JSON.parse(corps); } catch { /* pas du JSON */ }
  const a = ecrit ? { chemin: req.url, debut: Date.now(), lettres: (j?.prompt ?? (j?.messages || []).map(m => m.content).join('\n')).length, max: j?.options?.num_predict ?? j?.max_tokens ?? null, texte: j?.prompt ?? (j?.messages || []).map(m => m.content).join('\n') } : null;
  if (a) appels.push(a);
  const ctrl = new AbortController(); res.on('close', () => { if (!res.writableEnded) { if (a) a.coupe = true; ctrl.abort(); } });
  try {
    const r = await fetch(cible + req.url, { method: req.method, headers: { 'Content-Type': 'application/json' }, ...(req.method === 'GET' || req.method === 'HEAD' ? {} : { body: corps }), signal: ctrl.signal });
    res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json' });
    let tout = '';
    for await (const c of r.body || []) { if (a) { a.premier ??= Date.now(); tout = (tout + Buffer.from(c).toString()).slice(-4000); } res.write(c); }
    if (a) {
      a.fin = Date.now();
      const n = nom => Number(new RegExp(`"${nom}":(\\d+)`).exec(tout)?.[1] ?? NaN);
      Object.assign(a, { lus: n('prompt_eval_count') || n('prompt_tokens'), lectureMs: Math.round(n('prompt_eval_duration') / 1e6), ecrits: n('eval_count') || n('completion_tokens'), ecritureMs: Math.round(n('eval_duration') / 1e6), chargeMs: Math.round(n('load_duration') / 1e6) });
    }
    res.end();
  } catch (e) { if (a) { a.fin = Date.now(); a.erreur = String(e?.cause?.code || e?.name); } if (!res.headersSent) res.writeHead(502); res.end(); }
});
const ecouter = s => new Promise(ok => s.listen(0, '127.0.0.1', () => ok(s.address().port)));

// Un faux Ollama : il « lit » 200 lettres par milliseconde qu'il n'a pas déjà en tête. Seulement pour essayer ce programme.
async function fauxOllama() {
  let tete = '';
  const s = createServer(async (req, res) => {
    const m = []; for await (const c of req) m.push(c); const j = m.length ? JSON.parse(Buffer.concat(m)) : {};
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: MODELE }] }));
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: MODELE, model: MODELE }] }));
    if (req.url === '/api/ps') return res.end(JSON.stringify({ models: [{ name: MODELE, model: MODELE, context_length: 4096 }] }));
    if (req.url !== '/api/generate') { res.statusCode = 404; return res.end('{}'); }
    const p = j.prompt || ''; let k = 0; while (k < p.length && p[k] === tete[k]) k++; tete = p;
    await dormir((p.length - k) / 200);
    const t = j.format ? '{"reponse":"Bien sûr. Voici une idée pour ton projet, ton jardin et ton temps."}' : 'ok';
    if (j.stream !== false) res.write(JSON.stringify({ response: t, done: false }) + '\n');
    res.end(JSON.stringify({ response: j.stream === false ? t : '', done: true, prompt_eval_count: Math.round(p.length / 3.4), prompt_eval_duration: Math.round((p.length - k) / 200 * 1e6), eval_count: 20, eval_duration: 1e6, load_duration: 1e6 }) + '\n');
  });
  return `http://127.0.0.1:${await ecouter(s)}`;
}

// ---------- L'essai ----------
if (FAUX) cible = await fauxOllama();
const porte = await ecouter(passePlat), port = 4790 + Math.floor(Math.random() * 100), dossier = mkdtempSync(join(tmpdir(), 'leo-vitesse-'));
writeFileSync(join(dossier, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', modele: MODELE } }));
// Le cerveau est rangé d'abord : chaque essai part d'un Ollama qui n'a rien chargé, comme au matin.
await fetch(cible + '/api/generate', { method: 'POST', body: JSON.stringify({ model: MODELE, keep_alive: 0 }) }).then(r => r.text()).catch(() => {}); await dormir(FAUX ? 10 : 4000);
const leo = spawn(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'tableau'], { env: { ...process.env, PORT: String(port), DISLEO_DIR: dossier, MANDAT_DIR: dossier, MANDAT_SANS_NAVIGATEUR: '1', OLLAMA_HOST: `127.0.0.1:${porte}` }, stdio: ['ignore', 'ignore', 'pipe'] });
leo.stderr.on('data', d => console.error('[Léo]', String(d).trim()));
const base = `http://127.0.0.1:${port}`; let jeton = '';
for (let i = 0; i < 80 && !jeton; i++) { await dormir(250); try { jeton = /const JETON='([0-9a-f]+)'/.exec(await (await fetch(base)).text())?.[1] || ''; } catch { /* pas encore prêt */ } }
if (!jeton) { console.error('Léo n’a pas démarré.'); leo.kill(); process.exit(1); }
const tetes = { 'Content-Type': 'application/json', 'x-mandat': jeton, Origin: base };
const s = ms => (ms / 1000).toFixed(1).padStart(6);
console.log(`Léo : ${RACINE}\nCerveau : ${MODELE}${FAUX ? ' (FAUX, les temps ne veulent rien dire)' : ''} · machine : ${process.platform}, ${cpus()[0]?.model.trim()} × ${cpus().length}, ${Math.round(totalmem() / 2 ** 30)} Go`);
// La page s'ouvre, comme chez toi ; la personne lit et tape son premier message.
await fetch(`${base}/api/ollama`, { method: 'POST', headers: tetes, body: JSON.stringify({ action: 'bonjour' }) }).catch(() => {});
await fetch(`${base}/api/ollama`, { method: 'POST', headers: tetes, body: JSON.stringify({ action: 'preparer', session: null }) }).catch(() => {});
await dormir(FAUX ? 300 : OUVERTURE);
const mesures = []; let session = null;
for (const { dit, bon } of DISCUSSION) {
  await fetch(`${base}/api/ollama`, { method: 'POST', headers: tetes, body: JSON.stringify({ action: 'preparer', session }) }).catch(() => {}); // la page prévient quand on commence à écrire
  await dormir(FAUX ? 50 : 3000);
  const avant = appels.length, t0 = Date.now(); let premier = null, fin = null, reste = '';
  const r = await fetch(`${base}/api/discuter/flux`, { method: 'POST', headers: tetes, body: JSON.stringify({ message: dit, session }) }), dec = new TextDecoder();
  for await (const m of r.body) {
    reste += dec.decode(m, { stream: true }); let i;
    while ((i = reste.indexOf('\n\n')) >= 0) {
      const bloc = reste.slice(0, i); reste = reste.slice(i + 2);
      const nom = /^event: (.+)$/m.exec(bloc)?.[1], data = /^data: (.+)$/m.exec(bloc)?.[1]; if (!nom || !data) continue;
      if (nom === 'morceau') premier ??= Date.now() - t0;
      if (nom === 'fin') fin = JSON.parse(data);
    }
  }
  const x = { dit, premier: premier ?? Date.now() - t0, total: Date.now() - t0, par: fin?.comprisPar || (fin?.dossier ? 'web' : 'règles'), juste: bon.test(fin?.texte || ''), texte: fin?.texte || '', appels: appels.length - avant };
  session = fin?.session || session; mesures.push(x);
  console.log(`\n${s(x.premier)} s le premier mot, ${s(x.total)} s en tout · ${x.par}${x.juste ? '' : ' · À REGARDER'}\n  TOI : ${dit}\n  LÉO : ${x.texte.replace(/\s+/g, ' ').slice(0, 260)}`);
  await dormir(FAUX ? 50 : PAUSE);
}
await dormir(FAUX ? 50 : 1000); leo.kill();
console.log('\nCe qu’Ollama a fait :');
let garde = '';
for (const [k, a] of appels.entries()) {
  let c = 0; while (c < a.texte.length && a.texte[c] === garde[c]) c++; garde = a.texte;
  console.log(`  ${String(k + 1).padStart(2)}. ${String(a.lettres).padStart(6)} lettres (${String(c).padStart(5)} pareilles qu’avant) · lus ${a.lus} en ${s(a.lectureMs)} s · écrits ${a.ecrits} en ${s(a.ecritureMs)} s · chargement ${s(a.chargeMs)} s${a.coupe ? ' · interrompu' : ''}${a.erreur ? ' · ' + a.erreur : ''}`);
  delete a.texte;
}
const milieu = l => { const t = [...l].sort((a, b) => a - b), n = t.length; return n ? (t[(n - 1) >> 1] + t[n >> 1]) / 2 : 0; }, cerveau = mesures.filter(x => x.par === 'cerveau');
const bilan = { racine: RACINE, modele: MODELE, machine: `${process.platform} ${cpus()[0]?.model.trim()} × ${cpus().length}`, messages: mesures.length, parLeCerveau: cerveau.length, tout_premier: mesures[0].premier, premier_mot: milieu(cerveau.slice(1).map(x => x.premier)), reponse_entiere: milieu(cerveau.slice(1).map(x => x.total)), justes: mesures.filter(x => x.juste).length };
console.log(`\nBILAN : 1er message ${s(bilan.tout_premier)} s · messages suivants, premier mot ${s(bilan.premier_mot)} s, réponse entière ${s(bilan.reponse_entiere)} s (valeurs du milieu) · ${bilan.justes}/${mesures.length} réponses plausibles`);
if (arg('resultat')) writeFileSync(String(arg('resultat')), JSON.stringify({ bilan, mesures, appels }, null, 1));
passePlat.close(); try { rmSync(dossier, { recursive: true, force: true }); } catch { /* Windows : encore ouvert */ }
setTimeout(() => process.exit(0), 300);
