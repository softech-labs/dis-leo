// Lire un tableau : .xlsx, .xlsm, .xls, .ods (avec SheetJS, livré dans src/tiers/sheetjs) et .csv.
// Chaque case garde son adresse (« B12 ») pour que Léo puisse la citer. Les totaux sont calculés ici, par le code :
// un petit cerveau se trompe vite dans une longue addition.
import { createRequire } from 'node:module';
import { erreur } from './erreurs.mjs';

const MAX_CASES = 400_000, MAX_LIGNES = 100_000;
let XLSX = null;
const lib = () => XLSX ||= createRequire(import.meta.url)('../tiers/sheetjs/xlsx.full.min.js');
// Un morceau d'un vieux fichier d'Office (avant 2007) : un petit disque avec des fichiers dedans.
export const morceau = (b, nom) => { const C = lib().CFB, f = C.find(C.read(b, { type: 'buffer' }), nom); return f?.content?.length ? Buffer.from(f.content) : null; };

export const colonne = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const propre = t => String(t ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
export const nombreFr = n => { const v = Math.round(n * 1e6) / 1e6; const [e, d] = String(Math.abs(v)).split('.'); if (/e/.test(String(v))) return String(v); return (v < 0 ? '-' : '') + e.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : ''); };

function dateLisible(v) {
  const d = lib().SSF.parse_date_code(v); if (!d) return null;
  const z = n => String(n).padStart(2, '0'), heure = `${z(d.H)}:${z(d.M)}`;
  if (!d.y || (d.y === 1900 && d.m <= 1 && v < 1)) return heure; // une heure seule
  return `${z(d.d)}/${z(d.m)}/${d.y}${d.H || d.M ? ' ' + heure : ''}`;
}
const duree = v => { const m = Math.round(Math.abs(v) * 1440); return `${v < 0 ? '-' : ''}${nombreFr(Math.floor(m / 60))} h ${String(m % 60).padStart(2, '0')}`; };
// Une case SheetJS → { t: ce qui se lit, n: le nombre (pour les calculs) ou undefined }
function lireCase(c) {
  if (!c || c.t === 'z' || c.v === undefined || c.v === null) return null;
  if (c.t === 'e') return { t: String(c.w || '#ERREUR') };
  if (c.t === 'b') return { t: c.v ? 'VRAI' : 'FAUX' };
  if (c.t === 'n') {
    const f = String(c.z || 'General');
    // Une durée (« 37:30 » au format [h]:mm) : 37 h 30, et pas une date de 1900.
    if (/\[h+\]/i.test(f)) return { t: duree(c.v), n: c.v, h: true };
    try { if (lib().SSF.is_date(f)) { const d = dateLisible(c.v); if (d) return { t: d }; } } catch { /* format inconnu : le nombre */ }
    if (f.includes('%')) return { t: nombreFr(c.v * 100) + ' %', n: c.v, pct: true };
    return { t: /#[,\s\u00a0]##/.test(f) || !Number.isInteger(c.v) ? nombreFr(c.v) : String(c.v), n: c.v };
  }
  const t = propre(c.w ?? c.v); return t ? { t } : null;
}

// Une année écrite seule (« 2025 ») : c'est souvent un titre de colonne, pas une quantité.
const annee = x => x?.n !== undefined && !x.pct && !x.h && Number.isInteger(x.n) && x.n >= 1900 && x.n <= 2100 && /^\d{4}$/.test(x.t);
// L'en-tête : au moins 2 cases de texte ou d'années, suivie d'une ligne. Des années seules ne suffisent pas si la ligne d'après en a aussi.
const estEntete = (l, suite) => {
  const v = Object.entries(l.c); if (v.length < 2 || !suite || !v.every(([, x]) => x.n === undefined || annee(x))) return false;
  const ans = v.filter(([, x]) => annee(x)); return !ans.length || ans.every(([j]) => suite.c[j]?.n !== undefined && !annee(suite.c[j]));
};
const MOYENNE = /^(?:moyennes?|average|mean|m[ée]diane|maximum|minimum|report|solde (?:initial|final|pr[ée]c[ée]dent|report[ée]|au .*)|[ée]cart[- ]type)\s*(?:g[ée]n[ée]rale?|du mois|de la colonne)?\s*:?$/iu;
const TOTAL = /^(?:sous[- ]?total|total|totaux|somme|cumul|grand total|sub[- ]?total)(?![\p{L}])/iu;
const TOTAL_SUR = /^(?:sous[- ]?|grand |sub[- ]?)?(?:total|totaux|somme|cumul)\s*(?:g[ée]n[ée]ral|global|ht|ttc|tva|annuel|mensuel|trimestriel|(?:du |de la |de l.|des |de )?(?:mois|ann[ée]e|an|semaine|trimestre|semestre|p[ée]riode|jour|page|tableau|colonne)(?: de .*| d.*)?|(?:de |d.)?(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)|q[1-4]|t[1-4]|(?:19|20)\d\d)?(?:\s*(?:19|20)\d\d)?\s*(?:\([^)]*\))?\s*:?$/iu;
// Les lignes « Total » : par leurs mots, ou par le calcul (« Total Nord » est un total si son montant est la somme des lignes
// juste au-dessus ; « Total Energies » est un client).
function lignesTotal(lignes) {
  const out = new Set(); let depuis = [];
  const somme = (l, tous) => { const nb = Object.entries(l.c).filter(([, x]) => x.n !== undefined && !x.pct), bon = ([j, x]) => { const s = depuis.reduce((t, y) => t + (y.c[j]?.n || 0), 0); return x.n && Math.abs(s - x.n) <= Math.abs(x.n) * 1e-6 + .006; }; return depuis.length > 1 && nb.length > 0 && (tous ? nb.every(bon) : nb.some(bon)); };
  const aTexte = l => Object.values(l.c).some(x => x.n === undefined);
  for (const l of lignes) {
    if (Object.values(l.c).some(x => x.n === undefined && MOYENNE.test(x.t))) { out.add(l.n); continue; }
    // Une ligne sans aucun mot, égale à la somme des lignes au-dessus (qui, elles, ont des mots) : un total oublié d'être nommé.
    if (!aTexte(l) && depuis.every(aTexte) && somme(l, true)) { out.add(l.n); depuis = []; continue; }
    const mot = Object.values(l.c).find(x => x.n === undefined && TOTAL.test(x.t));
    if (mot && !TOTAL_SUR.test(mot.t)) {
      if (somme(l, false)) { out.add(l.n); depuis = []; continue; }
    } else if (mot) { out.add(l.n); depuis = []; continue; }
    depuis.push(l);
  }
  return out;
}
// Les lignes utiles d'un tableau → { feuille, entetes: [{ col, titre }], ligneEntete, totaux, lignes: [{ n, c: { col: case } }] }
export function structurer(feuille, lignes) {
  // Un titre seul au-dessus du tableau (une case) reste une ligne normale.
  const seule = lignes.length > 2 && lignes.slice(0, 50).every(l => Object.keys(l.c).length === 1), c1 = Object.values(lignes[0]?.c || {})[0], c2 = Object.values(lignes[1]?.c || {})[0];
  const k = seule ? (c1.n === undefined && c2.n !== undefined ? 0 : -1) : lignes.slice(0, 15).findIndex((l, i) => estEntete(l, lignes[i + 1]));
  const entete = k >= 0 ? lignes[k] : null, max = Math.max(0, ...lignes.slice(0, 2000).map(l => Math.max(...Object.keys(l.c).map(Number), 0)));
  const entetes = [];
  for (let i = 0; i <= Math.min(max, 200); i++) { const t = entete?.c[i]?.t; if (t || lignes.slice(0, 200).some(l => l.c[i])) entetes.push({ col: i, titre: t || '' }); }
  return { feuille, ligneEntete: entete?.n || 0, entetes, totaux: lignesTotal(lignes.filter(l => l.n > (entete?.n || 0))), lignes };
}
// Plusieurs tableaux l'un sous l'autre dans une feuille : une ligne vide, puis une nouvelle ligne d'en-tête.
export function separer(feuille, lignes) {
  const parts = []; let debut = 0;
  for (let i = 2; i < lignes.length - 1 && parts.length < 30; i++) {
    if (lignes[i].n - lignes[i - 1].n < 2) continue;
    // Un titre seul entre les deux (« Dépenses ») va avec le tableau qui suit.
    const seul = Object.keys(lignes[i].c).length === 1 && Object.values(lignes[i].c)[0].n === undefined && lignes[i + 1].n - lignes[i].n <= 2 && i + 2 < lignes.length;
    const e = seul ? i + 1 : i;
    if (estEntete(lignes[e], lignes[e + 1]) && Object.values(lignes[e + 1].c).some(x => x.n !== undefined) && lignes.slice(debut, i).some(l => Object.values(l.c).some(x => x.n !== undefined))) { parts.push(lignes.slice(debut, i)); debut = i; i = e; }
  }
  parts.push(lignes.slice(debut));
  return parts.map(l => structurer(feuille, l));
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
    // Des cases fusionnées de haut en bas (« Nord » sur 4 lignes) : le texte vaut pour chaque ligne (jamais un nombre, il compterait 4 fois).
    const parN = new Map(lignes.map(l => [l.n, l]));
    for (const m of (f?.['!merges'] || []).slice(0, 5000)) {
      const v = parN.get(m.s.r + 1)?.c[m.s.c]; if (!v || v.n !== undefined || m.e.r === m.s.r) continue;
      for (let r = m.s.r + 1; r <= Math.min(m.e.r, m.s.r + 5000); r++) { const l = parN.get(r + 1); if (l && !l.c[m.s.c]) l.c[m.s.c] = { t: v.t, rep: true }; }
    }
    for (const t of separer(nom, lignes)) tables.push({ ...t, cachee });
  });
  if (sansResultat) avertissements.push(`${sansResultat} case${sansResultat > 1 ? 's' : ''} avec une formule sans résultat enregistré (ouvre le fichier dans Excel et enregistre-le pour que je les voie)`);
  if (coupe) avertissements.push(`tableau très long : j’ai lu les ${nombreFr(MAX_CASES)} premières cases`);
  return { format: 'tableur', total: wb.SheetNames.length, tables, unites: [], images: [], avertissements };
}

