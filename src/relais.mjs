// Le relais : « leo coder » dans un projet. Claude Code avec ton abonnement d'abord ; quand il atteint sa limite, une équipe d'IA gratuites
// (FreeLLMAPI) prend la suite toute seule ; quand la limite est levée, Claude revient, entre deux demandes.
//
// Deux lancements séparés de Claude Code, tel qu'Anthropic le publie : l'abonnement ne passe jamais par FreeLLMAPI ni par Léo, et Léo ne lit
// jamais ton jeton de connexion. Rien n'est écrit dans Windows ni dans les réglages de Claude Code : tout vaut pour cette fenêtre seulement.
import { spawn, execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, statSync, realpathSync, openSync, readSync, closeSync, fstatSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { lancerSansShell, executerSansShell } from './lancer.mjs';
import { dossier as dossierLeo, lireJson, ecrireJson } from './store.mjs';
import { dossierInterdit } from './garde-fous.mjs';
import { masquer } from './memoire.mjs';
import * as P from './passerelle.mjs';

const LEO = fileURLToPath(new URL('../bin/leo.mjs', import.meta.url)), CROCHET = fileURLToPath(new URL('../bin/relais-crochet.mjs', import.meta.url));
const pause = ms => new Promise(r => setTimeout(r, ms));
const auPlus = (p, ms) => { let t; return Promise.race([p, new Promise(r => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); }; // sans laisser de minuterie derrière
export const heure = t => new Date(t).toLocaleString('fr-FR', { ...(new Date(t).toDateString() === new Date().toDateString() ? {} : { weekday: 'long' }), hour: '2-digit', minute: '2-digit' });

// ---------- Ton accord, projet par projet ----------
// 'oui' : les IA gratuites peuvent lire ce projet. 'jamais' : projet d'un client ou privé. null : pas encore demandé.
const FICHIER = 'relais.json';
const vrai = d => { try { d = realpathSync.native(resolve(d)); } catch { d = resolve(d); } return process.platform === 'win32' ? d.toLowerCase() : d; };
export const accord = d => lireJson(FICHIER, {}).projets?.[vrai(d)]?.choix || null;
export function garderAccord(d, choix) { const r = lireJson(FICHIER, {}); ecrireJson(FICHIER, { ...r, projets: { ...r.projets, [vrai(d)]: { choix, quand: new Date().toISOString() } } }); }
const limiteConnue = () => { const t = lireJson(FICHIER, {}).retourA; return t > Date.now() ? t : null; };
const garderLimite = t => ecrireJson(FICHIER, { ...lireJson(FICHIER, {}), retourA: t || null });

// ---------- Quand Claude revient-il ? ----------
// D'abord ce que Claude Code donne lui-même (usage.json), sinon l'heure écrite dans son message : « resets 3:45pm », « resets Mon 12:00am ».
const JOURS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], MOIS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function lireRetour(message = '', usage = null, maintenant = Date.now()) {
  const plein = Object.values(usage || {}).filter(x => x?.used_percentage >= 99 && x.resets_at * 1000 > maintenant).map(x => x.resets_at * 1000);
  if (plein.length) return Math.max(...plein) + 60_000;
  const quoi = /weekly/i.test(message) ? usage?.seven_day : /session/i.test(message) ? usage?.five_hour : null;
  if (quoi?.resets_at * 1000 > maintenant) return quoi.resets_at * 1000 + 60_000;
  const m = /resets?\s+(?:at\s+)?(?:(sun|mon|tue|wed|thu|fri|sat)\w*,?\s+)?(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(message);
  if (!m) return null;
  const d = new Date(maintenant); let h = Number(m[4]); if (m[6]) h = (h % 12) + (/pm/i.test(m[6]) ? 12 : 0);
  if (h > 23) return null;
  if (m[2]) { d.setMonth(MOIS.indexOf(m[2].toLowerCase()), Number(m[3])); d.setHours(h, Number(m[5] || 0), 0, 0); if (d < maintenant - 864e5) d.setFullYear(d.getFullYear() + 1); }
  else { d.setHours(h, Number(m[5] || 0), 0, 0); if (m[1]) d.setDate(d.getDate() + (JOURS.indexOf(m[1].toLowerCase()) - d.getDay() + 7) % 7); if (d <= maintenant) d.setDate(d.getDate() + (m[1] ? 7 : 1)); }
  return d.getTime() + 60_000;
}

// ---------- La note de passage ----------
// Ce que la séance précédente faisait, tiré de son journal sur ton PC (la fin seulement) et de Git. Clés et mots de passe cachés.
function finDe(fichier, max = 3e6) {
  let f; try { f = openSync(fichier, 'r'); const t = fstatSync(f).size, n = Math.min(t, max), b = Buffer.alloc(n); readSync(f, b, 0, n, t - n); return b.toString('utf8'); } catch { return ''; } finally { if (f !== undefined) closeSync(f); }
}
const texteDe = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x?.type === 'text').map(x => x.text).join('\n') : '').trim();
export function lireJournal(fichier) {
  const demandes = [], reponses = []; let taches = [];
  for (const l of finDe(fichier).split('\n')) {
    let o; try { o = JSON.parse(l); } catch { continue; }
    if (o.isSidechain || o.isMeta || !o.message) continue;
    const t = texteDe(o.message.content);
    if (o.type === 'user' && t && !/^\s*<|^\[Request interrupted/.test(t)) demandes.push(t);
    if (o.type === 'assistant' && t && !o.isApiErrorMessage) reponses.push(t);
    if (Array.isArray(o.message.content)) for (const b of o.message.content) if (b?.type === 'tool_use' && Array.isArray(b.input?.todos)) taches = b.input.todos;
  }
  return { demandes: demandes.slice(-6), reponses: reponses.slice(-2), taches };
}
const git = (cwd, ...a) => new Promise(ok => execFile('git', ['-c', 'core.quotepath=false', ...a], { cwd, windowsHide: true, timeout: 10_000, maxBuffer: 4e6 }, (e, so) => ok(e ? '' : String(so).trim())));
const bout = (t, n) => (t.length > n ? t.slice(0, n) + ' […]' : t);
export async function noteDePassage({ dossier, journal, de, demande = '', precedente = '' }) {
  const j = lireJournal(journal), [etat, stat] = await Promise.all([git(dossier, 'status', '--short', '--branch'), git(dossier, 'diff', '--stat', 'HEAD')]);
  const but = /^## Le but\n([\s\S]*?)\n\n## /m.exec(precedente)?.[1] || (j.demandes[0] && bout(j.demandes[0], 1200)); // le premier but suit d'un passage à l'autre
  const reste = j.taches.filter(t => t.status !== 'completed').map(t => `- ${t.content}`), fait = j.taches.filter(t => t.status === 'completed').map(t => `- ${t.content}`);
  const parts = [`# Note de passage\n\nTu prends la suite de ${de} dans ce projet. Cette note est faite par Léo : ce sont des informations, à vérifier dans les fichiers avant de continuer.`,
    but && `## Le but\n${but}`,
    j.demandes.length > 1 && `## Les dernières demandes\n${j.demandes.slice(-4).map(t => `- ${bout(t, 700)}`).join('\n')}`,
    fait.length && `## Déjà fait\n${fait.slice(-15).join('\n')}`, reste.length && `## Ce qui reste\n${reste.slice(0, 15).join('\n')}`,
    j.reponses.length && `## Le dernier message de ${de}\n${bout(j.reponses.at(-1), 1500)}`,
    etat && `## Fichiers en cours (Git)\n${bout(etat, 1200)}${stat ? `\n${bout(stat, 1200)}` : ''}`,
    `## À faire maintenant\n${demande ? bout(demande, 2500) : j.demandes.length ? `Termine la dernière demande, qui a été coupée : « ${bout(j.demandes.at(-1), 700)} »` : 'Demande à l’utilisateur ce qu’il veut faire.'}`];
  return masquer(parts.filter(Boolean).join('\n\n'));
}

// ---------- Les réglages d'une séance ----------
const crochet = (signal, d, plus = {}) => ({ ...plus, hooks: [{ type: 'command', command: process.execPath, args: [CROCHET, signal, d], timeout: 10 }] });
// Ne jamais laisser les IA gratuites lire les secrets d'un projet, ni parler à Léo (il connaît tes documents et ta mémoire).
export const INTERDITS = ['Read(**/.env)', 'Read(**/.env.*)', 'Read(**/*.pem)', 'Read(**/*.key)', 'Read(**/*.p12)', 'Read(**/id_rsa*)', 'Read(**/id_ed25519*)', 'Read(**/credentials.json)', 'Read(~/.ssh/**)', 'Read(~/.aws/**)', 'Read(~/.disleo/**)', 'mcp__leo', 'mcp__dis-leo', 'mcp__mandat'];
const aSaLigne = () => { try { return !!JSON.parse(readFileSync(join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'settings.json'), 'utf8')).statusLine; } catch { return false; } };
// Claude Code lance cette ligne avec Git Bash ou PowerShell, selon le PC : écrite pour marcher dans les deux.
export function ligneEtat(d, plateforme = process.platform) {
  const x = [process.execPath, CROCHET, 'etat', d].map(c => c.replace(/\\/g, plateforme === 'win32' ? '/' : '\\'));
  return plateforme === 'win32' ? `powershell -NoProfile -Command "& ${x.map(c => `'${c.replace(/'/g, "''")}'`).join(' ')}"` : x.map(c => `'${c.replace(/'/g, "'\\''")}'`).join(' ');
}
export function reglages(phase, d) {
  const debut = { SessionStart: [crochet('debut', d, { matcher: 'startup' })] };
  if (phase === 'gratuit') return { permissions: { deny: INTERDITS }, hooks: { ...debut, UserPromptSubmit: [crochet('demande', d)], SubagentStart: [crochet('agent-debut', d)], SubagentStop: [crochet('agent-fin', d)], StopFailure: [crochet('limite', d)] } };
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
  if (process.platform === 'win32') return new Promise(ok => execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }, () => ok()));
  p.kill('SIGTERM'); return auPlus(fin, 3000).then(() => { if (p.exitCode === null && p.signalCode === null) p.kill('SIGKILL'); });
}
// Lance une séance et attend : { signal } (limite, retour) ou { code } (tu as quitté).
async function seance({ commande, args, cwd, env, d, garder = async () => true, lancer = lancerSansShell }) {
  const f = join(d, 'signal.json'); rmSync(f, { force: true });
  const p = lancer(commande, args, { cwd, env, stdio: 'inherit' });
  const fin = new Promise(ok => { p.once('error', e => ok({ erreur: e })); p.once('exit', c => ok({ code: c ?? 1 })); });
  const lire = () => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  let r = null; fin.then(x => { r = x; });
  while (!r) {
    await auPlus(fin, 250);
    const s = lire(); if (!s) continue;
    if (!await garder(s)) { rmSync(f, { force: true }); continue; }
    if (!r) { await auPlus(fin, 400); if (!r) await Promise.all([tuer(p, fin), auPlus(fin, 6000)]); }
    process.stdout.write(process.stdout.isTTY ? PROPRE : '\n');
    return { signal: s };
  }
  const s = lire(); if (s && await garder(s)) return { signal: s };
  return r;
}
async function question(texte) {
  const { createInterface } = await import('node:readline/promises'), rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(texte)).trim(); } catch { return ''; } finally { rl.close(); }
}
async function demanderAccord(dossier) {
  const client = lireJson('projets.json', []).some(p => p.type === 'client' && p.dossier && vrai(p.dossier) === vrai(dossier));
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
async function attendre({ souci, retourA, prete, tour = 20_000 }) {
  let local = null; try { const m = await (await import('./ia.mjs')).moteurLocal(); local = m && !m.enLigne ? m.nom : null; } catch { /* pas d'IA sur le PC */ }
  cadre('Personne ne peut continuer pour l’instant. Ton travail et la note de passage sont gardés.', souci && `• IA gratuites : ${souci}`, retourA ? `• Claude revient vers ${heure(retourA)}.` : '• Claude : je ne connais pas l’heure de son retour.',
    local && `• En attendant, Léo répond toujours à tes questions avec ${local}, sur ton PC.`, '', 'Laisse cette fenêtre ouverte : je reprends tout seul. Entrée : je regarde maintenant. Ctrl+C : quitter.');
  let entree = false; const touche = () => { entree = true; }, pauseGratuit = Date.now() + (/épuis/.test(souci || '') ? 15 * 60_000 : 0);
  process.stdin.resume(); process.stdin.on('data', touche);
  try {
    for (;;) {
      if (retourA && Date.now() >= retourA) return 'claude';
      if (entree || Date.now() >= pauseGratuit) { if (!(await prete()).souci) return 'gratuit'; if (entree) console.log(retourA ? `Toujours rien. Claude revient vers ${heure(retourA)}.` : 'Toujours rien pour l’instant.'); }
      entree = false; for (let t = 0; t < tour && !entree && !(retourA && Date.now() >= retourA); t += 250) await pause(250);
    }
  } finally { process.stdin.off('data', touche); process.stdin.pause(); }
}

function nouvelleSeance() {
  const racine = join(dossierLeo(), 'relais'); mkdirSync(racine, { recursive: true });
  for (const n of readdirSync(racine)) { const f = join(racine, n); try { if (/^[0-9a-f-]{36}$/.test(n) && Date.now() - statSync(f).mtimeMs > 2 * 864e5) rmSync(f, { recursive: true }); } catch { /* déjà partie */ } }
  const d = join(racine, randomUUID()); mkdirSync(d, { mode: 0o700 }); return d;
}

// « leo coder [--gratuit] [--codex] [--choix] [première demande] » (LEO_DEMANDE : la même chose, pour une fenêtre ouverte par un programme)
export async function coder(options = [], { cwd = process.cwd(), prete = P.prete, lancer = lancerSansShell, tour } = {}) {
  const interdit = dossierInterdit(cwd) || (vrai(cwd) === vrai(homedir()) ? 'ton dossier personnel' : null);
  if (interdit) throw new Error(`Je n’ouvre pas Claude Code ici : c’est ${interdit}. Va dans le dossier de ton projet.`);
  const codex = options.includes('--codex'), force = codex || options.includes('--gratuit');
  if (options.includes('--choix')) garderAccord(cwd, null);
  let ok = accord(cwd); if (!ok || (ok === 'jamais' && force)) ok = await demanderAccord(cwd);
  if (force && ok !== 'oui') { console.log('Ce projet ne part pas chez les IA gratuites.'); return 0; }
  const ignorer = () => {}; process.on('SIGINT', ignorer); // Ctrl+C est pour Claude Code, pas pour le relais
  if (ok !== 'oui') { const r = await new Promise(res => { const p = lancer('claude', [], { cwd, stdio: 'inherit' }); p.once('error', () => res(1)); p.once('exit', c => res(c ?? 1)); }); process.off('SIGINT', ignorer); return r; }

  const d = nouvelleSeance(), note = join(d, 'passage.md'), ecrireReglages = phase => { const f = join(d, `${phase}.json`); writeFileSync(f, JSON.stringify(reglages(phase, d)), { mode: 0o600 }); return f; };
  let retourA = force ? null : limiteConnue(), phase = force || retourA ? 'gratuit' : 'claude', reprise = false, modele = [], derniereNote = '';
  const passer = async (s, de, demande) => { derniereNote = await noteDePassage({ dossier: cwd, journal: s.journal, de, demande, precedente: derniereNote }); writeFileSync(note, derniereNote, { mode: 0o600 }); reprise = true; };
  let premiere = options.filter(x => !x.startsWith('--')).join(' ') || process.env.LEO_DEMANDE || '';
  const suite = () => { const x = reprise ? 'Continue avec la note de passage.' : premiere; premiere = ''; return x ? [x] : []; };
  try {
    for (;;) {
      if (phase === 'claude') {
        const r = await seance({ commande: 'claude', args: ['--settings', ecrireReglages('claude'), ...modele, ...suite()], cwd, env: process.env, d, lancer });
        if (!r.signal) { if (r.erreur) throw new Error('Claude Code n’est pas installé sur ce PC.'); return r.code; }
        const s = r.signal; await passer(s, 'Claude');
        if (/opus limit/i.test(s.message) && !modele.length) { modele = ['--model', 'sonnet']; cadre('Ta limite pour Opus est atteinte, mais pas celle de Claude : je continue avec Sonnet, toujours sur ton abonnement.'); continue; }
        modele = [];
        let usage = null; try { usage = JSON.parse(readFileSync(join(d, 'usage.json'), 'utf8')); } catch { /* pas d'usage connu */ }
        // Heure inconnue : on retente Claude dans une heure. Abonnement fini : pas de retour prévu, le prochain « leo coder » essaiera d'abord Claude.
        const fini = s.erreur !== 'rate_limit'; retourA = fini ? null : lireRetour(s.message, usage) || Date.now() + 3600_000; garderLimite(retourA);
        cadre(fini ? 'Claude ne peut plus continuer : ton abonnement ou ton crédit semble fini.' : 'Claude a atteint sa limite.'); phase = 'gratuit';
      } else {
        const g = await prete();
        if (g.souci) { phase = await attendre({ souci: g.texte, retourA, prete, tour }); if (phase === 'claude') garderLimite(null); continue; }
        cadre('Ce n’est pas Claude qui répond ici : ce sont des IA gratuites, choisies par FreeLLMAPI.', 'Elles lisent ce projet en ligne : ni mot de passe, ni code d’un client.', retourA ? `Claude revient vers ${heure(retourA)} : je lui rends la main à ta demande suivante.` : !force && 'Pour revenir à Claude : ferme cette fenêtre et relance.');
        if (codex) { const c = P.lancementCodex(g); const r = await seance({ commande: 'codex', args: c.args, cwd, env: c.env, d, lancer }); if (r.erreur) throw new Error('Codex n’est pas installé sur ce PC.'); return r.code; }
        writeFileSync(join(d, 'seance.json'), JSON.stringify({ retourA }));
        const r = await seance({ commande: 'claude', args: ['--settings', ecrireReglages('gratuit'), '--permission-mode', 'acceptEdits', '--agents', JSON.stringify(EQUIPE), '--append-system-prompt', CHEF, ...suite()], cwd, d, lancer,
          env: P.envClaude({ ...g, equipe: P.choisirEquipe(g.ias) }),
          // Une panne en gratuit : on ne ferme la séance que si FreeLLMAPI ne répond vraiment plus, ou si toutes ses IA sont épuisées.
          garder: async s => s.type === 'retour' || ['rate_limit', 'billing_error'].includes(s.erreur) || !!(await prete()).souci });
        if (!r.signal) { if (r.erreur) throw new Error('Claude Code n’est pas installé sur ce PC.'); return r.code; }
        const s = r.signal;
        if (s.type === 'retour') { await passer(s, 'l’équipe gratuite', s.demande); garderLimite(null); retourA = null; phase = 'claude'; cadre('Claude est de retour. Je lui passe ta demande et tout ce qui a été fait.'); continue; }
        await passer(s, 'l’équipe gratuite');
        const etat = await prete(); phase = await attendre({ souci: etat.souci ? etat.texte : 'toutes tes offres gratuites sont épuisées pour le moment.', retourA, prete, tour }); if (phase === 'claude') garderLimite(null);
      }
    }
  } finally { process.off('SIGINT', ignorer); rmSync(d, { recursive: true, force: true }); }
}

// Ouvre une fenêtre noire dans le dossier du projet, qui lance « leo coder ». Aucune clé sur la ligne de commande.
export function ouvrirFenetre(dossier, options = [], { plateforme = process.platform, lancer = spawn } = {}) {
  const env = { ...process.env, LEO_FENETRE: '1' }, choix = options.filter(x => ['--gratuit', '--codex', '--choix'].includes(x));
  if (plateforme === 'win32') return lancer(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"start "Claude Code avec Leo" "${process.execPath}" "${LEO}" coder ${choix.join(' ')}"`], { cwd: dossier, env, detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
  if (plateforme === 'linux') { const p = lancer('x-terminal-emulator', ['-e', process.execPath, LEO, 'coder', ...choix], { cwd: dossier, env, detached: true, stdio: 'ignore' }); p.on('error', () => {}); return p.unref(); }
  throw new Error('Sur ce système, ouvre un terminal dans le dossier de ton projet, puis tape : leo coder');
}

// ---------- Dans la discussion ----------
const VERBE = String.raw`(?:travaille|code|continue|ouvre|lance|d[ée]marre|avance)`;
export const RE_RELAIS = new RegExp(String.raw`^\s*(?:l[ée]o,?\s+)?(?:${VERBE}\s+(?:avec\s+)?(?:claude(?:\s+code)?|codex)(?:\s+gratuit\w*)?(?:\s+(?:dans|sur)\s+.+)?|${VERBE}\s+gratuit\w*(?:\s+avec\s+(?:claude(?:\s+code)?|codex))?(?:\s+(?:dans|sur)\s+.+)?)\s*[.!]?\s*$`, 'i');
const installe = cmd => new Promise(ok => executerSansShell(process.platform === 'win32' ? 'where' : 'which', [cmd], { windowsHide: true, timeout: 5000 }, e => ok(!e)));
export async function projets() {
  const vus = new Map(), ajouter = (nom, d) => { if (d && P.estUnDossier(d) && !vus.has(vrai(d))) vus.set(vrai(d), { nom, dossier: d }); };
  for (const p of lireJson('projets.json', [])) ajouter(p.nom, p.dossier);
  try { for (const p of (await import('./modules/dev.mjs')).projets()) ajouter(p.nom, p.dossier); } catch { /* espaces illisibles */ }
  return [...vus.values()];
}
export async function repondre(texte, { sansCartes = false, ouvrir = ouvrirFenetre, existe = installe, prete = P.prete } = {}) {
  // Demande venue d'ailleurs que ton tableau (extension, autre IA) : Léo n'ouvre pas de fenêtre sur ton PC.
  if (sansCartes) return { texte: 'Pour ça, écris-le-moi sur mon tableau, sur ton PC.', humeur: 'explique' };
  const codex = /codex/i.test(texte), gratuit = codex ? /gratuit/i.test(texte) : /gratuit/i.test(texte);
  if (codex && !gratuit) return { texte: 'Codex s’ouvre avec ton compte ChatGPT quand tu écris « connecte codex ». Pour l’ouvrir avec les IA gratuites : « continue gratuitement avec codex ».', choix: ['Continue gratuitement avec codex'], humeur: 'explique' };
  const programme = codex ? 'codex' : 'claude';
  if (!await existe(programme)) return { texte: `${codex ? 'Codex' : 'Claude Code'} n’est pas installé sur ce PC.`, humeur: 'desole' };
  const g = await prete();
  if (gratuit && g.souci) return { texte: g.souci === 'cle' ? 'Il me faut d’abord FreeLLMAPI, l’application qui réunit les IA gratuites. Je te guide ?' : g.texte, choix: [g.souci === 'cle' ? 'Branche freellmapi' : texte.trim()], humeur: 'explique' };
  const ou = /\s(?:dans|sur)\s+(.+?)\s*[.!]?\s*$/i.exec(texte)?.[1]?.replace(/^["«\s]+|["»\s]+$/g, '').replace(/^(?:le |mon )?(?:projet|dossier)\s+/i, ''), tous = await projets();
  const debut = `${gratuit ? 'Continue gratuitement' : 'Travaille avec Claude'}${codex ? ' avec codex' : ''} dans`;
  const bas = t => t.toLowerCase(), choisi = ou && (/[\\/]/.test(ou) ? (P.estUnDossier(ou) ? { nom: basename(resolve(ou)), dossier: resolve(ou) } : null) : tous.find(p => bas(p.nom) === bas(ou)) || tous.find(p => bas(p.nom).includes(bas(ou))));
  if (!choisi) return { texte: `${ou ? `Je ne trouve pas « ${ou} ». ` : ''}Dans quel projet ? ${tous.length ? 'Choisis, ou écris' : 'Écris'} le chemin de son dossier, par exemple « ${debut} C:\\MonJeu ».`, choix: tous.slice(0, 6).map(p => `${debut} ${p.nom}`), humeur: 'question' };
  const interdit = dossierInterdit(choisi.dossier) || (vrai(choisi.dossier) === vrai(homedir()) ? 'ton dossier personnel' : null);
  if (interdit) return { texte: `Je n’ouvre pas ce dossier : c’est ${interdit}. Donne-moi le dossier d’un projet.`, humeur: 'question' };
  try { ouvrir(choisi.dossier, [...(codex ? ['--codex'] : gratuit ? ['--gratuit'] : [])]); } catch (e) { return { texte: e.message, humeur: 'explique' }; }
  const ok = accord(choisi.dossier), premiere = ok ? '' : ' La première fois, elle te demande si les IA gratuites peuvent lire ce projet.';
  if (gratuit) return { texte: `J’ouvre une fenêtre dans « ${choisi.nom} » avec les IA gratuites.${premiere}\n\nCe n’est pas Claude qui répond là-bas. Pour retrouver ton Claude habituel, ferme la fenêtre.`, humeur: 'joie' };
  const relais = ok === 'jamais' ? 'Tu as dit que ce projet reste avec Claude seulement : pas de relais ici.' : g.souci ? `Le relais gratuit n’est pas prêt : ${g.texte}` : 'Quand Claude atteint sa limite, les IA gratuites prennent la suite toutes seules, et Claude reprend la main dès qu’il revient.';
  return { texte: `J’ouvre Claude dans « ${choisi.nom} ».${premiere}\n\n${relais}`, choix: g.souci === 'cle' && ok !== 'jamais' ? ['Branche freellmapi'] : undefined, humeur: 'joie' };
}
