// Lire un PDF avec PDF.js (Mozilla, livré dans src/tiers/pdfjs) : le texte de chaque page, et l'image des pages scannées.
import { fileURLToPath } from 'node:url';
import { dirname, join, sep } from 'node:path';
import { erreur } from './erreurs.mjs';

const TIERS = join(dirname(fileURLToPath(import.meta.url)), '..', 'tiers', 'pdfjs');
const PEU = 25; // moins de lettres que ça sur une page avec une image : c'est sûrement un scan
export const MAX_PAGES = 3000, MAX_LETTRES = 8_000_000;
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
  const tache = P.getDocument({ data: new Uint8Array(octets), wasmUrl: TIERS + sep, isEvalSupported: false, enableXfa: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false, verbosity: 0, maxImageSize: 120_000_000 });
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
    if (it.str) {
      if (y !== null && Math.abs(yy - y) > h * .6) pousser();
      else if (l && x - fin > h * 2.2) l += ' | ';
      else if (l && x - fin > h * .2 && !/\s$/.test(l)) l += ' ';
      l += it.str; y = yy; fin = x + (it.width || 0);
    }
    if (it.hasEOL) { pousser(); y = null; }
  }
  pousser();
  return lignes;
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
        const taille = l.join('').replace(/\s/g, '').length; lettres += taille;
        if (taille < PEU) {
          const o = await page.getOperatorList();
          if (o.fnArray.some(f => f === P.OPS.paintImageXObject || f === P.OPS.paintInlineImageXObject || f === P.OPS.paintImageMaskXObject)) aLire.push(i);
          else if (!taille && o.fnArray.length > 20) u.illisible = 'cette page est un dessin, sans texte que je puisse lire';
        }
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
  let m = [1, 0, 0, 1, 0, 0]; const pile = [], poses = [];
  for (let i = 0; i < o.fnArray.length && poses.length < 200; i++) {
    const f = o.fnArray[i], a = o.argsArray[i];
    if (f === O.save) pile.push(m);
    else if (f === O.restore) m = pile.pop() || [1, 0, 0, 1, 0, 0];
    else if (f === O.transform) m = mult(m, a);
    else if (f === O.paintFormXObjectBegin) { pile.push(m); if (a?.[0]) m = mult(m, a[0]); }
    else if (f === O.paintFormXObjectEnd) m = pile.pop() || m;
    else if (f === O.paintImageXObject || f === O.paintInlineImageXObject) {
      try { const im = f === O.paintInlineImageXObject ? a[0] : await objet(page, a[0]); if (im?.data && im.width * im.height > 400) poses.push({ im, m }); } catch { /* cette image manque */ }
    } else if (f === O.paintImageMaskXObject) { // un scan en noir et blanc pur est souvent un « masque »
      try { const x = a[0], im = typeof x?.data === 'string' ? await objet(page, x.data) : x; if (im?.data && im.width * im.height > 400) poses.push({ im: { width: im.width || x.width, height: im.height || x.height, data: im.data, kind: 1 }, m }); } catch { /* idem */ }
    }
  }
  if (!poses.length) return null;
  // L'échelle : celle de l'image la plus fine, sans dépasser environ 300 points par pouce ni 9 millions de points.
  const base = page.getViewport({ scale: 1 });
  let e = Math.max(...poses.map(p => p.im.width / Math.max(1, Math.hypot(p.m[0], p.m[1]))));
  e = Math.max(1, Math.min(e, 4.2, Math.sqrt(9e6 / (base.width * base.height))));
  const vue = page.getViewport({ scale: e }), L = Math.ceil(vue.width), H = Math.ceil(vue.height), out = new Uint8Array(L * H).fill(255);
  for (const { im, m: pose } of poses) {
    // Du carré [0,1]² de l'image vers les points de la page, puis l'inverse pour chaque point.
    const t = mult(vue.transform, pose), det = t[0] * t[3] - t[1] * t[2]; if (Math.abs(det) < 1e-6) continue;
    const xs = [t[4], t[4] + t[0], t[4] + t[2], t[4] + t[0] + t[2]], ys = [t[5], t[5] + t[1], t[5] + t[3], t[5] + t[1] + t[3]];
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(L, Math.ceil(Math.max(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(H, Math.ceil(Math.max(...ys)));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const dx = x + .5 - t[4], dy = y + .5 - t[5], u = (dx * t[3] - dy * t[2]) / det, v = (dy * t[0] - dx * t[1]) / det;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      out[y * L + x] = gris(im, Math.floor(u * im.width), Math.floor((1 - v) * im.height));
    }
  }
  page.cleanup();
  // Format PGM (gris brut) : le plus simple que la lecture d'image accepte.
  return Buffer.concat([Buffer.from(`P5\n${L} ${H}\n255\n`), out]);
}
