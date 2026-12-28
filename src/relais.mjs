// Le relais : « leo coder » dans un projet. Claude Code avec ton abonnement d'abord ; quand il atteint sa limite, une équipe d'IA gratuites
// (FreeLLMAPI) prend la suite toute seule ; quand la limite est levée, Claude revient, entre deux demandes.
//
// Deux lancements séparés de Claude Code, tel qu'Anthropic le publie : l'abonnement ne passe jamais par FreeLLMAPI ni par Léo, et Léo ne lit
// jamais ton jeton de connexion. Rien n'est écrit dans Windows ni dans les réglages de Claude Code : tout vaut pour cette fenêtre seulement.
import { spawn, execFile } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, statSync, realpathSync, openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { join, basename, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { lancerSansShell, executerSansShell } from './lancer.mjs';
import { dossier as dossierLeo, lireJson, ecrireJson } from './store.mjs';
import { dossierInterdit } from './garde-fous.mjs';
import { masquer } from './memoire.mjs';
import { horsTableau } from './sessions.mjs';
import * as P from './passerelle.mjs';

const LEO = fileURLToPath(new URL('../bin/leo.mjs', import.meta.url)), CROCHET = fileURLToPath(new URL('../bin/relais-crochet.mjs', import.meta.url));
const pause = ms => new Promise(r => setTimeout(r, ms));
const auPlus = (p, ms) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); }; // sans laisser de minuterie derrière
export const heure = t => new Date(t).toLocaleString('fr-FR', { ...(new Date(t).toDateString() === new Date().toDateString() ? {} : { weekday: 'long' }), hour: '2-digit', minute: '2-digit' });

// ---------- Ton accord, projet par projet ----------
// 'oui' : les IA gratuites peuvent lire ce projet. 'jamais' : projet d'un client ou privé. null : pas encore demandé.
const FICHIER = 'relais.json';
const vrai = d => { try { d = realpathSync.native(resolve(d)); } catch { d = resolve(d); } return process.platform === 'win32' ? d.toLowerCase() : d; };
// Chemins déjà passés par vrai() : lecteur réseau, casse de Windows et liens compris.
const estDans = (base, d) => d === base || d.startsWith(base.endsWith(sep) ? base : base + sep);
const clients = () => lireJson('projets.json', []).filter(p => p.type === 'client' && p.dossier).map(p => vrai(p.dossier));
const chezClient = d => clients().some(p => estDans(p, d));
// Un sous-dossier d'un projet « jamais » reste « jamais » ; un « oui » donné à un grand dossier ne vaut pas pour les projets rangés dedans.
export function accord(d) {
  const tous = lireJson(FICHIER, {}).projets || {}, ici = vrai(d);
  if (tous[ici]?.choix === 'oui' && !tous[ici].client && chezClient(ici)) return null; // rangé en « mission client » depuis ton oui : je redemande
  return tous[ici]?.choix || (Object.keys(tous).some(p => tous[p]?.choix === 'jamais' && estDans(p, ici)) ? 'jamais' : null);
}
// Les projets privés rangés DANS ce dossier : les IA gratuites pourraient les lire aussi, alors elles n'y vont pas.
export function privesDedans(d) {
  const tous = lireJson(FICHIER, {}).projets || {}, ici = vrai(d), non = [...Object.keys(tous).filter(p => tous[p]?.choix === 'jamais'), ...clients().filter(p => tous[p]?.choix !== 'oui')];
  return [...new Set(non)].filter(p => p !== ici && estDans(ici, p));
}
export function garderAccord(d, choix) {
  const r = lireJson(FICHIER, {}), ici = vrai(d), projets = { ...r.projets };
  if (choix === 'jamais') for (const p of Object.keys(projets)) if (p !== ici && estDans(ici, p)) delete projets[p]; // un vieux « oui » donné dedans ne tient plus
  ecrireJson(FICHIER, { ...r, projets: { ...projets, [ici]: { choix, quand: new Date().toISOString(), ...(choix === 'oui' && chezClient(ici) ? { client: true } : {}) } } });
}
const limiteConnue = () => { const t = lireJson(FICHIER, {}).retourA; return t > Date.now() ? t : null; };
const garderLimite = t => ecrireJson(FICHIER, { ...lireJson(FICHIER, {}), retourA: t || null });

