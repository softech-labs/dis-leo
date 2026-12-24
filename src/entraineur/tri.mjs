// Le tri qui apprend : Léo reconnaît ce que tu veux grâce à des exemples de phrases, pas à une liste de mots écrite à l'avance.
// Aucun cerveau, aucun réseau, aucun fichier lourd : il compare ta phrase à celles qu'il connaît (morceaux de mots,
// donc les fautes de frappe et l'écriture SMS gênent peu) et regarde ce que voulaient les plus proches.
// Apprendre une nouvelle phrase = l'ajouter à la liste : c'est immédiat, et ça s'enlève aussi facilement.
import { normaliser, comprendre } from '../comprendre.mjs';

const VIDES = new Set('je tu il me te le la les un une des de du mon ma mes ton ta tes et a est ce que qui en sur pour pas ne moi toi stp s l d c j m t n qu y ai as leo bonjour salut merci plait'.split(' '));
export function morceaux(texte) {
  const m = normaliser(texte).map(x => x.replace(/[^a-z0-9]/g, '')).filter(Boolean), out = new Map();
  const plus = (k, p) => out.set(k, (out.get(k) || 0) + p);
  const pleins = m.filter(x => !VIDES.has(x)); const l = pleins.length ? pleins : m;
  for (const [i, x] of l.entries()) {
    plus('m:' + x, 1.5);
    if (l[i + 1]) plus('p:' + x + '_' + l[i + 1], 1);
    const b = `^${x}$`; for (let k = 0; k + 3 <= b.length; k++) plus('g:' + b.slice(k, k + 3), 0.5);
  }
  return out;
}

export function creerTri(exemples = []) {
  const ex = [], index = new Map(), df = new Map();
  const idf = k => Math.log(1 + (ex.length + 1) / (1 + (df.get(k) || 0)));
  let norme = null; // recalculée quand la liste change
  const ajouter = ({ phrase, but, poids = 1, source = 'base' }) => {
    const v = morceaux(phrase); if (!v.size) return null;
    const n = ex.push({ phrase, but, poids, source, v }) - 1;
    for (const k of v.keys()) { df.set(k, (df.get(k) || 0) + 1); if (!index.has(k)) index.set(k, []); index.get(k).push(n); }
    norme = null; return n;
  };
  exemples.forEach(ajouter);
  const normes = () => norme ??= ex.map(e => { let s = 0; for (const [k, p] of e.v) { const x = p * idf(k); s += x * x; } return Math.sqrt(s) || 1; });
  // Les exemples les plus proches : [{ phrase, but, sim }]
  function proches(texte, max = 6) {
    const v = morceaux(texte), N = normes(), s = new Map(); let nq = 0;
    for (const [k, p] of v) { const w = p * idf(k); nq += w * w; for (const n of index.get(k) || []) s.set(n, (s.get(n) || 0) + w * ex[n].v.get(k) * idf(k)); }
    nq = Math.sqrt(nq) || 1;
    return [...s].map(([n, x]) => ({ phrase: ex[n].phrase, but: ex[n].but, source: ex[n].source, sim: Math.min(1, x / nq / N[n]) * ex[n].poids })).sort((a, b) => b.sim - a.sim).slice(0, max);
  }
  // Ce que la phrase veut : { but, sur (0 à 1), sim, exemple } ou null. Les 6 plus proches votent, la plus proche compte le plus.
  function deviner(texte) {
    const l = proches(texte); if (!l.length) return null;
    const votes = {}; let total = 0;
    for (const x of l) { const p = x.sim ** 3; votes[x.but] = (votes[x.but] || 0) + p; total += p; }
    const [but, p] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    const mieux = l.find(x => x.but === but);
    return { but, sur: p / total, sim: mieux.sim, exemple: mieux.phrase, source: mieux.source };
  }
  return { ajouter, proches, deviner, get taille() { return ex.length; } };
}

// Ressemblance de deux phrases (0 à 1), sans exemples autour.
export function ressemblance(a, b) {
  const x = morceaux(a), y = morceaux(b); let s = 0, nx = 0, ny = 0;
  for (const [k, p] of x) { nx += p * p; if (y.has(k)) s += p * y.get(k); }
  for (const p of y.values()) ny += p * p;
  return nx && ny ? s / Math.sqrt(nx * ny) : 0;
}

