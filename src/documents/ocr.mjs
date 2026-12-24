// Lire le texte d'une image avec Tesseract (livré dans src/tiers/tesseract, avec son modèle français : il lit aussi l'anglais).
// Tout se passe sur le PC, sans internet. L'image n'est jamais envoyée.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const TIERS = join(dirname(fileURLToPath(import.meta.url)), '..', 'tiers', 'tesseract');
const LIGNE_OEM = 1; // le moteur « LSTM » seulement
let pret = null;
async function moteur() {
  return pret ||= (async () => {
    const creer = createRequire(import.meta.url)('../tiers/tesseract/tesseract-core-simd-lstm.js');
    const M = await creer({ wasmBinary: readFileSync(join(TIERS, 'tesseract-core-simd-lstm.wasm')), print() {}, printErr() {} });
    M.FS.writeFile('fra.traineddata', gunzipSync(readFileSync(join(TIERS, 'fra.traineddata.gz'))));
    const api = new M.TessBaseAPI();
    if (api.Init('.', 'fra', LIGNE_OEM) === -1) throw new Error('lecture d’image indisponible');
    return { M, api };
  })();
}

// Les photos de téléphone gardent souvent leur sens dans une petite étiquette (EXIF) : 1 = droite, 6 = tournée à droite…
export function sensPhoto(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
  let i = 2;
  while (i + 4 < b.length && b[i] === 0xff) {
    const t = b[i + 1], l = b.readUInt16BE(i + 2);
    if (t === 0xe1 && b.toString('latin1', i + 4, i + 8) === 'Exif') {
      const d = i + 10, le = b.toString('latin1', d, d + 2) === 'II', u16 = p => p + 2 <= b.length ? (le ? b.readUInt16LE(p) : b.readUInt16BE(p)) : 0, u32 = p => p + 4 <= b.length ? (le ? b.readUInt32LE(p) : b.readUInt32BE(p)) : 0;
      const ifd = d + u32(d + 4), n = Math.min(u16(ifd), 200);
      for (let k = 0; k < n; k++) if (u16(ifd + 2 + k * 12) === 0x0112) { const v = u16(ifd + 10 + k * 12); return v >= 1 && v <= 8 ? v : 1; }
      return 1;
    }
    if (t === 0xda || l < 2) break;
    i += 2 + l;
  }
  return 1;
}
// Largeur et hauteur, lues dans l'en-tête (PNG, JPEG, GIF, BMP, WebP, PGM) : pour refuser une image géante avant de la déplier.
export function dimensions(b) {
  try {
    if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (b.toString('latin1', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)];
    if (b.toString('latin1', 0, 2) === 'BM') return [Math.abs(b.readInt32LE(18)), Math.abs(b.readInt32LE(22))];
    if (b.toString('latin1', 0, 2) === 'P5') { const m = /^P5\s+(\d+)\s+(\d+)/.exec(b.toString('latin1', 0, 40)); return [Number(m[1]), Number(m[2])]; }
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
      const t = b.toString('latin1', 12, 16);
      if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
      if (t === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
      return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) { if (b[i] !== 0xff) { i++; continue; } const t = b[i + 1]; if (t >= 0xc0 && t <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(t)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; if (t === 0xff || (t >= 0xd0 && t <= 0xd9) || t === 1) { i += t === 0xff ? 1 : 2; continue; } i += 2 + b.readUInt16BE(i + 2); }
    }
  } catch { /* en-tête coupé */ }
  return null;
}
export const typeImage = b => b?.length > 12 && (b.readUInt32BE(0) === 0x89504e47 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.toString('latin1', 0, 4) === 'GIF8' ? 'image/gif' : b.toString('latin1', 0, 2) === 'BM' && b.readUInt32LE(6) === 0 ? 'image/bmp' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null) || null;
export const MAX_POINTS = 60e6;

// → { texte, confiance (0 à 100), mots }
export async function lireImage(octets, { sens } = {}) {
  const d = dimensions(octets);
  if (!d || d[0] < 1 || d[1] < 1) throw new Error('image illisible');
  if (d[0] * d[1] > MAX_POINTS) throw new Error('image trop grande');
  const { M, api } = await moteur();
  M.FS.writeFile('/input', octets);
  const essai = s => {
    if (api.SetImageFile(s, 0) === 1) throw new Error('image illisible');
    api.Recognize(null);
    const texte = String(api.GetUTF8Text() || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return { texte, confiance: api.MeanTextConf(), mots: (texte.match(/[\p{L}\d]{2,}/gu) || []).length };
  };
  const note = r => r.confiance * Math.min(1, r.mots / 8);
  try {
    const droit = sens || sensPhoto(octets); let r = essai(droit);
    // Peu sûr : la page est peut-être couchée ou à l'envers. On essaie les autres sens et on garde le meilleur.
    if (r.confiance < 65 && d[0] * d[1] <= 16e6) for (const s of [6, 8, 3]) { if (s === droit) continue; const x = essai(s); if (note(x) > note(r) + 10) r = x; if (r.confiance >= 80 && r.mots > 5) break; }
    return r;
  } finally { try { M.FS.unlink('/input'); } catch { /* déjà parti */ } }
}