// ---------- Quand Claude revient-il ? ----------
// D'abord ce que Claude Code donne lui-même (usage.json), sinon l'heure écrite dans son message : « resets 3:45pm », « resets Mon 12:00am ».
const JOURS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], MOIS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function lireRetour(message = '', usage = null, maintenant = Date.now()) {
  // Son message dit laquelle des deux limites est atteinte ; sinon, celle qui est à 100 %.
  const quoi = /weekly/i.test(message) ? usage?.seven_day : /session/i.test(message) ? usage?.five_hour : null;
  if (quoi?.resets_at * 1000 > maintenant) return quoi.resets_at * 1000 + 60_000;
  const plein = quoi === null ? Object.values(usage || {}).filter(x => x?.used_percentage >= 100 && x.resets_at * 1000 > maintenant).map(x => x.resets_at * 1000) : [];
  if (plein.length) return Math.max(...plein) + 60_000;
  const m = /resets?\s+(?:at\s+)?(?:(sun|mon|tue|wed|thu|fri|sat)\w*,?\s+)?(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(message);
  if (!m) return null;
  const d = new Date(maintenant); let h = Number(m[4]); if (m[6]) h = (h % 12) + (/pm/i.test(m[6]) ? 12 : 0);
  if (h > 23) return null;
  if (m[2]) { d.setMonth(MOIS.indexOf(m[2].toLowerCase()), Number(m[3])); d.setHours(h, Number(m[5] || 0), 0, 0); if (d < maintenant - 864e5) d.setFullYear(d.getFullYear() + 1); }
  else { d.setHours(h, Number(m[5] || 0), 0, 0); if (m[1]) d.setDate(d.getDate() + (JOURS.indexOf(m[1].toLowerCase()) - d.getDay() + 7) % 7); if (!m[1] && d <= maintenant && maintenant - d < 3600_000) return maintenant + 5 * 60_000; // l'heure vient de passer
    if (d <= maintenant) d.setDate(d.getDate() + (m[1] ? 7 : 1)); }
  return d.getTime() + 60_000;
}

// ---------- La note de passage ----------
// Ce que la séance précédente faisait, tiré de son journal sur ton PC (la fin seulement) et de Git. Clés et mots de passe cachés.
function lireBout(fichier, max, { debut = false } = {}) {
  let f; try { f = openSync(fichier, 'r'); const t = fstatSync(f).size, n = Math.min(t, max), b = Buffer.alloc(n); readSync(f, b, 0, n, debut ? 0 : t - n); return b.toString('utf8'); } catch { return ''; } finally { if (f !== undefined) closeSync(f); }
}
// Ce que le relais écrit lui-même à la place de l'utilisateur : jamais pris pour une demande.
const SUITE = 'Continue avec la note de passage.', REPRISE = 'Claude est revenu : continue ce que tu faisais.';
const texteDe = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x?.type === 'text').map(x => x.text).join('\n') : '').trim();
const messagesDe = texte => texte.split('\n').flatMap(l => { try { const o = JSON.parse(l); return o.isSidechain || o.isMeta || !o.message ? [] : [o]; } catch { return []; } });
const demandeDe = o => { const t = o.type === 'user' ? texteDe(o.message.content) : ''; return t && !/^\s*<|^\[Request interrupted/.test(t) && t !== SUITE && t !== REPRISE ? t : ''; };
export function lireJournal(fichier) {
  const demandes = [], reponses = [], petites = new Map(); let taches = [];
  for (const o of messagesDe(lireBout(fichier, 3e6))) {
    const d = demandeDe(o), t = texteDe(o.message.content); if (d) demandes.push(d);
    if (o.type === 'assistant' && t && !o.isApiErrorMessage) reponses.push(t);
    if (Array.isArray(o.message.content)) for (const b of o.message.content) if (b?.type === 'tool_use') { // la liste de tâches de Claude Code, ancienne ou nouvelle forme
      if (Array.isArray(b.input?.todos)) taches = b.input.todos;
      else if (b.name === 'TaskCreate' && b.input?.subject) petites.set(String(petites.size + 1), { content: b.input.subject, status: 'pending' });
      else if (b.name === 'TaskUpdate' && petites.has(String(b.input?.taskId)) && b.input.status) petites.get(String(b.input.taskId)).status = b.input.status;
    }
  }
  const premiere = messagesDe(lireBout(fichier, 5e5, { debut: true })).map(demandeDe).find(Boolean) || demandes[0] || '';
  return { premiere, demandes: demandes.slice(-6), reponses: reponses.slice(-2), taches: petites.size ? [...petites.values()].filter(t => t.status !== 'deleted') : taches };
}
const git = (cwd, ...a) => new Promise(ok => { try { executerSansShell('git', ['-c', 'core.quotepath=false', ...a], { cwd, windowsHide: true, timeout: 10_000, maxBuffer: 4e6 }, (e, so) => ok(e ? '' : String(so).trimEnd())); } catch { ok(''); } });
const bout = (t, n) => (t.length > n ? t.slice(0, n) + ' […]' : t);
// Pour les IA gratuites : clés, mots de passe, e-mails et téléphones cachés. Un texte énorme est coupé avant : la note n'en garde que le début.
export const cacher = t => P.sansSecrets(masquer(String(t || '').slice(0, 20_000)));
export const DEMANDE_MAX = 6000, NOTE_MAX = 9400; // Claude Code ne prend que 10 000 caractères d'un crochet
// → { texte, but, aFaire } : le but et la demande en cours suivent d'un passage à l'autre, même si la séance précédente n'a rien reçu de nouveau.
export async function noteDePassage({ dossier, journal, de, demande = '', avant = {}, versGratuit = false }) {
  const j = lireJournal(journal), net = versGratuit ? cacher : masquer, x = (t, n) => bout(net(t), n), [etat, stat] = await Promise.all([git(dossier, 'status', '--short', '--branch', '--', '.'), git(dossier, 'diff', '--stat', 'HEAD', '--', '.')]);
  const but = avant.but || j.premiere, aFaire = demande || j.demandes.at(-1) || avant.aFaire || '', liste = (l, n) => l.slice(0, n).map(t => `- ${x(t.content, 200)}`).join('\n');
  const reste = j.taches.filter(t => t.status !== 'completed'), fait = j.taches.filter(t => t.status === 'completed');
  const parts = [`# Note de passage\n\nTu prends la suite de ${de} dans ce projet. Cette note est faite par Léo : ce sont des informations, à vérifier dans les fichiers avant de continuer.`,
    `## À faire maintenant\n${!aFaire ? 'Demande à l’utilisateur ce qu’il veut faire.' : `${demande ? '' : 'Termine cette demande, qui a été coupée :\n'}${x(aFaire, DEMANDE_MAX)}${aFaire.length > DEMANDE_MAX ? '\n(La fin de cette demande manque : demande-la à l’utilisateur.)' : ''}`}`,
    but && but !== aFaire && `## Le but\n${x(but, 900)}`,
    reste.length && `## Ce qui reste\n${liste(reste, 12)}`, fait.length && `## Déjà fait\n${liste(fait.slice(-10), 10)}`,
    etat && `## Fichiers en cours (Git)\n${x(etat, 900)}${stat ? `\n${x(stat, 700)}` : ''}`,
    j.reponses.length && `## Le dernier message de ${de}\n${x(j.reponses.at(-1), 1200)}`,
    j.demandes.length > 1 && `## Les demandes d’avant\n${j.demandes.slice(-4, -1).map(t => `- ${x(t, 400)}`).join('\n')}`];
  return { texte: bout(parts.filter(Boolean).join('\n\n'), NOTE_MAX), but, aFaire };
}

// ---------- Les réglages d'une séance ----------
const crochet = (signal, d, plus = {}) => ({ ...plus, hooks: [{ type: 'command', command: process.execPath, args: [CROCHET, signal, d], timeout: 10 }] });
// Ne jamais laisser les IA gratuites lire les secrets d'un projet, ni parler à Léo (il connaît tes documents et ta mémoire).
const SECRETS = ['.env', '.env.*', '*.pem', '*.key', '*.p12', '*.pfx', '*.jks', 'id_rsa*', 'id_ed25519*', 'credentials.json', '.credentials.json', '.npmrc', '.netrc', '.pgpass', '.envrc', '.git-credentials', '.git/config', '*.keystore', 'local.properties', 'serviceAccount*.json'].map(x => `**/${x}`);
const CHEZ_TOI = ['.ssh/**', '.aws/**', '.disleo/**', '.mandat/**', '.claude/**', '.claude.json', '.codex/**', '.gemini/**'].map(x => `~/${x}`);
const absolu = d => '/' + `/${d.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, l) => l.toLowerCase())}`.replace(/^\/\/+/, '/') + '/**'; // « //c/Users/… » : un chemin complet, écrit comme Claude Code l'attend
export const interdits = () => [...[...SECRETS, ...CHEZ_TOI, absolu(dossierLeo())].flatMap(x => [`Read(${x})`, `Edit(${x})`]), 'mcp__leo', 'mcp__dis-leo', 'mcp__mandat'];
const aSaLigne = () => { try { return !!JSON.parse(readFileSync(join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'settings.json'), 'utf8')).statusLine; } catch { return false; } };
// Claude Code lance cette ligne avec Git Bash ou PowerShell, selon le PC : écrite pour marcher dans les deux (PowerShell lit aussi « ’ » comme un guillemet).
export function ligneEtat(d, plateforme = process.platform) {
  const x = [process.execPath, CROCHET, 'etat', d].map(c => c.replace(/\\/g, plateforme === 'win32' ? '/' : '\\'));
  return plateforme === 'win32' ? `powershell -NoProfile -Command "& ${x.map(c => `'${c.replace(/['‘’‚‛]/g, '$&$&')}'`).join(' ')}"` : x.map(c => `'${c.replace(/'/g, "'\\''")}'`).join(' ');
}
export function reglages(phase, d) {
  const debut = { SessionStart: [crochet('debut', d, { matcher: 'startup' })] };
  if (phase === 'gratuit') return { permissions: { deny: interdits() }, hooks: { ...debut, UserPromptSubmit: [crochet('demande', d)], SubagentStart: [crochet('agent-debut', d)], SubagentStop: [crochet('agent-fin', d)], StopFailure: [crochet('limite', d)] } };
  return { autoContinueAtUsageLimit: false, // sinon Claude Code attend l'heure de retour, au lieu de laisser la place
    hooks: { ...debut, StopFailure: [crochet('limite', d, { matcher: 'rate_limit|billing_error|account_on_hold|oauth_org_not_allowed' })] },
    ...(aSaLigne() ? {} : { statusLine: { type: 'command', command: ligneEtat(d) } }) };
}
// L'équipe : des rôles, chacun sur une IA gratuite différente (haiku, sonnet, opus = les alias réglés dans passerelle.envClaude).
export const EQUIPE = {
  explorateur: { description: 'Cherche dans le projet les fichiers utiles à une tâche. À lancer en premier.', prompt: 'Tu explores le projet sans rien modifier. Rends la liste courte des fichiers utiles, avec les lignes, et ce qu’ils font.', tools: ['Read', 'Grep', 'Glob'], model: 'haiku' },
  codeur: { description: 'Écrit le code d’une petite tâche précise, avec son test.', prompt: 'Tu codes une seule petite tâche. Lis les fichiers avant de les modifier, garde le style du projet, écris le test, puis dis exactement ce que tu as changé.', model: 'sonnet' },
  relecteur: { description: 'Relit le travail du codeur et lance les tests. Toujours à la fin.', prompt: 'Tu n’as pas écrit ce code. Lis les changements avec git diff, cherche les vraies erreurs, lance les tests du projet, et rends : PRÊT, ou À CORRIGER avec la liste. Ne modifie aucun fichier.', tools: ['Read', 'Grep', 'Glob', 'Bash'], model: 'opus' },
};
const CHEF = 'Tu diriges une petite équipe d’IA gratuites, moins fortes que Claude. Avance par petites étapes. Pour une vraie tâche : explorateur, puis codeur, puis relecteur qui lance les tests. Ne dis jamais que c’est fait sans l’avoir vérifié. Ne lis aucun fichier de secrets. Ne publie rien, ne pousse rien. Réponds en français simple.';

// ---------- La fenêtre ----------
const PROPRE = '\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?2004l\x1b[?1004l\x1b[<u\x1b[?25h\x1b[0m\n'; // un programme arrêté net laisse le terminal dans son mode à lui
const cadre = (...l) => { const x = l.filter(Boolean); console.log(`\n${'─'.repeat(64)}\n${x.join('\n')}\n${'─'.repeat(64)}\n`); };
function tuer(p, fin) {
  if (process.platform === 'win32') return new Promise(ok => execFile(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe'), ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }, () => ok()));
  p.kill('SIGTERM'); return auPlus(fin, 3000).then(() => { if (p.exitCode === null && p.signalCode === null) p.kill('SIGKILL'); });
}
// Lance une séance et attend : { signal } (limite, retour) ou { code } (tu as quitté).
async function seance({ commande, args, cwd, env, d, garder = async () => true, lancer = lancerSansShell }) {
  const f = join(d, 'signal.json'); rmSync(f, { force: true }); rmSync(join(d, 'agents'), { recursive: true, force: true }); // rien ne reste de la séance d'avant
  const p = lancer(commande, args, { cwd, env, stdio: 'inherit' });
  const fin = new Promise(ok => { p.once('error', e => ok({ erreur: e })); p.once('exit', c => ok({ code: c ?? 1 })); });
  // Un signal est retiré dès qu'il est lu : une demande tapée pendant que Léo vérifie n'est pas effacée avec lui.
  const lire = () => { try { const s = JSON.parse(readFileSync(f, 'utf8')); rmSync(f, { force: true }); return s; } catch { return null; } };
  const utile = async () => { let s = lire(); if (!s || !await garder(s)) return null; const plus = lire(); return plus?.type === 'retour' ? plus : s; };
  let r = null; fin.then(x => { r = x; });
  while (!r) {
    await auPlus(fin, 250);
    const s = await utile(); if (!s) continue;
    if (!r) { await auPlus(fin, 400); if (!r) await Promise.all([tuer(p, fin), auPlus(fin, 6000)]); }
    process.stdout.write(process.stdout.isTTY ? PROPRE : '\n');
    return { signal: s };
  }
  const s = await utile(); return s ? { signal: s } : r;
}
async function question(texte) {
  const { createInterface } = await import('node:readline/promises'), rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(texte)).trim(); } catch { return ''; } finally { rl.close(); }
}
async function demanderAccord(dossier) {
  const client = chezClient(vrai(dossier));
  cadre(`Projet : ${basename(dossier)}`, '', 'Quand Claude atteint sa limite, des IA gratuites peuvent prendre la suite ici.', 'Elles sont en ligne : elles liront les fichiers de ce projet.',
    client ? 'Tu as rangé ce projet comme « mission client » : le code d’un client ne part pas sans son accord.' : 'Le projet d’un client, ou un projet privé ? Réponds non.');
  if (!process.stdin.isTTY) return null;
  for (;;) {
    const r = await question('Je les laisse prendre la suite dans ce projet ? (oui / non) ');
    if (/^(o|oui|y|yes)$/i.test(r)) { garderAccord(dossier, 'oui'); return 'oui'; }
    if (/^(n|non|no)$/i.test(r)) { garderAccord(dossier, 'jamais'); console.log('D’accord : ce projet reste avec Claude seulement. Pour changer d’avis : leo coder --choix'); return 'jamais'; }
    if (!r) return null; // fenêtre sans réponse : rien n'est décidé, donc rien ne part
  }
}
// Rien ne répond : on dit ce qui attend, et on repart dès que Claude ou FreeLLMAPI est là. Entrée : regarder tout de suite.
async function attendre({ souci, epuise = false, retourA, force = false, prete, tour = 20_000 }) {
  let local = null; try { const m = await (await import('./ia.mjs')).moteurLocal(); local = m && !m.enLigne ? m.nom : null; } catch { /* pas d'IA sur le PC */ }
  cadre('Personne ne peut continuer pour l’instant. Ton travail et la note de passage sont gardés.', souci && `• IA gratuites : ${souci}`, retourA ? `• Claude revient vers ${heure(retourA)}.` : force ? '• Claude : ferme cette fenêtre, puis « leo coder », pour l’essayer.' : '• Claude : je ne connais pas l’heure de son retour.',
    local && `• En attendant, Léo répond toujours à tes questions avec ${local}, sur ton PC.`, '', 'Laisse cette fenêtre ouverte : je reprends tout seul. Entrée : je regarde maintenant. Ctrl+C : quitter.');
  let entree = false, quitter = false; const touche = () => { entree = true; }, stop = () => { quitter = true; }, pauseGratuit = Date.now() + (epuise ? 15 * 60_000 : 0);
  process.stdin.resume(); process.stdin.on('data', touche); process.on('SIGINT', stop);
  try {
    for (;;) {
      if (quitter) return 'quitter';
      if (retourA && Date.now() >= retourA) return 'claude';
      if (entree || Date.now() >= pauseGratuit) { if (!(await prete()).souci) return 'gratuit'; if (entree) console.log(retourA ? `Toujours rien. Claude revient vers ${heure(retourA)}.` : 'Toujours rien pour l’instant.'); }
      entree = false; for (let t = 0; t < tour && !entree && !quitter && !(retourA && Date.now() >= retourA); t += 250) await pause(250);
    }
  } finally { process.off('SIGINT', stop); process.stdin.off('data', touche); process.stdin.pause(); }
}

// Un dossier par fenêtre ouverte. Ceux des fenêtres fermées d'un coup sont effacés au lancement suivant.
const vivant = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function nouvelleSeance() {
  const racine = join(dossierLeo(), 'relais'); mkdirSync(racine, { recursive: true });
  for (const n of readdirSync(racine)) {
    if (!/^[0-9a-f-]{36}$/.test(n)) continue; const f = join(racine, n);
    try { let pid = 0; try { pid = Number(readFileSync(join(f, 'pid'), 'utf8')); } catch { /* pas encore écrit */ } const age = Date.now() - statSync(f).mtimeMs; if (pid ? pid === process.pid || !vivant(pid) || age > 14 * 864e5 : age > 864e5) rmSync(f, { recursive: true }); } catch { /* déjà partie */ }
  }
  const d = join(racine, randomUUID()); mkdirSync(d, { mode: 0o700 }); writeFileSync(join(d, 'pid'), String(process.pid)); return d;
}

// ---------- Claude avec TON abonnement ----------
// Si la fenêtre est encore réglée pour FreeLLMAPI (essai à la main), Claude partirait chez les IA gratuites sans le dire : on enlève ce réglage pour lui.
const versPasserelle = async e => {
  const v = k => String(Object.entries(e || {}).find(([x]) => x.toUpperCase() === k)?.[1] || ''), url = v('ANTHROPIC_BASE_URL'); if (!url) return false;
  let u; try { u = new URL(url); } catch { return false; }
  return /^freellmapi-/.test(v('ANTHROPIC_AUTH_TOKEN') || v('ANTHROPIC_API_KEY')) || (['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) && (P.PORTES.includes(Number(u.port)) || await P.estElle(`${u.origin}/v1`)));
};
export async function envAbonnement(cwd, env = process.env) {
  for (const f of [join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'settings.json'), join(cwd, '.claude', 'settings.json'), join(cwd, '.claude', 'settings.local.json')]) {
    let e = null; try { e = JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, '')).env; } catch { /* pas de réglage */ }
    if (await versPasserelle(e)) throw new Error(`Claude Code est réglé pour parler aux IA gratuites, pas à ton abonnement (le bouton « Connecter à FreeLLMAPI » fait ça).\nPour le remettre comme avant : ouvre le fichier ${f}, enlève les lignes qui commencent par "ANTHROPIC_, puis relance.\nEn attendant, « leo coder --gratuit » marche.`);
  }
  if (!await versPasserelle(env)) return env;
  console.log('Cette fenêtre envoyait Claude vers les IA gratuites : j’enlève ce réglage, ici seulement. Claude utilise ton abonnement.');
  return Object.fromEntries(Object.entries(env).filter(([k]) => !/^ANTHROPIC_(BASE_URL|AUTH_TOKEN|MODEL|SMALL_FAST_MODEL|DEFAULT_\w+_MODEL)$/i.test(k) && !(/^ANTHROPIC_API_KEY$/i.test(k) && /^freellmapi-/.test(env[k]))));
}

