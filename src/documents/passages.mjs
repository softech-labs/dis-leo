// Découper un document en petits passages qui gardent leur lieu (page, feuille et cases, diapo, titre), puis choisir ceux
// qui parlent de la question. Un petit cerveau local ne peut pas avaler 200 pages : Léo lui donne les bonnes lignes.
// Le tri est fait par mots (méthode BM25), sans IA et sans internet.
import { colonne, texteCalculs, calculsFiltres } from './tableur.mjs';

const TAILLE = 900;
const plat = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/œ/g, 'oe');
const VIDES = new Set(('le la les un une des de du d l au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs je tu il elle on nous vous ils elles me te se moi toi lui y en et ou mais donc or ni car que qui quoi dont ou quel quelle quels quelles est sont etait ete etre a ai as ont avait avoir fait faire dit dire pour par avec sans sur sous dans entre vers chez comme si ne pas plus moins tres bien c s n j t m qu combien quand comment pourquoi '
  + 'document fichier pdf word excel powerpoint tableau page pages feuille diapo diapos case ligne colonne texte leo stp svp peux donne montre trouve cherche lis lire explique resume '
  + 'the of and to in is are for on with this that what which how much many when where who').split(/\s+/));
// Un mot réduit à sa racine, très simplement : « loyers » → « loyer », « mensuelle » → « mensue ».
const racine = m => { if (/\d/.test(m)) return m; m = m.replace(/(?:ements?|ations?|ment)$/, ''); m = m.replace(/(?:es|s|x|e)$/, ''); return m.length > 7 ? m.slice(0, 7) : m; };
export const mots = (t, tous = false) => {
  const p = plat(t).replace(/(\d)[ \u00a0\u202f](?=\d{3}(?!\d))/g, '$1');
  return (p.match(/[\p{L}\d]+/gu) || []).filter(m => (m.length > 1 || /\d/.test(m)) && (tous || !VIDES.has(m))).map(racine).filter(Boolean);
};
// Environ combien de jetons ce texte coûte au cerveau (les chiffres coûtent cher : un jeton chacun chez Qwen).
export const jetons = t => { const s = String(t || ''), c = (s.match(/\d/g) || []).length; return Math.ceil((s.length - c) / 3.4 + c); };

const lieuParagraphes = (d, u, a, b) => {
  if (d.format === 'word') return /^(?:image|notes|en-tête|pied)/.test(u.lieu) ? u.lieu : `${u.titre ? u.lieu + ', ' : ''}${a === b ? `paragraphe ${a}` : `paragraphes ${a} à ${b}`}`;
  if (d.format === 'texte') return a === b ? `ligne ${a}` : `lignes ${a} à ${b}`;
  return u.lieu;
};
export function passages(d) {
  if (d.passages) return d.passages;
  const out = [];
  const poser = (u, l) => { if (l.length) out.push({ unite: u.n, lieu: lieuParagraphes(d, u, l[0].n, l.at(-1).n), titre: u.titre, texte: l.map(x => x.texte).join('\n'), lignes: l, ocr: u.ocr?.confiance }); };
  for (const u of d.unites) {
    let l = [], t = 0;
    for (const p of u.paragraphes) {
      // Un paragraphe géant (texte collé sans retour à la ligne) est coupé en phrases.
      const bouts = p.texte.length > TAILLE * 1.5 ? decouper(p.texte).map(texte => ({ n: p.n, texte })) : [p];
      for (const b of bouts) { if (t && t + b.texte.length > TAILLE) { poser(u, l); l = []; t = 0; } l.push(b); t += b.texte.length + 1; }
    }
    poser(u, l);
  }
  (d.tables || []).forEach((f, k) => {
    if (!f.lignes.length) return;
    const nom = `feuille « ${f.feuille} »${f.cachee ? ' (cachée)' : ''}`, quoi = d.csv ? 'tableau' : nom;
    const cols = f.entetes.filter(e => e.titre).map(e => `${colonne(e.col)} = ${e.titre}`).join(' ; ');
    const calculs = texteCalculs(f); if (calculs) out.push({ unite: k + 1, lieu: `${quoi}, calculs`, titre: f.feuille, texte: calculs, calculs: true });
    let l = [], t = 0;
    const poserLignes = () => { if (!l.length) return; const a = l[0].n, b = l.at(-1).n; out.push({ unite: k + 1, table: k, lieu: `${quoi}, ${a === b ? `ligne ${a}` : `lignes ${a} à ${b}`}`, titre: f.feuille, entete: cols ? `Colonnes : ${cols}` : '', texte: l.map(x => x.texte).join('\n'), rangs: l.map(x => x.n) }); l = []; t = 0; };
    for (const r of f.lignes) {
      if (r.n === f.ligneEntete && f.lignes.length > 1) continue;
      const texte = `ligne ${r.n} : ${Object.keys(r.c).map(j => `${colonne(Number(j))}${r.n} ${r.c[j].t}`).join(' | ')}`;
      if (t && t + texte.length > TAILLE) poserLignes();
      l.push({ n: r.n, texte: texte.slice(0, 1500) }); t += texte.length;
    }
    poserLignes();
  });
  out.forEach((p, i) => { p.i = i; const m = [...mots(p.texte), ...mots(p.titre), ...mots(p.entete)]; p.freq = new Map(); for (const x of m) p.freq.set(x, (p.freq.get(x) || 0) + 1); p.long = m.length || 1; p.cout = jetons(p.texte) + jetons(p.entete) + 12; });
  return d.passages = out;
}
function decouper(t) {
  const out = []; let r = t;
  while (r.length > TAILLE) { const m = Math.max(r.lastIndexOf('. ', TAILLE), r.lastIndexOf(' ; ', TAILLE)); const c = m > TAILLE / 3 ? m + 1 : Math.max(r.lastIndexOf(' ', TAILLE), 0) || TAILLE; out.push(r.slice(0, c).trim()); r = r.slice(c).trim(); }
  if (r) out.push(r); return out;
}

