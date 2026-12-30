#!/usr/bin/env node
// Essai de l'équipe : un Léo tout neuf, le vrai Ollama, de vraies missions. On mesure le temps que la personne attend, et où il passe.
//   node scripts/essai-equipe.mjs                                 ce Léo-ci, toutes les missions
//   node scripts/essai-equipe.mjs --racine ../avant --cas texte   un autre Léo (avant / après, sur la même machine)
//   --cas texte,fonction,projet     --modele qwen3:4b     --minutes 20 (au plus, par mission)
//   --carte oui|non                 projet : avec ou sans la carte Graphify     --resultat fichier.json
//   --faux [ms]                     un faux Ollama qui répond en ms millisecondes (pour essayer l'essai lui-même)
// Le code rendu est jugé par des tests que l'équipe ne voit jamais (« examen »).
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (nom, defaut = null) => { const i = process.argv.indexOf('--' + nom); return i < 0 ? defaut : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
const ICI = join(dirname(fileURLToPath(import.meta.url)), '..'), RACINE = resolve(String(arg('racine', ICI))), MODELE = String(arg('modele', 'qwen3:4b'));
const CAS = String(arg('cas', 'texte,fonction,projet')).split(','), MAX = Number(arg('minutes', 20)) * 60e3, FAUX = arg('faux'), CARTE = String(arg('carte', 'oui'));
const VRAI = 'http://127.0.0.1:11434', dormir = ms => new Promise(ok => setTimeout(ok, ms)), s = ms => (ms / 1000).toFixed(1).padStart(6);

const TEXTE = 'prépare le lancement de mon petit service de ménage à domicile : le texte d’une affiche, un message pour prévenir mes voisins, et le planning de ma première semaine';
const FONCTION = 'écris une fonction JavaScript valideNumero(numero) qui dit si un numéro de téléphone camerounais est valide : 9 chiffres, il commence par 6 ou par 2, les espaces sont permis, et +237 devant aussi. Avec ses tests.';
const EXAMEN_FONCTION = [['677123456', true], ['+237677123456', true], ['+237 6 77 12 34 56', true], ['222123456', true], ['12345', false], ['877123456', false], ['6771234567', false], ['', false]];

// ---------- Le passe-plat : il note ce que Léo demande à Ollama ----------
const appels = []; let cible = VRAI;
const passePlat = createServer(async (req, res) => {
  const b = []; for await (const c of req) b.push(c); const corps = Buffer.concat(b);
  const a = req.method === 'POST' && /\/(generate|chat|completions)$/.test(req.url) ? { debut: Date.now(), lettres: corps.length } : null; if (a) { appels.push(a); try { const j = JSON.parse(corps); a.demande = String(j.prompt ?? (j.messages || []).at(-1)?.content ?? ''); } catch { /* pas du JSON */ } }
  const ctrl = new AbortController(); res.on('close', () => { if (!res.writableEnded) { if (a) a.coupe = true; ctrl.abort(); } });
  try {
    const r = await fetch(cible + req.url, { method: req.method, headers: { 'Content-Type': 'application/json' }, ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: corps }), signal: ctrl.signal }), t = await r.text();
    if (a) { a.fin = Date.now(); const n = k => Number(new RegExp(`"${k}":(\\d+)`).exec(t)?.[1] ?? NaN); Object.assign(a, { lus: n('prompt_eval_count') || n('prompt_tokens') || 0, ecrits: n('eval_count') || n('completion_tokens') || 0, lectureMs: n('prompt_eval_duration') / 1e6 || 0, ecritureMs: n('eval_duration') / 1e6 || 0 }); try { const j = JSON.parse(t); a.reponse = j.response ?? j.choices?.[0]?.message?.content; } catch { /* flux */ } }
    res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json' }); res.end(t);
  } catch (e) { if (a) { a.fin = Date.now(); a.erreur = String(e?.cause?.code || e?.name); } if (!res.headersSent) res.writeHead(502); res.end(); }
});
const ecouter = x => new Promise(ok => x.listen(0, '127.0.0.1', () => ok(x.address().port)));
async function fauxOllama(ms) {
  const x = createServer(async (req, res) => {
    const b = []; for await (const c of req) b.push(c); const j = b.length ? JSON.parse(Buffer.concat(b)) : {}; res.setHeader('Content-Type', 'application/json');
    if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: MODELE }] }));
    if (req.url === '/api/tags' || req.url === '/api/ps') return res.end(JSON.stringify({ models: [{ name: MODELE, model: MODELE, context_length: 4096 }] }));
    if (req.url !== '/api/generate') { res.statusCode = 404; return res.end('{}'); }
    await dormir(ms); const p = String(j.prompt || '');
    const t = /Réponds UNIQUEMENT en JSON : \[/.test(p) ? '[{"titre":"Affiche","competence":"redaction","consigne":"écrire l’affiche"},{"titre":"Message","competence":"redaction","consigne":"écrire le message"},{"titre":"Planning","competence":"planification","consigne":"faire le planning"}]' : /"ok": true\/false/.test(p) ? '{"ok": true, "problemes": []}' : 'Voici un travail bien fait, concret et relu.';
    res.end(JSON.stringify({ response: j.format ? JSON.stringify({ reponse: t }) : t, done: true, prompt_eval_count: 100, eval_count: 20 }));
  });
  return `http://127.0.0.1:${await ecouter(x)}`;
}

