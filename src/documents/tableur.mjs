// Lire un tableau : .xlsx, .xlsm, .xls, .ods (avec SheetJS, livré dans src/tiers/sheetjs) et .csv.
// Chaque case garde son adresse (« B12 ») pour que Léo puisse la citer. Les totaux sont calculés ici, par le code :
// un petit cerveau se trompe vite dans une longue addition.
import { createRequire } from 'node:module';
import { erreur } from './erreurs.mjs';

const MAX_CASES = 400_000, MAX_LIGNES = 100_000;
let XLSX = null;
const lib = () => XLSX ||= createRequire(import.meta.url)('../tiers/sheetjs/xlsx.full.min.js');

export const colonne = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const propre = t => String(t ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
export const nombreFr = n => { const v = Math.round(n * 1e6) / 1e6; const [e, d] = String(Math.abs(v)).split('.'); if (/e/.test(String(v))) return String(v); return (v < 0 ? '-' : '') + e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : ''); };

function dateLisible(v) {
  const d = lib().SSF.parse_date_code(v); if (!d) return null;
  const z = n => String(n).padStart(2, '0'), heure = `${z(d.H)}:${z(d.M)}`;
  if (!d.y || (d.y === 1900 && d.m <= 1 && v < 1)) return heure; // une heure seule
  return `${z(d.d)}/${z(d.m)}/${d.y}${d.H || d.M ? ' ' + heure : ''}`;
}
// Une case SheetJS → { t: ce qui se lit, n: le nombre (pour les calculs) ou undefined }
function lireCase(c) {
  if (!c || c.t === 'z' || c.v === undefined || c.v === null) return null;
  if (c.t === 'e') return { t: String(c.w || '#ERREUR') };
  if (c.t === 'b') return { t: c.v ? 'VRAI' : 'FAUX' };
  if (c.t === 'n') {
    const f = String(c.z || 'General');
    try { if (lib().SSF.is_date(f)) { const d = dateLisible(c.v); if (d) return { t: d }; } } catch { /* format inconnu : le nombre */ }
    if (f.includes('%')) return { t: nombreFr(c.v * 100) + ' %', n: c.v, pct: true };
    return { t: /#[,\s\u00a0]##/.test(f) || !Number.isInteger(c.v) ? nombreFr(c.v) : String(c.v), n: c.v };
  }
  const t = propre(c.w ?? c.v); return t ? { t } : null;
}

// Les lignes utiles d'une feuille → { feuille, entetes: [{ col, titre }], ligneEntete, lignes: [{ n, c: { col: case } }] }
export function structurer(feuille, lignes) {
  // L'en-tête : la première ligne avec au moins 2 cases de texte (et aucun nombre), suivie d'autres lignes.
  let k = lignes.slice(0, 15).findIndex((l, i) => { const v = Object.values(l.c); return v.length >= 2 && v.every(x => x.n === undefined) && i < lignes.length - 1; });
  // Un titre seul au-dessus du tableau (une case) reste une ligne normale.
  const entete = k >= 0 ? lignes[k] : null, max = Math.max(0, ...lignes.slice(0, 2000).map(l => Math.max(...Object.keys(l.c).map(Number), 0)));
  const entetes = [];
  for (let i = 0; i <= Math.min(max, 200); i++) { const t = entete?.c[i]?.t; if (t || lignes.slice(0, 200).some(l => l.c[i])) entetes.push({ col: i, titre: t || '' }); }
  return { feuille, ligneEntete: entete?.n || 0, entetes, lignes };
}

export function lireTableur(octets) {
  let wb;
  try { wb = lib().read(octets, { type: 'buffer', cellNF: true, cellText: true, cellHTML: false, cellFormula: true, sheetStubs: true, dense: true, sheetRows: MAX_LIGNES + 1 }); }
  catch (e) { throw erreur(/password|encrypt/i.test(String(e?.message)) ? 'protege' : 'abime'); }
  const tables = [], avertissements = []; let cases = 0, sansResultat = 0, coupe = false;
  wb.SheetNames.forEach((nom, i) => {
    const f = wb.Sheets[nom], cachee = !!wb.Workbook?.Sheets?.[i]?.Hidden, donnees = f?.['!data'] || [];
    const lignes = [];
    for (let r = 0; r < donnees.length; r++) {
      const l = donnees[r]; if (!l) continue;
      if (cases > MAX_CASES || r >= MAX_LIGNES) { coupe = true; break; }
      const c = {}; let plein = false;
      for (const j of Object.keys(l)) { // seulement les cases qui existent (une feuille peut faire 16 000 colonnes vides)
        const x = lireCase(l[j]);
        if (x) { c[j] = x; plein = true; cases++; } else if (l[j]?.f) sansResultat++;
      }
      if (plein) lignes.push({ n: r + 1, c });
    }
    tables.push({ ...structurer(nom, lignes), cachee });
  });
  if (sansResultat) avertissements.push(`${sansResultat} case${sansResultat > 1 ? 's' : ''} avec une formule sans résultat enregistré (ouvre le fichier dans Excel et enregistre-le pour que je les voie)`);
  if (coupe) avertissements.push(`tableau très long : j’ai lu les ${nombreFr(MAX_CASES)} premières cases`);
  return { format: 'tableur', total: tables.length, tables, unites: [], images: [], avertissements };
}

// ---------- CSV ----------
const NOMBRE = /^[-+]?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,]\d+)?$/;
export function lireCsv(texte, nom = 'tableau') {
  const debut = texte.slice(0, 5000), compte = s => debut.split('\n').slice(0, 10).reduce((t, l) => t + l.split(s).length - 1, 0);
  const sep = [';', '\t', ',', '|'].map(s => [s, compte(s)]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = []; let champ = '', l = [], guillemet = false, n = 1, debutLigne = 1, cases = 0, coupe = false;
  const finChamp = () => { l.push(champ); champ = ''; };
  const finLigne = () => {
    finChamp(); const c = {}; let plein = false;
    l.forEach((v, i) => { v = propre(v); if (!v) return; plein = true; cases++; const num = NOMBRE.test(v) && !/^0\d/.test(v) ? Number(v.replace(/[ \u00a0\u202f]/g, '').replace(',', '.')) : undefined; c[i] = num === undefined ? { t: v } : { t: v, n: num }; });
    if (plein) lignes.push({ n: debutLigne, c });
    l = [];
  };
  for (let i = 0; i < texte.length; i++) {
    const x = texte[i];
    if (cases > MAX_CASES || lignes.length >= MAX_LIGNES) { coupe = true; break; }
    if (guillemet) { if (x === '"') { if (texte[i + 1] === '"') { champ += '"'; i++; } else guillemet = false; } else { if (x === '\n') n++; champ += x; } }
    else if (x === '"' && !champ) guillemet = true;
    else if (x === sep) finChamp();
    else if (x === '\n') { finLigne(); n++; debutLigne = n; }
    else if (x !== '\r') champ += x;
  }
  if (!coupe && (champ || l.length)) finLigne();
  return { format: 'tableur', csv: true, total: 1, tables: [structurer(nom, lignes)], unites: [], images: [], avertissements: coupe ? [`tableau très long : j’ai lu les ${nombreFr(lignes.length)} premières lignes`] : [] };
}

// ---------- Calculs faits par le code ----------
const estTotal = l => { const p = Object.values(l.c).find(x => x.n === undefined); return !!p && /^(?:sous[- ]?total|total|totaux|somme|grand total|subtotal)(?![\p{L}])/iu.test(p.t); };
const corps = t => t.lignes.filter(l => l.n > t.ligneEntete && !estTotal(l));
export function calculer(t, lignes = corps(t)) {
  const out = [];
  for (const { col, titre } of t.entetes) {
    let k = 0, somme = 0, min = Infinity, max = -Infinity, autres = 0, lmin = 0, lmax = 0, pct = false;
    for (const l of lignes) { const x = l.c[col]; if (!x) continue; if (x.n === undefined) { autres++; continue; } k++; somme += x.n; pct ||= !!x.pct; if (x.n < min) { min = x.n; lmin = l.n; } if (x.n > max) { max = x.n; lmax = l.n; } }
    if (!k || autres > k) continue;
    out.push({ col, titre, k, somme, min, max, lmin, lmax, moyenne: somme / k, pct });
  }
  return out;
}
const phraseCalcul = (t, r) => {
  const v = x => r.pct ? nombreFr(x * 100) + ' %' : nombreFr(x), c = colonne(r.col);
  return `Colonne ${c}${r.titre ? ` (${r.titre})` : ''} : ${r.k} nombre${r.k > 1 ? 's' : ''}, ${r.pct ? '' : `total ${v(r.somme)}, `}moyenne ${v(Math.round(r.moyenne * 100) / 100)}, plus petit ${v(r.min)} (case ${c}${r.lmin}), plus grand ${v(r.max)} (case ${c}${r.lmax})`;
};
export function texteCalculs(t) {
  const l = corps(t); if (l.length < 2) return '';
  const r = calculer(t, l).slice(0, 12);
  return r.length ? `Calculs exacts faits par Léo sur la feuille « ${t.feuille} » (${l.length} lignes de données, lignes « Total » non comptées) :\n${r.map(x => phraseCalcul(t, x)).join('\n')}` : '';
}
// « Combien a vendu Awa ? » : une valeur de texte du tableau citée dans la question → les calculs sur ces lignes seulement.
export function calculsFiltres(t, contient) {
  const l = corps(t); if (l.length < 2) return [];
  const nums = calculer(t, l); if (!nums.length) return [];
  const filtres = [];
  for (const { col, titre } of t.entetes) {
    const vus = new Map();
    for (const x of l) { const c = x.c[col]; if (c && c.n === undefined && c.t.length >= 2 && c.t.length <= 60) vus.set(c.t.toLowerCase(), c.t); if (vus.size > 5000) break; }
    const cites = [...vus.values()].filter(v => contient(v));
    if (cites.length && cites.length <= 4) filtres.push({ col, titre, valeurs: cites });
  }
  if (!filtres.length) return [];
  const passe = (x, f) => f.valeurs.some(v => x.c[f.col]?.t.toLowerCase() === v.toLowerCase());
  const dire = (lignes, quoi) => { const r = calculer(t, lignes).filter(y => nums.some(z => z.col === y.col)).slice(0, 6); return r.length ? { lignes: lignes.map(x => x.n), texte: `Calculs exacts faits par Léo, seulement les lignes où ${quoi} (feuille « ${t.feuille} », ${lignes.length} ligne${lignes.length > 1 ? 's' : ''} : ${lignes.slice(0, 12).map(x => x.n).join(', ')}${lignes.length > 12 ? '…' : ''}) :\n${r.map(x => phraseCalcul(t, x)).join('\n')}` } : null; };
  const nom = f => `${f.titre || 'colonne ' + colonne(f.col)} = ${f.valeurs.join(' ou ')}`, out = [];
  if (filtres.length > 1) { const x = dire(l.filter(y => filtres.every(f => passe(y, f))), filtres.map(nom).join(' et ')); if (x) out.push(x); }
  for (const f of filtres.slice(0, 3)) for (const v of f.valeurs) { const g = { ...f, valeurs: [v] }, x = dire(l.filter(y => passe(y, g)), nom(g)); if (x) out.push(x); }
  return out.slice(0, 5);
}
