// La voix de Léo : téléchargement vérifié, reprise, archive piégée, secours, sons, volume, cache, lecture du chat, routes.
// Aucun réseau, aucun vrai programme : internet et les programmes sont remplacés. Le dossier de Léo porte des accents, exprès.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync, symlinkSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-voix-')), DIR = join(TMP, 'Zoé été', '.disleo'), D = join(DIR, 'outils', 'voix'), P = join(D, 'pocket');
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = process.env.MANDAT_DIR = DIR;
const V = await import('../src/animation/voix.mjs');
after(() => { V.pourTests(null); rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

// ---------- De petites archives, un faux internet, de faux programmes ----------
function zip(entrees) {
  const loc = [], cen = []; let pos = 0;
  for (const [nom, contenu] of entrees) {
    const n = Buffer.from(nom), brut = Buffer.from(contenu), c = deflateRawSync(brut), l = Buffer.alloc(30), e = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(c.length, 18); l.writeUInt32LE(brut.length, 22); l.writeUInt16LE(n.length, 26);
    e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(8, 10); e.writeUInt32LE(c.length, 20); e.writeUInt32LE(brut.length, 24); e.writeUInt16LE(n.length, 28); e.writeUInt32LE(pos, 42);
    loc.push(l, n, c); cen.push(e, n); pos += 30 + n.length + c.length;
  }
  const table = Buffer.concat(cen), fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entrees.length, 8); fin.writeUInt16LE(entrees.length, 10); fin.writeUInt32LE(table.length, 12); fin.writeUInt32LE(pos, 16);
  return Buffer.concat([...loc, table, fin]);
}
const sha = b => createHash('sha256').update(b).digest('hex');
const GH = 'https://github.com/x/', HF = 'https://huggingface.co/x/', WEB = new Map();
const f = (url, nom, b, plus) => { WEB.set(url, b); return { url, nom, taille: b.length, sha256: sha(b), ...plus }; };
const REGLAGES = Buffer.from(JSON.stringify({ num_speakers: 2, phoneme_id_map: { a: [1], 'ɑ̃': [2], 'é': [3], tʃ: [4] }, phoneme_counts: {}, vowel_clusters: {} }));
const FICHIERS = {
  win32: f(GH + 'pocket.zip', 'pocket.zip', zip([['pocket-x/', ''], ['pocket-x/LICENSE', 'MIT'], ['pocket-x/pocket-tts.exe', 'faux programme']]), { racine: 'pocket-x' }),
  modele: f(HF + 'model', 'modele.safetensors', Buffer.alloc(300_000, 7)), mots: f(HF + 'tokenizer', 'tokenizer.json', Buffer.from('{"mots":1}')),
  voix: Object.fromEntries(['giovanni', 'daan', 'estelle', 'michael'].map((n, i) => [n, f(HF + n, `${n}.safetensors`, Buffer.alloc(4000 + i, i))])),
  piper: { win32: f(GH + 'piper.zip', 'piper.zip', zip([['piper/', ''], ['piper/piper.exe', 'vieux programme'], ['piper/espeak-ng-data/voices/!v/Léo', 'x']]), { racine: 'piper' }),
    voix: f(HF + 'v.onnx', 'voix.onnx', Buffer.alloc(90_000, 5)), reglages: { ...f(HF + 'v.onnx.json', 'voix-origine.json', REGLAGES), taille: undefined, max: 5000 } },
};
const MODELE = FICHIERS.modele.url;
let vus = [], coupe = null; // coupe : { url, apres, fois } : la connexion tombe après « apres » octets
const web = async (url, o = {}) => {
  const plage = Number(/bytes=(\d+)-/.exec(o.headers?.Range || '')?.[1] || 0), b = WEB.get(url).subarray(plage); vus.push([url, plage]);
  const tete = plage ? { status: 206, headers: { 'content-range': `bytes ${plage}-${plage + b.length - 1}/${plage + b.length}` } } : { status: 200 };
  if (coupe?.url === url && coupe.fois-- > 0) { let n = 0; const { apres } = coupe; return new Response(new ReadableStream({ pull(c) { if (n++) c.error(new TypeError('terminated')); else c.enqueue(new Uint8Array(b.subarray(0, apres))); } }), tete); }
  return new Response(b, tete);
};
const JOURNAL = join(TMP, 'appels.jsonl'), FAUX = join(TMP, 'faux-programme.mjs');
writeFileSync(FAUX, `import { writeFileSync, appendFileSync, readFileSync } from 'node:fs';
const a = process.argv.slice(2), entree = readFileSync(0, 'utf8'); if (a[0] === '--version') process.exit(0);
const val = n => a[a.indexOf(n) + 1], piper = a.includes('--json-input'), l = piper ? entree.trim().split('\\n').map(x => JSON.parse(x)) : [{ text: entree, output_file: val('--output-path') }], hz = piper ? 22050 : 24000;
for (const p of l) {
  if (p.text.includes('bloque')) await new Promise(ok => setTimeout(ok, 60000));
  if (p.text.includes('lent')) await new Promise(ok => setTimeout(ok, 250));
  if (p.text.includes('casse')) process.exit(3);
  const n = Math.min(p.text.length, 40) * 1200, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(hz, 24); b.writeUInt32LE(hz * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(900 * Math.sin(i / 9)), 44 + i * 2);
  writeFileSync(p.output_file, p.text.includes('coupé') ? b.subarray(0, 2000) : b);
}
appendFileSync(${JSON.stringify(JOURNAL)}, JSON.stringify({ cwd: process.cwd(), args: a, env: Object.keys(process.env), l }) + '\\n');`);
const appels = () => (existsSync(JOURNAL) ? readFileSync(JOURNAL, 'utf8').trim().split('\n').filter(Boolean).map(x => JSON.parse(x)) : []);
const depuis = n => appels().slice(n), dits = n => depuis(n).flatMap(a => a.l.map(x => [a.args.includes('--voice') ? a.args[a.args.indexOf('--voice') + 1].replace('.safetensors', '') : x.speaker_id, x.text])).sort((a, b) => (a[1] < b[1] ? -1 : 1));
let lances = [], ensemble = 0, plusEnsemble = 0;
const lancer = (c, args, o) => { lances.push([c, args, o]); plusEnsemble = Math.max(plusEnsemble, ++ensemble); return spawn(process.execPath, [FAUX, ...args], o).on('close', () => { ensemble--; }); };
const sansPocket = (c, args, o) => (/pocket-tts/.test(c) ? spawn(process.execPath, ['-e', 'process.exit(132)'], o) : lancer(c, args, o)); // un processeur trop ancien
const regler = (o = {}) => { vus = []; lances = []; coupe = null; V.pourTests({ plateforme: 'win32', arch: 'x64', fichiers: FICHIERS, fetch: web, lancer, pause: 1, ...o }); };
const finie = async t => { while (t.statut === 'en-cours') await new Promise(ok => setTimeout(ok, 10)); return t; };
const propre = () => rmSync(join(DIR, 'outils'), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
const pasDePassage = () => { for (const d of [D, P]) if (existsSync(d)) assert.deepEqual(readdirSync(d).filter(n => n.startsWith('passage-')), []); };
// L'ancienne voix, telle que la version d'avant l'a laissée sur le PC.
const ancienneVoix = () => { propre(); mkdirSync(join(D, 'piper'), { recursive: true }); for (const [n, c] of [['piper/piper.exe', 'x'], ['voix.onnx', WEB.get(HF + 'v.onnx')], ['voix.onnx.json', '{}'], ['voix-origine.json', '{}'], ['licences.txt', 'x'], ['prete.json', JSON.stringify({ version: 'piper-2023.11.14-2/upmc-medium/1', programme: 'x', voix: 'x' })]]) writeFileSync(join(D, n), c); };

test('les vraies adresses sont permises, en https seulement', () => {
  for (const u of ['https://github.com/a', 'https://release-assets.githubusercontent.com/a', 'https://huggingface.co/a', 'https://us.aws.cdn.hf.co/a']) assert.ok(V.adressePermise(u), u);
  for (const u of ['http://github.com/a', 'https://github.com.mechant.example/a', 'https://evilgithubusercontent.com/a', 'https://hf.co.example/a', 'https://a:b@github.com/', 'https://github.com:8443/a', 'file:///etc/passwd', 'rien']) assert.ok(!V.adressePermise(u), u);
});

test('les vrais fichiers : adresses permises, version fixée, empreintes entières, aucune voix non commerciale', () => {
  const code = readFileSync(new URL('../src/animation/voix.mjs', import.meta.url), 'utf8');
  assert.equal((code.match(/'[0-9a-f]{64}'/g) || []).length, 12); assert.ok(!/jean|cosette/i.test(code.replace(/Jean\|/g, ''))); assert.ok(/resolve\/[0-9a-f]{40}\//.test(code), 'le modèle est pris à une version précise');
  const y = readFileSync(new URL('../src/animation/voix-reglages.yaml', import.meta.url), 'utf8'); assert.match(y, /^weights_path: modele\.safetensors$/m); assert.match(y, /tokenizer_path: tokenizer\.json$/m); assert.ok(!/https?:|hf:/.test(y), 'rien ne se télécharge en parlant');
  V.pourTests({ plateforme: 'win32', arch: 'x64' }); const e = V.etat(); assert.equal(e.taille, 'environ 245 Mo'); assert.match(e.credits, /Kyutai.*CC BY 4\.0/); assert.match(V.CREDITS, /Pocket TTS/);
});

test('macOS et les ordinateurs sans programme : indisponible, et rien ne se télécharge', () => {
  regler({ plateforme: 'darwin' }); assert.equal(V.etat().etat, 'indisponible'); assert.throws(() => V.installer(), /navigateur/);
  regler({ arch: 'ia32' }); assert.equal(V.etat().etat, 'indisponible'); assert.equal(vus.length, 0);
});

test('préparer : télécharge, vérifie, essaie les trois voix, puis « prête »', async () => {
  propre(); regler(); assert.equal(V.etat().etat, 'absente'); assert.equal(V.etat().parle, false); assert.equal(vus.length, 0, 'rien sans clic');
  const t = V.installer(); assert.equal(V.installer(), t, 'une seule à la fois'); assert.equal(V.etat().etat, 'en-cours'); assert.equal(V.etat().travail.id, t.id);
  assert.throws(() => V.retirer({ confirme: true }), /travaille encore/);
  await finie(t); assert.equal(t.statut, 'fait', t.etape); const e = V.etat(); assert.deepEqual([e.etat, e.parle, e.mieux], ['prete', true, false]); assert.ok(t.journal.some(l => /Mo sur \d+ Mo/.test(l)));
  assert.deepEqual(vus.map(x => x[0]), [GH + 'pocket.zip', MODELE, HF + 'tokenizer', HF + 'giovanni', HF + 'estelle', HF + 'michael'], 'seulement les trois voix utiles');
  assert.deepEqual(dits(0), [['giovanni', 'Bonjour, je suis Léo.'], ['estelle', 'Et moi, je pose les questions.'], ['michael', 'Je suis le robot.']]);
  assert.deepEqual(lances[0][1], ['--version'], 'le programme est essayé avant de télécharger le reste');
  const [cmd, args, o] = lances[1]; assert.equal(cmd, join(P, 'programme', 'pocket-tts.exe')); assert.deepEqual(args.slice(0, 9), ['generate', '-q', '--config', 'reglages.yaml', '--voice', 'giovanni.safetensors', '--text', '-', '--output-path']);
  assert.match(args[9], /^passage-[\w-]+\/\d\.wav$/, 'chemin court, sans accent'); assert.deepEqual([o.shell, o.windowsHide, o.cwd], [false, true, P]);
  assert.ok(!('DISLEO_DIR' in o.env), 'les réglages de Léo ne sont pas donnés au programme'); assert.equal(o.env.HTTPS_PROXY, 'http://127.0.0.1:9', 'aucune porte vers internet');
  assert.ok(!existsSync(join(P, 'pocket.zip'))); assert.match(readFileSync(join(P, 'licences.txt'), 'utf8'), /Kyutai/); assert.match(readFileSync(join(P, 'reglages.yaml'), 'utf8'), /modele\.safetensors/); pasDePassage();
  vus = []; const t2 = V.installer(); assert.equal(t2.statut, 'fait'); assert.equal(vus.length, 0, 'déjà prête');
});

test('une autre voix pour Léo : seul le petit fichier qui manque est téléchargé, et Sam change si Léo prend la sienne', async () => {
  regler({ leo: 'daan' }); assert.equal(V.etat().etat, 'absente'); let n = appels().length;
  let t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape); assert.deepEqual(vus.map(x => x[0]), [GH + 'pocket.zip', HF + 'daan']); assert.deepEqual(dits(n).map(x => x[0]), ['daan', 'estelle', 'michael']); assert.ok(!existsSync(join(P, 'giovanni.safetensors')), 'la voix qui ne sert plus est retirée');
  regler({ leo: 'estelle' }); n = appels().length; t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape); assert.deepEqual(dits(n), [['estelle', 'Bonjour, je suis Léo.'], ['giovanni', 'Et moi, je pose les questions.'], ['michael', 'Je suis le robot.']]);
});

test('une empreinte fausse : le fichier est effacé, la voix n’est pas prête', async () => {
  propre(); regler({ fichiers: { ...FICHIERS, modele: { ...FICHIERS.modele, sha256: 'f'.repeat(64) } } });
  const t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /pas celui que j’attendais/); assert.equal(V.etat().etat, 'absente'); assert.ok(!existsSync(join(P, 'modele.safetensors')) && !existsSync(join(P, 'modele.safetensors.partiel')));
  regler({ fichiers: { ...FICHIERS, win32: { ...FICHIERS.win32, sha256: 'f'.repeat(64) } } }); propre(); await finie(V.installer()); assert.ok(!existsSync(join(P, 'programme')), 'rien n’est déplié'); assert.equal(lances.length, 0, 'rien n’est lancé');
});

