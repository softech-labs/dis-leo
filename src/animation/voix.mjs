// La voix des dessins animés, fabriquée sur ton PC avec Piper (un programme libre). Rien n'est ajouté à Windows : tout tient dans
// ~/.disleo/outils/voix, et « retirer » l'enlève. Tes phrases ne partent jamais sur internet.
// - etat()             : 'prete' | 'absente' | 'en-cours' | 'indisponible' (macOS : la page garde la voix du navigateur).
// - installer()        : SEULEMENT sur ton clic. Télécharge (reprend après une coupure), vérifie l'empreinte de chaque fichier,
//                        essaie une phrase, et alors seulement note que la voix est prête.
// - parler(scenario)   : un son WAV par scène, dans pieces/animations/<id>/. Seules les phrases changées sont refaites.
// - pourLire(texte)    : la phrase comme on la dit (« 73 % » → « 73 pour cent »).
// Voix : Jessica et Pierre (jeu UPMC, CC BY-SA 4.0). Programme : Piper (MIT), avec espeak-ng (GPL-3.0).
import { mkdirSync, lstatSync, readFileSync, writeFileSync, readdirSync, rmSync, rmdirSync, openSync, readSync, closeSync, constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { dossier, remplacer } from '../store.mjs';
import { ouvrirZip } from '../documents/zip.mjs';
import { noterErreur } from '../journal.mjs';
import * as travaux from '../travaux.mjs';

export class Refus extends Error {}
const PIPER = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/', VOIX = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/upmc/medium/fr_FR-upmc-medium.onnx';
// Ce qui est téléchargé, et rien d'autre. L'empreinte est la vraie sécurité : un octet changé et le fichier est refusé.
const FICHIERS = {
  win32: { url: PIPER + 'piper_windows_amd64.zip', nom: 'piper.zip', taille: 22477236, sha256: 'f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea' },
  linux: { url: PIPER + 'piper_linux_x86_64.tar.gz', nom: 'piper.tar.gz', taille: 26460462, sha256: 'a50cb45f355b7af1f6d758c1b360717877ba0a398cc8cbe6d2a7a3a26e225992' },
  voix: { url: VOIX, nom: 'voix.onnx', taille: 76753841, sha256: '5fb1f33170653efe62f5d209d7c89743c5402e24e6010cb0b66cd39ec836e315' },
  reglages: { url: VOIX + '.json', nom: 'voix-origine.json', max: 200_000, sha256: 'ee6df9a4ee72b042c0f8dc666bf3045c8a0c126c71b7bc5e45d2c61bcbdf8954' },
};
const VERSION = 'piper-2023.11.14-2/upmc-medium/1'; // à changer avec les fichiers OU avec pourLire : les anciens sons sont alors refaits
export const CREDITS = 'Voix : Jessica et Pierre, jeu UPMC (CC BY-SA 4.0), avec Piper (MIT) et espeak-ng (GPL-3.0).';
const PERSONNES = { humain: 0, leo: 1, robot: 1 }; // 0 : Jessica, 1 : Pierre (la page change la hauteur pour le robot)
// Ce que les tests remplacent : internet, le programme, le système, les délais.
const VRAI = { fetch: (...a) => globalThis.fetch(...a), lancer: spawn, plateforme: process.platform, arch: process.arch, fichiers: FICHIERS, delaiParole: 60_000, silence: 45_000, pause: 1500 };
let R = VRAI;
export const pourTests = o => { R = o ? { ...VRAI, ...o } : VRAI; };

// ---------- Les dossiers : de vrais dossiers, jamais un lien qui mènerait ailleurs ----------
const infos = p => { try { return lstatSync(p); } catch { return null; } };
function vraiDossier(...bouts) {
  let p = dossier();
  for (const b of bouts) { p = join(p, b); if (!infos(p)) mkdirSync(p, { recursive: true }); if (!infos(p)?.isDirectory()) throw new Refus('Un dossier de Léo a été remplacé par un lien : je n’y touche pas.'); }
  return p;
}
const lieu = () => join(dossier(), 'outils', 'voix');
const MODELE = 'voix.onnx', TEMOIN = 'prete.json', PASSAGE = 'passage-';
const programme = () => join(lieu(), 'piper', R.plateforme === 'win32' ? 'piper.exe' : 'piper');
const possible = () => R.arch === 'x64' && !!R.fichiers[R.plateforme] || R.plateforme === 'win32' && R.arch === 'arm64'; // Windows sur ARM sait lancer ce programme
const effacer = p => rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });

