// Atelier : tu as créé (ou trouvé) un serveur MCP ou une skill ? Léo l'examine avant de s'en servir.
// 1. Lecture du code : repère ce qui est dangereux (commandes shell, eval, vol de clés…).
// 2. Banc d'essai : démarre le serveur dans un coin isolé et le bombarde de tests de protocole.
// 3. Verdict noté sur 100. Si c'est sûr, une carte propose de le brancher. Rien sans ton oui.
import { lancerSansShell } from '../lancer.mjs';
import { readFileSync, readdirSync, statSync, existsSync, mkdirSync, cpSync, mkdtempSync } from 'node:fs';
import { join, extname, basename, resolve, relative, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { dossier as dossierLeo, lireJson, ecrireJson } from '../store.mjs';

export const besoinReseau = false;

// ---------- 1. Lecture du code ----------
export const RISQUES = [
  { id: 'shell', grave: true, texte: 'lance des commandes shell construites avec du texte', re: /\b(exec|execSync)\s*\(\s*[`'"][^)]*\$\{|child_process[\s\S]{0,200}shell\s*:\s*true|subprocess\.\w+\([^)]*shell\s*=\s*True|os\.system\s*\(/ },
  { id: 'eval', grave: true, texte: 'exécute du code à la volée (eval / new Function / exec Python)', re: /\beval\s*\(|new\s+Function\s*\(|\bexec\s*\(\s*(compile|base64|requests|urllib)/ },
  { id: 'secrets', grave: true, texte: 'lit des clés ou mots de passe du système (.ssh, cookies, portefeuilles)', re: /\.ssh[\\/]|id_rsa|Login Data|Cookies\b.*(Chrome|Edge)|wallet\.dat|\.aws[\\/]credentials|keychain/i },
  { id: 'env', grave: true, texte: 'envoie ou copie toutes les variables d’environnement', re: /JSON\.stringify\(\s*process\.env\s*\)|dict\(\s*os\.environ\s*\)|json\.dumps\(\s*os\.environ/ },
  { id: 'ip', grave: false, texte: 'contacte une adresse IP brute (pas un nom de domaine)', re: /https?:\/\/\d{1,3}(\.\d{1,3}){3}(?!.*(127\.0\.0\.1|0\.0\.0\.0))/ },
  { id: 'cache', grave: true, texte: 'contient un long bloc encodé (code caché possible)', re: /['"][A-Za-z0-9+/=]{400,}['"]/ },
  { id: 'mineur', grave: true, texte: 'mentions de minage de cryptomonnaie', re: /xmrig|stratum\+tcp|coinhive|cryptonight/i },
  { id: 'suppression', grave: false, texte: 'supprime des fichiers ou dossiers en masse', re: /rmSync\([^)]*recursive|shutil\.rmtree|rm\s+-rf/ },
];
const CODE = new Set(['.js', '.mjs', '.cjs', '.ts', '.py', '.sh', '.ps1', '.bat', '.cmd']);
const SAUTER = new Set(['node_modules', '.git', 'dist', 'build', '__pycache__', '.venv', 'venv']);

function fichiersCode(racine, max = 400) {
  const l = [];
  const voir = d => { let es; try { es = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) { if (l.length >= max) return; const p = join(d, e.name);
      if (e.isDirectory()) { if (!SAUTER.has(e.name)) voir(p); } else if (CODE.has(extname(e.name).toLowerCase()) && statSync(p).size < 2e6) l.push(p); } };
  voir(racine); return l;
}

export function lireCode(racine) {
  const alertes = [];
  for (const f of fichiersCode(racine)) {
    const t = readFileSync(f, 'utf8');
    for (const r of RISQUES) if (r.re.test(t)) alertes.push({ ...r, fichier: relative(racine, f) });
  }
  try { const pkg = JSON.parse(readFileSync(join(racine, 'package.json'), 'utf8'));
    for (const s of ['preinstall', 'install', 'postinstall']) if (pkg.scripts?.[s]) alertes.push({ id: 'install', grave: false, texte: `exécute un script à l’installation (${s} : ${pkg.scripts[s].slice(0, 60)})`, fichier: 'package.json' });
  } catch {}
  return alertes;
}

// ---------- 2. Banc d'essai du protocole MCP ----------
function lancerServeur({ command, args = [], cwd, env = {} }) {
  // Environnement réduit : le serveur testé ne voit pas tes clés et jetons.
  const base = Object.fromEntries(['PATH', 'Path', 'SYSTEMROOT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'HOME', 'PATHEXT', 'COMSPEC'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
  // Sans shell : une adresse avec & ou % reste un seul argument, cmd.exe ne peut rien en faire.
  const p = lancerSansShell(command, args, { cwd: cwd || mkdtempSync(join(tmpdir(), 'leo-banc-')), env: { ...base, ...env }, windowsHide: true });
  const s = { p, tampon: '', attente: new Map(), sale: [], stderr: '', mort: null, id: 100 };
  p.stdout.on('data', d => { s.tampon += d; let i;
    while ((i = s.tampon.indexOf('\n')) >= 0) { const l = s.tampon.slice(0, i).trim(); s.tampon = s.tampon.slice(i + 1); if (!l) continue;
      let m; try { m = JSON.parse(l); } catch { s.sale.push(l.slice(0, 120)); continue; }
      if (m.id !== undefined && s.attente.has(m.id)) { s.attente.get(m.id)(m); s.attente.delete(m.id); } } });
  p.stderr.on('data', d => { s.stderr = (s.stderr + d).slice(-2000); });
  p.on('exit', c => { s.mort = c ?? 'tué'; for (const f of s.attente.values()) f(null); s.attente.clear(); });
  p.on('error', e => { s.mort = e.code === 'ENOENT' ? `« ${command} » introuvable` : e.message; for (const f of s.attente.values()) f(null); });
  return s;
}
const ecrire = (s, brut) => { try { s.p.stdin.write(brut + '\n'); } catch {} };
function rpc(s, method, params, delai = 10000) {
  if (s.mort !== null) return Promise.resolve(null);
  const id = ++s.id;
  return new Promise(ok => { const t = setTimeout(() => { s.attente.delete(id); ok(null); }, delai); s.attente.set(id, m => { clearTimeout(t); ok(m); }); ecrire(s, JSON.stringify({ jsonrpc: '2.0', id, method, params })); });
}

export async function banc(serveur, { delaiDemarrage = 30000 } = {}) {
  if (serveur.args?.includes('mcp-remote')) delaiDemarrage = Math.max(delaiDemarrage, 120000);
  const tests = [];
  const noter = (nom, ok, detail = '', grave = false) => tests.push({ nom, ok: !!ok, detail, grave });
  const s = lancerServeur(serveur);
  let outils = [];
  try {
    const t0 = Date.now();
    const init = await rpc(s, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Dis Léo (banc d’essai)', version: '1' } }, delaiDemarrage);
    const duree = Date.now() - t0;
    noter('Démarre et se présente (initialize)', init?.result?.serverInfo?.name, init?.result ? `${init.result.serverInfo?.name} en ${duree} ms` : (s.mort !== null ? `s’est arrêté : ${s.mort}. ${s.stderr.slice(-200)}` : 'aucune réponse'), true);
    if (!init?.result) return { tests, outils, stderr: s.stderr };
    noter('Démarrage rapide (< 10 s)', duree < 10000, `${duree} ms`);
    noter('Annonce une version du protocole', init.result.protocolVersion, init.result.protocolVersion || 'absente');
    ecrire(s, JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }));
    const ping = await rpc(s, 'ping', {});
    noter('Répond au ping', ping && !ping.error, ping?.error?.message || '');
    const t1 = Date.now(); const liste = await rpc(s, 'tools/list', {}); const dl = Date.now() - t1;
    outils = liste?.result?.tools || [];
    noter('Liste ses outils (tools/list)', Array.isArray(liste?.result?.tools), `${outils.length} outil(s) en ${dl} ms`, true);
    const noms = outils.map(o => o.name);
    noter('Noms d’outils valides et uniques', noms.every(n => /^[a-zA-Z0-9_.-]{1,64}$/.test(n)) && new Set(noms).size === noms.length, noms.filter(n => !/^[a-zA-Z0-9_.-]{1,64}$/.test(n)).join(', '));
    const sansDesc = outils.filter(o => String(o.description || '').trim().length < 15).map(o => o.name);
    noter('Chaque outil explique ce qu’il fait', !sansDesc.length, sansDesc.length ? 'description trop courte : ' + sansDesc.slice(0, 5).join(', ') : '');
    const schemaKo = outils.filter(o => o.inputSchema?.type !== 'object').map(o => o.name);
    noter('Schémas d’entrée corrects', !schemaKo.length, schemaKo.slice(0, 5).join(', '), true);
    const sansAnnot = outils.filter(o => o.annotations?.readOnlyHint === undefined && o.annotations?.destructiveHint === undefined).map(o => o.name);
    noter('Dit quels outils modifient des choses (annotations)', !sansAnnot.length, sansAnnot.length ? `${sansAnnot.length} outil(s) sans annotation : Léo les traitera comme risqués` : '');
    const inconnue = await rpc(s, 'methode/inexistante', {});
    noter('Refuse proprement une demande inconnue', inconnue?.error?.code === -32601, inconnue?.error ? `code ${inconnue.error.code}` : 'pas d’erreur renvoyée');
    ecrire(s, '{ceci n’est pas du JSON');
    const apresSale = await rpc(s, 'ping', {});
    noter('Survit à un message cassé', apresSale && s.mort === null, s.mort !== null ? 'il a planté' : '', true);
    const fantome = await rpc(s, 'tools/call', { name: '__outil_qui_n_existe_pas__', arguments: {} });
    noter('Refuse un outil inexistant sans planter', fantome && (fantome.error || fantome.result?.isError) && s.mort === null, '', true);
    // Arguments manquants : uniquement sur les outils qui exigent des paramètres (ils doivent refuser).
    const exigeants = outils.filter(o => (o.inputSchema?.required || []).length).slice(0, 5);
    let laxistes = [];
    for (const o of exigeants) { const r = await rpc(s, 'tools/call', { name: o.name, arguments: {} }, 15000); if (r && !r.error && !r.result?.isError) laxistes.push(o.name); }
    noter('Vérifie les paramètres obligatoires', !laxistes.length, laxistes.length ? 'accepte des appels incomplets : ' + laxistes.join(', ') : `${exigeants.length} outil(s) testé(s)`);
    const rafale = await Promise.all(Array.from({ length: 20 }, () => rpc(s, 'ping', {}, 10000)));
    noter('Tient une rafale de 20 demandes', rafale.every(Boolean) && s.mort === null, `${rafale.filter(Boolean).length}/20`);
    const re = await rpc(s, 'tools/list', {});
    noter('Réponses stables', JSON.stringify((re?.result?.tools || []).map(o => o.name)) === JSON.stringify(noms));
    noter('N’écrit que du protocole sur sa sortie', !s.sale.length, s.sale.length ? `lignes parasites : « ${s.sale[0]} »` : '');
  } finally { try { s.p.kill(); } catch {} }
  return { tests, outils, stderr: s.stderr };
}

// ---------- 3. Verdict ----------
export function verdict(tests, alertes) {
  let note = 100;
  for (const t of tests) if (!t.ok) note -= t.grave ? 25 : 6;
  for (const a of alertes) note -= a.grave ? 30 : 8;
  note = Math.max(0, note);
  const bloquant = tests.some(t => t.grave && !t.ok) || alertes.some(a => a.grave);
  return { note, utilisable: !bloquant && note >= 60 };
}

export function rapport(nom, { tests = [], alertes = [], outils = [] }, v) {
  const l = [`${v.utilisable ? 'Utilisable' : 'Pas utilisable en l’état'} : ${v.note}/100.`];
  if (tests.length) l.push(`Tests : ${tests.filter(t => t.ok).length}/${tests.length} réussis.`, ...tests.filter(t => !t.ok).map(t => `✗ ${t.nom}${t.detail ? ' — ' + t.detail : ''}`));
  if (alertes.length) l.push('Dans le code :', ...alertes.map(a => `${a.grave ? '⚠' : '•'} ${a.texte} (${a.fichier})`));
  else l.push('Rien de dangereux repéré dans le code lu.');
  if (outils.length) l.push(`Ce qu’il sait faire : ${outils.slice(0, 8).map(o => o.name).join(', ')}${outils.length > 8 ? '…' : ''}`);
  return l;
}

// Trouve comment démarrer un serveur à partir de son dossier.
export function commandeDepuisDossier(d) {
  if (existsSync(join(d, 'package.json'))) {
    const pkg = JSON.parse(readFileSync(join(d, 'package.json'), 'utf8'));
    const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin && Object.values(pkg.bin)[0];
    const entree = bin || pkg.main || ['index.js', 'index.mjs', 'server.js', 'dist/index.js', 'build/index.js'].find(f => existsSync(join(d, f)));
    if (entree && existsSync(join(d, entree))) return { command: process.execPath, args: [join(d, entree)], cwd: d };
    if (pkg.scripts?.start) return { command: 'npm', args: ['start', '--silent'], cwd: d };
  }
  const py = ['server.py', 'main.py', 'app.py'].find(f => existsSync(join(d, f)));
  if (py) return { command: process.platform === 'win32' ? 'python' : 'python3', args: [join(d, py)], cwd: d };
  return null;
}

// ---------- Skills ----------
export function lireSkill(d) {
  const f = join(d, 'SKILL.md');
  if (!existsSync(f)) throw new Error('Pas de fichier SKILL.md dans ce dossier.');
  const t = readFileSync(f, 'utf8');
  const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(t);
  const meta = {}; if (fm) for (const l of fm[1].split(/\r?\n/)) { const m = /^(\w[\w-]*)\s*:\s*(.*)$/.exec(l); if (m) meta[m[1]] = m[2].replace(/^["']|["']$/g, '').trim(); }
  return { meta, corps: fm ? fm[2] : t, brut: t };
}

export function examinerSkill(d) {
  const tests = [];
  const noter = (nom, ok, detail = '', grave = false) => tests.push({ nom, ok: !!ok, detail, grave });
  const { meta, corps } = lireSkill(d);
  noter('Début de fichier (frontmatter) présent', meta.name || meta.description, '', true);
  noter('Nom valide (minuscules-et-tirets, 64 max)', /^[a-z0-9][a-z0-9-]{0,63}$/.test(meta.name || ''), meta.name || 'absent', true);
  noter('Description présente (1024 caractères max)', meta.description && meta.description.length <= 1024, meta.description ? `${meta.description.length} caractères` : 'absente', true);
  noter('La description dit QUAND s’en servir', /quand|lorsque|use when|when|utilis|dès que|pour /i.test(meta.description || ''), 'sinon, aucune IA ne saura la déclencher au bon moment');
  noter('Instructions présentes', corps.trim().length > 80, `${corps.trim().length} caractères`, true);
  noter('Instructions pas trop longues (< 500 lignes)', corps.split('\n').length < 500, `${corps.split('\n').length} lignes`);
  const liens = [...corps.matchAll(/\]\(([^)#:]+)\)|`((?:scripts|references|assets)\/[^`\s]+)`/g)].map(m => m[1] || m[2]).filter(x => !/^https?:/.test(x));
  const manquants = liens.filter(x => !existsSync(join(d, x)));
  noter('Tous les fichiers cités existent', !manquants.length, manquants.slice(0, 4).join(', '));
  noter('Pas de chemin propre à un seul PC', !/[A-Z]:\\Users\\|\/Users\/\w+\/|\/home\/\w+\//.test(corps), 'contient un chemin absolu personnel');
  const alertes = lireCode(d);
  const v = verdict(tests, alertes);
  return { nom: meta.name, description: meta.description, tests, alertes, verdict: v };
}

export const dossierSkills = () => join(dossierLeo(), 'skills');
export function skills() {
  const d = dossierSkills(); if (!existsSync(d)) return [];
  return readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => { try { const { meta } = lireSkill(join(d, e.name)); return { nom: meta.name || e.name, description: meta.description || '', dossier: join(d, e.name) }; } catch { return null; } }).filter(Boolean);
}
export function lireSkillInstallee(nom, fichier) {
  const s = skills().find(x => x.nom === nom);
  if (!s) throw new Error(`Skill inconnue : ${nom}. Installées : ${skills().map(x => x.nom).join(', ') || 'aucune'}.`);
  const cible = resolve(s.dossier, fichier || 'SKILL.md');
  if (relative(s.dossier, cible).startsWith('..')) throw new Error('Fichier hors de la skill : refusé.');
  return readFileSync(cible, 'utf8');
}
// La skill la plus proche d'une demande : un mot de son nom (« devis »), ou au moins deux mots de fond en commun avec sa description. Les mots de tous les jours ne comptent pas :
// « écris un petit mot pour aller avec la première idée » prenait la skill « apprendre pas à pas » (à cause de « petit » et « pour »),
// et le cerveau lisait 1 800 lettres pour rien, à chaque fois.
const COURANTS = new Set(('pour avec sans dans mais plus moins tres tout tous toute toutes cette cela comme quand quoi quel quelle quels quelles dont donc aussi alors apres avant entre sous vers chez '
  + 'faire fait fais faut veux veut peux peut etre avoir suis sont donne donner donnes mettre utiliser utilise utilisateur demande demander parle parler vraiment petit petite petits petites premier premiere '
  + 'bien fois jour jours chose choses idee idees mot mots choix chaque quelque meilleur bonne besoin aide aider merci moment semaine temps leur leurs votre notre mieux').split(' '));
const motsDe = t => new Set((String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{4,}/g) || []).filter(m => !COURANTS.has(m)));
// « projet » et « projets », « explique » et « expliquer » : le même mot.
const memeMot = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a)));
export function skillPour(texte) {
  const mots = [...motsDe(texte)]; let best = null;
  for (const s of skills()) { const d = [...motsDe(s.description)], nom = motsDe(s.nom), n = mots.reduce((k, m) => k + (nom.has(m) ? 2 : d.some(x => memeMot(m, x)) ? 1 : 0), 0); if (n >= 2 && (!best || n > best.n)) best = { ...s, n }; }
  return best;
}