test('un fichier plus gros que prévu est refusé pendant le téléchargement', async () => {
  propre(); regler({ fichiers: { ...FICHIERS, mots: { ...FICHIERS.mots, taille: 5 } } });
  const t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.ok(!existsSync(join(P, 'tokenizer.json.partiel')));
});

test('internet coupé : message simple, puis la reprise continue où ça s’était arrêté', async () => {
  propre(); regler(); coupe = { url: MODELE, apres: 1000, fois: 3 };
  let t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /reprendre où ça s’est arrêté/); assert.ok(!vus.some(x => x[0].includes('piper')), 'une coupure n’amène pas le secours');
  assert.equal(statSync(join(P, 'modele.safetensors.partiel')).size, 3000, 'trois essais, chacun reprend'); assert.deepEqual(vus.filter(x => x[0] === MODELE).map(x => x[1]), [0, 1000, 2000]);
  vus = []; t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape); assert.deepEqual(vus[0], [MODELE, 3000], 'le programme était déjà là'); assert.equal(sha(readFileSync(join(P, 'modele.safetensors'))), FICHIERS.modele.sha256);
});

test('un site qui ne sait pas reprendre : on repart du début, sans mélange', async () => {
  propre(); regler({ fetch: (u, o) => web(u, { ...o, headers: {} }) }); mkdirSync(P, { recursive: true }); writeFileSync(join(P, 'modele.safetensors.partiel'), 'vieux morceau');
  const t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape);
});