// ---------- L'état ----------
let chantier = null, paroles = 0;
function prete() {
  try {
    return JSON.parse(readFileSync(join(lieu(), TEMOIN), 'utf8')).version === VERSION && infos(programme())?.isFile() && infos(join(lieu(), `${MODELE}.json`))?.isFile()
      && infos(join(lieu(), MODELE))?.size === R.fichiers.voix.taille;
  } catch { return false; }
}
export function etat() {
  const r = { taille: 'environ 100 Mo', credits: CREDITS };
  if (!possible()) return { etat: 'indisponible', ...r };
  if (chantier?.statut === 'en-cours') return { etat: 'en-cours', ...r, travail: chantier };
  return { etat: prete() ? 'prete' : 'absente', ...r };
}

// ---------- Télécharger ----------
const PERMIS = h => h === 'github.com' || h === 'huggingface.co' || h.endsWith('.githubusercontent.com') || h.endsWith('.hf.co');
export function adressePermise(url) { let u; try { u = new URL(url); } catch { return false; } return u.protocol === 'https:' && !u.port && !u.username && !u.password && PERMIS(u.hostname); }
class Coupure extends Error {}
const COUPE = 'Internet s’est coupé. Rien n’est perdu : tu peux reprendre où ça s’est arrêté.';
// Les renvois sont suivis à la main : chaque adresse est vérifiée avant d'y aller.
async function demander(url, options) {
  for (let i = 0; i < 6; i++) {
    if (!adressePermise(url)) throw new Refus('Le téléchargement voulait partir vers un site que je ne connais pas : j’ai arrêté.');
    const r = await R.fetch(url, { ...options, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(r.status)) return r;
    const vers = r.headers.get('location'); await r.body?.cancel?.().catch(() => {}); if (!vers) break; url = new URL(vers, url).href;
  }
  throw new Refus('Le téléchargement tourne en rond : j’ai arrêté.');
}
async function empreinte(p, h = createHash('sha256')) {
  const f = await open(p, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try { for await (const c of f.createReadStream({ autoClose: false })) h.update(c); } finally { await f.close(); }
  return h;
}
const FAUX = 'Un fichier reçu n’est pas celui que j’attendais : je l’ai effacé. Réessaie plus tard.';
async function telecharger(f, d, avancer) {
  const but = join(d, f.nom), partiel = `${but}.partiel`, max = f.taille || f.max;
  if (infos(but)?.isFile() && (await empreinte(but)).digest('hex') === f.sha256) { avancer(infos(but).size); return but; }
  effacer(but); if (infos(partiel) && (!infos(partiel).isFile() || infos(partiel).size > max)) effacer(partiel);
  for (let essai = 1; ; essai++) {
    try { await recevoir(f, partiel, max, avancer); break; }
    catch (e) { if (!(e instanceof Coupure) || essai >= 3) throw e; await new Promise(ok => setTimeout(ok, R.pause * essai)); }
  }
  if ((await empreinte(partiel)).digest('hex') !== f.sha256) { effacer(partiel); throw new Refus(FAUX); }
  remplacer(partiel, but); return but;
}
async function recevoir(f, partiel, max, avancer) {
  let deja = infos(partiel)?.size || 0; if (f.taille && deja === f.taille) return avancer(deja);
  const stop = new AbortController(); let minuteur; const vivant = () => { clearTimeout(minuteur); minuteur = setTimeout(() => stop.abort(), R.silence); };
  let sortie = null; vivant();
  try {
    const r = await demander(f.url, { signal: stop.signal, headers: { 'Accept-Encoding': 'identity', ...(deja ? { Range: `bytes=${deja}-` } : {}) } });
    if (r.status === 416) { effacer(partiel); throw new Coupure(); }
    if (r.status >= 500 || r.status === 429) throw new Coupure();
    if (r.status !== 200 && r.status !== 206) throw new Refus('Le site qui garde la voix ne répond pas comme prévu. Réessaie plus tard.');
    // Le site renvoie tout, ou pas la suite demandée : on repart du début.
    if (deja && (r.status === 200 || Number(/^bytes (\d+)-/.exec(r.headers.get('content-range') || '')?.[1]) !== deja)) { if (r.status === 206) { effacer(partiel); throw new Coupure(); } deja = 0; }
    sortie = await open(partiel, constants.O_WRONLY | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0) | (deja ? constants.O_APPEND : constants.O_TRUNC), 0o600);
    let recu = deja; avancer(recu);
    for await (const c of r.body) {
      vivant(); recu += c.length; if (recu > max) { await sortie.close(); sortie = null; effacer(partiel); throw new Refus(FAUX); }
      for (let i = 0; i < c.length;) i += (await sortie.write(c, i, c.length - i)).bytesWritten;
      avancer(recu);
    }
    if (f.taille && recu < f.taille) throw new Coupure();
  } catch (e) {
    if (e instanceof Refus || e instanceof Coupure || ['ENOSPC', 'EACCES', 'EPERM', 'EROFS', 'ELOOP'].includes(e?.code)) throw e;
    throw new Coupure(); // fetch : réseau absent, connexion perdue, ou plus rien reçu depuis trop longtemps
  } finally { clearTimeout(minuteur); stop.abort(); await sortie?.close().catch(() => {}); }
}

// ---------- Déplier ----------
const PIEGE = 'L’archive de la voix est bizarre : je ne l’ai pas ouverte.';
// Les noms sont tous vérifiés AVANT d'écrire quoi que ce soit : rien ne peut sortir du dossier.
export async function deplier(octets, vers) {
  const z = ouvrirZip(octets), sur = n => n.startsWith('piper/') && n.replace(/\/$/, '').split('/').every(b => b && b !== '.' && b !== '..' && !/[<>:"|?*\u0000-\u001f]|[. ]$/.test(b));
  if (!z.noms.length || !z.noms.every(sur)) throw new Refus(PIEGE);
  let n = 0;
  for (const nom of z.noms) {
    const p = join(vers, ...nom.split('/').filter(Boolean)); if (nom.endsWith('/')) { mkdirSync(p, { recursive: true }); continue; }
    mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, z.lire(nom), { flag: 'wx', mode: 0o755 });
    if (++n % 20 === 0) await new Promise(setImmediate); // la page continue de répondre
  }
}
const detarrer = (archive, vers) => new Promise((ok, ko) => {
  const p = spawn('tar', ['-xzf', archive, '-C', vers, '--no-same-owner'], { shell: false, windowsHide: true, stdio: 'ignore' });
  p.on('error', () => ko(new Refus('Je n’ai pas réussi à ouvrir l’archive de la voix.'))); p.on('close', c => (c === 0 ? ok() : ko(new Refus('Je n’ai pas réussi à ouvrir l’archive de la voix.'))));
});
// Ce Piper s'arrête net si ses réglages contiennent des sons écrits avec plusieurs caractères : on lui donne une copie sans eux.
export function nettoyerReglages(j) {
  const { phoneme_counts, vowel_clusters, ...r } = j;
  return { ...r, phoneme_id_map: Object.fromEntries(Object.entries(j.phoneme_id_map || {}).filter(([k]) => [...k].length === 1)) };
}

// ---------- Préparer la voix (sur ton clic) ----------
export function installer() {
  if (!possible()) throw new Refus('Ma voix ne marche pas encore sur cet ordinateur. Je garde celle de ton navigateur.');
  if (chantier?.statut === 'en-cours') return chantier; // un seul à la fois
  const t = chantier = travaux.creer('Ma voix pour les dessins animés', { type: 'voix', etapes: ['Je télécharge de quoi parler', 'Je télécharge les deux voix', 'Je range tout', 'J’essaie une phrase'], indice: 0 });
  if (prete()) { travaux.finir(t, true, 'Ma voix est déjà prête.'); return t; }
  preparer(t).then(() => travaux.finir(t, true, 'Ma voix est prête.'), e => {
    if (!(e instanceof Refus || e instanceof Coupure)) noterErreur('animation', e, { details: { etape: 'preparer-voix' } });
    travaux.finir(t, false, e instanceof Refus ? e.message : e instanceof Coupure ? COUPE : e?.code === 'ENOSPC' ? 'Il n’y a plus assez de place sur ton disque : il me faut environ 300 Mo.' : 'Je n’ai pas réussi à préparer ma voix. Réessaie dans un instant.');
  });
  return t;
}
async function preparer(t) {
  await null; const F = R.fichiers, d = vraiDossier('outils', 'voix'), prog = F[R.plateforme], tout = [prog, F.reglages, F.voix];
  effacer(join(d, TEMOIN)); balayer(d);
  const total = tout.reduce((s, f) => s + (f.taille || 0), 0), mo = o => Math.round(o / 1e6); let avant = 0, vu = -1;
  for (const f of tout) {
    t.indice = f === prog ? 0 : 1; let recu = 0;
    await telecharger(f, d, o => { recu = o; const p = Math.min(90, Math.floor((avant + o) / total * 90)); if (p !== vu) { vu = p; travaux.etape(t, `${mo(Math.min(total, avant + o))} Mo sur ${mo(total)} Mo`, p); } });
    avant += f.taille ? recu : 0;
  }
  t.indice = 2; travaux.etape(t, 'Je range tout…', 92);
  const passage = join(d, PASSAGE + randomUUID().slice(0, 8)); mkdirSync(passage);
  try {
    const archive = join(d, prog.nom);
    if (prog.nom.endsWith('.zip')) await deplier(readFileSync(archive), passage); else await detarrer(archive, passage);
    if (!infos(join(passage, 'piper'))?.isDirectory()) throw new Refus(PIEGE);
    effacer(join(d, 'piper')); remplacer(join(passage, 'piper'), join(d, 'piper'));
  } finally { effacer(passage); }
  ecrire(join(d, `${MODELE}.json`), JSON.stringify(nettoyerReglages(JSON.parse(readFileSync(join(d, F.reglages.nom), 'utf8')))));
  ecrire(join(d, 'licences.txt'), `${CREDITS}\nhttps://github.com/rhasspy/piper\nhttps://huggingface.co/rhasspy/piper-voices\n`);
  t.indice = 3; travaux.etape(t, 'J’essaie une phrase…', 96);
  const sons = await fabriquer([{ texte: 'Bonjour, je suis Léo.', personne: 1 }, { texte: 'Et moi, je pose les questions.', personne: 0 }], (_, s) => s.duree).catch(e => { noterErreur('animation', e, { details: { etape: 'essai-voix' } }); return []; });
  if (sons.length !== 2) throw new Refus('Tout est arrivé, mais ma voix ne démarre pas sur cet ordinateur. Je garde celle de ton navigateur.');
  ecrire(join(d, TEMOIN), JSON.stringify({ version: VERSION, quand: new Date().toISOString(), programme: prog.sha256, voix: F.voix.sha256 }));
  effacer(join(d, prog.nom)); // l'archive ne sert plus
}
function ecrire(f, texte) { const p = `${f}.${process.pid}.tmp`; effacer(p); writeFileSync(p, texte, { flag: 'wx' }); remplacer(p, f); }
// Les dossiers de passage oubliés (Léo éteint en plein travail).
function balayer(d) { for (const n of readdirSync(d)) if (n.startsWith(PASSAGE) && Date.now() - (infos(join(d, n))?.mtimeMs || 0) > 3_600_000) effacer(join(d, n)); }

// ---------- La phrase comme on la dit ----------
const UNITES = { 'km/h': 'kilomètres heure', 'm/s': 'mètres par seconde', 'km²': 'kilomètres carrés', 'm²': 'mètres carrés', 'm³': 'mètres cubes', km: 'kilomètres', cm: 'centimètres', mm: 'millimètres', kg: 'kilos', mg: 'milligrammes', '°C': 'degrés', '°': 'degrés',
  kWh: 'kilowattheures', TWh: 'térawattheures', GW: 'gigawatts', MW: 'mégawatts', kW: 'kilowatts', Go: 'gigaoctets', Mo: 'mégaoctets', To: 'téraoctets', Ko: 'kilooctets', '€': 'euros', $: 'dollars', '£': 'livres', '%': 'pour cent', '‰': 'pour mille' };
const UNITE = new RegExp(`(\\d)\\s?(${Object.keys(UNITES).sort((a, b) => b.length - a.length).map(k => k.replace(/[$/]/g, '\\$&')).join('|')})(?![\\p{L}\\d])`, 'gu');
const SIGLES = /(?<![\p{L}\d])(IA|PC|UE|USA|ADN|GPS|TV|SMS|OMS|ONG|PIB|QR|QI|URL|CO)(2|₂)?(?![\p{L}\d])/gu;
const ROMAINS = 'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI'.split(' '), RANGS = 'premier deuxième troisième quatrième cinquième sixième septième huitième neuvième dixième onzième douzième treizième quatorzième quinzième seizième dix-septième dix-huitième dix-neuvième vingtième vingt-et-unième'.split(' ');
export function pourLire(texte) {
  return String(texte ?? '').normalize('NFC').slice(0, 600)
    .replace(/https?:\/\/\S+/g, ' ').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, ' ').replace(/[\s\u00a0\u202f\u0000-\u001f\u007f]+/g, ' ')
    .replace(/(?<![\d,.])\d{1,3}(?: \d{3})+(?!\d)/g, n => n.replace(/ /g, '')) // 1 500 → 1500
    .replace(/(^|[\s(«])[-−](?=\d)/g, '$1moins ').replace(/(?<![\d-])(\d+)\s?[-–]\s?(\d+)(?![\d-])/g, '$1 à $2') // -5, 2020-2024
    .replace(/([$€£])\s?(\d+(?:,\d+)?)/g, '$2 $1')
    .replace(/(\d)\s?(Md|M)\s?([€$£])/g, (_, n, m, s) => `${n} ${m === 'M' ? 'millions' : 'milliards'} ${s === '€' ? 'd’euros' : `de ${UNITES[s]}`}`)
    .replace(/(millions?|milliards?)\s(?:de\s)?([€$£])/g, (_, m, s) => `${m} ${s === '€' ? 'd’euros' : `de ${UNITES[s]}`}`)
    .replace(UNITE, (_, n, u) => `${n} ${UNITES[u]}`)
    .replace(/(?<![\d,.])([01]) (kilomètres heure|kilomètres|centimètres|millimètres|kilos|degrés|euros|dollars|livres)(?!\p{L})/gu, (_, n, u) => `${n} ${u.replace(/s(?=$| )/g, '')}`)
    .replace(/(\d)\s?h\s?(\d{2})(?!\d)/g, '$1 heures $2').replace(/(\d)\s?h(?![\p{L}\d])/gu, '$1 heures').replace(/(?<!\d)([01]) heures/g, '$1 heure')
    .replace(/heures?\/(?=\d)/g, 'heures sur ').replace(/(\d)\s?j\/(?=\d)/g, '$1 jours sur ').replace(/(?<![\d/])(\d+)\/(\d+)(?![\d/])/g, '$1 sur $2').replace(/(\p{L})\/(?=\p{L})/gu, '$1 ')
    .replace(/(?<!\p{L})n[°º]\s?(?=\d)/giu, 'numéro ').replace(/(?<!\d)1er(?!\p{L})/gu, 'premier').replace(/(?<!\d)1[èe]?re(?!\p{L})/gu, 'première')
    .replace(/(?<!\p{L})([IVX]+)(?:er|e|è|ème)(?= siècle)/gu, (m, r) => RANGS[ROMAINS.indexOf(r)] || m)
    .replace(/(?<!\p{L})M\. (?=\p{Lu})/gu, 'monsieur ').replace(/(?<!\p{L})Mme (?=\p{Lu})/gu, 'madame ')
    .replace(SIGLES, (_, s, n) => [...s].join(' ') + (n ? ' 2' : ''))
    .replace(/ ?& ?/g, ' et ').replace(/ ?\+ ?(?=\d)/g, ' plus ').replace(/ ?= ?/g, ' égale ').replace(/ ?[→()[\]{}|] ?/g, ', ').replace(/[«»“”"*_#`<>~^\\]/g, ' ')
    .replace(/\s+/g, ' ').replace(/(?: ?, ?)+(?=[.!?…;:,]|$)/g, '').replace(/ ([,.…])/g, '$1').replace(/^[\s,;:.]+/, '').trim().slice(0, 500);
}

// ---------- Fabriquer les sons ----------
// Un vrai son WAV, entier ? → { duree } en secondes, sinon null.
export function lireWav(p) {
  let f; try {
    const s = infos(p); if (!s?.isFile() || s.size <= 1024) return null;
    f = openSync(p, 'r'); const b = Buffer.alloc(Math.min(s.size, 4096)); readSync(f, b, 0, b.length, 0);
    if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') return null;
    let debit = 0;
    for (let i = 12; i + 8 <= b.length;) {
      const nom = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4);
      if (nom === 'fmt ' && i + 20 <= b.length) debit = b.readUInt32LE(i + 16);
      if (nom === 'data') return debit && n && i + 8 + n <= s.size ? { duree: Math.round(n / debit * 1000) / 1000 } : null;
      i += 8 + n + (n & 1);
    }
    return null;
  } catch { return null; } finally { if (f !== undefined) closeSync(f); }
}
// Une seule fois le programme pour toutes les phrases (il met plus de temps à s'ouvrir qu'à parler). Il travaille DANS le dossier de la
// voix, avec des chemins courts sans accent : il ne sait pas lire « C:\Users\Zoé ». Les phrases passent par son entrée, jamais en commande.
// ranger(i, { chemin, duree }) est appelé pour chaque son vérifié, avant que le dossier de passage soit effacé.
async function fabriquer(phrases, ranger, { signal } = {}) {
  const d = vraiDossier('outils', 'voix'), nom = PASSAGE + randomUUID().slice(0, 8), passage = join(d, nom); mkdirSync(passage);
  try {
    const code = await lancer(d, phrases.map((p, i) => JSON.stringify({ text: p.texte, speaker_id: p.personne, output_file: `${nom}/${i}.wav` })).join('\n') + '\n', signal);
    const sons = phrases.map((_, i) => ({ chemin: join(passage, `${i}.wav`), ...lireWav(join(passage, `${i}.wav`)) }));
    if (sons.some(s => !s.duree)) throw Object.assign(new Error(`Piper n’a pas fait tous les sons (fin : ${code}).`), { code: 'VOIX' });
    return sons.map((s, i) => ranger(i, s));
  } finally { effacer(passage); }
}
function lancer(cwd, entree, signal) {
  return new Promise((ok, ko) => {
    if (signal?.aborted) return ko(new Refus(ARRET));
    // Le programme ne reçoit pas les réglages de Léo : seulement ce qu'il faut pour démarrer.
    const env = Object.fromEntries(['PATH', 'SystemRoot', 'windir', 'TEMP', 'TMP', 'TMPDIR', 'LANG'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
    const p = R.lancer(programme(), ['--model', MODELE, '--espeak_data', 'piper/espeak-ng-data', '--json-input'], { cwd, env, shell: false, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
    let raison = null; const tuer = r => { raison ??= r; p.kill('SIGKILL'); }, stop = () => tuer(ARRET), minuteur = setTimeout(() => tuer('Ma voix met trop de temps : j’ai arrêté. Réessaie dans un instant.'), R.delaiParole);
    const fin = () => { clearTimeout(minuteur); signal?.removeEventListener('abort', stop); }; signal?.addEventListener('abort', stop, { once: true });
    p.on('error', e => { fin(); ko(e); }); p.on('close', (c, s) => { fin(); if (raison) ko(new Refus(raison)); else ok(c ?? s); });
    p.stdin.on('error', () => {}); p.stdin.end(entree, 'utf8');
  });
}
const ARRET = 'J’ai arrêté.', ABSENTE = 'Ma voix n’est pas encore prête sur ce PC.';
let file = Promise.resolve();
// → [{ chemin, duree } | null], une case par scène (null : rien à dire). Une demande à la fois, les autres attendent.
export function parler(scenario, { signal } = {}) {
  paroles++; const suite = file.then(() => dire(scenario, signal)); file = suite.catch(() => {}); return suite.finally(() => { paroles--; });
}
async function dire(sc, signal) {
  if (!/^[\w-]{12}$/.test(String(sc?.id)) || !Array.isArray(sc.scenes)) throw new Refus('Je ne retrouve pas cette animation.');
  if (signal?.aborted) throw new Refus(ARRET); if (etat().etat !== 'prete') throw new Refus(ABSENTE);
  balayer(lieu());
  const d = vraiDossier('pieces', 'animations', sc.id);
  const voulus = sc.scenes.slice(0, 12).map(s => { const texte = pourLire(s?.texte), personne = Object.hasOwn(PERSONNES, s?.qui) ? PERSONNES[s.qui] : 1; return /[\p{L}\d]/u.test(texte) ? { texte, personne, nom: `${createHash('sha256').update(JSON.stringify([VERSION, personne, texte])).digest('hex').slice(0, 24)}.wav` } : null; });
  const sons = new Map(), manque = new Map();
  for (const v of voulus) if (v && !sons.has(v.nom) && !manque.has(v.nom)) { const w = lireWav(join(d, v.nom)); if (w) sons.set(v.nom, w.duree); else manque.set(v.nom, v); }
  if (manque.size) {
    const l = [...manque.values()];
    try { await fabriquer(l, (i, s) => { const but = join(d, l[i].nom); if (infos(but)) effacer(but); remplacer(s.chemin, but); sons.set(l[i].nom, s.duree); }, { signal }); }
    catch (e) { if (e instanceof Refus) throw e; noterErreur('animation', e, { details: { etape: 'parler' } }); throw new Refus(e?.code === 'ENOSPC' ? 'Il n’y a plus de place sur ton disque pour ma voix.' : 'Je n’ai pas réussi à parler cette fois. Réessaie dans un instant.'); }
  }
  // Les sons d'avant, devenus inutiles. Seulement ceux que Léo a faits (leur nom est une empreinte).
  for (const n of readdirSync(d)) if (/^[0-9a-f]{24}\.wav$/.test(n) && !sons.has(n)) try { effacer(join(d, n)); } catch { /* encore ouvert : la prochaine fois */ }
  return voulus.map(v => v && { chemin: join(d, v.nom), duree: sons.get(v.nom) });
}

// ---------- Retirer ----------
export function retirer({ confirme = false } = {}) {
  if (confirme !== true) throw new Refus('Confirme d’abord : je retire ma voix de ton PC.');
  if (chantier?.statut === 'en-cours' || paroles) throw new Refus('Ma voix travaille encore. Attends qu’elle ait fini.');
  if (infos(lieu())) {
    const d = vraiDossier('outils', 'voix'), miens = new Set([TEMOIN, 'piper', 'licences.txt', `${MODELE}.json`, ...Object.values(FICHIERS).map(f => f.nom)]);
    // Le témoin d'abord : une voix à moitié retirée ne passe jamais pour prête.
    effacer(join(d, TEMOIN)); for (const n of readdirSync(d)) if (miens.has(n.replace(/\.partiel$/, '')) || n.startsWith(PASSAGE)) effacer(join(d, n));
    try { rmdirSync(d); } catch { /* un fichier à toi est dedans : il reste */ }
  }
  return { ok: true, message: 'J’ai retiré ma voix de ton PC. Je parle avec celle de ton navigateur.', ...etat() };
}

// ---------- Les demandes de la page ----------
// GET  /api/animations/voix            → etat()
// POST /api/animations/voix/installer  → { travail }
// POST /api/animations/voix/retirer    { confirme: true } → { ok, message, etat }
// POST /api/animations/voix/<id>       → { sons: [{ chemin, duree } | null] } (le scénario vient du fichier de Léo, jamais de la page)
export async function route(req, u, json, corps) {
  const [, , , , action] = u.pathname.split('/'), m = req.method;
  try {
    if (!action) return m === 'GET' ? json(200, etat()) : json(405, { erreur: 'Méthode refusée' });
    if (m !== 'POST') return json(405, { erreur: 'Méthode refusée' });
    if (action === 'installer') return json(200, { travail: installer() });
    if (action === 'retirer') { let b = null; try { b = await corps(req); } catch { /* sans oui */ } return json(200, retirer({ confirme: b?.confirme })); }
    if (!/^[\w-]{12}$/.test(action)) return json(404, { erreur: 'Introuvable' });
    const { scenario } = (await import('./atelier.mjs')).lire(action); if (scenario.etat !== 'valide') throw new Refus('Valide d’abord le scénario.');
    // La page est fermée ou a annulé : on arrête de fabriquer.
    const stop = new AbortController(), couper = () => stop.abort(); req.socket?.once?.('close', couper);
    try { return json(200, { sons: await parler(scenario, { signal: stop.signal }) }); } finally { req.socket?.removeListener?.('close', couper); }
  } catch (e) {
    if (e instanceof Refus) return json(e.message === ABSENTE ? 409 : 400, { erreur: e.message });
    if (e?.constructor?.name === 'Refus') return json(404, { erreur: e.message }); // atelier.mjs : animation introuvable
    noterErreur('animation', e, { details: { etape: `voix-${action === 'installer' || action === 'retirer' ? action : 'parler'}` } });
    return json(500, { erreur: 'Je n’y suis pas arrivé cette fois. Recommence dans un instant.' });
  }
}
