// La voix des dessins animés : téléchargement vérifié, reprise, archive piégée, sons, cache, prononciation, routes.
// Aucun réseau, aucun vrai Piper : internet et le programme sont remplacés. Le dossier de Léo porte des accents, exprès.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync, symlinkSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-voix-')), DIR = join(TMP, 'Zoé été', '.disleo'), D = join(DIR, 'outils', 'voix');
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.DISLEO_DIR = process.env.MANDAT_DIR = DIR;
const V = await import('../src/animation/voix.mjs');
after(() => { V.pourTests(null); rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

// ---------- Une petite archive, un faux internet, un faux Piper ----------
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
const ARCHIVE = zip([['piper/', ''], ['piper/piper.exe', 'faux programme'], ['piper/espeak-ng-data/voices/!v/Léo', 'x']]);
const ONNX = Buffer.alloc(300_000, 7), REGLAGES = Buffer.from(JSON.stringify({ num_speakers: 2, phoneme_id_map: { a: [1], 'ɑ̃': [2], 'é': [3], tʃ: [4] }, phoneme_counts: {}, vowel_clusters: {} }));
const U = { prog: 'https://github.com/x/piper.zip', voix: 'https://huggingface.co/x/v.onnx', reglages: 'https://huggingface.co/x/v.onnx.json' };
const WEB = new Map([[U.prog, ARCHIVE], [U.voix, ONNX], [U.reglages, REGLAGES]]);
const FICHIERS = { win32: { url: U.prog, nom: 'piper.zip', taille: ARCHIVE.length, sha256: sha(ARCHIVE) }, voix: { url: U.voix, nom: 'voix.onnx', taille: ONNX.length, sha256: sha(ONNX) }, reglages: { url: U.reglages, nom: 'voix-origine.json', max: 5000, sha256: sha(REGLAGES) } };
let vus = [], coupe = null; // coupe : { url, apres, fois } : la connexion tombe après « apres » octets
const web = async (url, o = {}) => {
  const plage = Number(/bytes=(\d+)-/.exec(o.headers?.Range || '')?.[1] || 0), b = WEB.get(url).subarray(plage); vus.push([url, plage]);
  const tete = plage ? { status: 206, headers: { 'content-range': `bytes ${plage}-${plage + b.length - 1}/${plage + b.length}` } } : { status: 200 };
  if (coupe?.url === url && coupe.fois-- > 0) { let n = 0; const { apres } = coupe; return new Response(new ReadableStream({ pull(c) { if (n++) c.error(new TypeError('terminated')); else c.enqueue(new Uint8Array(b.subarray(0, apres))); } }), tete); }
  return new Response(b, tete);
};
const JOURNAL = join(TMP, 'appels.jsonl'), FAUX = join(TMP, 'faux-piper.mjs');
writeFileSync(FAUX, `import { writeFileSync, appendFileSync, readFileSync } from 'node:fs';
const l = readFileSync(0, 'utf8').trim().split('\\n').map(x => JSON.parse(x));
appendFileSync(${JSON.stringify(JOURNAL)}, JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2), env: Object.keys(process.env), l }) + '\\n');
for (const p of l) {
  if (p.text.includes('bloque')) await new Promise(ok => setTimeout(ok, 60000));
  if (p.text.includes('casse')) process.exit(3);
  const n = p.text.length * 2205 * 2, b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt32LE(22050, 24); b.writeUInt32LE(44100, 28); b.write('data', 36); b.writeUInt32LE(n, 40);
  writeFileSync(p.output_file, p.text.includes('coupé') ? b.subarray(0, 2000) : b);
}`);
const appels = () => (existsSync(JOURNAL) ? readFileSync(JOURNAL, 'utf8').trim().split('\n').filter(Boolean).map(x => JSON.parse(x)) : []);
let cmd = null, options = null;
const lancer = (c, args, o) => { cmd = c; options = o; return spawn(process.execPath, [FAUX, ...args], o); };
const regler = (o = {}) => { vus = []; coupe = null; V.pourTests({ plateforme: 'win32', arch: 'x64', fichiers: FICHIERS, fetch: web, lancer, pause: 1, ...o }); };
const finie = async t => { while (t.statut === 'en-cours') await new Promise(ok => setTimeout(ok, 10)); return t; };
const propre = () => rmSync(join(DIR, 'outils'), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
const pasDePassage = () => assert.deepEqual(readdirSync(D).filter(n => n.startsWith('passage-')), []);

test('les vraies adresses sont permises, en https seulement', () => {
  for (const u of ['https://github.com/a', 'https://release-assets.githubusercontent.com/a', 'https://huggingface.co/a', 'https://cas-bridge.xethub.hf.co/a']) assert.ok(V.adressePermise(u), u);
  for (const u of ['http://github.com/a', 'https://github.com.mechant.example/a', 'https://evilgithubusercontent.com/a', 'https://hf.co.example/a', 'https://a:b@github.com/', 'https://github.com:8443/a', 'file:///etc/passwd', 'rien']) assert.ok(!V.adressePermise(u), u);
});

test('macOS et les ordinateurs sans programme : indisponible, et rien ne se télécharge', () => {
  regler({ plateforme: 'darwin' }); assert.equal(V.etat().etat, 'indisponible'); assert.throws(() => V.installer(), /navigateur/);
  regler({ arch: 'ia32' }); assert.equal(V.etat().etat, 'indisponible'); assert.equal(vus.length, 0);
});

test('préparer : télécharge, vérifie, nettoie les réglages, essaie les deux personnes, puis « prête »', async () => {
  propre(); regler(); assert.equal(V.etat().etat, 'absente'); assert.equal(vus.length, 0, 'rien sans clic');
  const t = V.installer(); assert.equal(V.installer(), t, 'une seule à la fois'); assert.equal(V.etat().etat, 'en-cours'); assert.equal(V.etat().travail.id, t.id);
  assert.throws(() => V.retirer({ confirme: true }), /travaille encore/);
  await finie(t); assert.equal(t.statut, 'fait', t.etape); assert.equal(V.etat().etat, 'prete'); assert.ok(t.journal.some(l => /Mo sur \d+ Mo/.test(l)));
  const r = JSON.parse(readFileSync(join(D, 'voix.onnx.json'), 'utf8')); assert.deepEqual(Object.keys(r.phoneme_id_map).sort(), ['a', 'é']); assert.ok(!('phoneme_counts' in r) && !('vowel_clusters' in r)); assert.equal(r.num_speakers, 2);
  const a = appels().at(-1); assert.deepEqual(a.l.map(x => x.speaker_id), [1, 0]); assert.deepEqual(a.args, ['--model', 'voix.onnx', '--espeak_data', 'piper/espeak-ng-data', '--json-input']);
  assert.ok(a.l.every(x => /^passage-[\w-]+\/\d\.wav$/.test(x.output_file)), 'chemins courts, sans accent'); assert.equal(options.shell, false); assert.equal(options.windowsHide, true); assert.equal(options.cwd, D); assert.equal(cmd, join(D, 'piper', 'piper.exe'));
  assert.ok(!a.env.includes('DISLEO_DIR'), 'les réglages de Léo ne sont pas donnés au programme');
  assert.ok(!existsSync(join(D, 'piper.zip'))); assert.match(readFileSync(join(D, 'licences.txt'), 'utf8'), /CC BY-SA/); pasDePassage();
  vus = []; const t2 = V.installer(); assert.equal(t2.statut, 'fait'); assert.equal(vus.length, 0, 'déjà prête');
});

test('une empreinte fausse : le fichier est effacé, la voix n’est pas prête', async () => {
  propre(); regler({ fichiers: { ...FICHIERS, voix: { ...FICHIERS.voix, sha256: 'f'.repeat(64) } } });
  const t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /pas celui que j’attendais/); assert.equal(V.etat().etat, 'absente');
  assert.ok(!existsSync(join(D, 'voix.onnx')) && !existsSync(join(D, 'voix.onnx.partiel'))); assert.ok(!existsSync(join(D, 'piper')), 'rien n’est déplié');
});

test('un fichier plus gros que prévu est refusé pendant le téléchargement', async () => {
  propre(); regler({ fichiers: { ...FICHIERS, reglages: { ...FICHIERS.reglages, max: 20 } } });
  const t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.ok(!existsSync(join(D, 'voix-origine.json.partiel')));
});

test('internet coupé : message simple, puis la reprise continue où ça s’était arrêté', async () => {
  propre(); regler(); coupe = { url: U.voix, apres: 1000, fois: 3 };
  let t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /reprendre où ça s’est arrêté/);
  assert.equal(statSync(join(D, 'voix.onnx.partiel')).size, 3000, 'trois essais, chacun reprend'); assert.deepEqual(vus.filter(x => x[0] === U.voix).map(x => x[1]), [0, 1000, 2000]);
  vus = []; t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape); assert.deepEqual(vus, [[U.voix, 3000]], 'le reste était déjà là'); assert.equal(sha(readFileSync(join(D, 'voix.onnx'))), FICHIERS.voix.sha256);
});