test('un renvoi vers un site inconnu est refusé avant d’y aller', async () => {
  propre(); let alle = 0; regler({ fetch: async u => { if (u.includes('mechant')) alle++; return new Response(null, { status: 302, headers: { location: 'https://mechant.example/v' } }); } });
  const t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /je ne connais pas/); assert.equal(alle, 0);
});

test('une archive piégée n’écrit rien', async () => {
  for (const nom of ['pocket-x/../../dehors.txt', '../dehors.txt', 'autre/x', 'pocket-xy/x', 'pocket-x/C:/x', 'pocket-x/a\\..\\..\\b', 'pocket-x/nul. ']) {
    const vers = mkdtempSync(join(TMP, 'zip-')); await assert.rejects(V.deplier(zip([['pocket-x/ok', 'x'], [nom, 'x']]), vers, 'pocket-x'), V.Refus, nom); assert.deepEqual(readdirSync(vers), [], nom);
  }
});

test('un ordinateur trop ancien : Léo prend l’ancienne voix, sans télécharger les 200 Mo, et ne propose plus la nouvelle', async () => {
  propre(); regler({ lancer: sansPocket }); const n = appels().length, t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape); assert.match(t.etape, /plus légère/);
  assert.ok(!vus.some(x => x[0] === MODELE)); assert.ok(!existsSync(P), 'rien d’inutile ne reste'); const e = V.etat(); assert.deepEqual([e.etat, e.mieux], ['prete', false]); assert.match(e.credits, /Jessica/);
  assert.equal(appels().length, n + 1, 'un seul lancement pour les trois phrases'); const a = appels().at(-1); assert.deepEqual(a.l.map(x => x.speaker_id), [1, 0, 1]); assert.deepEqual(a.args, ['--model', 'voix.onnx', '--espeak_data', 'piper/espeak-ng-data', '--json-input']);
  const r = JSON.parse(readFileSync(join(D, 'voix.onnx.json'), 'utf8')); assert.deepEqual(Object.keys(r.phoneme_id_map).sort(), ['a', 'é']); assert.ok(!('phoneme_counts' in r) && !('vowel_clusters' in r)); assert.equal(r.num_speakers, 2); pasDePassage();
  vus = []; assert.equal(V.installer().statut, 'fait'); assert.equal(vus.length, 0);
});