// ---------- Le petit cerveau de tri ----------
// Une régression (softmax) apprise sur place en moins d'une seconde : pour chaque morceau de mot, son poids pour chaque but.
// Il généralise mieux que « la phrase la plus proche » quand la phrase est nouvelle. Même liste d'exemples → même résultat.
const SONS = t => { // en plus des morceaux : ce que le trieur de Léo (comprendre.mjs) croit reconnaître, comme simple indice
  const v = morceaux(t), c = comprendre(t);
  let n = 0; for (const p of v.values()) n += p * p; n = Math.sqrt(n) || 1;
  const out = new Map(); for (const [k, p] of v) out.set(k, p / n);
  for (const x of [c.meilleure, ...c.autres]) if (x?.score > 0.4) out.set('c:' + x.id, Math.min(1, x.score / 2));
  out.set('biais', 0.3); return out;
};
export function entrainerTri(exemples, { tours = 24, pas = 0.5, frein = 2e-4, brut = false } = {}) {
  const buts = [...new Set(exemples.map(e => e.but))].sort(), B = buts.length, rang = new Map(buts.map((b, i) => [b, i]));
  const traits = new Map(), data = exemples.map(e => { const l = []; for (const [k, p] of SONS(e.phrase)) { if (!traits.has(k)) traits.set(k, traits.size); l.push([traits.get(k), p]); } return { l, y: rang.get(e.but), poids: e.poids || 1 }; });
  const W = new Float32Array(traits.size * B), G = new Float32Array(traits.size * B).fill(1e-2);
  const compte = new Float32Array(B); for (const d of data) compte[d.y]++;
  const s = new Float64Array(B);
  const calcul = l => { s.fill(0); for (const [k, p] of l) for (let b = 0, o = k * B; b < B; b++) s[b] += W[o + b] * p; let m = -Infinity, z = 0; for (let b = 0; b < B; b++) if (s[b] > m) m = s[b]; for (let b = 0; b < B; b++) z += s[b] = Math.exp(s[b] - m); for (let b = 0; b < B; b++) s[b] /= z; return s; };
  for (let t = 0; t < tours; t++) for (let q = 0, n = data.length; q < n; q++) {
    const d = data[(q * 7919 + t * 104729) % n], p = calcul(d.l), poids = d.poids * Math.min(2, Math.sqrt(data.length / B / compte[d.y])); // un but rare compte autant qu'un but fréquent
    for (let b = 0; b < B; b++) { const e = (p[b] - (b === d.y ? 1 : 0)) * poids; if (Math.abs(e) < 1e-3) continue;
      for (const [k, v] of d.l) { const o = k * B + b, g = e * v + frein * W[o]; G[o] += g * g; W[o] -= pas * g / Math.sqrt(G[o]); } }
  }
  return brut ? { buts, cles: [...traits.keys()], W } : juge(buts, traits, W);
}
function juge(buts, traits, W) {
  const B = buts.length;
  return texte => { const s = new Float64Array(B); let connus = 0, total = 0;
    for (const [k, p] of SONS(texte)) { if (k !== 'biais') { total++; if (traits.has(k)) connus++; } if (traits.has(k)) for (let b = 0, o = traits.get(k) * B; b < B; b++) s[b] += W[o + b] * p; }
    if (!connus) return null;
    const m = Math.max(...s); let z = 0; for (let b = 0; b < B; b++) z += s[b] = Math.exp(s[b] - m);
    const o = [...s].map((x, b) => [x / z, b]).sort((a, b) => b[0] - a[0]); return { but: buts[o[0][1]], sur: o[0][0], second: buts[o[1]?.[1]], ecart: o[0][0] - (o[1]?.[0] || 0), connu: connus / total, tete: o.slice(0, 4).map(([p, b]) => ({ but: buts[b], sur: p })) }; };
}
// Le tri appris est fabriqué une fois (npm run entrainer) et rangé en petit : un octet par poids. lireTri le relit au démarrage.
export function ecrireTri(exemples, reglages) { const t = entrainerTri(exemples, { ...reglages, brut: true }); let max = 0; for (const x of t.W) max = Math.max(max, Math.abs(x)); const q = Int8Array.from(t.W, x => Math.round(x / max * 127));
  // Les morceaux qui ne pèsent presque rien sont enlevés.
  const B = t.buts.length, gardes = t.cles.map((c, k) => [c, k]).filter(([, k]) => { for (let b = 0; b < B; b++) if (Math.abs(q[k * B + b]) > 3) return true; return false; });
  const out = new Int8Array(gardes.length * B); gardes.forEach(([, k], i) => out.set(q.subarray(k * B, k * B + B), i * B));
  return { version: 1, exemples: exemples.length, buts: t.buts, echelle: max / 127, cles: gardes.map(x => x[0]).join(' '), poids: Buffer.from(out.buffer).toString('base64') }; }
export function lireTri(f) { const cles = f.cles.split(' '), B = f.buts.length, b = Buffer.from(f.poids, 'base64'), q = new Int8Array(b.buffer, b.byteOffset, b.length); if (q.length !== cles.length * B) throw new Error('Tri appris illisible.');
  return juge(f.buts, new Map(cles.map((c, i) => [c, i])), Float32Array.from(q, x => x * f.echelle)); }
