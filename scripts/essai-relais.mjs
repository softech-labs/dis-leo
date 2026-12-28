// Essai réel du relais : le VRAI Claude Code, dans une vraie fenêtre, avec une fausse limite et un faux FreeLLMAPI. Aucun compte, aucune clé,
// rien ne part sur internet. Il vérifie l'aller (limite → équipe gratuite) et le retour (limite levée → Claude), comme sur le PC.
// node scripts/essai-relais.mjs    (Windows : sur GitHub, essai-relais.yml ; il faut « claude » installé)
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fausse, CLE } from '../test/aide-passerelle.mjs';

const T = realpathSync.native(mkdtempSync(join(tmpdir(), 'leo essai & relais '))), maison = join(T, 'maison'), projet = join(T, 'Mon jeu'), leo = join(T, 'leo'), win = process.platform === 'win32';
for (const d of [join(maison, '.claude'), projet, leo]) mkdirSync(d, { recursive: true });
execFileSync('git', ['init', '-q'], { cwd: projet }); writeFileSync(join(projet, 'a.txt'), 'un\n');
let coupe = true;
const claude = await fausse({ role: 'claude', limite: () => coupe, repondre: () => 'Réponse de Claude' }), libre = await fausse({ repondre: () => 'Réponse gratuite' });
writeFileSync(join(maison, '.claude', 'settings.json'), JSON.stringify({ env: { ANTHROPIC_MODEL: 'reglage-de-l-utilisateur' } }));
const faits = { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true };
writeFileSync(join(maison, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, theme: 'dark', projects: { [projet]: faits, [projet.replace(/\\/g, '/')]: faits } }));
const J = (f, x) => writeFileSync(join(leo, f), JSON.stringify(x));
J('config.json', { ia: { fournisseur: 'auto' }, espaces: [] }); J('cles.json', { freellmapi: { cle: CLE, url: libre.url, modele: 'auto' } }); J('relais.json', { projets: { [win ? projet.toLowerCase() : projet]: { choix: 'oui' } } });
for (const k of Object.keys(process.env)) if (/^(ANTHROPIC|CLAUDE(?!_CODE_GIT_BASH_PATH))/i.test(k)) delete process.env[k];
Object.assign(process.env, { HOME: maison, USERPROFILE: maison, DISLEO_DIR: leo, ANTHROPIC_BASE_URL: claude.adresse, ANTHROPIC_AUTH_TOKEN: 'abonnement-simule', LEO_DEMANDE: 'Ajoute deux dans a.txt' });

const R = await import('../src/relais.mjs'), pause = ms => new Promise(r => setTimeout(r, ms));
let rates = 0; const dire = (ok, nom) => { console.log(`${ok ? 'OK  ' : 'RATÉ'} ${nom}`); if (!ok) rates++; return ok; };
const attendre = async (nom, f, ms = 45_000) => { const d = Date.now(); let ok; while (!(ok = f()) && Date.now() - d < ms) await pause(25); return dire(!!ok, `${nom} (${((Date.now() - d) / 1000).toFixed(1)} s)`); };
const messages = f => f.recus.filter(x => x.chemin === '/v1/messages'), seances = () => { try { return readdirSync(join(leo, 'relais')).map(x => join(leo, 'relais', x)); } catch { return []; } };

// La ligne du bas (usage, heure de retour) : Claude Code la lance avec Git Bash ou PowerShell.
const usage = JSON.stringify({ rate_limits: { five_hour: { used_percentage: 62, resets_at: Date.now() / 1000 + 600 } } });
for (const [nom, cmd] of win ? [['PowerShell', ['powershell.exe', ['-NoProfile', '-Command']]], ['Git Bash', ['C:\\Program Files\\Git\\bin\\bash.exe', ['-c']]]] : [['sh', ['sh', ['-c']]]]) {
  const d = mkdtempSync(join(T, 'l’état ')), r = spawnSync(cmd[0], [...cmd[1], R.ligneEtat(d)], { input: usage, encoding: 'utf8' }); dire(/^Claude \| 5 h : 62 %/.test(r.stdout), `ligne d'état avec ${nom} : ${r.stdout.trim() || r.stderr.slice(0, 200)}`);
}
console.log('Claude Code', spawnSync(win ? 'claude.cmd' : 'claude', ['--version'], { encoding: 'utf8', shell: win }).stdout.trim());
let lance = null; if (win) R.ouvrirFenetre(projet); // la même fenêtre que quand on clique dans Léo
else { const { spawn } = await import('node:child_process'); lance = spawn('script', ['-qec', `"${process.execPath}" "${join(import.meta.dirname, '..', 'bin', 'leo.mjs')}" coder`, '/dev/null'], { cwd: projet, stdio: ['pipe', 'ignore', 'inherit'], detached: true }); }
await attendre('Claude reçoit la première demande', () => messages(claude).some(x => x.corps.includes('Ajoute deux dans a.txt')));
// Dès que la séance gratuite se prépare, on dit que la limite est levée : à la première demande suivante, Claude doit revenir.
if (process.argv.includes('--aller')) await attendre('l’équipe gratuite prend la suite, avec la note', () => messages(libre).some(x => x.corps.includes('Note de passage') && x.corps.includes('Ajoute deux')));
else {
  await attendre('la limite est vue, le gratuit se prépare', () => seances().some(d => { try { const f = join(d, 'seance.json'); if (!JSON.parse(readFileSync(f, 'utf8')).retourA) return false; coupe = false; writeFileSync(f, JSON.stringify({ retourA: 1 })); return true; } catch { return false; } }));
  await attendre('Claude reprend, avec la note et le premier but', () => messages(claude).slice(1).some(x => x.corps.includes('Note de passage') && x.corps.includes('Ajoute deux')));
  dire(messages(libre).length === 0, 'la demande du retour n’est pas partie au gratuit');
}
for (const x of messages(libre)) { if (x.cle !== CLE || x.modele === 'reglage-de-l-utilisateur') dire(false, `mauvais réglage : ${x.modele}`); }
dire(!JSON.stringify(libre.recus).includes('abonnement-simule'), 'l’accès à Claude n’est jamais parti chez FreeLLMAPI'); dire(!JSON.stringify(claude.recus).includes(CLE), 'la clé FreeLLMAPI n’est jamais partie chez Claude');
if (!win || rates) for (const [n, f] of [['claude', claude], ['gratuit', libre]]) console.log(n, f.recus.map(x => `${x.chemin} ${x.modele || ''}`).join(' · '));
if (rates) for (const d of seances()) console.log(d, readdirSync(d));
if (lance) try { process.kill(-lance.pid, 'SIGHUP'); } catch { /* déjà fermée */ } // la fenêtre de l'essai ne reste pas ouverte
await claude.fermer(); await libre.fermer(); console.log(rates ? `${rates} point(s) raté(s).` : 'Relais : tout est bon.'); process.exit(rates ? 1 : 0);