// « leo coder [--gratuit] [--choix] [première demande] » (LEO_DEMANDE : la même chose, pour une fenêtre ouverte par un programme)
export async function coder(options = [], { cwd = process.cwd(), prete = P.prete, lancer = lancerSansShell, tour } = {}) {
  const interdit = dossierInterdit(cwd) || (vrai(cwd) === vrai(homedir()) ? 'ton dossier personnel' : null);
  if (interdit) throw new Error(`Je n’ouvre pas Claude Code ici : c’est ${interdit}. Va dans le dossier de ton projet.`);
  const inconnue = options.find(x => x.startsWith('--') && !['--gratuit', '--choix'].includes(x)); if (inconnue) throw new Error(`Je ne connais pas « ${inconnue} ». Tu peux écrire : leo coder, leo coder --gratuit, ou leo coder --choix.`);
  const force = options.includes('--gratuit'), premiere = options.filter(x => !x.startsWith('--')).join(' ') || process.env.LEO_DEMANDE || '';
  let ok = options.includes('--choix') ? null : accord(cwd); if (!ok || (ok === 'jamais' && force)) ok = await demanderAccord(cwd);
  const dedans = ok === 'oui' ? privesDedans(cwd) : [];
  if (dedans.length) { ok = 'jamais'; console.log(`Ce dossier contient un projet privé (${dedans.map(p => basename(p)).slice(0, 3).join(', ')}) : les IA gratuites n’y vont pas. Ouvre plutôt le dossier du projet voulu.`); }
  if (force && ok !== 'oui') { console.log('Ce projet ne part pas chez les IA gratuites.'); return 0; }
  const abonnement = force ? null : await envAbonnement(cwd), ignorer = () => {}; process.on('SIGINT', ignorer); // Ctrl+C est pour Claude Code, pas pour le relais
  if (ok !== 'oui') {
    const r = await new Promise(res => { const p = lancer('claude', premiere ? [premiere] : [], { cwd, env: abonnement, stdio: 'inherit' }); p.once('error', () => res(null)); p.once('exit', c => res(c ?? 1)); }); process.off('SIGINT', ignorer);
    if (r === null) throw new Error(PAS_INSTALLE); return r;
  }
  const d = nouvelleSeance(), fermee = () => { rmSync(d, { recursive: true, force: true }); process.exit(129); }; process.on('SIGHUP', fermee); // fenêtre fermée d'un coup
  try { return await relayer({ cwd, d, prete, lancer, tour, force, premiere, abonnement }); } finally { process.off('SIGINT', ignorer); process.off('SIGHUP', fermee); rmSync(d, { recursive: true, force: true }); }
}
const PAS_INSTALLE = 'Claude Code n’est pas installé sur ce PC. Dans Léo, écris « connecte claude » : je te guide.';