test('le programme démarre mais ne parle pas : même secours ; si rien ne démarre, la voix ne passe jamais pour prête', async () => {
  propre(); regler({ lancer: (c, a, o) => (/pocket-tts/.test(c) && a[0] === 'generate' ? spawn(process.execPath, ['-e', 'process.exit(1)'], o) : lancer(c, a, o)) });
  let t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape); assert.match(V.etat().credits, /Piper/);
  propre(); regler({ lancer: (c, a, o) => spawn(join(TMP, 'absent'), a, o) }); t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /ne démarre pas/); assert.equal(V.etat().etat, 'absente'); pasDePassage();
});

const ID = 'abcdefghijkl', scene = (qui, texte) => ({ qui, texte }), SONS = join(DIR, 'pieces', 'animations', ID);
test('l’ancienne voix est gardée, la nouvelle est proposée, et elle parle encore pendant le téléchargement', async () => {
  ancienneVoix(); regler(); let e = V.etat(); assert.deepEqual([e.etat, e.parle, e.mieux], ['prete', true, true]); assert.match(e.credits, /Jessica/); assert.equal(vus.length, 0);
  const sc = { id: ID, scenes: [scene('humain', 'Bonjour')] }, n = appels().length, [avant] = await V.parler(sc); assert.deepEqual(dits(n), [[0, 'Bonjour']]);
  let ouvrir; const porte = new Promise(ok => { ouvrir = ok; }); regler({ fetch: async (u, o) => { await porte; return web(u, o); } });
  const t = V.installer(); e = V.etat(); assert.deepEqual([e.etat, e.parle], ['en-cours', true]); assert.equal((await V.parler({ id: ID, scenes: [scene('leo', 'Pendant ce temps')] })).length, 1); ouvrir();
  await finie(t); assert.equal(t.statut, 'fait', t.etape); e = V.etat(); assert.deepEqual([e.etat, e.mieux], ['prete', false]); assert.match(e.credits, /Pocket/);
  assert.deepEqual(readdirSync(D).sort(), ['pocket', 'prete.json'], 'l’ancienne voix a rendu la place'); assert.notEqual((await V.parler(sc))[0].chemin, avant.chemin, 'les sons sont refaits avec la nouvelle voix');
});