test('un site qui ne sait pas reprendre : on repart du début, sans mélange', async () => {
  propre(); regler({ fetch: (u, o) => web(u, { ...o, headers: {} }) }); mkdirSync(D, { recursive: true }); writeFileSync(join(D, 'voix.onnx.partiel'), 'vieux morceau');
  const t = await finie(V.installer()); assert.equal(t.statut, 'fait', t.etape);
});

test('un renvoi vers un site inconnu est refusé avant d’y aller', async () => {
  propre(); let alle = 0; regler({ fetch: async u => { if (u.includes('mechant')) alle++; return new Response(null, { status: 302, headers: { location: 'https://mechant.example/v' } }); } });
  const t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /je ne connais pas/); assert.equal(alle, 0);
});

test('une archive piégée n’écrit rien', async () => {
  for (const nom of ['piper/../../dehors.txt', '../dehors.txt', 'autre/x', 'piper/C:/x', 'piper/a\\..\\..\\b', 'piper/nul. ']) {
    const vers = mkdtempSync(join(TMP, 'zip-')); await assert.rejects(V.deplier(zip([['piper/ok', 'x'], [nom, 'x']]), vers), V.Refus, nom); assert.deepEqual(readdirSync(vers), [], nom);
  }
});

test('un programme qui ne démarre pas : la voix ne passe jamais pour prête', async () => {
  propre(); regler({ lancer: (c, a, o) => spawn(join(TMP, 'absent'), a, o) });
  const t = await finie(V.installer()); assert.equal(t.statut, 'echec'); assert.match(t.etape, /ne démarre pas/); assert.equal(V.etat().etat, 'absente'); pasDePassage();
});