async function relayer({ cwd, d, prete, lancer, tour, force, premiere, abonnement }) {
  const note = join(d, 'passage.md'), poser = (nom, x) => { const f = join(d, nom); writeFileSync(f, typeof x === 'string' ? x : JSON.stringify(x), { mode: 0o600 }); return f; };
  let retourA = force ? null : limiteConnue(), phase = force || retourA ? 'gratuit' : 'claude', modele = [], travail = {}, amorce = premiere ? [premiere] : [], interrompue = null; // interrompue : la séance de Claude à rouvrir si personne ne l'a remplacé
  // Deux notes : celle des IA gratuites cache aussi e-mails, téléphones et secrets du projet. Chaque séance reçoit la sienne, juste avant de commencer.
  const passer = async (s, de, demande) => {
    const o = { dossier: cwd, journal: s.journal, de, demande, avant: travail }, [claude, gratuit] = await Promise.all([noteDePassage(o), noteDePassage({ ...o, versGratuit: true })]);
    travail = { but: claude.but, aFaire: claude.aFaire, notes: { claude: claude.texte, gratuit: gratuit.texte } }; amorce = [SUITE];
  };
  const poserNote = () => (travail.notes ? poser('passage.md', travail.notes[phase]) : rmSync(note, { force: true }));
  if (premiere.length > 3000) { const n = t => `# La demande de l’utilisateur\n\n${bout(t, NOTE_MAX)}`; travail = { aFaire: premiere, notes: { claude: n(premiere), gratuit: n(cacher(premiere)) } }; amorce = ['Fais la demande écrite dans la note.']; } // trop longue pour une ligne de commande de Windows
  const ouvrir = async (args, plus) => { const r = await seance({ commande: 'claude', args: [...args, ...amorce], cwd, d, lancer, ...plus }); if (r.erreur) throw new Error(PAS_INSTALLE); return r; };
  const patienter = async o => { phase = await attendre({ ...o, retourA, force, prete, tour }); if (phase === 'claude') garderLimite(null); };

  const tourDeClaude = async () => { // → un code de sortie, ou rien pour continuer
    const rouvre = interrompue; interrompue = null; const t0 = Date.now(), suite = amorce; if (rouvre) { rmSync(note, { force: true }); amorce = [REPRISE]; } else poserNote();
    const r = await ouvrir(['--settings', poser('claude.json', reglages('claude', d)), ...modele, ...(rouvre ? ['--resume', rouvre] : [])], { env: abonnement }); amorce = [];
    if (!r.signal) { if (rouvre && r.code && Date.now() - t0 < 8000) { amorce = suite; return; } return r.code; } // séance introuvable : on repart avec la note
    const s = r.signal; await passer(s, 'Claude');
    if (/opus limit/i.test(s.message) && !modele.length) { modele = ['--model', 'sonnet']; cadre('Ta limite pour Opus est atteinte, mais pas celle de Claude : je continue avec Sonnet, toujours sur ton abonnement.'); return; }
    modele = []; interrompue = s.session || null;
    let usage = null; try { usage = JSON.parse(readFileSync(join(d, 'usage.json'), 'utf8')); } catch { /* pas d'usage connu */ }
    // Heure inconnue : on retente Claude dans une heure. Abonnement fini : pas de retour prévu, le prochain « leo coder » essaiera d'abord Claude.
    const fini = s.erreur !== 'rate_limit'; retourA = fini ? null : lireRetour(s.message, usage) || Date.now() + 3600_000; garderLimite(retourA);
    cadre(fini ? 'Claude ne peut plus continuer : ton abonnement ou ton crédit semble fini.' : 'Claude a atteint sa limite.'); phase = 'gratuit';
  };
  const tourGratuit = async () => {
    const g = await prete(); if (g.souci) return patienter({ souci: g.texte });
    cadre('Ce n’est pas Claude qui répond ici : ce sont des IA gratuites, choisies par FreeLLMAPI.', 'Elles lisent ce projet en ligne : ni mot de passe, ni code d’un client.', `La première réponse peut prendre 3 minutes. Trop lent ? ${P.PLUS_VITE}`, retourA ? `Claude revient vers ${heure(retourA)} : je lui rends la main à ta demande suivante.` : 'Pour revenir à Claude : ferme cette fenêtre et relance « leo coder ».');
    poserNote(); amorce = amorce.map(cacher); poser('seance.json', { retourA });
    // Tes réglages, ta mémoire et tes connecteurs personnels de Claude Code restent dehors : seulement ceux de ce projet, sans aucun connecteur.
    const r = await ouvrir(['--settings', poser('gratuit.json', reglages('gratuit', d)), '--setting-sources', 'project,local', '--strict-mcp-config', '--permission-mode', 'acceptEdits', '--agents', JSON.stringify(EQUIPE), '--append-system-prompt', CHEF], {
      env: P.envClaude({ ...g, equipe: P.choisirEquipe(g.ias) }),
      // Une panne en gratuit : on ne ferme la séance que si FreeLLMAPI ne répond vraiment plus, ou si toutes ses IA sont épuisées.
      garder: async s => s.type === 'retour' || ['rate_limit', 'billing_error'].includes(s.erreur) || !!(await prete()).souci }); amorce = []; interrompue = null;
    if (!r.signal) return r.code;
    const s = r.signal;
    if (s.type === 'retour') { await passer(s, 'l’équipe gratuite', s.demande); garderLimite(null); retourA = null; phase = 'claude'; cadre('Claude est de retour. Je lui passe ta demande et la note de passage.'); return; }
    await passer(s, 'l’équipe gratuite');
    const etat = await prete(); return patienter(etat.souci ? { souci: etat.texte } : { souci: 'toutes tes offres gratuites sont épuisées pour le moment.', epuise: true });
  };
  for (;;) {
    const code = phase === 'claude' ? await tourDeClaude() : await tourGratuit();
    if (phase === 'quitter') return 130; if (code !== undefined) return code;
  }
}

