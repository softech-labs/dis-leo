// Le relais « leo coder » : Claude d'abord, les IA gratuites à sa limite, Claude à nouveau. Avec un faux « claude » lancé pour de vrai
// (sous Windows : un claude.cmd, comme npm) et un faux FreeLLMAPI. Aucun compte, aucun réseau.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, realpathSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join, delimiter } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { fausse, CLE } from './aide-passerelle.mjs';
import { poser } from './aide-faux-claude.mjs';

const T = realpathSync(mkdtempSync(join(tmpdir(), 'leo-relais-')));
process.env.DISLEO_DIR = join(T, 'etat-test'); process.env.MANDAT_RESEAU = 'hors-ligne'; mkdirSync(process.env.DISLEO_DIR);
const R = await import('../src/relais.mjs'), P = await import('../src/passerelle.mjs');
const LEO = fileURLToPath(new URL('../bin/leo.mjs', import.meta.url)), BIN = poser(join(T, 'outils & bin'));
const libre = await fausse(); after(() => libre.fermer());
let n = 0;

// Lance « leo coder » dans un projet neuf, avec un scénario, et rend tout ce qui s'est passé.
async function relais(scenario, { options = [], accord = 'oui', passerelle = libre, etat = {}, ms = 40_000, pendant } = {}) {
  const b = join(T, `cas ${++n}`), projet = join(b, 'mon projet'), leo = join(b, 'leo'), suivi = join(b, 'suivi.txt'), sc = join(b, 'scenario.json'); mkdirSync(projet, { recursive: true }); mkdirSync(leo);
  spawnSync('git', ['init', '-q'], { cwd: projet }); writeFileSync(join(projet, 'a.txt'), 'un');
  const journal = join(b, 'journal.jsonl');
  writeFileSync(journal, [{ type: 'user', message: { content: 'Fais le menu du jeu' } }, { type: 'assistant', message: { content: [{ type: 'text', text: 'Le menu est dessiné.' }, { type: 'tool_use', name: 'TodoWrite', input: { todos: [{ content: 'dessiner', status: 'completed' }, { content: 'brancher le bouton', status: 'pending' }] } }] } },
    { type: 'user', message: { content: 'Branche le bouton, ma clé est sk-ant-abcdefghijklmnop1234' } }, { type: 'user', isMeta: true, message: { content: 'CACHE' } }].map(x => JSON.stringify(x)).join('\n'));
  writeFileSync(sc, JSON.stringify(scenario.map(x => ({ journal, ...x }))));
  writeFileSync(join(leo, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' }, espaces: [] }));
  if (passerelle) writeFileSync(join(leo, 'cles.json'), JSON.stringify({ freellmapi: { cle: CLE, url: passerelle.url, modele: 'auto' } }));
  const cleProjet = process.platform === 'win32' ? realpathSync.native(projet).toLowerCase() : projet;
  writeFileSync(join(leo, 'relais.json'), JSON.stringify({ projets: accord ? { [cleProjet]: { choix: accord } } : {}, ...etat }));
  const cheminCle = Object.keys(process.env).find(k => k.toUpperCase() === 'PATH');
  const propre = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC|CLAUDE)/i.test(k))); // les tests tournent parfois dans Claude Code lui-même
  const p = spawn(process.execPath, [LEO, 'coder', ...options], { cwd: projet, windowsHide: true, env: { ...propre, [cheminCle]: BIN + delimiter + process.env[cheminCle], DISLEO_DIR: leo, HOME: b, USERPROFILE: b, SUIVI: suivi, SCENARIO: sc, ANTHROPIC_API_KEY: 'cle-perso', CLAUDE_CODE_OAUTH_TOKEN: 'jeton-perso' } });
  let sortie = ''; p.stdout.on('data', x => { sortie += x; }); p.stderr.on('data', x => { sortie += x; }); if (!pendant) p.stdin.end();
  const garde = setTimeout(() => p.kill('SIGKILL'), ms); if (pendant) pendant({ p, lire: () => sortie, leo });
  const code = await new Promise(ok => p.once('exit', ok)); clearTimeout(garde);
  const vus = existsSync(suivi) ? readFileSync(suivi, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  return { code, sortie, vus, projet, leo, garde: () => JSON.parse(readFileSync(join(leo, 'relais.json'), 'utf8')) };
}
const gratuit = v => v.env.ANTHROPIC_BASE_URL === libre.adresse;

