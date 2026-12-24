// Le tri qui apprend : Léo reconnaît ce que tu veux grâce à des exemples de phrases, pas à une liste de mots écrite à l'avance.
// Aucun cerveau, aucun réseau, aucun fichier lourd : il compare ta phrase à celles qu'il connaît (morceaux de mots,
// donc les fautes de frappe et l'écriture SMS gênent peu) et regarde ce que voulaient les plus proches.
// Apprendre une nouvelle phrase = l'ajouter à la liste : c'est immédiat, et ça s'enlève aussi facilement.
import { normaliser } from '../comprendre.mjs';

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

// Assez sûr pour agir ? Réglé avec la foule (eval/foule) : sous ces seuils, Léo fait comme avant.
export const SEUIL_SIM = 0.42, SEUIL_SUR = 0.62;
export const assezSur = d => !!d && d.sim >= SEUIL_SIM && d.sur >= SEUIL_SUR;
