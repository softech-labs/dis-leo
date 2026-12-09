// Les fichiers que tu joins à Léo (vidéo, son, image, PDF, texte…), comme dans Claude.
// Ils sont copiés dans ~/.mandat/pieces : l'original n'est jamais touché.
import { mkdirSync, createWriteStream, statSync, readFileSync, existsSync, unlinkSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { dossier, lireJson, ecrireJson } from './store.mjs';
import { typeDe } from './fichiers.mjs';

export const TAILLE_MAX = 2 * 1024 ** 3; // 2 Go
export const repPieces = () => { const d = join(dossier(), 'pieces'); mkdirSync(d, { recursive: true }); return d; };
const INDEX = 'pieces.json';
export const propre = nom => basename(String(nom || 'fichier')).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').slice(0, 120) || 'fichier';

export function enregistrer(req, nom, session = '') {
  return new Promise((ok, ko) => {
    const id = randomUUID().slice(0, 12), n = propre(nom);
    const chemin = join(repPieces(), `${id}-${n}`);
    const out = createWriteStream(chemin); let taille = 0, fini = false;
    const echec = e => { if (fini) return; fini = true; out.destroy(); try { unlinkSync(chemin); } catch {} ko(e); };
    req.on('data', c => { taille += c.length; if (taille > TAILLE_MAX) { req.destroy(); echec(new Error('Fichier trop gros (2 Go maximum).')); } });
    req.on('error', echec); out.on('error', echec);
    out.on('finish', () => {
      if (fini) return; fini = true;
      if (!taille) { try { unlinkSync(chemin); } catch {} return ko(new Error('Fichier vide.')); }
      const p = { id, nom: n, type: typeDe(n), taille, chemin, session, quand: new Date().toISOString() };
      const l = lireJson(INDEX, {}); l[id] = p; ecrireJson(INDEX, l); ok(p);
    });
    req.pipe(out);
  });
}
export function piece(id) { const p = lireJson(INDEX, {})[id]; if (!p || !existsSync(p.chemin)) return null; return p; }
export function pieces(ids = []) { return (Array.isArray(ids) ? ids : []).slice(0, 10).map(piece).filter(Boolean); }

// Ce que Léo peut savoir d'un fichier sans rien installer.
const TEXTE = /^(txt|md|csv|tsv|json|xml|html?|css|js|mjs|ts|tsx|jsx|py|java|kt|php|rb|go|rs|c|cpp|h|cs|sql|yml|yaml|toml|ini|env\.example|log|srt|vtt|sh|ps1|bat)$/i;
export function texteDe(p, max = 12000) {
  const ext = extname(p.nom).slice(1);
  if (!TEXTE.test(ext) || p.taille > 3e6) return null;
  try { return readFileSync(p.chemin, 'utf8').slice(0, max); } catch { return null; }
}
// Durée, image, son d'une vidéo ou d'un son, si ffprobe est là (il vient avec ffmpeg).
export function sonder(p) {
  return new Promise(ok => {
    if (!['video', 'audio'].includes(p.type)) return ok(null);
    execFile('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', p.chemin], { timeout: 8000, windowsHide: true }, (e, sortie) => {
      if (e) return ok(null);
      try {
        const j = JSON.parse(sortie), v = j.streams.find(s => s.codec_type === 'video'), a = j.streams.find(s => s.codec_type === 'audio');
        const [n, d] = String(v?.r_frame_rate || '0/1').split('/').map(Number);
        ok({ duree: Number(j.format?.duration) || 0, largeur: v?.width, hauteur: v?.height, ips: d ? Math.round(n / d) : 0, son: !!a, vertical: v ? v.height > v.width : false });
      } catch { ok(null); }
    });
  });
}
export const dureeLisible = s => { s = Math.round(s); const m = Math.floor(s / 60); return m ? `${m} min ${String(s % 60).padStart(2, '0')}` : `${s} s`; };