test('l’ancienne voix reste si la nouvelle ne marche pas ici', async () => {
  ancienneVoix(); regler({ lancer: sansPocket }); const t = await finie(V.installer()); assert.equal(t.statut, 'fait'); assert.match(t.etape, /je garde celle que tu as/); const e = V.etat(); assert.deepEqual([e.etat, e.parle, e.mieux], ['prete', true, false]); assert.ok(!existsSync(P));
});

test('parler : un son par scène, la bonne voix, deux programmes au plus, et seules les phrases changées sont refaites', async () => {
  propre(); regler(); await finie(V.installer()); let n = appels().length; plusEnsemble = 0;
  const sc = { id: ID, scenes: [scene('humain', 'C’est quoi, l’énergie ?'), scene('robot', '73 % du total, lent'), scene('leo', 'À retenir, lent'), scene('leo', '😀'), scene('leo', 'À retenir, lent'), scene('leo', 'Un autre, lent'), scene('robot', 'Et un autre, lent')] };
  const p = V.parler(sc), avances = new Set(); while (!avances.has(5) && !await Promise.race([p.then(() => true), new Promise(ok => setTimeout(ok, 10))])) { const a = V.avance(ID); if (a) { avances.add(a.fait); assert.equal(a.total, 5); } }
  const r = await p; assert.ok(avances.size > 1, 'l’avancement se voit'); assert.equal(V.avance(ID), null);
  assert.deepEqual(dits(n), [['giovanni', 'À retenir, lent.'], ['estelle', 'C’est quoi, l’énergie ?'], ['michael', 'Et un autre, lent.'], ['giovanni', 'Un autre, lent.'], ['michael', 'soixante-treize pour cent du total, lent.']].sort((a, b) => (a[1] < b[1] ? -1 : 1)));
  assert.equal(plusEnsemble, 2, 'deux programmes ensemble, jamais trois');
  assert.equal(r.length, 7); assert.equal(r[3], null); assert.equal(r[2].chemin, r[4].chemin); for (const s of r) if (s) { assert.equal(dirname(s.chemin), SONS); assert.ok(s.duree > 0 && existsSync(s.chemin)); }
  const { autorise } = await import('../src/fichiers.mjs'); assert.ok(autorise(r[0].chemin), 'la page peut le lire');
  n = appels().length; await V.parler(sc); assert.equal(appels().length, n, 'tout est déjà fait');
  // Une simulation a 16 scènes : les dernières parlent aussi (essai Windows du 31 déc. 2026 : quatre étaient muettes).
  const seize = await V.parler({ id: ID, scenes: Array.from({ length: 16 }, () => sc.scenes[2]) }); assert.equal(seize.filter(Boolean).length, 16); await V.parler(sc); n = appels().length;
  writeFileSync(join(SONS, 'a-moi.txt'), 'x'); writeFileSync(r[2].chemin, 'abîmé');
  const r2 = await V.parler({ ...sc, scenes: [sc.scenes[0], scene('robot', 'Une autre phrase'), sc.scenes[2]] });
  assert.deepEqual(dits(n).map(x => x[1]).sort(), ['Une autre phrase.', 'À retenir, lent.']); assert.equal(r2[0].chemin, r[0].chemin);
  assert.deepEqual(readdirSync(SONS).sort(), [...r2.map(s => s.chemin.slice(SONS.length + 1)), 'a-moi.txt'].sort(), 'l’ancien son est parti, ton fichier reste'); pasDePassage();
});

