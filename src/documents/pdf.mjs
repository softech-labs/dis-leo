// Lire un PDF avec PDF.js (Mozilla, livré dans src/tiers/pdfjs) : le texte de chaque page, et l'image des pages scannées.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { erreur } from './erreurs.mjs';

const TIERS = join(dirname(fileURLToPath(import.meta.url)), '..', 'tiers', 'pdfjs');
const PEU = 25; // moins de lettres que ça sur une page avec une image : c'est sûrement un scan
export const MAX_PAGES = 3000, MAX_LETTRES = 8_000_000;
// PDF.js refuse un dossier qui ne finit pas par « / » : sous Windows, « C:\\Léo\\ » faisait échouer TOUS les PDF.
export const adresseDossier = d => d.replace(/\\/g, '/').replace(/\/*$/, '/');
let lib = null;
async function pdfjs() {
  if (lib) return lib;
  // PDF.js prévient, sous Node, qu'il ne pourra pas dessiner : Léo ne dessine pas, il lit.
  const w = console.warn; console.warn = () => {};
  try { lib = await import('../tiers/pdfjs/pdf.min.mjs'); } finally { console.warn = w; }
  lib.GlobalWorkerOptions.workerSrc = new URL('../tiers/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return lib;
}
export async function ouvrirPdf(octets) {
  const P = await pdfjs();
  const tache = P.getDocument({ data: new Uint8Array(octets), wasmUrl: adresseDossier(TIERS), isEvalSupported: false, enableXfa: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false, verbosity: 0, maxImageSize: 60_000_000 });
  try { return await tache.promise; }
  catch (e) { try { await tache.destroy(); } catch { /* déjà fermé */ } if (e?.name === 'PasswordException') throw erreur('protege'); throw Object.assign(erreur('abime'), { cause: e }); }
}
// Les morceaux de texte d'une page → des lignes lisibles (les colonnes d'un tableau restent séparées par « | »).
export function lignesDe(items) {
  const lignes = []; let l = '', y = null, fin = 0;
  const pousser = () => { const t = l.replace(/[\ue000-\uf8ff]/g, '•').replace(/[ \u00a0]+/g, ' ').replace(/(?: \| )+$/, '').trim(); if (t) lignes.push(t); l = ''; };
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    const h = Math.hypot(it.transform?.[2] || 0, it.transform?.[3] || 0) || it.height || 10, x = it.transform?.[4] ?? 0, yy = it.transform?.[5] ?? 0;
    if (it.str.trim()) { // un morceau fait seulement d'espaces, c'est le vide entre deux colonnes : il ne compte pas
      if (y !== null && Math.abs(yy - y) > h * .6) pousser();
      else if (l && x - fin > h * .9) l += ' | ';
      else if (l && x - fin > h * .2 && !/\s$/.test(l)) l += ' ';
      l += it.str.trim(); y = yy; fin = x + (it.width || 0) * (it.str.trimEnd().length / it.str.length); if (/\s$/.test(it.str)) l += ' ';
    }
    if (it.hasEOL) { pousser(); y = null; }
  }
  pousser();
  return lignes;
}
const champ = a => {
  const v = a.checkBox || a.radioButton ? (a.fieldValue && a.fieldValue !== 'Off' ? 'coché' : '') : Array.isArray(a.fieldValue) ? a.fieldValue.join(', ') : a.fieldValue;
  return typeof v === 'string' && v.trim() ? `Champ rempli « ${String(a.alternativeText || a.fieldName || 'sans nom').slice(0, 80)} » : ${v.trim().slice(0, 2000)}` : null;
};
// La part de la page couverte par sa plus grande image (0 = pas d'image).
function partImage(o, vue, O) {
  let m = [1, 0, 0, 1, 0, 0], max = 0; const pile = [];
  for (let i = 0; i < o.fnArray.length; i++) {
    const f = o.fnArray[i], a = o.argsArray[i];
    if (f === O.save) pile.push(m); else if (f === O.restore) m = pile.pop() || [1, 0, 0, 1, 0, 0]; else if (f === O.transform) m = mult(m, a);
    else if (f === O.paintFormXObjectBegin) { pile.push(m); if (a?.[0]) m = mult(m, a[0]); } else if (f === O.paintFormXObjectEnd) m = pile.pop() || m;
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintImageMaskXObject) max += Math.abs(m[0] * m[3] - m[1] * m[2]);
  }
  return Math.min(1, max / Math.max(1, vue.width * vue.height)) || (max > 0 ? .001 : 0);
}
export async function lirePdf(octets, { etape = () => {} } = {}) {
  const d = await ouvrirPdf(octets), P = await pdfjs(), unites = [], aLire = [], avertissements = []; let lettres = 0;
  try {
    const n = Math.min(d.numPages, MAX_PAGES);
    if (d.numPages > n) avertissements.push(`je n’ai lu que les ${n} premières pages sur ${d.numPages}`);
    for (let i = 1; i <= n; i++) {
      if (i % 50 === 0) etape(`Je lis la page ${i} sur ${n}…`);
      const u = { n: i, lieu: `page ${i}`, titre: '', paragraphes: [] }; unites.push(u);
      try {
        const page = await d.getPage(i), l = lignesDe((await page.getTextContent()).items);
        u.paragraphes = l.map((texte, k) => ({ n: k + 1, texte }));
        // Les champs remplis d'un formulaire ne sont pas dans le texte de la page.
        const champs = (await page.getAnnotations().catch(() => [])).filter(a => a.subtype === 'Widget' && !a.hidden).map(champ).filter(Boolean);
        for (const texte of champs.slice(0, 500)) u.paragraphes.push({ n: u.paragraphes.length + 1, texte });
        const taille = l.join('').replace(/\s/g, '').length; lettres += taille;
        const o = await page.getOperatorList(), part = partImage(o, page.getViewport({ scale: 1 }), P.OPS), images = part > 0;
        // Presque pas de texte, ou un scan qui couvre la page (avec un tampon ou un en-tête écrit par-dessus) : on lit l'image.
        if (images && (taille < PEU || (part > .5 && taille < 400))) aLire.push(i);
        else if (part > .08) u.imageVue = true;
        else if (!taille && !champs.length && o.fnArray.length > 6) u.illisible = 'un dessin, sans texte que je puisse lire';
        page.cleanup();
      } catch { u.illisible = 'abîmée'; }
      if (lettres > MAX_LETTRES) { avertissements.push(`document énorme : j’ai lu jusqu’à la page ${i} sur ${d.numPages}`); break; }
    }
    // Un fichier coupé en route (téléchargement interrompu) : PDF.js sauve ce qu'il peut, mais il faut le dire.
    if (!Buffer.from(octets.buffer, octets.byteOffset, octets.byteLength).subarray(-2048).includes('%%EOF')) avertissements.push('le fichier semble coupé ou abîmé : il manque peut-être des pages');
    return { format: 'pdf', total: d.numPages, unites, aLire, images: [], avertissements };
  } finally { try { await d.loadingTask.destroy(); } catch { /* fini */ } }
}

