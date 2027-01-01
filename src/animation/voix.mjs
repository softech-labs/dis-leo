// La voix de Léo, fabriquée sur ton PC avec Pocket TTS de Kyutai (un programme libre). Rien n'est ajouté à Windows : tout tient dans
// ~/.disleo/outils/voix, et « retirer » l'enlève. Tes phrases ne partent jamais sur internet.
// - etat()             : 'prete' | 'absente' | 'en-cours' | 'indisponible' (macOS : la page garde la voix du navigateur).
//                        parle : une voix répond déjà. mieux : c'est l'ancienne voix (Piper), une plus naturelle peut la remplacer.
// - installer()        : SEULEMENT sur ton clic. Télécharge (reprend après une coupure), vérifie l'empreinte de chaque fichier,
//                        essaie les trois voix, et alors seulement note que la voix est prête.
// - parler(scenario)   : un son WAV par scène, dans pieces/animations/<id>/. Seules les phrases changées sont refaites.
// - lire(texte, n)     : la n-ième phrase d'une réponse du chat, en son WAV (rien n'est gardé sur le disque).
// Secours : un processeur sans AVX2 (avant 2013 environ) ne lance pas Pocket TTS. Léo prend alors Piper, l'ancienne voix, plus légère.
import { mkdirSync, lstatSync, readFileSync, writeFileSync, readdirSync, rmSync, rmdirSync, openSync, readSync, closeSync, constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { dossier, remplacer } from '../store.mjs';
import { ouvrirZip } from '../documents/zip.mjs';
import { noterErreur } from '../journal.mjs';
import * as travaux from '../travaux.mjs';
import { pourLire } from './nombres.mjs';
import { SCENES_SIMULATION } from './scenario.mjs';

export { pourLire };
export class Refus extends Error {}

// ---------- Qui parle avec quelle voix ----------
// LA ligne à changer pour donner une autre voix à Léo : 'giovanni', 'daan' ou 'estelle' (Sam prend alors giovanni).
export const VOIX_DE_LEO = 'giovanni';
const voixDe = qui => (qui === 'robot' ? 'michael' : qui === 'humain' ? (R.leo === 'estelle' ? 'giovanni' : 'estelle') : R.leo);
const PIERRE_ET_JESSICA = { humain: 0, leo: 1, robot: 1 }; // l'ancienne voix, Piper : 0 Jessica, 1 Pierre

// ---------- Ce qui est téléchargé, et rien d'autre ----------
// L'empreinte est la vraie sécurité : un octet changé et le fichier est refusé.
const POCKET = 'https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1/pocket-tts-3.3.0-x86_64-', KYUTAI = 'https://huggingface.co/kyutai/pocket-tts-without-voice-cloning/resolve/0fc18535ef60b43603130f82832a2b6dbbe6b04b/languages/french/';
const PIPER = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/', UPMC = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/upmc/medium/fr_FR-upmc-medium.onnx';
const voix = (nom, taille, sha256) => ({ url: `${KYUTAI}embeddings/${nom}.safetensors`, nom: `${nom}.safetensors`, taille, sha256 });
const FICHIERS = {
  win32: { url: POCKET + 'pc-windows-msvc.zip', nom: 'pocket.zip', racine: 'pocket-tts-3.3.0-x86_64-pc-windows-msvc', taille: 7914990, sha256: '98753041f2e65744b989776f87bccb93f1f574a08afe1890c5427ec94cd6309c' },
  linux: { url: POCKET + 'unknown-linux-gnu.tar.gz', nom: 'pocket.tar.gz', racine: 'pocket-tts-3.3.0-x86_64-unknown-linux-gnu', taille: 8641335, sha256: '9abff0aa138a804e44052952d8c3bdaae247fb267ca8f4b83fe178897d1a0559' },
  modele: { url: KYUTAI + 'model.safetensors', nom: 'modele.safetensors', taille: 219029196, sha256: '56366cfed6c25bfcd3bf4c61e66e06efaf52e78a5d06e1dcade1c588495bc699' },
  mots: { url: KYUTAI + 'tokenizer.json', nom: 'tokenizer.json', taille: 246403, sha256: '6211acffe9cb95172f71f0051f18e26ea305b2b32ea00b331ee976551c70887f' },
  voix: {
    giovanni: voix('giovanni', 4130608, 'b43d37b9ac7c48cb47d7d4bb5b320635b31d4e9d2ff036453414f634305c7896'), daan: voix('daan', 3884848, '2b0282b9597ed5938b8c3f454198e7d491330b07d1514db6db903de71c937c5d'),
    estelle: voix('estelle', 7571256, 'd9efd55657f74ba9483caec23f9fd1d155e121b058feef86af3760d54ea8aa15'), michael: voix('michael', 7128888, '7dc7c44c71e514fcec8203a310676c410b3a68280dd52f6d60c424d51a8b638a'),
  },
  piper: {
    win32: { url: PIPER + 'piper_windows_amd64.zip', nom: 'piper.zip', racine: 'piper', taille: 22477236, sha256: 'f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea' },
    linux: { url: PIPER + 'piper_linux_x86_64.tar.gz', nom: 'piper.tar.gz', racine: 'piper', taille: 26460462, sha256: 'a50cb45f355b7af1f6d758c1b360717877ba0a398cc8cbe6d2a7a3a26e225992' },
    voix: { url: UPMC, nom: 'voix.onnx', taille: 76753841, sha256: '5fb1f33170653efe62f5d209d7c89743c5402e24e6010cb0b66cd39ec836e315' },
    reglages: { url: UPMC + '.json', nom: 'voix-origine.json', max: 200_000, sha256: 'ee6df9a4ee72b042c0f8dc666bf3045c8a0c126c71b7bc5e45d2c61bcbdf8954' },
  },
};
const VERSIONS = { pocket: 'pocket-tts-4.0.1/french/1', piper: 'piper-2023.11.14-2/upmc-medium/1' }; // à changer avec les fichiers
const FACON = 2; // à changer quand pourLire ou reglerSon changent : les anciens sons sont alors refaits
const ORIGINES = { giovanni: 'Giovanni (Common Voice, CC0)', daan: 'Daan (CML-TTS, CC BY 4.0)', estelle: 'Estelle (Kyutai, CC0)', michael: 'Michael (VCTK, CC BY 4.0)' };
const CREDITS_PIPER = 'Voix : Jessica et Pierre, jeu UPMC (CC BY-SA 4.0), avec Piper (MIT) et espeak-ng (GPL-3.0).';
const creditsPocket = () => `Voix de synthèse : Pocket TTS de Kyutai (programme MIT, modèle CC BY 4.0). ${mesVoix().map(v => ORIGINES[v]).join(', ')}.`;
// Ce que les tests remplacent : internet, le programme, le système, les délais, la voix de Léo.
const VRAI = { fetch: (...a) => globalThis.fetch(...a), lancer: spawn, plateforme: process.platform, arch: process.arch, fichiers: FICHIERS, delaiParole: 120_000, silence: 45_000, pause: 1500, leo: VOIX_DE_LEO };
let R = VRAI;
export const pourTests = o => { R = o ? { ...VRAI, ...o } : VRAI; };
export const CREDITS = creditsPocket();
function mesVoix() { return ['leo', 'humain', 'robot'].map(voixDe); }

// ---------- Les dossiers : de vrais dossiers, jamais un lien qui mènerait ailleurs ----------
const infos = p => { try { return lstatSync(p); } catch { return null; } };
function vraiDossier(...bouts) {
  let p = dossier();
  for (const b of bouts) { p = join(p, b); if (!infos(p)) mkdirSync(p, { recursive: true }); if (!infos(p)?.isDirectory()) throw new Refus('Un dossier de Léo a été remplacé par un lien : je n’y touche pas.'); }
  return p;
}
const lieu = () => join(dossier(), 'outils', 'voix'), lieuPocket = () => join(lieu(), 'pocket');
const TEMOIN = 'prete.json', PASSAGE = 'passage-', REGLAGES = 'reglages.yaml', ONNX = 'voix.onnx';
const exe = nom => (R.plateforme === 'win32' ? `${nom}.exe` : nom);
const PROGRAMMES = { pocket: () => join(lieuPocket(), 'programme', exe('pocket-tts')), piper: () => join(lieu(), 'piper', exe('piper')) };
const fichiersPocket = () => [R.fichiers.modele, R.fichiers.mots, ...mesVoix().map(v => R.fichiers.voix[v])];
const possible = () => R.arch === 'x64' && !!R.fichiers[R.plateforme] || R.plateforme === 'win32' && R.arch === 'arm64'; // Windows sur ARM sait lancer ce programme
const effacer = p => rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 });
const essayerEffacer = p => { if (infos(p)) try { effacer(p); } catch { /* encore ouvert : la prochaine fois */ } };