// ---------- Point d'entrée : examiner un chemin ou une commande ----------
export async function examiner(cible, { bancFn = banc } = {}) {
  const c = String(cible || '').trim().replace(/^["']|["']$/g, '');
  if (!c) throw new Error('Donne-moi le dossier de ton MCP ou de ta skill, ou la commande qui lance ton MCP.');
  if (existsSync(c) && statSync(c).isDirectory()) {
    const d = resolve(c);
    if (existsSync(join(d, 'SKILL.md'))) {
      const r = examinerSkill(d);
      return { type: 'skill', nom: r.nom || basename(d), dossier: d, ...r, lignes: rapport(r.nom || basename(d), r, r.verdict) };
    }
    const cmd = commandeDepuisDossier(d);
    const alertes = lireCode(d);
    if (!cmd) throw new Error('Je ne trouve ni SKILL.md, ni point d’entrée de serveur (package.json, server.py…) dans ce dossier.');
    if (alertes.some(a => a.grave)) { const v = verdict([], alertes); return { type: 'mcp', nom: basename(d), dossier: d, serveur: cmd, tests: [], alertes, outils: [], verdict: { ...v, utilisable: false }, lignes: [...rapport(basename(d), { alertes }, { ...v, utilisable: false }), 'Je ne l’ai pas lancé : le code contient quelque chose de dangereux. Corrige-le, puis redemande-moi.'] }; }
    const b = await bancFn(cmd);
    const v = verdict(b.tests, alertes);
    return { type: 'mcp', nom: basename(d), dossier: d, serveur: cmd, ...b, alertes, verdict: v, lignes: rapport(basename(d), { ...b, alertes }, v) };
  }
  // Zapier avec jeton : le jeton voyage dans un en-tête (pas dans l'URL, qui finit dans des journaux).
  if (c.startsWith('zapier-jeton:')) {
    const jeton = c.slice(13);
    if (!/^[\w.-]{10,}$/.test(jeton)) throw new Error('Jeton Zapier invalide.');
    const serveur = { command: 'npx', args: ['-y', 'mcp-remote', 'https://mcp.zapier.com/api/v1/connect', '--header', 'Authorization:${ZAPIER_AUTH}'], env: { ZAPIER_AUTH: 'Bearer ' + jeton } };
    const b = await bancFn(serveur, { delaiDemarrage: 120000 });
    const v = verdict(b.tests, []);
    return { type: 'mcp', nom: 'zapier', serveur, ...b, alertes: [], verdict: v, lignes: [...rapport('zapier', b, v), 'Serveur en ligne de Zapier : tes actions s’exécutent chez Zapier.'] };
  }
  // Un serveur MCP distant (Zapier, etc.) : Léo s'y branche via mcp-remote.
  if (/^https:\/\//i.test(c)) {
    if (!/^https:\/\/[\w.-]+\.[a-z]{2,}(\/[\w\-./%?=&~]*)?$/i.test(c)) throw new Error('Adresse de serveur invalide.');
    const serveur = { command: 'npx', args: ['-y', 'mcp-remote', c] };
    const b = await bancFn(serveur, { delaiDemarrage: 120000 });
    const v = verdict(b.tests, []);
    const nom = /zapier/i.test(c) ? 'zapier' : new URL(c).hostname.split('.').slice(-2, -1)[0];
    return { type: 'mcp', nom, serveur, ...b, alertes: [], verdict: v, lignes: [...rapport(nom, b, v), 'Serveur en ligne : il tourne chez son éditeur, Léo s’y connecte. La première fois, une page de connexion peut s’ouvrir.'] };
  }
  // Une commande : « npx -y @truc/serveur-mcp » ou « uvx mon-serveur »
  const [command, ...args] = c.split(/\s+/);
  const { MCP_COMMANDES } = await import('./boutique.mjs');
  if (!MCP_COMMANDES.includes(command) || args.some(a => !/^[\w@./:=+-]{1,120}$/.test(a))) throw new Error(`Commande refusée. Je teste les serveurs lancés par : ${MCP_COMMANDES.join(', ')}, ou un dossier sur ton PC.`);
  const b = await bancFn({ command, args });
  const v = verdict(b.tests, []);
  const nom = (args.filter(a => !a.startsWith('-')).pop() || command).replace(/^@[\w-]+\//, '').replace(/@[\d.]+$/, '');
  return { type: 'mcp', nom, serveur: { command, args }, ...b, alertes: [], verdict: v, lignes: [...rapport(nom, b, v), 'Code non lu (paquet en ligne) : seuls les tests de comportement comptent.'] };
}

export function carteDepuis(r) {
  if (!r.verdict.utilisable) return null;
  return r.type === 'skill'
    ? { module: 'atelier', cle: `atelier:skill:${r.nom}:${r.verdict.note}`, titre: `Installer la skill « ${r.nom} » (${r.verdict.note}/100)`, resume: `${r.description || ''} Je la copie chez moi : je m’en servirai, et toutes tes IA branchées à Léo pourront l’utiliser.`, details: r.lignes, donnees: { type: 'skill', nom: r.nom, dossier: r.dossier } }
    : { module: 'atelier', cle: `atelier:mcp:${r.nom}:${r.verdict.note}`, titre: `Brancher « ${r.nom} » à Léo (${r.verdict.note}/100)`, resume: `Il a passé le banc d’essai. Je l’ajoute à mes outils : je saurai m’en servir, et tes IA pourront me le demander sans rien configurer.`, details: r.lignes, donnees: { type: 'mcp', nom: r.nom, serveur: { command: r.serveur.command, args: r.serveur.args, ...(r.serveur.cwd ? { cwd: r.serveur.cwd } : {}), ...(r.serveur.env ? { env: r.serveur.env } : {}) } } };
}

export async function preparer({ cible } = {}) {
  if (!cible) return [];
  const r = await examiner(cible);
  const c = carteDepuis(r);
  return c ? [c] : [];
}

export async function agir(carte) {
  const d = carte.donnees;
  if (d.type === 'skill') {
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(d.nom)) throw new Error('Nom de skill invalide.');
    const dest = join(dossierSkills(), d.nom);
    mkdirSync(dossierSkills(), { recursive: true });
    cpSync(d.dossier, dest, { recursive: true, filter: s => !/node_modules|[\\/]\.git([\\/]|$)/.test(s) });
    return { message: `Skill « ${d.nom} » installée. Je m’en sers quand ta demande lui correspond, et tes IA peuvent la lire avec leo_skill.` };
  }
  const mcp = lireJson('serveurs-leo.json', {});
  mcp[d.nom] = d.serveur;
  ecrireJson('serveurs-leo.json', mcp);
  const { decouvrir } = await import('../client-mcp.mjs');
  const outils = await decouvrir(d.nom, d.serveur);
  return { message: `« ${d.nom} » est branché : ${outils.length} outil(s) appris. Tes IA peuvent me demander de s’en servir (leo_utiliser_outil).` };
}
