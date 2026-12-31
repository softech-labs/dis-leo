// Le caractère d'une personne : comment elle écrit CE message-ci, et ce qui lui prend. Rien n'est fixe : la même personne
// soigne une phrase, bâcle la suivante, dicte la troisième. Un tirage donné (la graine) redonne toujours la même personne.
import { creerPersonne } from '../foule/personnes.mjs';

export const tirer = (r, l) => l[Math.floor(r() * l.length)];
const PAYS = {
  'Cameroun': { avant: ['pardon ', 'mon frère ', 'svp aide-moi non, '], apres: [' non ?', ' hein', ' là', ' pardon'] },
  'Côte d’Ivoire': { avant: ['mon vieux ', 'hé Léo, '], apres: [' dêh', ' ooh', ' hein', ' là même'] }, 'Sénégal': { avant: ['boy ', 'salam, '], apres: [' deh', ' inchallah', ' rek'] },
  'Maroc': { avant: ['khoya ', 'salam ', 'wakha '], apres: [' stp khoya', ' inchallah'] }, 'France': { avant: ['du coup ', 'bah ', 'en fait '], apres: [' quoi', ' hein', ' du coup'] },
  'Belgique': { avant: ['dis, ', 'allez, '], apres: [' hein', ' une fois', ' s’il te plaît hein'] }, 'Canada': { avant: ['heille ', 'ben là, ', 'faque '], apres: [' là là', ' tsé', ' s’il vous plaît là'] }, 'Suisse': { avant: ['dis voir, ', 'adieu, '], apres: [' ou bien ?', ' voilà quoi'] },
};
// La dictée entend des sons, pas des mots : ni ponctuation, ni majuscules, et des mots pris pour d'autres.
const DICTEE = [[/\bc['’]est\b/gi, 'ses'], [/\bet\b/gi, 'est'], [/\bà\b/gi, 'a'], [/\bs['’]est\b/gi, 'c’est'], [/\bma mère\b/gi, 'ma maire'], [/\bappeler\b/gi, 'appelé'], [/\bpayer\b/gi, 'payé'], [/\bsortir\b/gi, 'sortir'], [/\bça\b/gi, 'sa'], [/\bm['’]en\b/gi, 'men'], [/\bdevis\b/gi, 'devie'], [/\bfacture\b/gi, 'facture'], [/\brappelle\b/gi, 'rappel']];
const SMS = [[/\bpour\b/gi, 'pr'], [/\bque\b/gi, 'ke'], [/\bqui\b/gi, 'ki'], [/\bquoi\b/gi, 'koi'], [/\bje suis\b/gi, 'chui'], [/\bje veux\b/gi, 'jveu'], [/\bc['’]est\b/gi, 'c'], [/\bj['’]ai\b/gi, 'g'], [/\bavec\b/gi, 'ac'], [/\bfaire\b/gi, 'fr'], [/\bbeaucoup\b/gi, 'bcp'], [/\bs['’]il te pla[iî]t\b/gi, 'stp']];
const sansAccents = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Un doigt qui glisse sur la touche d'à côté, une lettre en double, une lettre oubliée. Jamais dans un chiffre, un nom propre ni un mot court.
const VOISINES = { a: 'zq', e: 'rz', i: 'uo', o: 'ip', u: 'yi', r: 'et', t: 'ry', s: 'qd', n: 'b', m: 'l', l: 'km', p: 'o', c: 'xv', d: 'sf' };
function doigts(t, r, combien) {
  const m = t.split(' '), ici = m.map((x, i) => [x, i]).filter(([x]) => /^\p{Ll}{5,}$/u.test(x)).map(x => x[1]);
  for (let k = 0; k < combien && ici.length; k++) { const i = tirer(r, ici), x = m[i], j = 1 + Math.floor(r() * (x.length - 2)), g = r(), v = VOISINES[x[j]]; m[i] = g < .35 && v ? x.slice(0, j) + tirer(r, [...v]) + x.slice(j + 1) : g < .6 ? x.slice(0, j) + x.slice(j + 1) : g < .8 ? x.slice(0, j) + x[j] + x.slice(j) : x.slice(0, j) + x[j + 1] + x[j] + x.slice(j + 2); }
  return m.join(' ');
}
export function creerHumain(r) {
  const p = creerPersonne(r);
  // Chacun ses penchants, tirés à part : une dame de 80 ans peut écrire en SMS, un jeune peut dicter.
  return { ...p, presse: r(), bavard: r(), distrait: r(), nerveux: r(), farceur: r(), soin: r(), patience: 5 + Math.floor(r() * 6) };
}
// brut : ce qu'elle veut dire. Les morceaux entre ⟦ ⟧ (un nom, un prix, une heure) arrivent intacts : sinon, c'est la personne qui se trompe, pas Léo.
export function taper(brut, h, r) {
  const gardes = []; let t = String(brut).replace(/⟦([^⟧]*)⟧/g, (_, x) => `\u0001${gardes.push(x) - 1}\u0002`);
  const x = r(), pays = PAYS[h.pays];
  if (pays && r() < .22) t = r() < .5 ? tirer(r, pays.avant) + t[0].toLowerCase() + t.slice(1) : t.replace(/[.!]*$/, '') + tirer(r, pays.apres);
  if (x < .13) { for (const [a, b] of DICTEE) t = t.replace(a, b); t = t.replace(/[,;:.!?]+/g, ' ').toLowerCase(); }
  else if (x < .13 + .2 * (1 - h.soin) + (h.age < 30 ? .15 : 0)) { for (const [a, b] of SMS) t = t.replace(a, b); t = sansAccents(t).toLowerCase().replace(/[.,!]/g, ''); }
  else if (x < .62) { t = doigts(r() < .7 ? sansAccents(t) : t, r, r() < h.presse ? 2 : 1); if (r() < .5) t = t.replace(/[.,;!]/g, ''); }
  else if (x < .69) t = t.toUpperCase();
  if (r() < .1) t += tirer(r, [' 🙏', ' 😅', ' !!!', ' ...', ' ???']); else if (r() < .06) t = tirer(r, ['please ', 'hello ', 'sorry ']) + t;
  return t.replace(/\u0001(\d+)\u0002/g, (_, i) => gardes[i]).replace(/ {2,}/g, ' ').trim();
}
// Une phrase envoyée en plusieurs fois, comme quand on appuie sur Entrée trop tôt. Jamais au milieu d'un morceau gardé.
export function couper(brut, r) {
  const m = brut.split(/ (?![^⟦]*⟧)/); if (m.length < 6) return [brut];
  const a = 2 + Math.floor(r() * (m.length - 4)), b = r() < .4 && m.length - a > 4 ? a + 2 + Math.floor(r() * (m.length - a - 3)) : 0;
  return (b ? [m.slice(0, a), m.slice(a, b), m.slice(b)] : [m.slice(0, a), m.slice(a)]).map(x => x.join(' '));
}