test('parler : un son raté, trop long ou annulé → message simple, rien ne traîne', async () => {
  const dire = (textes, o) => V.parler({ id: ID, scenes: [textes].flat().map(t => scene('leo', t)) }, o);
  await assert.rejects(dire(['ça casse', 'ça bloque un peu', 'ça bloque encore']), /pas réussi à parler/, 'la première panne arrête les autres'); await assert.rejects(dire('un son coupé'), /pas réussi à parler/);
  regler({ delaiParole: 300 }); await assert.rejects(dire('ça bloque'), /trop de temps/); regler();
  const c = new AbortController(), p = dire(['ça bloque aussi', 'ça bloque toujours', 'ça bloque enfin'], { signal: c.signal }); setTimeout(() => c.abort(), 100); await assert.rejects(p, /arrêté/);
  assert.equal((await dire('Et ça repart'))[0].duree > 0, true); pasDePassage(); assert.equal(V.avance(ID), null);
  await assert.rejects(V.parler({ id: '../../../etc', scenes: [] }), /retrouve pas/);
});

test('un lien à la place d’un dossier n’est jamais suivi', async t => {
  const ailleurs = mkdtempSync(join(TMP, 'ailleurs-')), l = join(DIR, 'pieces', 'animations', 'liensymbole1');
  try { symlinkSync(ailleurs, l, 'junction'); } catch { return t.skip('pas de lien possible ici'); }
  await assert.rejects(V.parler({ id: 'liensymbole1', scenes: [scene('leo', 'Bonjour')] }), /lien/); assert.deepEqual(readdirSync(ailleurs), []);
});

