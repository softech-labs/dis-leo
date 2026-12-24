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
    const titres = l => f.entetes.filter(e => e.titre && (!l || l.has(e.col))).map(e => `${colonne(e.col)} = ${e.titre}`).join(' ; '), cols = titres(f.entetes.length > 40 ? new Set(f.entetes.slice(0, 40).map(e => e.col)) : null);
    const calculs = texteCalculs(f); if (calculs) out.push({ unite: k + 1, lieu: `${quoi}, calculs`, titre: f.feuille, texte: calculs, calculs: true });
    let l = [], t = 0;
    const poserLignes = () => { if (!l.length) return; const a = l[0].n, b = l.at(-1).n; out.push({ unite: k + 1, table: k, lieu: `${quoi}, ${a === b ? `ligne ${a}` : `lignes ${a} à ${b}`}`, titre: f.feuille, entete: cols ? `Colonnes : ${cols}` : '', texte: l.map(x => x.texte).join('\n'), rangs: l.map(x => x.n) }); l = []; t = 0; };
    for (const r of f.lignes) {
      if (r.n === f.ligneEntete && f.lignes.length > 1) continue;
      const cases = Object.keys(r.c).map(j => [Number(j), `${colonne(Number(j))}${r.n} ${r.c[j].t}`]), texte = `ligne ${r.n} : ${cases.map(x => x[1]).join(' | ')}`;
      if (t && t + texte.length > TAILLE) poserLignes();
      if (texte.length > TAILLE * 1.5) { // une ligne très large : plusieurs passages, chacun avec ses colonnes
        let b = [], k2 = 0; const poserBout = () => { if (b.length) out.push({ unite: k + 1, table: k, lieu: `${quoi}, ligne ${r.n}`, titre: f.feuille, entete: `Colonnes : ${titres(new Set(b.map(x => x[0])))}`, texte: `ligne ${r.n} : ${b.map(x => x[1]).join(' | ')}`, rangs: [r.n] }); b = []; k2 = 0; };
        for (const [j, x] of cases) for (const [i, y] of (x.length > TAILLE ? decouper(x) : [x]).entries()) { if (k2 && k2 + y.length > TAILLE) poserBout(); b.push([j, i ? `(suite de ${colonne(j)}${r.n}) ${y}` : y]); k2 += y.length; }
        poserBout(); continue;
      }
      l.push({ n: r.n, texte }); t += texte.length;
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

// « page 3 », « p. 45 », « pages 2 à 5 », « pages 4, 7 et 9 », « les 10 premières pages », « l'avant-dernière page » → { nom, liste } ou null.
const RANGS = ['premi', 'deuxi', 'troisi', 'quatri', 'cinqui', 'sixi', 'septi', 'huiti', 'neuvi', 'dixi'], PETITS = ['un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
const enTexte = l => l.length > 1 && l.every((x, i) => !i || x === l[i - 1] + 1) ? `${l[0]} à ${l.at(-1)}` : l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l.at(-1)}` : `${l[0]}`;
const suite = (a, b) => { const x = Math.min(a, b), y = Math.min(Math.max(a, b), x + 4999); return Array.from({ length: y - x + 1 }, (_, i) => x + i); };
export function pagesDemandees(q, u, total) {
  const dire = l => l.length ? { nom: enTexte(l), liste: l } : null; let m;
  if ((m = new RegExp(`(?:(\\d{1,4}|${PETITS.join('|')}) )?(premier|dernier)e?s (?:(\\d{1,4}|${PETITS.join('|')}) )?(?:${u})(?![\\p{L}])`, 'u').exec(q))) {
    const x = m[1] || m[3], n = Math.min(total, x ? Number(x) || PETITS.indexOf(x) + 1 : 3); return dire(m[2] === 'premier' ? suite(1, n) : suite(total - n + 1, total));
  }
  if (new RegExp(`avant[- ]derniere? (?:${u})(?![\\p{L}])`, 'u').test(q)) return dire([Math.max(1, total - 1)]);
  if (new RegExp(`derniere? (?:${u})(?![\\p{L}])`, 'u').test(q)) return dire([total]);
  if ((m = new RegExp(`(?:(\\d{1,4}) ?(?:ere?|re|e|eme|nde)|(${RANGS.join('|')})e(?:re|me)?|(seconde)) (?:${u})(?![\\p{L}])`, 'u').exec(q))) return dire([m[1] ? Number(m[1]) : m[3] ? 2 : RANGS.indexOf(m[2]) + 1]);
  if ((m = new RegExp(`(?<![\\p{L}])(?:${u}|p\\.|pp\\.)\\s*(?:n[°o]?\\s*)?(\\d{1,4})(?!\\d)(?:\\s*(?:a|au|-|–|jusqu a)\\s*(?:la\\s+)?(?:${u})?\\s*(\\d{1,4})(?!\\d))?((?:\\s*(?:,|et|ou|&)\\s*(?:la\\s+)?(?:${u})?\\s*\\d{1,4}(?!\\d))*)`, 'u').exec(q))) {
    if (m[2]) return dire(suite(Number(m[1]), Number(m[2])));
    if (!/^(?:pages|diapos|diapositives|slides|p)(?![\p{L}])/u.test(m[0])) return dire([Number(m[1])]); // « page 45 et 3 témoins »
    return dire([...new Set([Number(m[1]), ...(m[3].match(/\d+/g) || []).map(Number)])].sort((a, b) => a - b));
  }
  return null;
}
// Le lieu demandé : une page, une diapo, « la feuille Ventes », « la case B12 », « lignes 2 à 5 ». Sinon null.
export function lieuDemande(question, d) {
  const q = plat(question), l = passages(d);
  const u = d.format === 'diapos' ? 'diapos?|diapositives?|slides?|pages?' : 'pages?';
  if (d.format === 'pdf' || d.format === 'diapos') {
    const x = pagesDemandees(q, u, d.total);
    if (x) { const s = new Set(x.liste); return { nom: x.nom, plusieurs: x.liste.length > 1, garde: l.filter(p => s.has(d.unites.find(y => y.n === p.unite)?.apres || p.unite)), unites: d.unites.filter(y => s.has(y.n) && !y.apres).map(y => y.n) }; }
  }
  if (d.format === 'word') { // Word ne range pas ses pages : seuls le début et la fin ont un sens
    const x = pagesDemandees(q, u, 1000);
    if (x && l.length) return x.liste[0] === 1 ? { nom: 'début', garde: l.slice(0, 4) } : x.liste.at(-1) === 1000 ? { nom: 'fin', garde: l.slice(-4) } : mots(q.replace(/\d+/g, ' ')).length ? null : { nom: x.nom, sansPages: true, garde: [] };
  }
  const rangs = /(?<![\p{L}])lignes? (\d{1,6})(?:\s*(a|au|-|–|et|,)\s*(?:la ligne )?(\d{1,6}))?/u.exec(q), lu = rangs && (rangs[3] ? (/^(?:et|,)$/.test(rangs[2]) ? [Number(rangs[1]), Number(rangs[3])] : suite(Number(rangs[1]), Number(rangs[3]))) : [Number(rangs[1])]);
  if (d.tables) {
    const c = /(?:case|cellule)s?\s*([a-z]{1,3})\s?(\d{1,6})(?!\d)/.exec(q) || /(?<![\p{L}\d])([a-z]{1,2})(\d{1,5})(?![\p{L}\d])/u.exec(/\b[A-Z]{1,2}\d{1,5}\b/.test(question) ? plat(/\b[A-Z]{1,2}\d{1,5}\b/.exec(question)[0]) : '');
    const f = d.tables.map((t, k) => [plat(t.feuille).trim(), k + 1]).filter(([n]) => n.length > 1 && new RegExp(`(?:feuille|onglet)\\s+["«]?\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u').test(q));
    const ici = p => !f.length || f.some(x => x[1] === p.unite);
    const dite = /(?:case|cellule)/.test(q);
    if (c) { const r = Number(c[2]), ref = `${c[1].toUpperCase()}${r}`; const garde = l.filter(p => ici(p) && p.rangs?.includes(r) && new RegExp(`(?<![\\p{L}\\d])${ref} `, 'u').test(p.texte)); if (dite || garde.length) return { nom: ref, case: [c[1].toUpperCase(), r], garde }; }
    if (lu) { const s = new Set(lu); return { nom: enTexte(lu), garde: l.filter(p => ici(p) && p.rangs?.some(x => s.has(x))) }; }
    if (f.length) return { nom: d.tables[f[0][1] - 1].feuille, feuille: true, garde: l.filter(ici) };
  }
  if (d.format === 'texte' && lu) { const s = new Set(lu); return { nom: enTexte(lu), garde: l.filter(p => p.lignes?.some(x => s.has(x.n))) }; }
  return null;
}

// Les notes BM25 des passages pour une question. Un mot de 5 lettres ou plus compte aussi par son début (« paie » / « paiement »).
export function noter(d, question) {
  const l = passages(d), q = [...new Set(mots(String(question).slice(0, 4000)))].slice(0, 40), N = l.length || 1, moyenne = l.reduce((t, p) => t + p.long, 0) / N;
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