const ID = 'abcdefghijkl', scene = (qui, texte) => ({ qui, texte }), SONS = join(DIR, 'pieces', 'animations', ID);
test('parler : un son par scène, la bonne personne, un seul lancement, et seules les phrases changées sont refaites', async () => {
  propre(); regler(); await finie(V.installer()); let n = appels().length;
  const sc = { id: ID, scenes: [scene('humain', 'C’est quoi, l’énergie ?'), scene('robot', '73 % du total'), scene('leo', 'À retenir'), scene('leo', '😀'), scene('leo', 'À retenir')] };
  const r = await V.parler(sc); assert.equal(appels().length, n + 1); assert.deepEqual(appels().at(-1).l.map(x => [x.speaker_id, x.text]), [[0, 'C’est quoi, l’énergie ?'], [1, '73 pour cent du total'], [1, 'À retenir']]);
  assert.equal(r.length, 5); assert.equal(r[3], null); assert.equal(r[2].chemin, r[4].chemin); for (const s of r) if (s) { assert.equal(dirname(s.chemin), SONS); assert.ok(s.duree > 0 && existsSync(s.chemin)); }
  const { autorise } = await import('../src/fichiers.mjs'); assert.ok(autorise(r[0].chemin), 'la page peut le lire');
  await V.parler(sc); assert.equal(appels().length, n + 1, 'tout est déjà fait');
  writeFileSync(join(SONS, 'a-moi.txt'), 'x'); writeFileSync(r[2].chemin, 'abîmé');
  const r2 = await V.parler({ ...sc, scenes: [sc.scenes[0], scene('robot', 'Une autre phrase'), sc.scenes[2]] });
  assert.deepEqual(appels().at(-1).l.map(x => x.text), ['Une autre phrase', 'À retenir']); assert.equal(r2[0].chemin, r[0].chemin);
  assert.deepEqual(readdirSync(SONS).sort(), [...r2.map(s => s.chemin.slice(SONS.length + 1)), 'a-moi.txt'].sort(), 'l’ancien son est parti, ton fichier reste'); pasDePassage();
});

test('parler : un son raté, trop long ou annulé → message simple, rien ne traîne', async () => {
  const dire = (texte, o) => V.parler({ id: ID, scenes: [scene('leo', texte)] }, o);
  await assert.rejects(dire('ça casse'), /pas réussi à parler/); await assert.rejects(dire('un son coupé'), /pas réussi à parler/);
  regler({ delaiParole: 300 }); await assert.rejects(dire('ça bloque'), /trop de temps/); regler();
  const c = new AbortController(), p = dire('ça bloque aussi', { signal: c.signal }); setTimeout(() => c.abort(), 100); await assert.rejects(p, /arrêté/);
  assert.equal((await dire('Et ça repart'))[0].duree > 0, true); pasDePassage();
  await assert.rejects(V.parler({ id: '../../../etc', scenes: [] }), /retrouve pas/);
});