// ---------- Le volume ----------
function wav(x, hz = 24000) { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(hz, 24); b.writeUInt32LE(hz * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); x.forEach((v, i) => b.writeInt16LE(Math.round(v), 44 + i * 2)); return b; }
const lu = b => Array.from({ length: b.readUInt32LE(40) / 2 }, (_, i) => b.readInt16LE(44 + i * 2)), force = x => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
test('reglerSon : même volume pour tous, jamais de saturation, un silence à la fin', () => {
  const ton = (a, n = 24000) => Array.from({ length: n }, (_, i) => a * Math.sin(i / 10));
  for (const a of [700, 3000, 12000, 32000]) { const x = lu(V.reglerSon(wav(ton(a)))); assert.ok(Math.abs(force(x.slice(0, 24000)) / 3277 - 1) < .02, `volume ${a}`); assert.ok(x.length >= 28700 && x.slice(-4700).every(v => v === 0), 'au moins 0,2 s de silence'); }
  const avecSilence = [...ton(1000), ...Array(24000).fill(0)], y = lu(V.reglerSon(wav(avecSilence))); assert.equal(y.length, 48000, 'un silence déjà là est gardé'); assert.ok(Math.abs(force(y.slice(0, 24000)) / 3277 - 1) < .02, 'les silences ne comptent pas');
  const pointe = ton(300); pointe[500] = 9000; const z = lu(V.reglerSon(wav(pointe))); assert.ok(Math.max(...z.map(Math.abs)) <= 32767 * .951, 'pas de saturation'); assert.ok(Math.max(...z.map(Math.abs)) > 30000);
  const muet = wav(Array(1000).fill(0)); assert.equal(V.reglerSon(muet), muet); const autre = Buffer.from('pas un son du tout, vraiment pas'); assert.equal(V.reglerSon(autre), autre); const stereo = wav(ton(500)); stereo.writeUInt16LE(2, 22); assert.equal(V.reglerSon(stereo), stereo);
});

test('phrases : la première seule pour commencer vite, les autres groupées, sans couper « M. Dupont » ni lire les renvois', () => {
  assert.deepEqual(V.phrases('Un vaccin protège. [1] M. Dupont l’a dit en 1980 ! Vraiment ?\n- Il a raison [2, 3]\n1. Lave tes mains'), ['Un vaccin protège.', 'monsieur Dupont l’a dit en mille neuf cent quatre-vingts ! Vraiment ? Il a raison. un, Lave tes mains.']);
  const l = V.phrases('Voici une phrase assez longue pour compter. '.repeat(60)); assert.ok(l.length > 5 && l.every(p => p.length < 260)); assert.equal(l[0], 'Voici une phrase assez longue pour compter.');
  const s = V.phrases('mot, '.repeat(390)); assert.ok(s.every(p => p.length < 260)); assert.equal(s.join(' ').match(/mot/g).length, 390, 'rien n’est perdu'); assert.ok(V.phrases('x'.repeat(5000)).every(p => p.length < 260));
  assert.deepEqual([V.phrases(''), V.phrases(null), V.phrases('😀 … !')], [[], [], []]); assert.deepEqual(V.phrases('Le Pr. Il dit 3.5 et U.S.A.').length > 0, true);
});