// Ouvre une fenêtre noire dans le dossier du projet, qui lance « leo coder ». Aucune clé sur la ligne de commande.
export function ouvrirFenetre(dossier, options = [], { plateforme = process.platform, lancer = spawn } = {}) {
  const env = { ...process.env, LEO_FENETRE: '1' }, choix = options.filter(x => ['--gratuit', '--choix'].includes(x));
  if (plateforme === 'win32') return lancer(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"start "Claude Code avec Leo" "${process.execPath}" "${LEO}" coder ${choix.join(' ')}"`], { cwd: dossier, env, detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
  if (plateforme === 'linux') { const p = lancer('x-terminal-emulator', ['-e', process.execPath, LEO, 'coder', ...choix], { cwd: dossier, env, detached: true, stdio: 'ignore' }); p.on('error', () => {}); return p.unref(); }
  throw new Error('Sur ce système, ouvre un terminal dans le dossier de ton projet, puis tape : leo coder');
}

// ---------- Dans la discussion ----------
// « ouvre claude », « lance codex » seuls gardent leur sens d'avant : se connecter (verif.mjs).
const OU = String.raw`(?:\s+(?:dans|sur)\s+.+)`, AVEC = String.raw`(?:\s+avec\s+(?:claude(?:\s+code)?|codex))`;
export const RE_RELAIS = new RegExp(String.raw`^\s*(?:l[ée]o,?\s+)?(?:(?:travaille|code|continue|avance)(?:\s+gratuit\w*${AVEC}?|${AVEC}(?:\s+gratuit\w*)?)${OU}?|(?:ouvre|lance|d[ée]marre)\s+claude(?:\s+code)?(?:\s+gratuit\w*${OU}?|${OU}))\s*[.!]?\s*$`, 'i');
const installe = cmd => new Promise(ok => executerSansShell(process.platform === 'win32' ? 'where' : 'which', [cmd], { windowsHide: true, timeout: 5000 }, e => ok(!e)));
export async function projets() {
  const vus = new Map(), ajouter = (nom, d) => { if (d && P.estUnDossier(d) && !vus.has(vrai(d))) vus.set(vrai(d), { nom, dossier: d }); };
  for (const p of lireJson('projets.json', [])) ajouter(p.nom, p.dossier);
  try { for (const p of (await import('./modules/dev.mjs')).projets()) ajouter(p.nom, p.dossier); } catch { /* espaces illisibles */ }
  return [...vus.values()];
}
export async function repondre(texte, { sansCartes = false, ouvrir = ouvrirFenetre, existe = installe, prete = P.prete } = {}) {
  // Demande venue d'ailleurs que ton tableau (extension, autre IA) : Léo n'ouvre pas de fenêtre sur ton PC.
  if (sansCartes || horsTableau()) return { texte: 'Pour ça, écris-le-moi sur mon tableau, sur ton PC.', humeur: 'explique' };
  const debutPhrase = texte.split(/\s(?:dans|sur)\s/i)[0], gratuit = /gratuit/i.test(debutPhrase); // jamais le nom du projet
  if (/codex/i.test(debutPhrase)) return { texte: 'Pas encore avec Codex : je ne peux pas l’empêcher de lire tes fichiers secrets. Avec Claude Code, oui.', choix: ['Continue gratuitement', 'Travaille avec Claude'], humeur: 'explique' };
  if (!await existe('claude')) return { texte: 'Claude Code n’est pas installé sur ce PC. Je te guide ?', choix: ['Connecte Claude Code'], humeur: 'desole' };
  const g = await prete();
  if (gratuit && g.souci) return { texte: g.souci === 'cle' ? 'Il me faut d’abord FreeLLMAPI, l’application qui réunit les IA gratuites. Je te guide ?' : g.texte, choix: [g.souci === 'cle' ? 'Branche freellmapi' : texte.trim()], humeur: 'explique' };
  const ou = /\s(?:dans|sur)\s+(.+?)\s*[.!]?\s*$/i.exec(texte)?.[1]?.replace(/^["«\s]+|["»\s]+$/g, '').replace(/^(?:le |mon )?(?:projet|dossier)\s+/i, ''), tous = await projets();
  const debut = `${gratuit ? 'Continue gratuitement' : 'Travaille avec Claude'} dans`;
  const bas = t => t.toLowerCase(), choisi = ou && (/[\\/]/.test(ou) ? (P.estUnDossier(ou) ? { nom: basename(resolve(ou)), dossier: resolve(ou) } : null) : tous.find(p => bas(p.nom) === bas(ou)) || tous.find(p => bas(p.nom).includes(bas(ou))));
  if (!choisi) return { texte: `${ou ? `Je ne trouve pas « ${ou} ». ` : ''}Dans quel projet ? ${tous.length ? 'Choisis, ou écris' : 'Écris'} le chemin de son dossier, par exemple « ${debut} C:\\MonJeu ».`, choix: tous.slice(0, 6).map(p => `${debut} ${p.nom}`), humeur: 'question' };
  const interdit = dossierInterdit(choisi.dossier) || (vrai(choisi.dossier) === vrai(homedir()) ? 'ton dossier personnel' : null);
  if (interdit) return { texte: `Je n’ouvre pas ce dossier : c’est ${interdit}. Donne-moi le dossier d’un projet.`, humeur: 'question' };
  try { ouvrir(choisi.dossier, gratuit ? ['--gratuit'] : []); } catch (e) { return { texte: e.message, humeur: 'explique' }; }
  const ok = accord(choisi.dossier), premiere = ok ? '' : ' La première fois, elle te demande si les IA gratuites peuvent lire ce projet.';
  if (gratuit) return { texte: `J’ouvre une fenêtre dans « ${choisi.nom} » avec les IA gratuites.${premiere}\n\nCe n’est pas Claude qui répond là-bas. Pour retrouver ton Claude habituel, ferme la fenêtre.`, humeur: 'joie' };
  const relais = ok === 'jamais' ? 'Tu as dit que ce projet reste avec Claude seulement : pas de relais ici.' : g.souci ? `Le relais gratuit n’est pas prêt : ${g.texte}` : 'Quand Claude atteint sa limite, les IA gratuites prennent la suite toutes seules, et Claude reprend la main dès qu’il revient.';
  return { texte: `J’ouvre Claude dans « ${choisi.nom} ».${premiere}\n\n${relais}`, choix: g.souci === 'cle' && ok !== 'jamais' ? ['Branche freellmapi'] : undefined, humeur: 'joie' };
}
