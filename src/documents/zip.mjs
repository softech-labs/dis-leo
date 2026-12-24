// Ouvrir un .docx, .xlsx ou .pptx : ce sont des archives zip. Lecture seule, en mémoire, avec des plafonds
// (une petite archive piégée peut se déplier en milliards d'octets) : jamais d'écriture sur le disque.
import { inflateRawSync } from 'node:zlib';
import { erreur } from './erreurs.mjs';

export const MAX_ENTREE = 80 * 1024 * 1024; // un fichier de l'archive, déplié
export const MAX_TOTAL = 300 * 1024 * 1024; // toute l'archive, dépliée
const MAX_ENTREES = 20_000;

export function ouvrirZip(octets, { maxEntree = MAX_ENTREE, maxTotal = MAX_TOTAL } = {}) {
  const b = Buffer.from(octets.buffer, octets.byteOffset, octets.byteLength);
  // La fin de l'archive donne la table des fichiers (elle est dans les 64 derniers Ko).
  let fin = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) if (b.readUInt32LE(i) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw erreur('abime');
  const nombre = b.readUInt16LE(fin + 10); let p = b.readUInt32LE(fin + 16);
  if (nombre > MAX_ENTREES) throw erreur('abime');
  const table = new Map();
  for (let i = 0; i < nombre; i++) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== 0x02014b50) throw erreur('abime');
    const drapeaux = b.readUInt16LE(p + 8), methode = b.readUInt16LE(p + 10), compresse = b.readUInt32LE(p + 20), taille = b.readUInt32LE(p + 24);
    const ln = b.readUInt16LE(p + 28), le = b.readUInt16LE(p + 30), lc = b.readUInt16LE(p + 32), debut = b.readUInt32LE(p + 42);
    const nom = b.toString('utf8', p + 46, p + 46 + ln).replace(/\\/g, '/').replace(/^\/+/, '');
    if (table.has(nom)) throw erreur('abime'); // deux fichiers du même nom : chaque logiciel lirait le sien
    table.set(nom, { drapeaux, methode, compresse, taille, debut });
    p += 46 + ln + le + lc;
  }
  let total = 0;
  const lire = nom => {
    const e = table.get(nom); if (!e) return null;
    if (e.drapeaux & 1) throw erreur('protege');
    if (e.debut + 30 > b.length || b.readUInt32LE(e.debut) !== 0x04034b50) throw erreur('abime');
    const d = e.debut + 30 + b.readUInt16LE(e.debut + 26) + b.readUInt16LE(e.debut + 28);
    if (d + e.compresse > b.length) throw erreur('abime');
    const brut = b.subarray(d, d + e.compresse);
    let r;
    if (e.methode === 0) r = brut;
    else if (e.methode === 8) {
      try { r = inflateRawSync(brut, { maxOutputLength: Math.max(1, Math.min(maxEntree, maxTotal - total)) }); }
      catch (x) { throw erreur(x?.code === 'ERR_BUFFER_TOO_LARGE' ? 'trop-gros' : 'abime'); }
    } else throw erreur('abime');
    total += r.length;
    if (r.length > maxEntree || total > maxTotal) throw erreur('trop-gros');
    return r;
  };
  // Déplie pour mesurer, sans garder (images comprises) : une archive piégée est refusée avant qu'un autre lecteur l'ouvre.
  const verifier = nom => { lire(nom); };
  return { noms: [...table.keys()], verifier, a: nom => table.has(nom), lire, texte: nom => { const r = lire(nom); return r ? r.toString('utf8').replace(/^\ufeff/, '') : null; } };
}

// Le fichier qui relie un morceau (diapo, document) à ses images et ses notes : rId → { type, cible }.
export function relations(zip, partie) {
  const i = partie.lastIndexOf('/'), dossier = i < 0 ? '' : partie.slice(0, i + 1), nom = partie.slice(i + 1);
  const xml = zip.a(`${dossier}_rels/${nom}.rels`) ? zip.texte(`${dossier}_rels/${nom}.rels`) : '';
  const r = new Map();
  for (const m of xml.matchAll(/<(?:[\w.-]+:)?Relationship\s([^>]{1,4000})>/g)) {
    const a = nomAttr => new RegExp(`(?:^|\\s)${nomAttr}\\s*=\\s*["']([^"']*)["']`).exec(m[1])?.[1];
    const id = a('Id'), cible = a('Target'); if (!id || !cible || /external/i.test(a('TargetMode') || '')) continue; // jamais un lien vers l'extérieur
    const bouts = (cible.startsWith('/') ? cible.slice(1) : dossier + cible).split('/'), propre = [];
    for (const x of bouts) { if (x === '..') propre.pop(); else if (x && x !== '.') propre.push(x); }
    r.set(id, { type: String(a('Type') || '').split('/').pop(), cible: propre.join('/') });
  }
  return r;
}
