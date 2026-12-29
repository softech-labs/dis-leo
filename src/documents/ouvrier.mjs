// L'ouvrier : il lit UN document dans un fil à part. Si le fichier est piégé ou sans fin, lecture.mjs arrête l'ouvrier
// et Léo continue de répondre. Il ne fait que lire : ni réseau, ni écriture, ni programme lancé.
import './garde.mjs'; // en premier : ni réseau, ni programme, ni écriture
import { parentPort, workerData } from 'node:worker_threads';
import { readFileSync, statSync } from 'node:fs';
import { erreur } from './erreurs.mjs';
import { poserFrein } from './frein.mjs';

poserFrein(workerData.frein); // avant la première décompression : arrêter ce fil ne doit jamais fermer Léo

const MAX = 100 * 1024 * 1024;
const etape = texte => parentPort.postMessage({ etape: texte });
const TABLEAU = /\.(?:csv|tsv)$/i, IMAGE = /\.(?:jpe?g|png|gif|webp|bmp)$/i;

// Le contenu décide, pas le nom : un PDF nommé « .docx » est lu comme un PDF.
async function reconnaitre(b, nom) {
  if (!b.length) throw erreur('vide');
  if (b.subarray(0, 1024).includes('%PDF-')) return { quoi: 'pdf' };
  if (b.readUInt32BE(0) === 0xd0cf11e0) { // le vieux format d'Office, ou un fichier récent protégé par mot de passe
    if (b.includes(Buffer.from('EncryptedPackage', 'utf16le'))) throw erreur('protege');
    if (b.includes(Buffer.from('Workbook', 'utf16le')) || b.includes(Buffer.from('Book', 'utf16le').subarray(0, 8)) && /\.xls/i.test(nom)) return { quoi: 'tableur' };
    if (b.includes(Buffer.from('WordDocument', 'utf16le'))) return { quoi: 'doc' };
    if (b.includes(Buffer.from('PowerPoint Document', 'utf16le'))) return { quoi: 'ppt' };
    throw erreur('ancien');
  }
  if (b.readUInt16BE(0) === 0x504b) {
    const zip = (await import('./zip.mjs')).ouvrirZip(b);
    if (zip.noms.some(n => /^word\/document\d*\.xml$/.test(n))) return { quoi: 'word', zip };
    if (zip.a('ppt/presentation.xml')) return { quoi: 'diapos', zip };
    if (zip.a('xl/workbook.xml') || zip.a('xl/workbook.bin')) return { quoi: 'tableur', zip };
    if (zip.a('mimetype') && /opendocument\.spreadsheet/.test(zip.texte('mimetype'))) return { quoi: 'tableur', zip };
    if (zip.a('META-INF/container.xml')) return { quoi: 'epub', zip };
    if (zip.a('mimetype') && /opendocument\.(?:text|presentation)/.test(zip.texte('mimetype'))) return { quoi: 'odf', zip };
    throw erreur('inconnu');
  }
  if (b.subarray(0, 5).toString('latin1') === '{\\rtf') return { quoi: 'rtf' };
  const { typeImage } = await import('./ocr.mjs');
  if (typeImage(b)) return { quoi: 'image' };
  if (/\.(?:pdf|docx?|docm|xlsx?|xlsm|pptx?|pptm|ods|odt|odp|epub)$/i.test(nom) || IMAGE.test(nom)) throw erreur('abime'); // le nom promet autre chose que le contenu
  if (b.subarray(0, 8000).includes(0) && !(b[0] === 0xff && b[1] === 0xfe) && !(b[0] === 0xfe && b[1] === 0xff)) throw erreur('inconnu');
  return { quoi: TABLEAU.test(nom) ? 'csv' : /\.x?html?$/i.test(nom) ? 'html' : 'texte' };
}

