// Rangement intelligent : Léo regarde ce qui se ressemble (même titre, même série, même sujet) et range en profondeur.
//   Vidéos › Séries › Breaking Bad › Saison 1   ·   Vidéos › Films   ·   Musique › Aya Nakamura
//   Documents › Factures · CV et lettres · Cours · Relevés · Contrats   ·   Images › Captures d'écran · WhatsApp · Photos 2024
// 100 % hors ligne, 0 jeton. Rien n'est supprimé. Tout s'annule en un mot (« remets comme avant »).
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname, basename, relative, sep } from 'node:path';
import { CATEGORIES, classer } from './rangement.mjs';
import { CORBEILLES } from '../corbeille.mjs';

const BRUIT = /\b(1080p|720p|480p|2160p|4k|uhd|hdr|x264|x265|h264|h265|hevc|aac|ac3|web[- ]?dl|webrip|web|bluray|brrip|dvdrip|hdtv|vf|vff|vfq|vostfr|vost|multi|french|truefrench|subfrench|proper|repack|final|complete|integrale|intégrale)\b/gi;
const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'à', 'au', 'of', 'the', 'and', 'a']);
const capital = t => t.replace(/\s+/g, ' ').trim().toLowerCase().split(' ').map((m, i) => i && PETITS.has(m) ? m : m.replace(/(^|['’-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase())).join(' ');
const propre = nom => basename(nom, extname(nom)).replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ').replace(/[._]+/g, ' ').replace(BRUIT, ' ').replace(/\s+/g, ' ').trim();
const nomDossier = t => capital(t).replace(/[<>:"/\\|?*]/g, '').replace(/[ .]+$/, '').slice(0, 60) || 'Divers';

// Une vidéo d'une série ? « Breaking.Bad.S01E03 », « Naruto 1x05 », « Saison 2 Épisode 4 », « Lupin - Ep 03 »
export function serie(nom) {
  const t = propre(nom);
  const motifs = [/^(.*?)[\s-]*\bs(\d{1,2})\s*e(\d{1,3})\b/i, /^(.*?)[\s-]*\b(\d{1,2})x(\d{2,3})\b/i,
    /^(.*?)[\s-]*\b(?:saison|season)\s*(\d{1,2})\b.*?\b(?:[ée]pisode|episode|ep)\s*(\d{1,3})\b/i];
  for (const m of motifs) { const r = m.exec(t); if (r && r[1].replace(/[\s-]/g, '').length >= 2) return { titre: nomDossier(r[1].replace(/[-–(]+\s*$/, '')), saison: Number(r[2]), episode: Number(r[3]) }; }
  const e = /^(.*?)[\s-]*\b(?:[ée]pisode|episode|ep)\s*(\d{1,3})\b/i.exec(t);
  if (e && e[1].replace(/[\s-]/g, '').length >= 2) return { titre: nomDossier(e[1].replace(/[-–(]+\s*$/, '')), saison: 1, episode: Number(e[2]) };
  return null;
}
const estFilm = nom => /\b(19[3-9]\d|20[0-4]\d)\b/.test(basename(nom)) && !serie(nom);

// Familles de documents reconnues au nom
const SUJETS = [
  ['Factures et reçus', /\b(facture|invoice|re[çc]u|receipt|devis|quote)\b/i],
  ['CV et lettres', /\b(cv|curriculum|resume|r[ée]sum[ée]|lettre|motivation|cover)\b/i],
  ['Cours', /\b(cours|td|tp|chapitre|chapter|examen|exam|le[çc]on|lecture|syllabus|m[ée]moire|th[èe]se)\b/i],
  ['Relevés bancaires', /\b(relev[ée]|statement|momo|orange money|bank|banque|transaction)\b/i],
  ['Contrats', /\b(contrat|contract|convention|accord|nda)\b/i],
];
const IMAGES = [
  ['Captures d’écran', /^(screenshot|capture|screen shot|capture d.[ée]cran|snip)/i],
  ['WhatsApp', /^whatsapp/i],
  ['Photos', /^(img|dsc|pxl|photo|image)[_ -]?\d|^\d{8}[_ -]\d{6}/i],
];
const annee = nom => (/(?:^|[^0-9])(20[0-4]\d|19[89]\d)(?:[-_]?(?:0[1-9]|1[0-2]))?/.exec(nom) || [])[1];

// Racine commune d'une série de fichiers sans numéro de saison : « Facture Orange 01 », « Facture Orange 02 » → « Facture Orange »
const racine = nom => propre(nom).replace(/\b(v|version|copie|copy|final|draft|brouillon)\s*\d*\b/gi, ' ').replace(/[\d()\-–]+/g, ' ').split(' ').filter(m => m.length > 1).slice(0, 3).join(' ').toLowerCase();

// Où va ce fichier ? Renvoie le chemin relatif (dossiers) sous la racine.
export function destination(nom, cat, groupesFreres = {}) {
  if (cat === 'Vidéos') {
    const s = serie(nom);
    if (s) return ['Vidéos', 'Séries', s.titre, `Saison ${s.saison}`];
    if (estFilm(nom)) return ['Vidéos', 'Films'];
    const r = racine(nom); if (r && groupesFreres[r] >= 3) return ['Vidéos', nomDossier(r)];
    return ['Vidéos'];
  }
  if (cat === 'Musique') {
    const a = /^(.+?)\s+-\s+.+$/.exec(propre(nom).replace(/\s+-\s+/, ' - '));
    if (a && groupesFreres['artiste:' + a[1].toLowerCase()] >= 2) return ['Musique', nomDossier(a[1])];
    return ['Musique'];
  }
  if (cat === 'Images') {
    for (const [dossier, re] of IMAGES) if (re.test(basename(nom))) return dossier === 'Photos' && annee(nom) ? ['Images', `Photos ${annee(nom)}`] : ['Images', dossier];
    const r = racine(nom); if (r && groupesFreres[r] >= 3) return ['Images', nomDossier(r)];
    return ['Images'];
  }
  if (cat === 'Documents') {
    for (const [dossier, re] of SUJETS) if (re.test(propre(nom))) return ['Documents', dossier];
    const r = racine(nom); if (r && groupesFreres[r] >= 3) return ['Documents', nomDossier(r)];
    return ['Documents'];
  }
  return cat ? [cat] : null;
}

// Liste les fichiers à considérer : le premier niveau + l'intérieur des dossiers de catégorie déjà créés (Vidéos, Documents…).
function fichiers(base) {
  const l = [];
  const ajouter = (dossier, profondeur) => {
    let entrees; try { entrees = readdirSync(dossier, { withFileTypes: true }); } catch { return; }
    for (const e of entrees) {
      if (e.name.startsWith('.') || e.name.startsWith('~$') || e.name === 'desktop.ini' || CORBEILLES.includes(e.name)) continue;
      const p = join(dossier, e.name);
      if (e.isFile()) l.push(p);
      else if (e.isDirectory() && profondeur > 0 && (CATEGORIES.some(c => c.nom === e.name) || ['Séries', 'Films', 'Saison'].some(x => e.name.startsWith(x)) || dossier !== base)) ajouter(p, profondeur - 1);
    }
  };
  ajouter(base, 4);
  return l;
}

export function planifier(base) {
  const liste = fichiers(base);
  const compte = {};
  for (const f of liste) {
    const r = racine(f); if (r) compte[r] = (compte[r] || 0) + 1;
    const a = /^(.+?)\s+-\s+.+$/.exec(propre(f)); if (a) compte['artiste:' + a[1].toLowerCase()] = (compte['artiste:' + a[1].toLowerCase()] || 0) + 1;
  }
  const mouvements = [];
  for (const f of liste) {
    const cat = classer(basename(f), false);
    const d = destination(basename(f), cat, compte);
    if (!d) continue;
    const vers = join(base, ...d, basename(f));
    if (vers.toLowerCase() !== f.toLowerCase()) mouvements.push({ de: f, vers });
  }
  // L'arbre à montrer : dossier → nombre de fichiers
  const arbre = {};
  for (const m of mouvements) { const d = relative(base, join(m.vers, '..')).split(sep).join(' › '); arbre[d] = (arbre[d] || 0) + 1; }
  return { base, mouvements, arbre: Object.entries(arbre).sort((a, b) => a[0].localeCompare(b[0], 'fr')) };
}