// « page 3 », « pages 2 à 5 », « diapo 4 », « la feuille Ventes », « la case B12 », « ligne 8 » : le lieu demandé, ou null.
export function lieuDemande(question, d) {
  const q = plat(question), l = passages(d);
  const u = d.format === 'diapos' ? 'diapos?|diapositives?|slides?|pages?' : 'pages?';
  if (d.format === 'pdf' || d.format === 'diapos') {
    const m = new RegExp(`(?:${u})\\s*(?:n[°o]?\\s*)?(\\d{1,4})(?:\\s*(?:a|-|et|au)\\s*(\\d{1,4}))?`).exec(q);
    if (m) { const a = Number(m[1]), b = Number(m[2] || m[1]); return { nom: m[2] ? `${a} à ${b}` : `${a}`, garde: l.filter(p => { const x = d.unites.find(y => y.n === p.unite), n = x?.apres || p.unite; return n >= a && n <= b; }), unites: d.unites.filter(x => x.n >= a && x.n <= b && !x.apres).map(x => x.n) }; }
    if (/derniere (?:page|diapo)/.test(q)) { const n = d.total; return { nom: String(n), garde: l.filter(p => p.unite === n), unites: [n] }; }
  }
  if (d.tables) {
    const c = /(?:case|cellule)s?\s*([a-z]{1,3})\s?(\d{1,6})(?!\d)/.exec(q);
    if (c) { const r = Number(c[2]); return { nom: `${c[1].toUpperCase()}${r}`, case: [c[1].toUpperCase(), r], garde: l.filter(p => p.rangs?.includes(r) || d.tables[p.unite - 1]?.ligneEntete === r) }; }
    const f = d.tables.map((t, k) => [plat(t.feuille).trim(), k + 1]).filter(([n]) => n.length > 1 && new RegExp(`(?:feuille|onglet)\\s+["«]?\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(q))[0];
    if (f) return { nom: f[0], garde: l.filter(p => p.unite === f[1]) };
    const n = /lignes?\s*(\d{1,6})/.exec(q); if (n) return { nom: n[1], garde: l.filter(p => p.rangs?.includes(Number(n[1]))) };
  }
  return null;
}

// Les notes BM25 des passages pour une question. Un mot de 5 lettres ou plus compte aussi par son début (« paie » / « paiement »).
export function noter(d, question) {
  const l = passages(d), q = [...new Set(mots(question))], N = l.length || 1, moyenne = l.reduce((t, p) => t + p.long, 0) / N;
  const trouves = new Set(), notes = l.map(p => ({ p, note: 0 }));
  for (const m of q) {
    const f = l.map(p => { let v = p.freq.get(m) || 0; if (!v && m.length >= 4 && !/\d/.test(m)) for (const [x, k] of p.freq) if (x.length >= 4 && (x.startsWith(m) || m.startsWith(x))) v = Math.max(v, k * .6); return v; });
    const df = f.filter(Boolean).length; if (!df) continue;
    trouves.add(m); const idf = Math.log(1 + (N - df + .5) / (df + .5));
    f.forEach((v, i) => { if (v) notes[i].note += idf * v * 2.2 / (v + 1.2 * (.25 + .75 * l[i].long / moyenne)); });
  }
  return { notes, mots: q, trouves, couverture: q.length ? trouves.size / q.length : 0 };
}
const DEMANDE_CALCUL = /total|somme|moyenne|maxim|minim|combien|plus (?:grand|petit|gros|cher|haut|bas|eleve)|meilleur|chiffre|sum|average/;

// Les passages à donner au cerveau pour cette question, dans l'ordre du document, sans dépasser le budget (en jetons).
export function choisir(d, question, budget) {
  const l = passages(d), lieu = lieuDemande(question, d), q = plat(question);
  const total = l.reduce((t, p) => t + p.cout, 0);
  let filtres = [];
  if (d.tables) {
    const dit = ` ${q.replace(/[^\p{L}\d]+/gu, ' ')} `, contient = v => { const x = plat(v).replace(/[^\p{L}\d]+/gu, ' ').trim(); return x.length >= 2 && !VIDES.has(x) && dit.includes(` ${x} `); };
    d.tables.forEach((t, k) => { for (const f of calculsFiltres(t, contient)) filtres.push({ unite: k + 1, lieu: `${d.csv ? 'tableau' : `feuille « ${t.feuille} »`}, ${f.lignes.length > 12 ? `${f.lignes.length} lignes` : f.lignes.length > 1 ? `lignes ${f.lignes.join(', ')}` : `ligne ${f.lignes[0]}`}`, titre: t.feuille, texte: f.texte, calculs: true, cout: jetons(f.texte) + 12, i: -1 }); });
    filtres = filtres.slice(0, 6);
  }
  if (lieu?.garde?.length) { const f = lieu.case ? [] : filtres.filter(x => lieu.garde.some(p => p.unite === x.unite)), pris = [...f, ...prendre(lieu.garde.map(p => ({ p, note: p.calculs ? 2 : 1 })), budget - f.reduce((t, p) => t + p.cout, 0))]; return { pris, tout: pris.length >= lieu.garde.length, lieu, couverture: 1, total: l.length }; }
  if (total <= budget) return { pris: [...filtres, ...l], tout: true, lieu, couverture: 1, total: l.length };
  const r = noter(d, question);
  if (DEMANDE_CALCUL.test(q)) for (const x of r.notes) if (x.p.calculs) x.note += 3;
  const reste = budget - filtres.reduce((t, p) => t + p.cout, 0), bons = r.notes.filter(x => x.note > 0).sort((a, b) => b.note - a.note);
  const seuil = (bons[0]?.note || 0) * .15;
  return { pris: [...filtres, ...prendre(bons.filter(x => x.note >= seuil), reste)], tout: false, lieu, couverture: r.couverture, trouves: r.trouves, total: l.length };
}
function prendre(l, budget) { const pris = []; let t = 0; for (const { p } of l) { if (t + p.cout > budget && pris.length) { if (pris.length >= 14) break; continue; } pris.push(p); t += p.cout; if (pris.length >= 14) break; } return pris.sort((a, b) => a.i - b.i); }

// Pour un résumé : le document entier, en parties qui tiennent dans le budget. Trop de parties : on en prend réparties
// du début à la fin, et Léo dira lesquelles.
export function parties(d, budget, max) {
  const l = passages(d), blocs = []; let b = [], t = 0;
  for (const p of l) { if (b.length && t + p.cout > budget) { blocs.push(b); b = []; t = 0; } b.push(p); t += p.cout; }
  if (b.length) blocs.push(b);
  if (blocs.length <= max) return { blocs, tout: true, total: blocs.length };
  return { blocs: Array.from({ length: max }, (_, i) => blocs[Math.round(i * (blocs.length - 1) / (max - 1))]), tout: false, total: blocs.length };
}