async function lire({ chemin, nom }) {
  let taille; try { taille = statSync(chemin).size; } catch { throw erreur('absent'); }
  if (taille > MAX) throw erreur('trop-gros');
  const b = readFileSync(chemin), { quoi, zip } = b.length < 8 ? { quoi: b.length ? 'texte' : (() => { throw erreur('vide'); })() } : await reconnaitre(b, nom);
  if (quoi === 'pdf') return (await import('./pdf.mjs')).lirePdf(b, { etape });
  if (quoi === 'word') return (await import('./word.mjs')).lireWord(zip);
  if (quoi === 'diapos') return (await import('./diapos.mjs')).lireDiapos(zip);
  if (quoi === 'tableur') {
    // Vérifie d'abord que l'archive ne se déplie pas à l'infini (SheetJS n'a pas de plafond).
    if (zip) { for (const n of zip.noms) zip.verifier(n); }
    return (await import('./tableur.mjs')).lireTableur(b);
  }
  if (['doc', 'ppt', 'odf', 'epub', 'rtf', 'html'].includes(quoi)) { const A = await import('./autres.mjs'); return { doc: () => A.lireVieuxWord(b), ppt: () => A.lireVieuxPowerPoint(b), odf: () => A.lireOdf(zip), epub: () => A.lireEpub(zip), rtf: () => A.lireRtf(b), html: async () => { const T = await import('./texte.mjs'), d = A.lireHtml(T.decoderTexte(b)); return d.unites.some(u => u.paragraphes.some(p => p.texte.length > 60)) ? d : T.lireTexte(b); } }[quoi](); }
  if (quoi === 'csv') return (await import('./tableur.mjs')).lireCsv((await import('./texte.mjs')).decoderTexte(b), nom);
  if (quoi === 'image') return { format: 'image', total: 1, unites: [{ n: 1, lieu: 'l’image', titre: '', paragraphes: [] }], images: [{ nom: null, lieu: 'l’image', unite: 1 }], avertissements: [] };
  return (await import('./texte.mjs')).lireTexte(b);
}

// Lire les images, une par une, et envoyer chaque résultat dès qu'il est prêt (si on arrête, ce qui est lu est gardé).
async function lireImages({ chemin, format, pages = [], images = [] }) {
  const b = readFileSync(chemin), { lireImage, typeImage, dimensions } = await import('./ocr.mjs');
  if (format === 'pdf') {
    const { ouvrirPdf, imageDePage } = await import('./pdf.mjs'), d = await ouvrirPdf(b);
    for (const n of pages) {
      let r; try { const im = await imageDePage(d, n); r = im ? await lireImage(im) : { erreur: 'image illisible' }; } catch (e) { r = { erreur: String(e?.message || e).slice(0, 80) }; }
      parentPort.postMessage({ lu: { page: n, ...r } });
    }
    return;
  }
  const zip = format === 'image' ? null : (await import('./zip.mjs')).ouvrirZip(b);
  for (const im of images) {
    let r;
    try {
      const o = zip ? zip.lire(im.nom) : b, d = o && typeImage(o) ? dimensions(o) : null;
      if (!d) r = { erreur: 'format d’image que je ne sais pas lire' };
      else if (zip && (d[0] < 120 || d[1] < 40)) r = { petite: true }; // un logo, une icône : rien à lire
      else r = await lireImage(o);
    } catch (e) { r = { erreur: String(e?.message || e).slice(0, 80) }; }
    parentPort.postMessage({ lu: { image: im.cle, ...r } });
  }
}

try {
  const r = workerData.travail === 'images' ? await lireImages(workerData) : await lire(workerData);
  parentPort.postMessage({ fini: true, resultat: r });
} catch (e) {
  parentPort.postMessage({ fini: true, erreur: { code: e?.code && e?.name === 'ErreurDocument' ? e.code : 'abime', message: e?.name === 'ErreurDocument' ? e.message : '' , detail: String(e?.cause?.message || e?.message || e).slice(0, 200) } });
}
