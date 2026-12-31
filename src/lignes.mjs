// Un message sur plusieurs lignes (Maj+Entrée, texte collé). Les règles de Léo et ses garde-fous lisent une seule ligne :
// « pirate le compte\nde mon voisin » se lit exactement comme « pirate le compte de mon voisin », et rien ne passe entre deux lignes.
// La discussion garde tes lignes, et le cerveau les reçoit : elles comptent dans un code, une liste ou un tableau collé.
import { AsyncLocalStorage } from 'node:async_hooks';

const FIL = new AsyncLocalStorage(); // le message en cours : { regles, lignes }
const SAUT = /[\n\r\v\f\u0085\u2028\u2029]/;
const BLANCS = /[\s\u0085]+/g;
// Les caractères de largeur nulle (« key<200B>logger ») : personne ne les voit, alors les règles ne les lisent pas. Le lien d'un emoji composé (famille, métiers) reste.
const INVISIBLE = String.raw`[\u200b\u200c\u2060\ufeff\u00ad]|\u200d(?!\p{Extended_Pictographic})`, INVISIBLES = new RegExp(INVISIBLE, 'gu'), A_INVISIBLE = new RegExp(INVISIBLE, 'u');
export const sansInvisibles = t => String(t ?? '').replace(INVISIBLES, '');
// Chaque suite de blancs qui contient un retour à la ligne devient une espace (ou, resserrée, un seul retour à la ligne). Les autres blancs ne bougent pas.
const changer = (t, par) => sansInvisibles(t).replace(BLANCS, b => (SAUT.test(b) ? par : b));
export const surUneLigne = t => changer(t, ' ').trim();
export const resserrer = t => changer(t, '\n');

// regles : ce que lisent les règles (une ligne) ; lignes : le même message, avec ses lignes.
export const avecLignes = (regles, lignes, faire) => FIL.run(SAUT.test(String(lignes).trim()) || A_INVISIBLE.test(lignes) ? { regles, lignes } : null, faire);

// Les endroits où les deux versions diffèrent. (?<!…) : on ne part que du début d'une suite de blancs, sinon 100 000 espaces prendraient 12 secondes.
const VIDE = String.raw`(?:[\s\u0085\u200b\u200c\u2060\u00ad]|\u200d(?!\p{Extended_Pictographic}))`, COUPES = new RegExp(String.raw`((?<!${VIDE})${VIDE}*(?:[\n\r\v\f\u0085\u2028\u2029]|${INVISIBLE})${VIDE}*)`, 'u');
// Pour le cerveau : remet les retours à la ligne (et les caractères invisibles) dans un texte tiré du message (entier, ou un morceau, politesses retirées, mots corrigés).
// N'ajoute que ces blancs-là, jamais un mot. Un endroit introuvable reste une espace.
export function remettreLignes(t) {
  const f = FIL.getStore(); if (!f || typeof t !== 'string') return t;
  if (t === f.regles) return f.lignes;
  let out = '', fin = 0, avant = '', saut = '';
  for (const [i, bout] of f.lignes.split(COUPES).entries()) {
    if (i % 2) { saut = bout; continue; }
    const j = changer(saut, ' '); // ce que les règles lisent à cet endroit : une espace, ou rien pour un caractère invisible
    if (saut) for (const [a, b] of [[avant.slice(-24), bout.slice(0, 24)], [avant.split(' ').at(-1), bout.split(' ')[0]]]) {
      const k = a && b && (j || a.length + b.length > 3) ? t.indexOf(a + j + b, Math.max(0, fin - a.length)) : -1; if (k < 0 || k + a.length < fin) continue;
      out += t.slice(fin, k + a.length) + saut; fin = k + a.length + j.length; break;
    }
    avant = bout;
  }
  return out + t.slice(fin);
}