test('les routes : état, préparer, parler (scénario validé seulement), lire, retirer avec ton oui', async () => {
  const A = await import('../src/animation/atelier.mjs'), Sc = await import('../src/animation/scenario.mjs');
  const appel = async (method, chemin, corps = {}) => { let r; const req = Object.assign(new EventEmitter(), { method, headers: {}, socket: new EventEmitter() }); await A.router(req, new URL('http://x/api/animations/voix' + chemin), (code, o) => { r = { code, ...o }; }, async () => corps, (code, tete, son) => { r = { code, tete, son }; }); assert.equal(req.socket.listenerCount('close'), 0); return r; };
  let r = await appel('GET', ''); assert.equal(r.code, 200); assert.equal(r.etat, 'prete'); assert.equal((await appel('GET', '/installer')).code, 405);
  r = await appel('POST', '/installer'); assert.equal(r.travail.statut, 'fait'); assert.ok(r.travail.id && r.travail.titre && r.travail.etapes.length);
  const id = 'route1234567', fichier = join(DIR, 'animations', `${id}.json`), ranger = etat => { mkdirSync(dirname(fichier), { recursive: true }); writeFileSync(fichier, JSON.stringify({ v: 1, id, scenario: Sc.nettoyer({ id, etat, titre: 'Essai', question: 'Q ?', sources: [], scenes: ['humain', 'robot', 'leo'].map((qui, i) => ({ qui, action: 'explique', decor: 'bureau', objet: 'rien', texte: `Phrase ${i}`, court: '', chiffre: '', fait: null })) }) })); };
  ranger('a-valider'); assert.equal((await appel('POST', `/${id}`)).code, 400);
  ranger('valide'); r = await appel('POST', `/${id}`, { scenes: [{ texte: 'pirate' }] }); assert.equal(r.code, 200, r.erreur); assert.equal(r.sons.length, 3); assert.ok(r.sons.every(s => s.duree > 0 && existsSync(s.chemin)));
  r = await appel('GET', `/${id}`); assert.deepEqual([r.code, r.fait, r.total], [200, 0, 0]);
  assert.equal((await appel('POST', '/inconnue1234')).code, 404); assert.equal((await appel('POST', '/..%2f..')).code, 404);
  const n = appels().length; r = await appel('POST', '/lire', { texte: 'Bonjour. Il est 17 h 30.', n: 1 }); assert.equal(r.code, 200); assert.equal(r.tete['Content-Type'], 'audio/wav'); assert.equal(r.tete['X-Phrases'], '2'); assert.equal(r.son.toString('latin1', 0, 4), 'RIFF'); assert.deepEqual(dits(n), [['giovanni', 'Il est dix-sept heures trente.']]); pasDePassage();
  for (const b of [{}, { texte: 'Bonjour.', n: 1 }, { texte: 'Bonjour.', n: -1 }, { texte: 'Bonjour.', n: '0' }, { texte: ['x'] }, { texte: '😀' }]) assert.equal((await appel('POST', '/lire', b)).code, 400, JSON.stringify(b)); assert.equal((await appel('GET', '/lire')).code, 405);
  assert.equal((await appel('POST', '/retirer')).code, 400); assert.equal(V.etat().etat, 'prete');
  writeFileSync(join(P, 'a-moi.txt'), 'x'); r = await appel('POST', '/retirer', { confirme: true }); assert.equal(r.code, 200); assert.equal(r.etat, 'absente'); assert.deepEqual([readdirSync(D), readdirSync(P)], [['pocket'], ['a-moi.txt']], 'seulement les fichiers de Léo');
  assert.equal((await appel('POST', `/${id}`)).code, 409); assert.equal((await appel('POST', '/lire', { texte: 'Bonjour.' })).code, 409);
  ancienneVoix(); writeFileSync(join(D, 'a-moi.txt'), 'x'); assert.equal(V.retirer({ confirme: true }).etat, 'absente'); assert.deepEqual(readdirSync(D), ['a-moi.txt']);
});