// ---------- L'image d'une page scannée ----------
// Pas besoin de dessiner toute la page : un scan, c'est une ou plusieurs images posées dessus. Léo les recolle à leur place
// (bandes, page tournée, image retournée) dans une image en gris, que la lecture d'image (ocr.mjs) sait lire.
const mult = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const gris = (im, x, y) => {
  const d = im.data;
  if (im.kind === 1) { const l = (im.width + 7) >> 3; return (d[y * l + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; }
  const k = im.kind === 2 ? 3 : 4, i = (y * im.width + x) * k;
  const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return k === 4 ? (v * d[i + 3] + 255 * (255 - d[i + 3])) / 255 | 0 : v;
};
const objet = (page, id) => new Promise((ok, ko) => {
  const t = setTimeout(() => ko(new Error('image illisible')), 20_000);
  try { (String(id).startsWith('g_') ? page.commonObjs : page.objs).get(id, x => { clearTimeout(t); ok(x); }); } catch (e) { clearTimeout(t); ko(e); }
});
export async function imageDePage(d, n) {
  const P = await pdfjs(), O = P.OPS, page = await d.getPage(n), o = await page.getOperatorList();
  const vue1 = page.getViewport({ scale: 1 }), poses = [], pile = []; let m = [1, 0, 0, 1, 0, 0], points = 0;
  // 1. Où sont posées les images, et leur finesse (leur taille est connue avant de les déplier).
  for (let i = 0; i < o.fnArray.length && poses.length < 200; i++) {
    const f = o.fnArray[i], a = o.argsArray[i];
    if (f === O.save) pile.push(m);
    else if (f === O.restore) m = pile.pop() || [1, 0, 0, 1, 0, 0];
    else if (f === O.transform) m = mult(m, a);
    else if (f === O.paintFormXObjectBegin) { pile.push(m); if (a?.[0]) m = mult(m, a[0]); }
    else if (f === O.paintFormXObjectEnd) m = pile.pop() || m;
    else if (f === O.paintImageXObject) poses.push({ m, id: a[0], l: a[1], h: a[2] });
    else if (f === O.paintInlineImageXObject) poses.push({ m, im: a[0], l: a[0]?.width, h: a[0]?.height });
    else if (f === O.paintImageMaskXObject) poses.push({ m, im: typeof a[0]?.data === 'string' ? null : a[0], id: typeof a[0]?.data === 'string' ? a[0].data : null, masque: true, l: a[0]?.width, h: a[0]?.height });
  }
  const utiles = poses.filter(p => p.l * p.h > 400 && (points += p.l * p.h) <= 90e6); // au-delà : une page piégée
  if (!utiles.length) return null;
  // L'échelle : celle de l'image la plus fine, sans dépasser environ 300 points par pouce ni 9 millions de points.
  let e = Math.max(...utiles.map(p => p.l / Math.max(1, Math.hypot(p.m[0], p.m[1]))));
  e = Math.max(1, Math.min(e, 4.2, Math.sqrt(9e6 / (vue1.width * vue1.height))));
  const vue = page.getViewport({ scale: e }), L = Math.ceil(vue.width), H = Math.ceil(vue.height), out = new Uint8Array(L * H).fill(255); let posees = 0;
  // 2. Chaque image est dessinée puis oubliée : jamais toutes en mémoire à la fois.
  for (const p of utiles) {
    let im; try { im = p.im || await objet(page, p.id); } catch { continue; }
    if (!im?.data) continue;
    if (p.masque) im = { width: im.width || p.l, height: im.height || p.h, data: im.data, kind: 1 };
    const t = mult(vue.transform, p.m), det = t[0] * t[3] - t[1] * t[2]; if (Math.abs(det) < 1e-6) continue;
    // Du carré [0,1]² de l'image vers les points de la page, puis l'inverse pour chaque point.
    const xs = [t[4], t[4] + t[0], t[4] + t[2], t[4] + t[0] + t[2]], ys = [t[5], t[5] + t[1], t[5] + t[3], t[5] + t[1] + t[3]];
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(L, Math.ceil(Math.max(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H, Math.ceil(Math.max(...ys)));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const dx = x + .5 - t[4], dy = y + .5 - t[5], u = (dx * t[3] - dy * t[2]) / det, v = (dy * t[0] - dx * t[1]) / det;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      out[y * L + x] = gris(im, Math.floor(u * im.width), Math.floor((1 - v) * im.height));
    }
    posees++; if (typeof im.close === 'function') im.close();
  }
  if (!posees) return null;
  page.cleanup();
  // Format PGM (gris brut) : le plus simple que la lecture d'image accepte.
  return Buffer.concat([Buffer.from(`P5\n${L} ${H}\n255\n`), out]);
}