// ---------- CSV ----------
const NOMBRE = /^[-+]?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[.,]\d+)?$/;
const MONNAIE = /\s*(?:€|\$|£|f\s?cfa|xaf|xof|fcfa|eur|usd|cad|%)\s*$/i;
const ARGENT = /f\s?cfa|xaf|xof|prix|montant|total|salaire|solde|loyer|co[ûu]t|prime|vente|achat|d[ée]pense|recette|paiement|budget|€|\$|euros?|francs?/i;
// Comment les nombres sont écrits dans une colonne : « 1,200.50 » (anglais), « 1.200,50 » (points pour les milliers), ou à la française.
// « 1.250 » partout : 1 250 ou 1,25 ? Une colonne d'argent : 1 250. Sinon Léo ne calcule pas, et le dit ('ambigu').
function facon(valeurs, sep, titre = '') {
  const v = valeurs.map(x => x.replace(MONNAIE, '').replace(/^[-+(]?\s*[$€£]?\s*/, '').replace(/[-)]$/, '')).filter(x => /^[\d.,]*\d$/.test(x));
  if (v.some(x => /\d,\d{3}(?:,\d{3})*\.\d+$|\d,\d{3},\d{3}$/.test(x))) return 'en';
  if (v.some(x => /\d\.\d{3}(?:\.\d{3})*,\d+$|\d\.\d{3}\.\d{3}$/.test(x))) return 'points';
  const milliers = c => { const l = v.filter(x => x.includes(c)); return l.length && l.every(x => /^[1-9]\d{0,2}[.,]\d{3}$/.test(x)); }, argent = ARGENT.test(titre) || valeurs.some(x => /f\s?cfa|xaf|xof/i.test(x));
  if (milliers(',') && !v.some(x => x.includes('.'))) return sep === ',' || argent ? 'en' : 'ambigu';
  if (milliers('.')) return argent || v.some(x => /,\d{1,2}$/.test(x)) ? 'points' : 'ambigu';
  return 'fr';
}
function nombreDe(v, f) {
  if (f === 'ambigu' && /[.,]/.test(v)) return null;
  const pct = /%\s*\)?$/.test(v); let x = v, moins = false;
  if (/^\(.*\d.*\)$/.test(x)) { x = x.slice(1, -1).trim(); moins = true; } // (150,00) : un négatif de comptable
  x = x.replace(MONNAIE, '').replace(/^([-+]?)\s*[$€£]\s*/, '$1'); if (/^\d.*\d-$|^\d-$/.test(x)) { x = x.slice(0, -1); moins = true; } // 50-
  if (f === 'en' && /^[-+]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(x)) x = x.replace(/,/g, '');
  else if (f === 'points' && /^[-+]?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(x)) x = x.replace(/\./g, '');
  if (!NOMBRE.test(x) || /^[-+]?0\d/.test(x) || x.replace(/\D/g, '').length > 15) return null;
  const n = Number(x.replace(/[ \u00a0\u202f]/g, '').replace(',', '.')) * (moins ? -1 : 1); return pct ? { n: n / 100, pct } : { n };
}
export function lireCsv(texte, nom = 'tableau') {
  const debut = texte.slice(0, 5000), compte = s => debut.split('\n').slice(0, 10).reduce((t, l) => t + l.split(s).length - 1, 0);
  let sep = [';', '\t', ',', '|'].map(s => [s, compte(s)]).sort((a, b) => b[1] - a[1])[0][0];
  // Une seule colonne avec des virgules de décimales (« 12,50 ») : la virgule ne sépare rien.
  const bouts = debut.split('\n').slice(0, 40).map(x => x.trim()).filter(Boolean).slice(1, 39);
  if (sep === ',' && bouts.length && bouts.every(x => /^"?-?[\d \u00a0]+,\d{1,2}"?$/.test(x)) && !(debut.split('\n')[0] || '').includes(',')) sep = null;
  const lignes = []; let champ = '', l = [], guillemet = false, n = 1, debutLigne = 1, cases = 0, coupe = false;
  const finChamp = () => { l.push(champ); champ = ''; };
  const finLigne = () => {
    finChamp(); const c = {}; let plein = false;
    l.forEach((v, i) => { v = propre(v); if (!v) return; plein = true; cases++; c[i] = { t: v }; });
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
  // Les nombres, colonne par colonne : une même colonne est écrite d'une seule façon.
  const cols = new Map(); for (const x of lignes) for (const [j, v] of Object.entries(x.c)) if (/\d/.test(v.t) && v.t.length < 40) (cols.get(j) || cols.set(j, []).get(j)).push(v);
  const titre = j => lignes.slice(0, 15).map(x => x.c[j]?.t).find(x => x && !/\d/.test(x)) || '', facons = new Map([...cols].map(([j, v]) => [j, facon(v.slice(0, 5000).map(x => x.t), sep, titre(j))])), partout = [...facons.values()].includes('en') ? 'en' : null;
  for (const [j, l2] of cols) { const f = facons.get(j) === 'fr' && partout && sep === ',' ? partout : facons.get(j); for (const x of l2) { const n = nombreDe(x.t, f); if (n) Object.assign(x, n); } }
  return { format: 'tableur', csv: true, total: 1, tables: separer(nom, lignes).map(t => ({ ...t, ambigus: [...facons].filter(([, f]) => f === 'ambigu').map(([j]) => Number(j)) })), unites: [], images: [], avertissements: coupe ? [`tableau très long : j’ai lu les ${nombreFr(lignes.length)} premières lignes`] : [] };
}

// ---------- Calculs faits par le code ----------
const corps = t => t.lignes.filter(l => l.n > t.ligneEntete && !t.totaux.has(l.n));
// Additionner des années, des numéros ou des téléphones n'a pas de sens.
const SANS_SOMME = /^(?:ann[ée]es?|year|n[°ºo]\.?|num[ée]ros?|id|code(?: postal)?|cp|t[ée]l(?:[ée]phone)?|mois|jour|rang|matricule|r[ée]f(?:[ée]rence)?)(?![\p{L}])/iu;
export function calculer(t, lignes = corps(t)) {
  const out = [];
  for (const { col, titre } of t.entetes) {
    let k = 0, somme = 0, min = Infinity, max = -Infinity, autres = 0, lmin = 0, lmax = 0, pct = false, h = false, ans = true; const texte = [], sans = [];
    for (const l of lignes) { const x = l.c[col]; if (!x) continue; if (x.n === undefined) { autres++; if (nombreDe(x.t, 'fr')) texte.push(`${colonne(col)}${l.n}`); else if (!/^[-–—]+$/.test(x.t)) sans.push(`${colonne(col)}${l.n} ${x.t.slice(0, 20)}`); continue; } k++; somme += x.n; pct ||= !!x.pct; h ||= !!x.h; ans &&= annee(x); if (x.n < min) { min = x.n; lmin = l.n; } if (x.n > max) { max = x.n; lmax = l.n; } }
    if (!k || autres > k) continue;
    out.push({ col, titre, k, somme, min, max, lmin, lmax, moyenne: somme / k, pct, h, texte, sans, sansSomme: SANS_SOMME.test(titre) || (ans && k > 1 && !/\d/.test(titre)) });
  }
  return out;
}
const phraseCalcul = (t, r) => {
  const v = x => r.pct ? nombreFr(Math.round(x * 1e4) / 100) + ' %' : r.h ? duree(x) : nombreFr(x), c = colonne(r.col), nom = `Colonne ${c}${r.titre ? ` (${r.titre})` : ''}`;
  const oubli = r.texte.length ? ` ; attention, ${r.texte.length} case${r.texte.length > 1 ? 's' : ''} non comptée${r.texte.length > 1 ? 's' : ''}, écrite${r.texte.length > 1 ? 's' : ''} comme du texte (${r.texte.slice(0, 5).join(', ')}${r.texte.length > 5 ? '…' : ''})` : '';
  const vides = r.sans.length ? ` ; ${r.sans.length} case${r.sans.length > 1 ? 's' : ''} sans nombre, non comptée${r.sans.length > 1 ? 's' : ''} (${r.sans.slice(0, 3).join(', ')}${r.sans.length > 3 ? '…' : ''})` : '';
  if (r.sansSomme) return `${nom} : de ${r.titre && /^\d+$/.test(String(r.min)) ? r.min : v(r.min)} à ${/^\d+$/.test(String(r.max)) ? r.max : v(r.max)}`;
  return `${nom} : ${r.k} nombre${r.k > 1 ? 's' : ''}, ${r.pct ? '' : `total ${v(r.somme)}, `}moyenne ${r.pct || r.h ? v(r.moyenne) : v(Math.round(r.moyenne * 100) / 100)}, plus petit ${v(r.min)} (case ${c}${r.lmin}), plus grand ${v(r.max)} (case ${c}${r.lmax})${oubli}${vides}`;
};
export function texteCalculs(t) {
  const l = corps(t); if (l.length < 2) return '';
  const r = calculer(t, l).slice(0, 12), exclues = [...t.totaux], flou = (t.ambigus || []).filter(j => l.some(x => x.c[j])).map(j => `Colonne ${colonne(j)} : pas de calcul, car « ${l.find(x => /[.,]/.test(x.c[j]?.t || ''))?.c[j].t || ''} » peut se lire de deux façons (milliers ou virgule).`);
  return r.length || flou.length ? `Calculs exacts faits par Léo sur la feuille « ${t.feuille} » (lignes ${l[0].n} à ${l.at(-1).n}, ${l.length} lignes de données${exclues.length ? `, sans ${exclues.length > 1 ? 'les lignes' : 'la ligne'} de total ou de moyenne ${exclues.slice(0, 6).join(', ')}${exclues.length > 6 ? '…' : ''}` : ''}) :\n${[...r.map(x => phraseCalcul(t, x)), ...flou].join('\n')}` : '';
}
// « Combien a vendu Awa ? » : une valeur de texte du tableau citée dans la question → les calculs sur ces lignes seulement.
export function calculsFiltres(t, contient) {
  const l = corps(t); if (l.length < 2) return [];
  const nums = calculer(t, l); if (!nums.length) return [];
  const filtres = [];
  for (const { col, titre } of t.entetes) {
    const vus = new Map();
    for (const x of l) { const c = x.c[col]; if (c && c.n === undefined && c.t.length >= 2 && c.t.length <= 60) vus.set(c.t.toLowerCase(), c.t); if (vus.size > 5000) break; }
    // « Awa Ndiaye » cité : la vendeuse « Awa » (un autre nom de la même colonne) ne compte pas.
    const tous = [...vus.values()].filter(v => contient(v)), cites = tous.filter(v => !tous.some(x => x !== v && x.length > v.length && ` ${x.toLowerCase()} `.includes(` ${v.toLowerCase()} `)));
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
