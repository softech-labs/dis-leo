// Le studio vidéo de Léo.
//  1. Il REGARDE ta vidéo (format, durée, coupes, blancs, volume) avec FFmpeg.
//  2. Il te dit ce qu'il ferait et QUELLES SKILLS il lui faut (Remotion…), et les ajoute en un clic.
//  3. Il MONTE : « express » avec FFmpeg (blancs coupés, son réglé, format TikTok),
//     ou « animé » avec Remotion (titre animé, zooms, sous-titres mot à mot, fin, barre de progression).
// L'original n'est jamais modifié : tout sort dans Vidéos › Léo Studio.
import { spawn, execFile } from 'node:child_process';
import { existsSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, cpSync, readdirSync, statSync } from 'node:fs';
import { join, parse, dirname } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as travaux from './travaux.mjs';
import { nomLibre } from './annuler.mjs';

export const dossierStudio = () => { const d = join(homedir(), 'Videos', 'Léo Studio'); mkdirSync(d, { recursive: true }); return d; };
const MODELE = fileURLToPath(new URL('./studio-modele', import.meta.url));
const lancer = (cmd, args, opts = {}) => new Promise(ok => execFile(cmd, args, { windowsHide: true, maxBuffer: 64e6, timeout: 15 * 60e3, ...opts }, (e, so, se) => ok({ ok: !e, sortie: String(so || ''), erreurs: String(se || ''), e })));
const aFfmpeg = async () => (await lancer('ffmpeg', ['-version'], { timeout: 8000 })).ok;
export const duree = s => { s = Math.round(s); const m = Math.floor(s / 60); return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`; };

// ---------- 1. Regarder ----------
export async function analyser(chemin, nom = parse(chemin).base) {
  const p = await lancer('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', chemin], { timeout: 20000 });
  if (!p.ok) throw Object.assign(new Error('FFMPEG_ABSENT'), { code: 'FFMPEG_ABSENT' });
  const j = JSON.parse(p.sortie), v = j.streams.find(s => s.codec_type === 'video'), a = j.streams.find(s => s.codec_type === 'audio');
  const rot = Math.abs(Number(v?.tags?.rotate || v?.side_data_list?.find(x => x.rotation != null)?.rotation || 0)) % 180 === 90;
  const largeur = rot ? v?.height : v?.width, hauteur = rot ? v?.width : v?.height;
  const total = Number(j.format?.duration) || 0, lim = Math.min(total, 600);
  const [n, d] = String(v?.r_frame_rate || '30/1').split('/').map(Number);
  const r = { chemin, nom, duree: total, largeur, hauteur, ips: d ? Math.round(n / d) : 30, vertical: hauteur > largeur, son: !!a, coupes: [], silences: [], volumeMoyen: null, volumeMax: null, analyseJusqua: lim };
  // Coupes de plan (changements d'image) et blancs (passages sans parole), sur les 10 premières minutes.
  if (v) { const s = await lancer('ffmpeg', ['-hide_banner', '-t', String(lim), '-i', chemin, '-vf', "scale=320:-2,select='gt(scene,0.32)',showinfo", '-an', '-f', 'null', '-']);
    r.coupes = [...s.erreurs.matchAll(/pts_time:([\d.]+)/g)].map(m => Number(m[1])); }
  if (a) {
    const s = await lancer('ffmpeg', ['-hide_banner', '-t', String(lim), '-i', chemin, '-vn', '-af', 'silencedetect=n=-34dB:d=0.7,volumedetect', '-f', 'null', '-']);
    const debuts = [...s.erreurs.matchAll(/silence_start: ([\d.]+)/g)].map(m => Number(m[1])), fins = [...s.erreurs.matchAll(/silence_end: ([\d.]+)/g)].map(m => Number(m[1]));
    r.silences = debuts.map((x, i) => [x, fins[i] ?? lim]).filter(([x, y]) => y - x >= 0.7);
    r.volumeMoyen = Number(/mean_volume: (-?[\d.]+) dB/.exec(s.erreurs)?.[1] ?? NaN); r.volumeMax = Number(/max_volume: (-?[\d.]+) dB/.exec(s.erreurs)?.[1] ?? NaN);
  }
  r.blancs = r.silences.reduce((t, [x, y]) => t + (y - x), 0);
  return r;
}

// ---------- 2. Ce que Léo en pense, et les skills qu'il lui faut ----------
export const SKILLS = {
  'remotion-best-practices': { nom: 'Remotion (le savoir-faire)', pourquoi: 'Les règles officielles de Remotion : animations, titres, transitions, sons, rendu. C’est mon « cours de montage ».' },
  'remotion-captions': { nom: 'Remotion Sous-titres', pourquoi: 'Transcrire ce qui est dit et afficher des sous-titres mot à mot, façon TikTok.' },
  'remotion-multimedia': { nom: 'Remotion Multimédia', pourquoi: 'Couper, recadrer, accélérer, lire les infos d’une vidéo ou d’un son.' },
  'remotion-create': { nom: 'Remotion Nouveau projet', pourquoi: 'Créer un projet vidéo propre quand on part de zéro (pub, présentation, intro).' },
};
export const DEPOT_SKILLS = 'https://github.com/remotion-dev/skills';

export function diagnostic(a, installees = []) {
  const constats = [], idees = [], besoins = new Set();
  const format = a.vertical ? 'vertical (TikTok, Reels, Shorts)' : a.largeur === a.hauteur ? 'carré' : 'horizontal (YouTube)';
  constats.push(`${duree(a.duree)}, ${a.largeur}×${a.hauteur}, format ${format}, ${a.son ? 'avec du son' : 'sans son'}.`);
  const parMin = a.coupes.length / Math.max(a.analyseJusqua / 60, 0.1);
  if (a.duree > 20) constats.push(parMin < 4 ? `Peu de changements de plan (${a.coupes.length}) : ça peut paraître long.` : `${a.coupes.length} changements de plan : le rythme est déjà bon.`);
  if (a.blancs >= 2) { constats.push(`${duree(a.blancs)} de blancs (${a.silences.length} passages sans parole).`); idees.push('couper-blancs'); }
  if (a.son && a.volumeMoyen != null && a.volumeMoyen < -28) { constats.push(`Le son est faible (${a.volumeMoyen.toFixed(0)} dB en moyenne).`); idees.push('son'); }
  if (!a.vertical) idees.push('vertical');
  if (a.son) { idees.push('sous-titres'); besoins.add('remotion-captions'); }
  idees.push('anime'); besoins.add('remotion-best-practices');
  if (parMin < 4 && a.duree > 20) idees.push('rythme');
  const manquent = [...besoins].filter(b => !installees.includes(b));
  return { constats, idees, besoins: [...besoins], manquent };
}

// ---------- Ajouter une skill (depuis le dépôt officiel de Remotion) ----------
export async function telechargerSkills(t) {
  const dest = join(tmpdir(), 'leo-skills-remotion-' + Date.now());
  travaux.etape(t, 'Je télécharge les skills officielles de Remotion (GitHub)…', 15);
  await travaux.commande(t, 'git', ['clone', '--depth', '1', DEPOT_SKILLS, dest]);
  return join(dest, 'skills');
}

// ---------- 3a. Montage express (FFmpeg seul) ----------
// Garde les passages parlés (avec une petite marge), règle le son, met au format vertical si demandé.
export function segmentsGardes(a, { marge = 0.18, min = 0.35 } = {}) {
  const out = []; let t = 0;
  for (const [x, y] of a.silences) { const fin = x + marge, debut = y - marge; if (fin - t >= min) out.push([+t.toFixed(3), +fin.toFixed(3)]); t = Math.max(t, debut); }
  if (a.duree - t >= min) out.push([+t.toFixed(3), +a.duree.toFixed(3)]);
  return out.length ? out : [[0, a.duree]];
}
function suivreFfmpeg(t, args, dureeSortie, de, a) {
  return new Promise((ok, ko) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-y', '-progress', 'pipe:1', '-nostats', ...args], { windowsHide: true });
    let err = '';
    p.stdout.on('data', d => { const m = /out_time_ms=(\d+)/.exec(String(d)); if (m) t.pourcent = Math.min(99, de + (a - de) * (Number(m[1]) / 1e6) / Math.max(dureeSortie, 1)); });
    p.stderr.on('data', d => { err = (err + d).slice(-3000); });
    p.on('error', e => ko(e)); p.on('close', c => c === 0 ? ok() : ko(new Error('FFmpeg a échoué : ' + err.split('\n').filter(Boolean).slice(-2).join(' '))));
  });
}
export function monterExpress(a, { blancs = true, son = true, vertical = !a.vertical } = {}) {
  const sortie = nomLibre(join(dossierStudio(), `${parse(a.nom).name} - monté.mp4`));
  const t = travaux.creer(`Montage express de « ${a.nom} »`, { type: 'montage', etapes: ['Je regarde la vidéo', 'Je coupe les blancs', 'Je règle le son', 'J’assemble'], indice: 0 });
  (async () => {
    try {
      const seg = blancs ? segmentsGardes(a) : [[0, a.duree]];
      const garde = seg.reduce((s, [x, y]) => s + y - x, 0);
      t.indice = 1; travaux.etape(t, blancs ? `${seg.length} passages gardés, ${duree(a.duree - garde)} de blancs retirés` : 'Je garde toute la vidéo', 5);
      const sel = seg.map(([x, y]) => `between(t,${x},${y})`).join('+');
      const vf = [blancs ? `select='${sel}',setpts=N/FRAME_RATE/TB` : null, vertical ? "crop='min(iw,ih*9/16)':ih,scale=1080:1920" : null].filter(Boolean).join(',') || 'null';
      const af = [blancs ? `aselect='${sel}',asetpts=N/SR/TB` : null, son ? 'loudnorm=I=-14:TP=-1.5:LRA=11' : null].filter(Boolean).join(',') || 'anull';
      t.indice = 2; travaux.etape(t, son ? 'Son réglé au niveau des réseaux sociaux' : 'Son inchangé', 8);
      t.indice = 3; travaux.etape(t, 'J’assemble la vidéo…', 10);
      await suivreFfmpeg(t, ['-i', a.chemin, '-vf', vf, ...(a.son ? ['-af', af] : ['-an']), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', sortie], garde, 10, 99);
      t.resultat = { chemin: sortie, nom: parse(sortie).base, taille: statSync(sortie).size };
      travaux.finir(t, true, `Ta vidéo est prête : ${duree(garde)} au lieu de ${duree(a.duree)}.`);
    } catch (e) { travaux.finir(t, false, e.message); }
  })();
  return t;
}

// ---------- 3a bis. Des photos mises en mouvement (« anime cette photo », « une vidéo avec mes photos ») ----------
const orientation = async chemin => { const r = await lancer('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:frame_side_data=rotation:frame=width', '-show_frames', '-read_intervals', '%+#1', '-of', 'json', ...entree(chemin)], { timeout: 8000 }); let j; try { j = JSON.parse(r.sortie); } catch { return null; } const s = j.streams?.[0]; if (!s?.width) return null; const tourne = Math.abs(Number([...(s.side_data_list || []), ...(j.frames?.[0]?.side_data_list || [])].find(x => x.rotation != null)?.rotation || 0)) % 180 === 90; return tourne ? [s.height, s.width] : [s.width, s.height]; };
// Un « % » dans le nom (« 100%.jpg ») n'est pas une suite d'images.
const entree = chemin => (/%/.test(chemin) && /\.(?:jpe?g|png|webp|bmp)$/i.test(chemin) ? ['-pattern_type', 'none', '-i', chemin] : ['-i', chemin]);
// Une image entière sur un fond flou d'elle-même (rien n'est coupé), un zoom lent, et un fondu entre deux photos.
export function planPhotos(n, { secondes = null, vertical = false } = {}) {
  const [L, H] = vertical ? [1080, 1920] : [1920, 1080], fondu = 0.8, total = Math.min(120, Math.max(n * 2, secondes || (n === 1 ? 8 : n * 4))), chaque = (total + (n - 1) * fondu) / n, im = Math.round(chaque * 30);
  const f = []; for (let i = 0; i < n; i++) f.push(`[${i}:v]trim=end_frame=1,format=yuv420p,split[a${i}][b${i}];[a${i}]scale=${L}:${H}:force_original_aspect_ratio=increase,crop=${L}:${H},gblur=sigma=30,eq=brightness=-0.06[c${i}];[b${i}]scale=${L}:${H}:force_original_aspect_ratio=decrease[d${i}];[c${i}][d${i}]overlay=(W-w)/2:(H-h)/2,scale=${L * 2}:${H * 2},zoompan=z='${i % 2 ? `1.14-0.14*on/${im}` : `1+0.14*on/${im}`}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${im}:s=${L}x${H}:fps=30,setsar=1,format=yuv420p[v${i}]`);
  let fin = 'v0'; for (let i = 1; i < n; i++) { f.push(`[${fin}][v${i}]xfade=transition=fade:duration=${fondu}:offset=${(i * (chaque - fondu)).toFixed(3)}[x${i}]`); fin = `x${i}`; }
  return { filtre: f.join(';'), sortie: `[${fin}]`, total: Math.round(total) };
}
export async function filmPhotos(photos, { secondes = null } = {}) {
  const l = photos.slice(0, 10); if (!(await aFfmpeg())) throw Object.assign(new Error('Il me manque FFmpeg.'), { code: 'FFMPEG_ABSENT' });
  const tailles = await Promise.all(l.map(p => orientation(p.chemin))); const illisible = l.find((p, i) => !tailles[i]);
  if (illisible) throw new Error(`Je n’arrive pas à ouvrir « ${illisible.nom} ». Redonne-la-moi en JPG ou en PNG.`);
  const vertical = tailles.filter(([x, y]) => y > x).length * 2 > l.length, plan = planPhotos(l.length, { secondes, vertical }), sortie = nomLibre(join(dossierStudio(), `${parse(l[0].nom).name} - en mouvement.mp4`));
  const t = travaux.creer(l.length > 1 ? `Vidéo avec ${l.length} photos` : `« ${l[0].nom} » en mouvement`, { type: 'montage', etapes: ['Je prépare les photos', 'Je fabrique la vidéo'], indice: 0 });
  (async () => {
    try {
      t.indice = 1; travaux.etape(t, 'Je fabrique la vidéo…', 5);
      await suivreFfmpeg(t, [...l.flatMap(p => entree(p.chemin)), '-filter_complex', plan.filtre, '-map', plan.sortie, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', sortie], plan.total, 5, 99);
      t.resultat = { chemin: sortie, nom: parse(sortie).base, taille: statSync(sortie).size }; travaux.finir(t, true, `Ta vidéo est prête : ${duree(plan.total)}.`);
    } catch (e) { travaux.finir(t, false, e.message); }
  })();
  return { travail: t, secondes: plan.total };
}

// ---------- 3b. Montage animé (Remotion) ----------
export function montageAnime(a, { titre, sousTitre = '', fin = 'Merci d’avoir regardé', couleur = '#2f7d4f', sousTitres = true, blancs = true, vertical = true } = {}) {
  const nom = parse(a.nom).name.replace(/[^\w\- ]+/g, '').trim().slice(0, 40) || 'montage';
  const projet = join(dossierStudio(), 'projets', nom);
  const sortie = nomLibre(join(dossierStudio(), `${nom} - montage animé.mp4`));
  const etapes = ['Je prépare le projet Remotion', 'J’installe Remotion (1re fois : quelques minutes)', ...(sousTitres && a.son ? ['J’écris les sous-titres (ce qui est dit)'] : []), 'Je fabrique la vidéo image par image'];
  const t = travaux.creer(`Montage animé de « ${a.nom} »`, { type: 'montage', etapes, indice: 0 });
  (async () => {
    try {
      mkdirSync(join(projet, 'public'), { recursive: true });
      cpSync(MODELE, projet, { recursive: true, filter: s => !/node_modules/.test(s) });
      copyFileSync(a.chemin, join(projet, 'public', 'source.mp4'));
      travaux.etape(t, 'Projet prêt : ' + projet, 5);
      t.indice = 1; travaux.etape(t, 'J’installe Remotion…', 8);
      if (!existsSync(join(projet, 'node_modules', 'remotion'))) await travaux.commande(t, 'npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: projet });
      let captions = null;
      if (sousTitres && a.son) {
        t.indice = 2; travaux.etape(t, 'J’écoute la vidéo pour écrire les sous-titres…', 30);
        try {
          if (!existsSync(join(projet, 'node_modules', '@remotion', 'whisper-webgpu'))) await travaux.commande(t, 'npx', ['remotion', 'add', '@remotion/whisper-webgpu', '@huggingface/transformers', '--yes'], { cwd: projet });
          await travaux.commande(t, 'npx', ['remotion', 'whisper', 'transcribe', 'public/source.mp4'], { cwd: projet });
          if (existsSync(join(projet, 'public', 'source-captions.json'))) captions = 'source-captions.json';
        } catch (e) { travaux.etape(t, 'Sous-titres impossibles sur ce PC (' + e.message + ') : je continue sans.'); }
      }
      const seg = blancs ? segmentsGardes(a) : [[0, a.duree]];
      const [L, H] = vertical ? [1080, 1920] : [a.largeur % 2 ? a.largeur + 1 : a.largeur, a.hauteur % 2 ? a.hauteur + 1 : a.hauteur];
      writeFileSync(join(projet, 'public', 'montage.json'), JSON.stringify({ video: 'source.mp4', segments: seg, titre: titre || nom, sousTitre, fin, couleur, largeur: L, hauteur: H, captions }, null, 2));
      t.indice = etapes.length - 1; travaux.etape(t, 'Je fabrique la vidéo image par image…', 40);
      await travaux.commande(t, 'npx', ['remotion', 'render', 'src/index.jsx', 'Montage', 'sortie.mp4', '--props=public/montage.json'], { cwd: projet, lirePourcent: l => { const m = /(Rendered|Encoded) (\d+)\/(\d+)/.exec(l); return m ? (m[1] === 'Rendered' ? 40 + 52 * m[2] / m[3] : 92 + 7 * m[2] / m[3]) : null; } });
      copyFileSync(join(projet, 'sortie.mp4'), sortie);
      t.resultat = { chemin: sortie, nom: parse(sortie).base, projet, taille: statSync(sortie).size };
      travaux.finir(t, true, `Ton montage animé est prêt${captions ? ', avec les sous-titres' : ''}. Le projet reste modifiable dans Léo Studio › projets.`);
    } catch (e) { travaux.finir(t, false, e.message); }
  })();
  return t;
}

// ---------- 3c. Présentation animée en vidéo (Remotion) ----------
// Un seul projet « presentations » réutilisé : Remotion ne s'installe qu'une fois.
export function presentationVideo(donnees, { format = 'vertical' } = {}) {
  const projet = join(dossierStudio(), 'projets', 'presentations');
  const nom = String(donnees.titre || 'Présentation').replace(/[^\w\- àâçéèêëîïôûùüÿœ]+/gi, '').trim().slice(0, 50) || 'Présentation';
  const sortie = nomLibre(join(dossierStudio(), `${nom} - présentation.mp4`));
  const t = travaux.creer(`Vidéo « ${nom} »`, { type: 'montage', etapes: ['Je prépare les scènes', 'J’installe Remotion (1re fois seulement)', 'Je fabrique la vidéo image par image'], indice: 0 });
  (async () => {
    try {
      mkdirSync(join(projet, 'public'), { recursive: true });
      cpSync(MODELE, projet, { recursive: true, filter: s => !/node_modules/.test(s) });
      const [L, H] = format === 'horizontal' ? [1920, 1080] : format === 'carre' ? [1080, 1080] : [1080, 1920];
      writeFileSync(join(projet, 'public', 'presentation.json'), JSON.stringify({ titre: donnees.titre, sousTitre: donnees.sousTitre || '', scenes: donnees.scenes, largeur: L, hauteur: H }, null, 2));
      t.indice = 1; travaux.etape(t, 'J’installe Remotion…', 8);
      if (!existsSync(join(projet, 'node_modules', 'remotion'))) await travaux.commande(t, 'npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: projet });
      t.indice = 2; travaux.etape(t, 'Je fabrique la vidéo…', 35);
      await travaux.commande(t, 'npx', ['remotion', 'render', 'src/index.jsx', 'Presentation', 'sortie.mp4', '--props=public/presentation.json'], { cwd: projet, lirePourcent: l => { const m = /(Rendered|Encoded) (\d+)\/(\d+)/.exec(l); return m ? (m[1] === 'Rendered' ? 35 + 57 * m[2] / m[3] : 92 + 7 * m[2] / m[3]) : null; } });
      copyFileSync(join(projet, 'sortie.mp4'), sortie);
      t.resultat = { chemin: sortie, nom: parse(sortie).base, taille: statSync(sortie).size };
      travaux.finir(t, true, 'Ta vidéo de présentation est prête.');
    } catch (e) { travaux.finir(t, false, e.message); }
  })();
  return t;
}