test('limite atteinte : l’équipe gratuite prend la suite toute seule, avec la note de passage', async () => {
  const r = await relais([{ erreur: 'rate_limit', message: 'You\'ve hit your session limit · resets 3:45pm' }, {}]);
  assert.equal(r.code, 0, r.sortie); assert.equal(r.vus.length, 2, r.sortie);
  const [claude, libreVu] = r.vus;
  // 1. Claude Code normal : avec les accès de l'utilisateur, jamais FreeLLMAPI.
  assert.ok(!gratuit(claude)); assert.equal(claude.env.CLAUDE_CODE_OAUTH_TOKEN, 'jeton-perso'); assert.equal(claude.reglages.autoContinueAtUsageLimit, false); assert.equal(claude.note, '');
  // 2. L'équipe gratuite : FreeLLMAPI, sans aucun accès personnel à Claude.
  assert.ok(gratuit(libreVu)); assert.equal(libreVu.env.ANTHROPIC_AUTH_TOKEN, CLE); assert.ok(!JSON.stringify(libreVu.env).includes('perso'));
  assert.equal(libreVu.cwd, r.projet);
  assert.ok(libreVu.reglages.permissions.deny.includes('Read(**/.env)') && libreVu.reglages.permissions.deny.includes('mcp__leo'));
  const equipe = JSON.parse(libreVu.args[libreVu.args.indexOf('--agents') + 1]); assert.deepEqual(Object.keys(equipe), ['explorateur', 'codeur', 'relecteur']);
  const ias = [libreVu.env.ANTHROPIC_DEFAULT_HAIKU_MODEL, libreVu.env.ANTHROPIC_DEFAULT_SONNET_MODEL, libreVu.env.ANTHROPIC_DEFAULT_OPUS_MODEL]; assert.equal(new Set(ias).size, 3, 'trois IA différentes');
  assert.equal(libreVu.args.at(-1), 'Continue avec la note de passage.');
  // La note dit le but, ce qui est fait, ce qui reste ; la clé collée par erreur est cachée.
  for (const x of ['Fais le menu du jeu', '- dessiner', '- brancher le bouton', 'Le menu est dessiné', 'a.txt', 'Branche le bouton']) assert.ok(libreVu.note.includes(x), x);
  assert.ok(!libreVu.note.includes('abcdefghijklmnop') && !libreVu.note.includes('CACHE'));
  assert.match(r.sortie, /Claude a atteint sa limite/); assert.match(r.sortie, /Ce n’est pas Claude qui répond ici/); assert.match(r.sortie, /Claude revient vers/);
  assert.deepEqual(readdirSync(join(r.leo, 'relais')), [], 'la note et les signaux sont effacés à la fin');
  assert.ok(!r.sortie.includes(CLE) && !JSON.stringify(libreVu.args).includes(CLE), 'la clé n’est ni affichée ni sur la ligne de commande');
});

test('limite déjà connue : on commence tout de suite en gratuit, et trop tôt, la demande y reste', async () => {
  const r = await relais([{ demande: 'Ajoute la musique' }, {}], { etat: { retourA: Date.now() + 3600_000 } });
  assert.equal(r.vus.length, 1, r.sortie); assert.ok(gratuit(r.vus[0]));
});
test('retour à Claude : la demande tapée passe à Claude, jamais au gratuit ; un sous-agent au travail fait attendre', () => {
  const d = mkdtempSync(join(T, 'seance-')), crochet = (s, e) => spawnSync(process.execPath, [fileURLToPath(new URL('../bin/relais-crochet.mjs', import.meta.url)), s, d], { input: JSON.stringify(e), encoding: 'utf8' }).stdout;
  const signal = () => (existsSync(join(d, 'signal.json')) ? JSON.parse(readFileSync(join(d, 'signal.json'), 'utf8')) : null);
  writeFileSync(join(d, 'seance.json'), JSON.stringify({ retourA: Date.now() + 60_000 })); assert.equal(crochet('demande', { prompt: 'suite' }), '');
  writeFileSync(join(d, 'seance.json'), JSON.stringify({ retourA: Date.now() - 1 }));
  assert.equal(crochet('demande', { prompt: '/model' }), '', 'une commande de Claude Code reste ici');
  crochet('agent-debut', { agent_id: 'a1' }); assert.equal(crochet('demande', { prompt: 'suite' }), '', 'jamais au milieu d’une tâche'); crochet('agent-fin', { agent_id: 'a1' });
  assert.equal(signal(), null);
  assert.match(crochet('demande', { prompt: 'Ajoute la musique' }), /"block"/); assert.equal(signal().demande, 'Ajoute la musique');
});
test('le retour, pour de vrai : gratuit puis Claude avec la demande dans la note', async () => {
  const r = await relais([{ demande: 'Ajoute la musique' }, {}], { etat: { retourA: Date.now() + 1200 }, passerelle: await retarder(libre, 1500) });
  assert.equal(r.vus.length, 2, r.sortie); assert.ok(!gratuit(r.vus[1]) && !r.vus[1].env.ANTHROPIC_BASE_URL); assert.match(r.vus[1].note, /## À faire maintenant\nAjoute la musique/);
  assert.match(r.sortie, /Claude est de retour/); assert.equal(r.garde().retourA, null);
});
// Un FreeLLMAPI qui met un moment à donner sa liste : l'heure de retour passe pendant ce temps.
async function retarder(f, ms) {
  const { createServer } = await import('node:http');
  const s = createServer(async (q, r) => { const c = []; for await (const b of q) c.push(b); if (q.url.startsWith('/v1/models')) await new Promise(ok => setTimeout(ok, ms)); const x = await fetch(f.adresse + q.url, { method: q.method, headers: { authorization: q.headers.authorization || '' }, body: c.length ? Buffer.concat(c) : undefined }); r.writeHead(x.status, { 'content-type': x.headers.get('content-type') }); r.end(Buffer.from(await x.arrayBuffer())); });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok)); after(() => new Promise(ok => { s.closeAllConnections(); s.close(ok); })); return { url: `http://127.0.0.1:${s.address().port}/v1` };
}