// ---------- Un projet d'essai : une petite boutique, avec de vrais tests ----------
import { PROJET, TACHES } from './essai-equipe-projet.mjs';
const ecrireProjet = d => { for (const [f, c] of Object.entries(PROJET)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), c); } };
const blocs = t => [...String(t || '').matchAll(/```(?:js|javascript|mjs)?\s*\n([\s\S]*?)```/gi)].map(m => m[1]);
// Le code rendu marche-t-il ? On essaie chaque bloc de code du livrable, puis tous ensemble : le meilleur score compte.
function examinerFonction(texte) {
  const d = mkdtempSync(join(tmpdir(), 'examen-')); let mieux = 0; const l = blocs(texte);
  for (const c of [...l, l.join('\n'), ...(l.length ? [] : [texte, texte.replace(/^#.*$/gm, '')])]) { // un livrable sans blocs : le texte entier est peut-être du code
    const net = c.replace(/^\s*import .*$/gm, '').replace(/^\s*export\s+default\s+(?=\w+;?\s*$)/gm, 'void ').replace(/^\s*export\s*\{[^}]*\};?\s*$/gm, '').replace(/^\s*module\.exports.*$/gm, '').replace(/^export\s+(default\s+)?/gm, '');
    writeFileSync(join(d, 'x.cjs'), `const rien=()=>{};const describe=(n,f)=>{try{f()}catch{}},test=rien,it=rien,expect=()=>new Proxy({},{get:()=>rien});const console={log:rien,assert:rien,error:rien,table:rien};\n${net}\nlet ok=0;for(const [n,v] of ${JSON.stringify(EXAMEN_FONCTION)}){try{if(!!valideNumero(n)===v)ok++}catch{}}process.stdout.write('SCORE '+ok)`);
    const r = spawnSync(process.execPath, [join(d, 'x.cjs')], { encoding: 'utf8', timeout: 10e3 }); mieux = Math.max(mieux, Number(/SCORE (\d+)/.exec(r.stdout || '')?.[1] || 0));
  }
  rmSync(d, { recursive: true, force: true }); return `${mieux}/${EXAMEN_FONCTION.length}`;
}

// ---------- L'essai ----------
if (FAUX) cible = await fauxOllama(Number(FAUX) || 300);
const porte = await ecouter(passePlat), port = 4890 + Math.floor(Math.random() * 90), dossier = mkdtempSync(join(tmpdir(), 'leo-equipe-')), projet = mkdtempSync(join(tmpdir(), 'boutique-'));
ecrireProjet(projet);
writeFileSync(join(dossier, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', modele: MODELE }, agents: { moteur: 'gratuit', carte: CARTE } }));
writeFileSync(join(dossier, 'projets.json'), JSON.stringify([{ id: 'boutique', nom: 'Boutique', type: 'logiciel', dossier: projet, instructions: '', cree: new Date().toISOString(), maj: new Date().toISOString() }]));
await fetch(cible + '/api/generate', { method: 'POST', body: JSON.stringify({ model: MODELE, prompt: 'ok', stream: false, options: { num_predict: 1 } }) }).then(r => r.text()).catch(() => {}); // chargé d'avance, pour les deux Léo
const leo = spawn(process.execPath, [join(RACINE, 'bin', 'leo.mjs'), 'tableau'], { env: { ...process.env, PORT: String(port), DISLEO_DIR: dossier, MANDAT_DIR: dossier, MANDAT_SANS_NAVIGATEUR: '1', OLLAMA_HOST: `127.0.0.1:${porte}` }, stdio: ['ignore', 'ignore', 'pipe'] });
leo.stderr.on('data', d => console.error('[Léo]', String(d).trim()));
leo.on('exit', (c, x) => { if (!leo.killed) console.log(`[Léo] s’est fermé tout seul (${c ?? x})`); });
const base = `http://127.0.0.1:${port}`; let jeton = '';
for (let i = 0; i < 80 && !jeton; i++) { await dormir(250); try { jeton = /const JETON='([0-9a-f]+)'/.exec(await (await fetch(base)).text())?.[1] || ''; } catch { /* pas encore prêt */ } }
if (!jeton) { console.error('Léo n’a pas démarré.'); leo.kill(); process.exit(1); }
const tetes = { 'Content-Type': 'application/json', 'x-mandat': jeton, Origin: base };
const api = async (c, corps, k = 0) => { // une lecture coupée se retente ; une réponse très lente se voit (Léo figé, ou machine figée ?)
  const t = Date.now();
  try { const r = await api1(c, corps); if (Date.now() - t > 3000) console.log(`   [lent] ${c} : ${s(Date.now() - t)} s`); return r; } catch (e) { console.log(`   [coupé] ${c} : ${e.cause?.code || e.message}, après ${s(Date.now() - t)} s`); if (corps !== undefined || k > 3) throw e; await dormir(500); return api(c, corps, k + 1); }
};
const api1 = async (c, corps) => (await fetch(`${base}/api/${c}`, corps === undefined ? { headers: tetes } : { method: 'POST', headers: tetes, body: JSON.stringify(corps) })).json();
console.log(`Léo : ${RACINE}\nCerveau : ${MODELE}${FAUX ? ' (FAUX, les temps ne veulent rien dire)' : ''} · machine : ${process.platform}, ${cpus()[0]?.model.trim()} × ${cpus().length}, ${Math.round(totalmem() / 2 ** 30)} Go${CAS.includes('projet') ? ` · carte : ${CARTE}` : ''}`);

const bilans = [];
async function mission(nom, texte, plus = {}) {
  const avant = appels.length, t0 = Date.now(); let m = await api('agents/mission', { texte, ...plus }), vus = {}, derniere = '';
  if (!m.id) { console.log(`\n=== ${nom} : pas partie (${JSON.stringify(m).slice(0, 200)})`); return null; }
  while (Date.now() - t0 < MAX) {
    m = await api('agents/mission/' + m.id);
    if (m.phase && m.phase !== derniere) { vus[derniere = m.phase] = Date.now() - t0; console.log(`  ${s(Date.now() - t0)} s  ${m.phase}`); }
    if (m.essais?.accord === 'attente') await api(`agents/mission/${m.id}/essayer`, { oui: true }); // la personne dit oui aux tests
    if (m.statut !== 'en-cours') break; await dormir(FAUX ? 40 : 400);
  }
  const total = Date.now() - t0, mes = appels.slice(avant), art = m.artefact?.id ? await api('artefacts/' + m.artefact.id).catch(() => null) : null;
  const livrable = String(art?.contenu ?? art?.versions?.at?.(-1)?.contenu ?? '') || (m.etapes || []).map(e => e.resultat).join('\n');
  const b = { nom, statut: m.statut, total, etapes: (m.etapes || []).length, appels: mes.length, lus: mes.reduce((n, a) => n + (a.lus || 0), 0), ecrits: mes.reduce((n, a) => n + (a.ecrits || 0), 0), lectureMs: mes.reduce((n, a) => n + (a.lectureMs || 0), 0), ecritureMs: mes.reduce((n, a) => n + (a.ecritureMs || 0), 0), coupes: mes.filter(a => a.coupe || a.erreur).length, mission: m, livrable };
  bilans.push(b);
  console.log(`\n=== ${nom} : ${s(total)} s · ${m.statut} · ${b.etapes} étapes · ${b.appels} questions au cerveau (${b.coupes} coupées) · ${b.lus} mots-jetons lus en ${s(b.lectureMs)} s, ${b.ecrits} écrits en ${s(b.ecritureMs)} s`);
  for (const [k, a] of mes.entries()) console.log(`   ${String(k + 1).padStart(2)}. ${s((a.fin || Date.now()) - a.debut)} s · ${a.lus || 0} lus, ${a.ecrits || 0} écrits${a.coupe ? ' · COUPÉE' : ''}${a.erreur ? ' · ' + a.erreur : ''} · ${(a.demande || '').replace(/<\|im_\w+\|>/g, ' ').replace(/^[\s\S]*?user\s*\n/, '').replace(/\s+/g, ' ').slice(0, 90)}`);
  return b;
}
const montrer = (t, n = 1800) => console.log('--- rendu ---\n' + String(t).slice(0, n) + '\n-------------');
if (CAS.includes('texte')) { const b = await mission('texte', TEXTE); if (b) { b.juste = ['affiche', 'voisin', 'lundi'].filter(x => b.livrable.toLowerCase().includes(x)).length + '/3'; montrer(b.livrable); } }
if (CAS.includes('fonction')) { const b = await mission('fonction', FONCTION); if (b) { for (const [k, x] of appels.slice(-b.appels).entries()) montrer(`réponse ${k + 1} du cerveau :\n${x.reponse || ''}`, 1500); for (const t of b.mission.tours || []) montrer(`essai ${t.n} : ${t.phrase}\n${t.sortie}`, 900); b.dit = b.mission.code?.verdict?.phrase || ''; b.juste = [b.livrable, ...(b.mission.etapes || []).map(e => e.resultat)].map(examinerFonction).sort((x, y) => parseInt(y) - parseInt(x))[0]; montrer(b.livrable, 2600); } }
if (CAS.includes('projet')) for (const t of TACHES) {
  rmSync(projet, { recursive: true, force: true }); mkdirSync(projet); ecrireProjet(projet);
  const b = await mission('projet : ' + t.nom, t.dit, { projet: 'boutique' }); if (!b) continue;
  console.log('   ' + String(b.mission.etapes?.[0]?.resultat || '').replace(/\n/g, '\n   '));
  for (const [k, x] of appels.slice(-b.appels || appels.length).entries()) { let t = x.reponse || ''; try { t = JSON.parse(t).reponse || t; } catch { /* du texte */ } montrer(`réponse ${k + 1} du cerveau :\n${t}`, 1500); }
  for (const t of b.mission.tours || []) montrer(`essai ${t.n} : ${t.phrase}\n${t.sortie}`, 900);
  const code = b.mission.code; if (code?.pret) { const r = await api(`agents/mission/${b.mission.id}/appliquer`, {}); b.applique = r.message || r.erreur; }
  writeFileSync(join(projet, 'examen.test.mjs'), t.examen); const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'examen.test.mjs'], { cwd: projet, encoding: 'utf8', timeout: 60e3 });
  const n = k => Number(new RegExp(`^# ${k} (\\d+)`, 'm').exec(r.stdout)?.[1] || 0); b.juste = `${n('pass')}/${n('tests')}`; b.dit = code?.verdict?.etat || '';
  console.log(`   examen caché : ${b.juste} · Léo dit : ${code?.verdict?.phrase || '(rien)'} · ${b.applique || 'pas mis dans le projet'}`); for (const x of code?.fichiers || []) montrer(`${x.chemin}\n${x.apercu || ''}`, 900);
}
leo.kill();
console.log('\nBILAN'); for (const b of bilans) console.log(`  ${b.nom.padEnd(34)} ${s(b.total)} s · ${String(b.appels).padStart(2)} questions · ${b.statut} · juste ${b.juste ?? '?'}${b.dit ? ' · Léo dit « ' + b.dit + ' »' : ''}`);
if (arg('resultat')) writeFileSync(String(arg('resultat')), JSON.stringify({ racine: RACINE, modele: MODELE, carte: CARTE, bilans }, null, 1));
passePlat.close(); for (const d of [dossier, projet]) try { rmSync(d, { recursive: true, force: true }); } catch { /* Windows : encore ouvert */ }
setTimeout(() => process.exit(0), 300);