test('un lien à la place d’un dossier n’est jamais suivi', async t => {
  const ailleurs = mkdtempSync(join(TMP, 'ailleurs-')), l = join(DIR, 'pieces', 'animations', 'liensymbole1');
  try { symlinkSync(ailleurs, l, 'junction'); } catch { return t.skip('pas de lien possible ici'); }
  await assert.rejects(V.parler({ id: 'liensymbole1', scenes: [scene('leo', 'Bonjour')] }), /lien/); assert.deepEqual(readdirSync(ailleurs), []);
});

test('pourLire : la phrase comme on la dit', () => {
  for (const [a, b] of [
    ['73 % des élèves', '73 pour cent des élèves'], ['L’IA aide', 'L’I A aide'], ['À 130 km/h', 'À 130 kilomètres heure'], ['Ça coûte 1 500 €', 'Ça coûte 1500 euros'], ['1\u202f500\u202f000 personnes', '1500000 personnes'],
    ['1 €', '1 euro'], ['3,5 M€', '3,5 millions d’euros'], ['2 milliards €', '2 milliards d’euros'], ['$20', '20 dollars'], ['Le n° 5', 'Le numéro 5'], ['Il fait -5 °C', 'Il fait moins 5 degrés'], ['De 2020-2024', 'De 2020 à 2024'],
    ['Covid-19', 'Covid-19'], ['Bravo 🎉👍🏽 !', 'Bravo !'], ['À 14h30', 'À 14 heures 30'], ['24h/24', '24 heures sur 24'], ['3/4 des gens', '3 sur 4 des gens'], ['Le 1er août', 'Le premier août'], ['Au XIXe siècle', 'Au dix-neuvième siècle'], ['Le CO2 et le CO₂', 'Le C O 2 et le C O 2'],
    ['Léo dit « bonjour »', 'Léo dit bonjour'], ['En 2024 300 personnes', 'En 2024 300 personnes'], ['Voir https://exemple.fr/a?b=1 ici', 'Voir ici'], ['DIAMANT', 'DIAMANT'], ['Un mot (très) court.', 'Un mot, très, court.'], ['Une ligne\nune autre', 'Une ligne une autre'], ['😀', ''], [null, ''],
  ]) assert.equal(V.pourLire(a), b);
});

test('les routes : état, préparer, parler (scénario validé seulement), retirer avec ton oui', async () => {
  const A = await import('../src/animation/atelier.mjs'), Sc = await import('../src/animation/scenario.mjs');
  const appel = async (method, chemin, corps = {}) => { let r; const req = Object.assign(new EventEmitter(), { method, headers: {}, socket: new EventEmitter() }); await A.router(req, new URL('http://x/api/animations/voix' + chemin), (code, o) => { r = { code, ...o }; }, async () => corps); assert.equal(req.socket.listenerCount('close'), 0); return r; };
  let r = await appel('GET', ''); assert.equal(r.code, 200); assert.equal(r.etat, 'prete'); assert.equal((await appel('GET', '/installer')).code, 405);
  r = await appel('POST', '/installer'); assert.equal(r.travail.statut, 'fait'); assert.ok(r.travail.id && r.travail.titre && r.travail.etapes.length);
  const id = 'route1234567', f = join(DIR, 'animations', `${id}.json`), ranger = etat => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify({ v: 1, id, scenario: Sc.nettoyer({ id, etat, titre: 'Essai', question: 'Q ?', sources: [], scenes: ['humain', 'robot', 'leo'].map((qui, i) => ({ qui, action: 'explique', decor: 'bureau', objet: 'rien', texte: `Phrase ${i}`, court: '', chiffre: '', fait: null })) }) })); };
  ranger('a-valider'); assert.equal((await appel('POST', `/${id}`)).code, 400);
  ranger('valide'); r = await appel('POST', `/${id}`, { scenes: [{ texte: 'pirate' }] }); assert.equal(r.code, 200, r.erreur); assert.equal(r.sons.length, 3); assert.ok(r.sons.every(s => s.duree > 0 && existsSync(s.chemin)));
  assert.equal((await appel('POST', '/inconnue1234')).code, 404); assert.equal((await appel('POST', '/..%2f..')).code, 404);
  assert.equal((await appel('POST', '/retirer')).code, 400); assert.equal(V.etat().etat, 'prete');
  writeFileSync(join(D, 'a-moi.txt'), 'x'); r = await appel('POST', '/retirer', { confirme: true }); assert.equal(r.code, 200); assert.equal(r.etat, 'absente'); assert.deepEqual(readdirSync(D), ['a-moi.txt'], 'seulement les fichiers de Léo');
  assert.equal((await appel('POST', `/${id}`)).code, 409);
});