test('projet d’un client ou privé : Claude seulement, aucun crochet, jamais de relais', async () => {
  const r = await relais([{}], { accord: 'jamais' });
  assert.equal(r.vus.length, 1); assert.deepEqual(r.vus[0].args, []); assert.ok(!gratuit(r.vus[0]));
  const g = await relais([{}], { accord: 'jamais', options: ['--gratuit'] }); // sans personne pour répondre « oui » : rien ne part
  assert.equal(g.vus.length, 0); assert.match(g.sortie, /ne part pas chez les IA gratuites/);
});
test('pas encore demandé et personne pour répondre : Claude s’ouvre, mais sans relais', async () => {
  const r = await relais([{}], { accord: null }); assert.equal(r.vus.length, 1); assert.deepEqual(r.vus[0].args, []); assert.match(r.sortie, /des IA gratuites peuvent prendre la suite/);
});
test('--gratuit et --codex : les IA gratuites tout de suite', async () => {
  const r = await relais([{}], { options: ['--gratuit'] }); assert.equal(r.vus.length, 1); assert.ok(gratuit(r.vus[0]));
  const c = await relais([{}], { options: ['--codex'] }); assert.equal(c.vus[0].nom, 'codex'); assert.equal(c.vus[0].env.FREELLMAPI_API_KEY, CLE);
  assert.ok(c.vus[0].args.includes(`model_providers.freellmapi.base_url="${libre.url}"`), c.vus[0].args.join(' ')); assert.ok(!c.vus[0].args.join(' ').includes(CLE));
});
test('abonnement fini : le gratuit prend la suite, sans heure de retour inventée', async () => {
  const r = await relais([{ erreur: 'billing_error', message: 'Credit balance is too low' }, {}]);
  assert.equal(r.vus.length, 2, r.sortie); assert.ok(gratuit(r.vus[1])); assert.match(r.sortie, /ton abonnement ou ton crédit semble fini/); assert.doesNotMatch(r.sortie, /Claude revient vers/); assert.equal(r.garde().retourA, null);
});
test('limite d’Opus seulement : Claude continue avec Sonnet, sur l’abonnement', async () => {
  const r = await relais([{ erreur: 'rate_limit', message: 'You\'ve hit your Opus limit · resets 3:45pm' }, {}]);
  assert.equal(r.vus.length, 2); assert.ok(!gratuit(r.vus[1])); assert.equal(r.vus[1].args[r.vus[1].args.indexOf('--model') + 1], 'sonnet');
});
test('serveur chargé un instant : ce n’est pas une limite, on ne bascule pas', async () => {
  const r = await relais([{ erreur: 'rate_limit', message: 'API Error: Server is temporarily limiting requests (not your usage limit)' }], { ms: 5000 });
  assert.equal(r.vus.length, 1); assert.doesNotMatch(r.sortie, /atteint sa limite/);
});
test('FreeLLMAPI fermé : on dit ce qui attend, puis Claude reprend à son retour', async () => {
  const r = await relais([{}], { passerelle: { url: 'http://127.0.0.1:9/v1' }, etat: { retourA: Date.now() + 5000 }, pendant: ({ p }) => p.stdin.write('\n') });
  assert.match(r.sortie, /FreeLLMAPI est fermé/); assert.match(r.sortie, /Claude revient vers/); assert.equal(r.vus.length, 1, r.sortie); assert.ok(!gratuit(r.vus[0]) && !r.vus[0].env.ANTHROPIC_BASE_URL);
});
test('toutes les offres gratuites épuisées : on attend Claude au lieu de tourner en rond', async () => {
  const r = await relais([{ erreur: 'rate_limit', message: 'All providers exhausted' }, {}], { etat: { retourA: Date.now() + 6000 }, pendant: () => {} });
  assert.match(r.sortie, /épuisées/); assert.equal(r.vus.length, 2, r.sortie); assert.ok(gratuit(r.vus[0]) && !gratuit(r.vus[1])); assert.match(r.vus[1].note, /l’équipe gratuite/);
});