// ---------- L'état ----------
let chantier = null, paroles = 0;
const temoin = () => { try { return JSON.parse(readFileSync(join(lieu(), TEMOIN), 'utf8')) || {}; } catch { return {}; } };
// La voix qui marche sur ce PC : 'pocket', 'piper' ou null.
function moteur() {
  const v = temoin().version, la = (p, taille) => { const i = infos(p); return !!i?.isFile() && (!taille || i.size === taille); };
  if (v === VERSIONS.pocket && la(PROGRAMMES.pocket()) && la(join(lieuPocket(), REGLAGES)) && fichiersPocket().every(f => la(join(lieuPocket(), f.nom), f.taille))) return 'pocket';
  return v === VERSIONS.piper && la(PROGRAMMES.piper()) && la(join(lieu(), `${ONNX}.json`)) && la(join(lieu(), ONNX), R.fichiers.piper.voix.taille) ? 'piper' : null;
}
const total = l => l.reduce((s, f) => s + (f.taille || 0), 0);
export function etat() {
  if (!possible()) return { etat: 'indisponible', taille: '', credits: '', parle: false, mieux: false };
  const m = moteur(), taille = `environ ${Math.round(total([R.fichiers[R.plateforme], ...fichiersPocket()]) / 5e6) * 5} Mo`;
  // mieux : jamais proposé à un ordinateur qui a déjà montré qu'il ne sait pas lancer la nouvelle voix.
  const r = { taille, credits: m === 'piper' ? CREDITS_PIPER : creditsPocket(), parle: !!m, mieux: m === 'piper' && !temoin().leger };
  if (chantier?.statut === 'en-cours') return { etat: 'en-cours', ...r, travail: chantier };
  return { etat: m ? 'prete' : 'absente', ...r };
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
export async function deplier(octets, vers, racine) {
  const z = ouvrirZip(octets), sur = n => n.startsWith(`${racine}/`) && n.replace(/\/$/, '').split('/').every(b => b && b !== '.' && b !== '..' && !/[<>:"|?*\u0000-\u001f\\]|[. ]$/.test(b));
  if (!z.noms.length || !z.noms.every(sur)) throw new Refus(PIEGE);
  let n = 0;
  for (const nom of z.noms) {
    const p = join(vers, ...nom.split('/').filter(Boolean)); if (nom.endsWith('/')) { mkdirSync(p, { recursive: true }); continue; }
    mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, z.lire(nom), { flag: 'wx', mode: 0o755 });
    if (++n % 20 === 0) await new Promise(setImmediate); // la page continue de répondre
  }
}
const detarrer = (archive, vers) => new Promise((ok, ko) => {
  const p = spawn('tar', ['-xzf', archive, '-C', vers, '--no-same-owner'], { shell: false, windowsHide: true, stdio: 'ignore' }), rate = () => ko(new Refus('Je n’ai pas réussi à ouvrir l’archive de la voix.'));
  p.on('error', rate); p.on('close', c => (c === 0 ? ok() : rate()));
});
// Déplie l'archive à côté, puis met son dossier à sa place d'un seul coup.
async function ranger(prog, d, nom) {
  const passage = join(d, PASSAGE + randomUUID().slice(0, 8)), archive = join(d, prog.nom); mkdirSync(passage);
  try {
    if (prog.nom.endsWith('.zip')) await deplier(readFileSync(archive), passage, prog.racine); else await detarrer(archive, passage);
    if (!infos(join(passage, prog.racine))?.isDirectory()) throw new Refus(PIEGE);
    effacer(join(d, nom)); remplacer(join(passage, prog.racine), join(d, nom));
  } finally { effacer(passage); }
}
// Ce Piper s'arrête net si ses réglages contiennent des sons écrits avec plusieurs caractères : on lui donne une copie sans eux.
export function nettoyerReglages(j) {
  const { phoneme_counts, vowel_clusters, ...r } = j;
  return { ...r, phoneme_id_map: Object.fromEntries(Object.entries(j.phoneme_id_map || {}).filter(([k]) => [...k].length === 1)) };
}

// ---------- Préparer la voix (sur ton clic) ----------
export function installer() {
  if (!possible()) throw new Refus('Ma voix ne marche pas encore sur cet ordinateur. Je garde celle de ton navigateur.');
  if (chantier?.statut === 'en-cours') return chantier; // un seul à la fois
  const t = chantier = travaux.creer('La voix de Léo', { type: 'voix', etapes: ['Je télécharge de quoi parler', 'Je télécharge les voix', 'Je range tout', 'J’essaie une phrase'], indice: 0 });
  if (moteur() && !etat().mieux) { travaux.finir(t, true, 'Ma voix est déjà prête.'); return t; }
  preparer(t).then(m => travaux.finir(t, true, m), e => {
    if (!(e instanceof Refus || e instanceof Coupure)) noterErreur('animation', e, { details: { etape: 'preparer-voix' } });
    travaux.finir(t, false, e instanceof Refus ? e.message : e instanceof Coupure ? COUPE : e?.code === 'ENOSPC' ? 'Il n’y a plus assez de place sur ton disque : il me faut environ 500 Mo.' : 'Je n’ai pas réussi à préparer ma voix. Réessaie dans un instant.');
  });
  return t;
}
async function preparer(t) {
  await null; balayer(vraiDossier('outils', 'voix'));
  if (await preparerPocket(t)) return 'Ma voix est prête.';
  effacerPocket(); // elle ne servira pas ici : la place est rendue
  if (moteur() === 'piper') { ecrire(join(lieu(), TEMOIN), JSON.stringify({ ...temoin(), leger: true })); return 'La nouvelle voix ne marche pas sur cet ordinateur : je garde celle que tu as déjà.'; }
  await preparerPiper(t); return 'Ma voix est prête. J’ai pris une voix plus légère, qui va mieux à cet ordinateur.';
}
// Télécharge une liste de fichiers dans d. deja : ce qui a été reçu avant, pour une seule jauge.
async function recevoirTout(t, l, d, { deja = 0, somme = total(l) } = {}) {
  const mo = o => Math.round(o / 1e6); let vu = -1;
  for (const f of l) {
    await telecharger(f, d, o => { const recu = Math.min(somme, deja + o), p = Math.min(90, Math.floor(recu / somme * 90)); if (p !== vu) { vu = p; travaux.etape(t, `${mo(recu)} Mo sur ${mo(somme)} Mo`, p); } });
    deja += f.taille || 0;
  }
}
const noterPrete = (m, plus) => ecrire(join(lieu(), TEMOIN), JSON.stringify({ version: VERSIONS[m], quand: new Date().toISOString(), ...plus }));
// → false : ce programme ne marche pas sur cet ordinateur. Toute autre panne (internet, disque) est une vraie erreur.
async function preparerPocket(t) {
  const d = vraiDossier('outils', 'voix', 'pocket'), prog = R.fichiers[R.plateforme], suite = fichiersPocket(), somme = total([prog, ...suite]); balayer(d);
  await recevoirTout(t, [prog], d, { somme }); await ranger(prog, d, 'programme');
  // Démarre-t-il ? On le sait avant de télécharger les 200 Mo qui restent.
  const fin = await lancer(PROGRAMMES.pocket(), ['--version'], d, { delai: 60_000 }).catch(e => e); if (fin !== 0) { noterErreur('animation', new Error(`Pocket TTS ne démarre pas (${fin?.message || fin}).`), { details: { etape: 'essai-voix' } }); return false; }
  t.indice = 1; await recevoirTout(t, suite, d, { deja: prog.taille, somme });
  t.indice = 2; travaux.etape(t, 'Je range tout…', 92);
  ecrire(join(d, REGLAGES), readFileSync(new URL('./voix-reglages.yaml', import.meta.url), 'utf8'));
  ecrire(join(d, 'licences.txt'), `${creditsPocket()}\nhttps://github.com/kyutai-labs/pocket-tts\nhttps://huggingface.co/kyutai/pocket-tts-without-voice-cloning\nhttps://huggingface.co/kyutai/tts-voices\n`);
  if (!await essayer(t, 'pocket')) return false;
  noterPrete('pocket'); effacer(join(d, prog.nom)); // l'archive ne sert plus
  for (const f of Object.values(R.fichiers.voix)) if (!suite.includes(f)) essayerEffacer(join(d, f.nom));
  if (!paroles) effacerPiper(); return true;
}
async function preparerPiper(t) {
  const d = vraiDossier('outils', 'voix'), F = R.fichiers.piper, prog = F[R.plateforme];
  t.indice = 0; await recevoirTout(t, [prog, F.reglages, F.voix], d);
  t.indice = 2; travaux.etape(t, 'Je range tout…', 92); await ranger(prog, d, 'piper');
  ecrire(join(d, `${ONNX}.json`), JSON.stringify(nettoyerReglages(JSON.parse(readFileSync(join(d, F.reglages.nom), 'utf8')))));
  ecrire(join(d, 'licences.txt'), `${CREDITS_PIPER}\nhttps://github.com/rhasspy/piper\nhttps://huggingface.co/rhasspy/piper-voices\n`);
  if (!await essayer(t, 'piper')) throw new Refus('Tout est arrivé, mais ma voix ne démarre pas sur cet ordinateur. Je garde celle de ton navigateur.');
  noterPrete('piper', { leger: true }); effacer(join(d, prog.nom));
}
async function essayer(t, m) {
  t.indice = 3; travaux.etape(t, 'J’essaie une phrase…', 96);
  const l = [['leo', 'Bonjour, je suis Léo.'], ['humain', 'Et moi, je pose les questions.'], ['robot', 'Je suis le robot.']].map(([qui, texte]) => ({ qui, texte }));
  try { return (await fabriquer(l, (_, s) => s.duree, { m })).length === l.length; }
  catch (e) { if (e?.code === 'ENOSPC') throw e; noterErreur('animation', e, { details: { etape: 'essai-voix' } }); return false; }
}
function ecrire(f, texte) { const p = `${f}.${process.pid}.tmp`; effacer(p); writeFileSync(p, texte, { flag: 'wx' }); remplacer(p, f); }
// Les dossiers de passage oubliés (Léo éteint en plein travail).
function balayer(d) { if (infos(d)) for (const n of readdirSync(d)) if (n.startsWith(PASSAGE) && Date.now() - (infos(join(d, n))?.mtimeMs || 0) > 3_600_000) essayerEffacer(join(d, n)); }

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
// Les trois voix au même volume, sans jamais saturer, et 0,2 s de silence au moins à la fin. Un son d'une autre sorte est rendu tel quel.
const VOLUME = 0.1 * 32768, SOMMET = 0.95 * 32767;
export function reglerSon(b) {
  let hz = 0, debut = 0, n = 0;
  for (let i = 12; i + 8 <= b.length && !debut;) {
    const nom = b.toString('latin1', i, i + 4), l = b.readUInt32LE(i + 4);
    if (nom === 'fmt ') { if (l < 16 || i + 24 > b.length || b.readUInt16LE(i + 8) !== 1 || b.readUInt16LE(i + 10) !== 1 || b.readUInt16LE(i + 22) !== 16) return b; hz = b.readUInt32LE(i + 12); }
    if (nom === 'data') { debut = i + 8; n = Math.min(l, b.length - debut) >> 1; }
    i += 8 + l + (l & 1);
  }
  if (!hz || !n) return b;
  // Le volume de la parole seule : par tranches de 20 ms, sans compter les silences.
  const x = new Int16Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(debut + i * 2);
  const pas = Math.max(1, Math.round(hz / 50)), forces = []; let sommet = 0, fin = 0;
  for (let i = 0; i < n; i += pas) { let e = 0, k = Math.min(n, i + pas); for (let j = i; j < k; j++) { const a = Math.abs(x[j]); e += a * a; if (a > sommet) sommet = a; } forces.push(e / (k - i)); }
  if (sommet < 100) return b; // rien à entendre
  const haut = forces.reduce((a, e) => Math.max(a, e), 0), parole = forces.filter(e => e > haut / 100), gain = Math.min(VOLUME / Math.sqrt(parole.reduce((a, e) => a + e, 0) / parole.length), SOMMET / sommet, 8);
  for (let i = n - 1; i >= 0 && !fin; i--) if (Math.abs(x[i]) > sommet / 100) fin = i + 1;
  const long = Math.max(n, fin + Math.round(hz / 5)), s = Buffer.alloc(44 + long * 2);
  s.write('RIFF', 0, 'latin1'); s.writeUInt32LE(36 + long * 2, 4); s.write('WAVEfmt ', 8, 'latin1'); s.writeUInt32LE(16, 16); s.writeUInt16LE(1, 20); s.writeUInt16LE(1, 22); s.writeUInt32LE(hz, 24); s.writeUInt32LE(hz * 2, 28); s.writeUInt16LE(2, 32); s.writeUInt16LE(16, 34); s.write('data', 36, 'latin1'); s.writeUInt32LE(long * 2, 40);
  for (let i = 0; i < n; i++) s.writeInt16LE(Math.round(x[i] * gain), 44 + i * 2);
  return s;
}
// Deux programmes à la fois au plus, animations et chat ensemble. Le chat (vite) passe devant.
let occupees = 0; const attente = [];
async function aSonTour(f, vite) {
  if (occupees < 2) occupees++; else await new Promise(ok => { if (vite) attente.unshift(ok); else attente.push(ok); });
  try { return await f(); } finally { const suivant = attente.shift(); if (suivant) suivant(); else occupees--; }
}
// phrases : [{ qui, texte }]. ranger(i, { chemin, duree }) est appelé pour chaque son vérifié, avant que le dossier de passage soit effacé.
// Le programme travaille DANS le dossier de la voix, avec des chemins courts sans accent. Les phrases passent par son entrée, jamais en commande.
async function fabriquer(phrases, rangerSon, { signal, m = moteur(), vite = false, avancer = () => {} } = {}) {
  if (!m) throw new Refus(ABSENTE);
  const d = m === 'pocket' ? vraiDossier('outils', 'voix', 'pocket') : vraiDossier('outils', 'voix'), nom = PASSAGE + randomUUID().slice(0, 8), passage = join(d, nom), son = i => join(passage, `${i}.wav`); mkdirSync(passage);
  const verifier = (i, fin) => { if (!lireWav(son(i))) throw Object.assign(new Error(`Le programme de la voix n’a pas fait le son (fin : ${fin}).`), { code: 'VOIX' }); writeFileSync(son(i), reglerSon(readFileSync(son(i)))); avancer(); };
  try {
    if (m === 'piper') { // une seule fois le programme pour toutes les phrases
      const entree = phrases.map((p, i) => JSON.stringify({ text: p.texte, speaker_id: PIERRE_ET_JESSICA[p.qui], output_file: `${nom}/${i}.wav` })).join('\n') + '\n';
      const fin = await aSonTour(() => lancer(PROGRAMMES.piper(), ['--model', ONNX, '--espeak_data', 'piper/espeak-ng-data', '--json-input'], d, { entree, signal }), vite); phrases.forEach((_, i) => verifier(i, fin));
    } else { // une fois le programme par phrase ; la première qui rate arrête les autres
      const stop = new AbortController(), arret = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal; let souci = null;
      await Promise.all(phrases.map((p, i) => aSonTour(async () => {
        try { verifier(i, await lancer(PROGRAMMES.pocket(), ['generate', '-q', '--config', REGLAGES, '--voice', R.fichiers.voix[voixDe(p.qui)].nom, '--text', '-', '--output-path', `${nom}/${i}.wav`], d, { entree: /[.!?…]$/.test(p.texte) ? p.texte : `${p.texte}.`, signal: arret })); }
        catch (e) { souci ??= e; stop.abort(); }
      }, vite)));
      if (souci) throw souci;
    }
    return phrases.map((_, i) => rangerSon(i, { chemin: son(i), ...lireWav(son(i)) }));
  } finally { essayerEffacer(passage); }
}
// → le code de fin du programme. Il ne reçoit pas les réglages de Léo : seulement ce qu'il faut pour démarrer, et aucune porte vers internet.
function lancer(prog, args, cwd, { entree = '', signal, delai = R.delaiParole } = {}) {
  return new Promise((ok, ko) => {
    if (signal?.aborted) return ko(new Refus(ARRET));
    const env = { ...Object.fromEntries(['PATH', 'SystemRoot', 'windir', 'TEMP', 'TMP', 'TMPDIR', 'LANG', 'HOME', 'USERPROFILE'].filter(k => process.env[k]).map(k => [k, process.env[k]])), HTTP_PROXY: 'http://127.0.0.1:9', HTTPS_PROXY: 'http://127.0.0.1:9' };
    const p = R.lancer(prog, args, { cwd, env, shell: false, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
    let raison = null; const tuer = r => { raison ??= r; p.kill('SIGKILL'); }, stop = () => tuer(ARRET), minuteur = setTimeout(() => tuer('Ma voix met trop de temps : j’ai arrêté. Réessaie dans un instant.'), delai);
    const fin = () => { clearTimeout(minuteur); signal?.removeEventListener('abort', stop); }; signal?.addEventListener('abort', stop, { once: true });
    p.on('error', e => { fin(); ko(e); }); p.on('close', (c, s) => { fin(); if (raison) ko(new Refus(raison)); else ok(c ?? s); });
    p.stdin.on('error', () => {}); p.stdin.end(entree, 'utf8');
  });
}
const ARRET = 'J’ai arrêté.', ABSENTE = 'Ma voix n’est pas encore prête sur ce PC.', AUDIBLE = /[\p{L}\d]/u;
function rate(e) { if (e instanceof Refus) return e; noterErreur('animation', e, { details: { etape: 'parler' } }); return new Refus(e?.code === 'ENOSPC' ? 'Il n’y a plus de place sur ton disque pour ma voix.' : 'Je n’ai pas réussi à parler cette fois. Réessaie dans un instant.'); }

// ---------- Les scènes d'une animation ----------
let file = Promise.resolve(); const avances = new Map(); // id → { fait, total } : où en sont les phrases
export const avance = id => avances.get(id) || null;
// → [{ chemin, duree } | null], une case par scène (null : rien à dire). Une animation à la fois, les autres attendent.
export function parler(scenario, { signal } = {}) {
  paroles++; const suite = file.then(() => dire(scenario, signal)); file = suite.catch(() => {}); return suite.finally(() => { paroles--; });
}
async function dire(sc, signal) {
  if (!/^[\w-]{12}$/.test(String(sc?.id)) || !Array.isArray(sc.scenes)) throw new Refus('Je ne retrouve pas cette animation.');
  const m = possible() ? moteur() : null; if (signal?.aborted) throw new Refus(ARRET); if (!m) throw new Refus(ABSENTE);
  balayer(lieu()); balayer(lieuPocket()); if (m === 'pocket' && paroles === 1) effacerPiper(); // l'ancienne voix, si elle parlait encore au moment du remplacement
  const d = vraiDossier('pieces', 'animations', sc.id);
  const voulus = sc.scenes.slice(0, SCENES_SIMULATION).map(s => { const texte = pourLire(s?.texte), qui = Object.hasOwn(PIERRE_ET_JESSICA, s?.qui) ? s.qui : 'leo'; return AUDIBLE.test(texte) ? { texte, qui, nom: `${createHash('sha256').update(JSON.stringify([VERSIONS[m], FACON, m === 'pocket' ? voixDe(qui) : PIERRE_ET_JESSICA[qui], texte])).digest('hex').slice(0, 24)}.wav` } : null; });
  const sons = new Map(), manque = new Map();
  for (const v of voulus) if (v && !sons.has(v.nom) && !manque.has(v.nom)) { const w = lireWav(join(d, v.nom)); if (w) sons.set(v.nom, w.duree); else manque.set(v.nom, v); }
  if (manque.size) {
    const l = [...manque.values()], a = { fait: 0, total: l.length }; avances.set(sc.id, a);
    try { await fabriquer(l, (i, s) => { const but = join(d, l[i].nom); if (infos(but)) effacer(but); remplacer(s.chemin, but); sons.set(l[i].nom, s.duree); }, { signal, m, avancer: () => { a.fait++; } }); }
    catch (e) { throw rate(e); } finally { avances.delete(sc.id); }
  }
  // Les sons d'avant, devenus inutiles. Seulement ceux que Léo a faits (leur nom est une empreinte).
  for (const n of readdirSync(d)) if (/^[0-9a-f]{24}\.wav$/.test(n) && !sons.has(n)) essayerEffacer(join(d, n));
  return voulus.map(v => v && { chemin: join(d, v.nom), duree: sons.get(v.nom) });
}

// ---------- Lire une réponse du chat ----------
const ABREGE = /(?:^|[\s(])(?:M|MM|Mme|Dr|Me|St|p|art|cf|ex|env|\p{Lu})\.$/u, LONG = 180;
// Une réponse en morceaux à dire : la première phrase seule (la voix commence vite), les suivantes regroupées, jamais trop longues.
export function phrases(texte) {
  const l = [];
  for (const ligne of String(texte ?? '').normalize('NFC').slice(0, 2000).replace(/\s?\[\d+(?:, ?\d+)*\]/g, '').split(/\n+/)) {
    let debut = true; // d'une ligne à l'autre, on ne recolle rien
    for (const p of ligne.trim().replace(/^[-–•] +/, '').replace(/^(\d+)[.)] +/, '$1, ').split(/(?<=[.!?…][»”")]?) +(?=[«“"(]? ?[\p{Lu}\d])/u)) {
      if (!debut && ABREGE.test(l.at(-1) || '')) l[l.length - 1] += ` ${p}`; else if (AUDIBLE.test(p)) l.push(p); else continue;
      debut = false;
    }
    if (!debut && !/[.!?…:][»”")]?$/.test(l.at(-1))) l[l.length - 1] += '.';
  }
  const r = [];
  for (let p of l) {
    while (p.length > LONG * 1.4) { const t = p.slice(0, LONG), i = Math.max(t.lastIndexOf(', '), t.lastIndexOf('; '), t.lastIndexOf(' : ')), k = i > 60 ? i + 1 : t.lastIndexOf(' ') > 0 ? t.lastIndexOf(' ') : LONG; r.push(p.slice(0, k)); p = p.slice(k).trim(); }
    if (r.length > 1 && r.at(-1).length + p.length < LONG) r[r.length - 1] += ` ${p}`; else r.push(p);
  }
  return r.map(pourLire).filter(p => AUDIBLE.test(p));
}
// → { son, total } : la n-ième phrase, et combien il y en a. Rien ne reste sur le disque.
export async function lire(texte, n = 0, { signal } = {}) {
  if (!possible() || !moteur()) throw new Refus(ABSENTE);
  const l = phrases(texte); if (!Number.isInteger(n) || n < 0 || n >= l.length) throw new Refus('Il n’y a rien à lire.');
  if (paroles > 6) throw new Refus('Je parle déjà : réessaie dans un instant.');
  paroles++; try { return { son: (await fabriquer([{ qui: 'leo', texte: l[n] }], (_, s) => readFileSync(s.chemin), { signal, vite: true }))[0], total: l.length }; } catch (e) { throw rate(e); } finally { paroles--; }
}

// ---------- Retirer ----------
// Seulement les fichiers de Léo : un fichier à toi, posé là, reste.
function nettoyerDossier(d, noms) { if (!infos(d)?.isDirectory()) return; for (const n of readdirSync(d)) if (noms.includes(n.replace(/\.partiel$/, '')) || n.startsWith(PASSAGE)) effacer(join(d, n)); try { rmdirSync(d); } catch { /* un fichier à toi est dedans */ } }
const effacerPocket = () => nettoyerDossier(lieuPocket(), ['programme', REGLAGES, 'licences.txt', ...[FICHIERS.win32, FICHIERS.linux, FICHIERS.modele, FICHIERS.mots, ...Object.values(FICHIERS.voix)].map(f => f.nom)]);
const effacerPiper = () => { for (const n of ['piper', 'licences.txt', `${ONNX}.json`, ...Object.values(FICHIERS.piper).flatMap(f => [f.nom, `${f.nom}.partiel`])]) essayerEffacer(join(lieu(), n)); };
export function retirer({ confirme = false } = {}) {
  if (confirme !== true) throw new Refus('Confirme d’abord : je retire ma voix de ton PC.');
  if (chantier?.statut === 'en-cours' || paroles) throw new Refus('Ma voix travaille encore. Attends qu’elle ait fini.');
  if (infos(lieu())) {
    // Le témoin d'abord : une voix à moitié retirée ne passe jamais pour prête.
    const d = vraiDossier('outils', 'voix'); effacer(join(d, TEMOIN)); effacerPocket(); effacerPiper(); nettoyerDossier(d, []);
  }
  return { ok: true, message: 'J’ai retiré ma voix de ton PC. Je parle avec celle de ton navigateur.', ...etat() };
}

// ---------- Les demandes de la page ----------
// GET  /api/animations/voix            → etat()
// POST /api/animations/voix/installer  → { travail }
// POST /api/animations/voix/retirer    { confirme: true } → { ok, message, etat }
// POST /api/animations/voix/lire       { texte, n } → le son WAV de la n-ième phrase ; en-tête x-phrases : combien il y en a
// GET  /api/animations/voix/<id>       → { fait, total } pendant que les phrases se fabriquent (zéro sur zéro sinon)
// POST /api/animations/voix/<id>       → { sons: [{ chemin, duree } | null] } (le scénario vient du fichier de Léo, jamais de la page)
export async function route(req, u, json, corps, brut = null) {
  const [, , , , action] = u.pathname.split('/'), m = req.method;
  // La page est fermée ou a annulé : on arrête de fabriquer.
  const tantQueLaPageAttend = async f => { const stop = new AbortController(), couper = () => stop.abort(); req.socket?.once?.('close', couper); try { return await f(stop.signal); } finally { req.socket?.removeListener?.('close', couper); } };
  try {
    if (!action) return m === 'GET' ? json(200, etat()) : json(405, { erreur: 'Méthode refusée' });
    if (m === 'GET' && /^[\w-]{12}$/.test(action)) return json(200, avance(action) || { fait: 0, total: 0 });
    if (m !== 'POST') return json(405, { erreur: 'Méthode refusée' });
    if (action === 'installer') return json(200, { travail: installer() });
    if (action === 'retirer') { let b = null; try { b = await corps(req); } catch { /* sans oui */ } return json(200, retirer({ confirme: b?.confirme })); }
    if (action === 'lire' && brut) {
      let b = null; try { b = await corps(req); } catch { /* rien à lire */ }
      const { son, total } = await tantQueLaPageAttend(signal => lire(typeof b?.texte === 'string' ? b.texte : '', b?.n ?? 0, { signal }));
      return brut(200, { 'Content-Type': 'audio/wav', 'Content-Length': son.length, 'X-Phrases': String(total), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, son);
    }
    if (!/^[\w-]{12}$/.test(action)) return json(404, { erreur: 'Introuvable' });
    const { scenario } = (await import('./atelier.mjs')).lire(action); if (scenario.etat !== 'valide') throw new Refus('Valide d’abord le scénario.');
    return json(200, { sons: await tantQueLaPageAttend(signal => parler(scenario, { signal })) });
  } catch (e) {
    if (e instanceof Refus) return json(e.message === ABSENTE ? 409 : 400, { erreur: e.message });
    if (e?.constructor?.name === 'Refus') return json(404, { erreur: e.message }); // atelier.mjs : animation introuvable
    noterErreur('animation', e, { details: { etape: `voix-${['installer', 'retirer', 'lire'].includes(action) ? action : 'parler'}` } });
    return json(500, { erreur: 'Je n’y suis pas arrivé cette fois. Recommence dans un instant.' });
  }
}
