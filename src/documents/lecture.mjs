// Lire un document du PC : PDF, Word, Excel, PowerPoint, image, texte. L'original n'est jamais modifié.
// La lecture tourne dans un fil à part (ouvrier.mjs), avec un temps et une mémoire limités.
// Le texte lu reste en mémoire vive (les 12 derniers documents) : rien n'est recopié sur le disque.
import { Worker } from 'node:worker_threads';
import { creerFrein, arreter } from './frein.mjs';
import { statSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { cpus, totalmem } from 'node:os';
import { erreur } from './erreurs.mjs';
import { nettoyerLu } from './fiche.mjs';

export const EXTENSIONS = /\.(?:pdf|docx|docm|doc|xlsx|xlsm|xls|ods|csv|tsv|pptx|pptm|ppt|odt|odp|rtf|epub|jpe?g|png|gif|webp|bmp|txt|md|json|xml|x?html?|css|js|mjs|ts|tsx|jsx|py|java|kt|php|rb|go|rs|c|cpp|h|cs|sql|yml|yaml|toml|ini|env\.example|log|srt|vtt|sh|ps1|bat)$/i;
export const lisible = nom => EXTENSIONS.test(String(nom || ''));
export const FORMATS = { pdf: 'PDF', word: 'Word', tableur: 'tableau', diapos: 'présentation', image: 'image', texte: 'texte' };
// Un petit fichier piégé peut se déplier en milliards d'octets (images, flux PDF). resourceLimits ne compte pas les tampons :
// Léo regarde la mémoire de tout le programme et arrête l'ouvrier au-delà de cette hausse.
export const HAUSSE_MAX = Math.min(1.5 * 1024 ** 3, totalmem() * .35);
export const DELAIS = { lecture: 90_000, images: 100_000 };

function ouvrier(donnees, { delai, signal, surEtape = () => {}, surLu = () => {}, hausse = HAUSSE_MAX }) {
  return new Promise((ok, ko) => {
    if (signal?.aborted) return ko(signal.reason || new Error('arrêté'));
    const frein = creerFrein(), w = new Worker(new URL('./ouvrier.mjs', import.meta.url), { workerData: { ...donnees, frein }, env: {}, resourceLimits: { maxOldGenerationSizeMb: 1024 }, stdout: true, stderr: true });
    let fini = false; const base = process.memoryUsage.rss();
    const veille = setInterval(() => { if (process.memoryUsage.rss() - base > hausse) fin(ko, erreur('trop-gros', 'il se déplie en un contenu énorme : j’ai arrêté pour protéger ton PC')); }, 60);
    const fin = (f, v) => { if (fini) return; fini = true; clearInterval(veille); clearTimeout(t); signal?.removeEventListener('abort', stop); arreter(w, frein).catch(() => {}); f(v); };
    const stop = () => fin(ko, signal.reason || new Error('arrêté'));
    const t = setTimeout(() => fin(ko, erreur('lent')), delai);
    signal?.addEventListener('abort', stop, { once: true });
    w.on('message', m => { if (m.etape) surEtape(m.etape); if (m.lu) surLu(m.lu); if (m.fini) m.erreur ? fin(ko, Object.assign(erreur(m.erreur.code, m.erreur.message), { detail: m.erreur.detail })) : fin(ok, m.resultat); });
    w.on('error', e => fin(ko, erreur(/memory/i.test(String(e?.code || e?.message)) ? 'trop-gros' : 'abime')));
    w.on('exit', () => fin(ko, erreur('abime')));
  });
}

const memoire = new Map(); // clé → document lu (jamais écrit sur le disque)
const cleDe = chemin => { const s = statSync(chemin); return `${chemin}|${s.size}|${s.mtimeMs}`; };
export const oublier = () => memoire.clear();

export async function lireDocument(chemin, { nom = basename(chemin), signal, surEtape, delai = DELAIS.lecture, hausse } = {}) {
  let cle; try { cle = cleDe(chemin); } catch { throw erreur('absent'); }
  if (memoire.has(cle) && hausse === undefined) { const d = memoire.get(cle); memoire.delete(cle); memoire.set(cle, d); return d; }
  const r = await ouvrier({ travail: 'lire', chemin, nom }, { delai, signal, surEtape, hausse });
  const d = { cle, chemin, nom, ...r, formatNom: r.formatNom || FORMATS[r.format] || 'fichier' };
  // Les images à lire : les pages scannées d'un PDF, une photo, ou les images posées dans un Word ou un PowerPoint.
  d.attente = r.format === 'pdf' ? (r.aLire || []).map(n => ({ page: n, unite: n })) : (r.images || []).map((x, i) => ({ ...x, cle: i }));
  const vus = new Set(); if (r.format !== 'pdf') d.attente = d.attente.filter(x => !x.nom || (!vus.has(x.nom) && vus.add(x.nom))); // le même logo sur 30 diapos : une seule fois
  d.imagesTotal = d.attente.length;
  memoire.set(cle, d); while (memoire.size > 12) memoire.delete(memoire.keys().next().value);
  return d;
}

// Lire les images qui restent, à plusieurs en parallèle, jusqu'au délai. Ce qui est lu est gardé : « lis la suite » continue.
export async function lireLesImages(d, { signal, surEtape = () => {}, delai = DELAIS.images, seulement } = {}) {
  const liste = d.attente.filter(x => !seulement || seulement.includes(x.unite)); if (!liste.length) return d;
  const total = liste.length, equipe = Math.max(1, Math.min(3, Math.floor((cpus().length || 2) / 2), total)); let faites = 0;
  const range = lu => {
    const k = d.attente.findIndex(x => lu.page ? x.page === lu.page : x.cle === lu.image); if (k < 0) return;
    const [x] = d.attente.splice(k, 1); let u = d.unites.find(y => y.n === x.unite);
    faites++; if (total > 1) surEtape(`Je lis l’image ${faites} sur ${total}…`);
    if (lu.petite) return;
    if (lu.erreur) { if (d.format === 'pdf' || d.format === 'image') u.illisible = lu.erreur; else d.imagesIllisibles = (d.imagesIllisibles || 0) + 1; return; }
    // Du bruit sur une photo sans texte ne compte pas comme du texte.
    const vrai = lu.mots >= 2 && lu.confiance >= 40;
    if (d.format !== 'pdf' && d.format !== 'image') { if (!vrai) return; d.unites.push(u = { n: d.unites.length + 1, lieu: x.lieu, titre: '', paragraphes: [], apres: x.unite }); }
    u.ocr = { confiance: lu.confiance, mots: lu.mots };
    u.paragraphes = vrai ? nettoyerLu(lu.texte).split('\n').filter(l => l.trim()).map((texte, i) => ({ n: i + 1, texte: texte.trim() })) : [];
    if (!vrai) u.sansTexte = true;
    d.passages = null;
  };
  const parts = Array.from({ length: equipe }, () => []); liste.forEach((x, i) => parts[i % equipe].push(x));
  await Promise.all(parts.map(p => ouvrier({ travail: 'images', chemin: d.chemin, format: d.format, pages: p.map(x => x.page), images: p }, { delai, signal, surLu: range })
    .catch(e => { if (signal?.aborted) throw e; if (e?.code !== 'lent') for (const x of p) if (d.attente.includes(x)) { d.attente.splice(d.attente.indexOf(x), 1); d.imagesIllisibles = (d.imagesIllisibles || 0) + 1; const u = d.unites.find(y => y.n === x.unite); if (u && d.format === 'pdf') u.illisible = 'image illisible'; } })));
  return d;
}

// Ce que Léo a lu, et ce qu'il n'a pas pu lire : écrit par le code, jamais par le cerveau.
const liste = l => { // 1,2,3,7 → « 1 à 3 et 7 »
  const b = []; for (const n of l) { const d = b.at(-1); if (d && d[1] === n - 1) d[1] = n; else b.push([n, n]); }
  const t = b.slice(0, 8).map(([a, z]) => a === z ? `${a}` : z === a + 1 ? `${a} et ${z}` : `${a} à ${z}`); return t.length > 1 ? `${t.slice(0, -1).join(', ')} et ${t.at(-1)}${b.length > 8 ? '…' : ''}` : t[0] || '';
};
export { liste as listeNumeros };
export function manques(d) {
  const out = [...(d.avertissements || [])], mot = d.format === 'diapos' ? ['la diapo', 'les diapos'] : ['la page', 'les pages'];
  const dire = (l, quoi) => { if (l.length) out.push(`${l.length > 1 ? mot[1] : mot[0]} ${liste(l)} : ${quoi}`); };
  if (d.format === 'pdf' || d.format === 'diapos') {
    const par = new Map(); for (const u of d.unites) if (u.illisible) par.set(u.illisible, [...(par.get(u.illisible) || []), u.n]);
    for (const [r, l] of par) dire(l, r);
    if (d.format === 'pdf') { dire(d.attente.map(x => x.page), 'du texte en image, pas encore lu'); dire(d.unites.filter(u => u.sansTexte).map(u => u.n), 'une image sans texte lisible'); dire(d.unites.filter(u => u.imageVue).map(u => u.n), 'une image posée dans le texte, que je n’ai pas regardée'); }
  }
  if (d.format !== 'pdf' && d.format !== 'image' && d.attente.length) out.push(`${d.attente.length} image${d.attente.length > 1 ? 's' : ''} pas encore lue${d.attente.length > 1 ? 's' : ''}`);
  if (d.imagesIllisibles && d.format !== 'pdf' && d.format !== 'image') out.push(`${d.imagesIllisibles} image${d.imagesIllisibles > 1 ? 's' : ''} illisible${d.imagesIllisibles > 1 ? 's' : ''}`);
  const flous = d.unites.filter(u => u.ocr && u.paragraphes.length && u.ocr.confiance < 75);
  if (flous.length) out.push(`${flous.length > 1 ? 'des images floues' : 'une image floue'} : vérifie les chiffres (${flous.slice(0, 5).map(u => u.lieu).join(', ')})`);
  return out;
}
export const aDuTexte = d => d.unites.some(u => u.paragraphes.length) || (d.tables || []).some(t => t.lignes.length);