test('l’heure du retour : ce que Claude Code donne, sinon son message', () => {
  const m = new Date(2026, 11, 28, 14, 0).getTime(), dit = (t, u) => { const x = R.lireRetour(t, u, m); return x && new Date(x - 60_000).toString().slice(0, 21); };
  assert.equal(dit('You\'ve hit your session limit · resets 3:45pm'), 'Mon Dec 28 2026 15:45'); assert.equal(dit('resets 1am'), 'Tue Dec 29 2026 01:00');
  assert.equal(dit('You\'ve hit your weekly limit · resets Fri 12:00am'), 'Fri Jan 01 2027 00:00'); assert.equal(dit('resets Jan 3, 5pm'), 'Sun Jan 03 2027 17:00'); assert.equal(dit('resets 15:45'), 'Mon Dec 28 2026 15:45');
  assert.equal(dit('Rate limit reached'), null); assert.equal(dit('', { five_hour: { used_percentage: 100, resets_at: m / 1000 + 600 }, seven_day: { used_percentage: 40, resets_at: m / 1000 + 9999 } }), 'Mon Dec 28 2026 14:10');
});
test('la fenêtre : dossier et programme avec des espaces et des &, aucune clé sur la ligne', () => {
  let vu; R.ouvrirFenetre('C:\\Mes jeux & co', ['--gratuit', '& calc'], { plateforme: 'win32', lancer: (...a) => { vu = a; return { unref() {} }; } });
  assert.equal(vu[2].cwd, 'C:\\Mes jeux & co'); assert.equal(vu[2].windowsVerbatimArguments, true); assert.ok(!vu[1].join(' ').includes('calc')); assert.match(vu[1][3], /coder --gratuit"$/);
});
test('dans la discussion : phrases reconnues, choix du projet, jamais depuis l’extension', async () => {
  for (const t of ['Travaille avec Claude', 'continue gratuitement', 'Léo, continue gratuitement avec codex dans Mon Jeu', 'lance claude code gratuitement', 'ouvre claude dans C:\\Jeu', 'Travaille avec Claude dans Mon Jeu']) assert.ok(R.RE_RELAIS.test(t), t);
  for (const t of ['connecte claude', 'branche claude', 'tu travailles avec claude ?', 'continue', 'travaille sur mon CV', 'écris gratuitement une lettre']) assert.ok(!R.RE_RELAIS.test(t), t);
  const jeu = join(T, 'Mon Jeu'); mkdirSync(jeu); writeFileSync(join(process.env.DISLEO_DIR, 'projets.json'), JSON.stringify([{ id: 'j', nom: 'Mon Jeu', type: 'logiciel', dossier: jeu }]));
  const ouverts = [], o = { ouvrir: (...a) => ouverts.push(a), existe: async () => true, prete: async () => ({ url: 'x' }) };
  let r = await R.repondre('Travaille avec Claude', o); assert.deepEqual(r.choix, ['Travaille avec Claude dans Mon Jeu']); assert.equal(ouverts.length, 0);
  r = await R.repondre('Travaille avec Claude dans Mon Jeu', o); assert.deepEqual(ouverts.pop(), [jeu, []]); assert.match(r.texte, /prennent la suite toutes seules/);
  r = await R.repondre('Continue gratuitement dans Mon Jeu', o); assert.deepEqual(ouverts.pop(), [jeu, ['--gratuit']]); assert.match(r.texte, /Ce n’est pas Claude/);
  r = await R.repondre('Continue gratuitement', { ...o, prete: async () => ({ souci: 'cle', texte: '' }) }); assert.deepEqual(r.choix, ['Branche freellmapi']);
  r = await R.repondre('Travaille avec Claude dans Mon Jeu', { ...o, sansCartes: true }); assert.equal(ouverts.length, 0); assert.match(r.texte, /tableau/);
  r = await R.repondre(`Travaille avec Claude dans ${process.env.DISLEO_DIR}`, o); assert.equal(ouverts.length, 0, 'jamais dans le dossier de Léo');
});
test('l’équipe : celui qui relit n’est pas de la même famille que celui qui code', () => {
  const e = P.choisirEquipe([{ id: 'qwen3-coder' }, { id: 'qwen3-max' }, { id: 'llama-3.1-8b' }, { id: 'glm-5.3' }]); assert.equal(e.code, 'qwen3-coder'); assert.equal(e.relire, 'glm-5.3');
  assert.deepEqual(P.choisirEquipe([]), { chef: 'auto', explorer: 'auto:fast', code: 'auto:smart', relire: 'auto:smart' });
});
