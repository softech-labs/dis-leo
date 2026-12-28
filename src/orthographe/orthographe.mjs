// Léo lit les fautes de frappe : la demande est remise au propre UNE fois, avant toutes les règles et avant le cerveau.
//   « moontre mes tcahes » → « montre mes tâches » ; « kel est le prix pr un ptit pc » → « quel est le prix pour un petit pc »
// Un mot n'est corrigé que s'il n'existe pas : un vrai mot, un nom propre, une adresse, un nom de fichier ou un texte
// entre guillemets reste tel que tu l'as écrit. Ta phrase d'origine reste dans la discussion.
// La liste des mots français (du plus au moins courant) vient de wordfreq (voir NOTICE). Rien n'est envoyé en ligne.
import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { distance } from '../comprendre.mjs';

export const nu = t => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae');
// Deux mots qui se prononcent pareil ont le même son : « fére » et « faire », « checher » et « chercher » non.
const son = m => m.replace(/ph/g, 'f').replace(/qu|ck|c(?![eiyh])/g, 'k').replace(/c(?=[eiy])|z/g, 's').replace(/eau|au/g, 'o').replace(/ai|ei|er$|ez$|et$|es$|e$/g, 'e').replace(/oi|oua/g, 'wa').replace(/y/g, 'i').replace(/(?<!c)h/g, '').replace(/[ae]n(?![aeiou])|[ae]m(?=[bp])/g, 'an').replace(/(.)\1+/g, '$1').replace(/[stdpx]+$/, '');

// L'écriture SMS : un mot → un ou plusieurs mots. Passe avant la liste, qui contient aussi « ki » ou « pr ».
const SMS = Object.fromEntries(Object.entries({
  quoi: 'koi kwa koa', qui: 'ki', que: 'ke', quel: 'kel', quelle: 'kelle', quels: 'kels', quelles: 'kelles', pour: 'pr pour', dans: 'ds dns', avec: 'avc avk avek ac', parce: 'parsk', pourquoi: 'pk pq pkoi pourkoi',
  'n’oublie': 'noublie', 'je veux': 'jveux jveu jvx jve jveut', 'je peux': 'jpeux jpeu', 'je suis': 'jsuis chui chuis jsui', 'je sais': 'jsais', 'je dois': 'jdois', 'je n’ai': 'jnai', 'j’ai': 'jai g', 'j’aimerais': 'jaimerai jaimerais', 'c’est': 'cest sest', 'qu’est-ce que': 'kesk keske kesque', 'est-ce que': 'eske esk',
  beaucoup: 'bcp bocou boku', toujours: 'tjrs tjr tjs', maintenant: 'mtn mnt', aujourd: 'ojd', rendez: 'rdvz', problème: 'pb prblm', message: 'msg mssg', messages: 'msgs', petit: 'ptit pti', petite: 'ptite', quelque: 'kelke', quelqu: 'kelk', chose: 'choz', faire: 'fr fer fere', comment: 'cmt coman komen koman coment commen', combien: 'cbien kombien', vraiment: 'vrmt', donc: 'dc', 'peux-tu': 'peutu', nouveau: 'nvo', nouvelle: 'nvl', besoin: 'bsn bezoin', photos: 'fotos', photo: 'foto',
}).flatMap(([bon, l]) => l.split(' ').map(x => [nu(x), bon])));

// Trouvés tels quels sur le web, donc dans la liste des mots protégés, alors que ce sont des apostrophes oubliées.
const COLLES = new Set('dargent dautres dautre dabord daccord dailleurs davoir daller daction damour dhistoire deau lordi lhomme lannee lequipe lheure largent lamour lecole lenfant lancien langlais laffaire lassociation limpression linstant lunion larrivee letat leau lartiste lempereur lami javais jetais jespere jadore jallais nimporte quon quil quils lordre'.split(' '));

let L = null;
function charger() {
  if (L) return L;
  const [courants, autres, justes] = brotliDecompressSync(readFileSync(new URL('./mots.br', import.meta.url))).toString().split('\n\n');
  const rang = new Map(), ecrit = new Map(), parTaille = [], parSon = new Map(), existe = new Set(), exact = new Set(justes.split('\n')), plusieurs = new Set(), noms = new Set();
  courants.split('\n').forEach((m, i) => { const nom = m[0] === '*'; if (nom) m = m.slice(1); const n = nu(m); exact.add(m); if (rang.has(n)) { plusieurs.add(n); return; } rang.set(n, i); ecrit.set(n, m); if (nom) noms.add(n); });
  let avant = ''; for (const x of autres.split('\n')) existe.add(avant = avant.slice(0, +x[0]) + x.slice(1));
  const leo = new Set();
  // Les mots que Léo comprend (ses leçons) comptent davantage : on parle à Léo, pas à un romancier.
  try { for (const l of Object.values(JSON.parse(readFileSync(new URL('../entraineur/phrases.json', import.meta.url), 'utf8')))) for (const p of l) for (const m of p.match(/[\p{L}]{4,}/gu) || []) { const n = nu(m); leo.add(n); if (!rang.has(n)) { rang.set(n, 12000); ecrit.set(n, m.toLowerCase()); } } } catch { /* sans leçons : la liste suffit */ }
  for (const [n, i] of rang) if (n.length >= 3 && true) { (parTaille[n.length] ||= []).push(n); const s = son(n); const v = parSon.get(s); if (v === undefined || prix(i, leo.has(n)) < prix(rang.get(v), leo.has(v))) parSon.set(s, n); }
  return L = { rang, ecrit, parTaille, parSon, leo, existe, exact, plusieurs, noms };
}
// Plus un mot est courant, moins il coûte. Ces réglages viennent d'un essai : 1 200 mots courants abîmés exprès, 87 % retrouvés, 4 % changés en un autre mot.
const prix = (i, leo) => Math.log10(i + 30) * 0.3 - (leo ? 0.45 : 0);

// Un mot français courant, écrit juste (ni un nom propre, ni une faute) : il ne faut pas le prendre pour un autre.
export function vraiMot(mot) { const { rang, noms } = charger(), n = nu(mot); return rang.has(n) && !noms.has(n); }
// Pour les textes que Léo lit ou écrit (animations) : ce mot existe-t-il, et est-il courant ? rangDuMot : 0 = le plus courant ; Infinity = absent des mots courants.
export const motConnu = mot => { const n = nu(mot), { rang, existe } = charger(), v = /^(.{3,}?)(?:e|ee|es|ees|ez|ons|ait|aient|ent|ant|era|eront)$/.exec(n)?.[1]; return rang.has(n) || existe.has(n) || !!v && (rang.has(v + 'er') || existe.has(v + 'er')) || /s$|x$/.test(n) && (rang.has(n.slice(0, -1)) || existe.has(n.slice(0, -1))); };
export const rangDuMot = mot => {
  const { rang } = charger(), n = nu(mot), s = n.replace(/s$/, ''), v = /^(.{3,}?)(?:e|ee|es|ees|ent|ant|ait|aient|era|eront)$/.exec(n)?.[1] || ''; // « fabriquent » est aussi courant que « fabriquer »
  return Math.min(...[n, s, s.replace(/e$/, ''), v && v + 'er', v && v + 'r', v && v.replace(/iss$/, 'ir')].map(x => rang.get(x) ?? Infinity));
};

const memo = new Map();
// Le mot corrigé, ou null s'il existe déjà ou si rien ne s'impose.
// apresArticle : « une letre » cherche un nom (« lettre »), jamais « l’être ».
export function corriger(mot, { apresArticle = false } = {}) {
  const n = nu(mot), cle = (apresArticle ? '_' : '') + n; if (memo.has(cle)) return memo.get(cle);
  const v = chercher(n, apresArticle); if (memo.size > 5000) memo.clear(); memo.set(cle, v); return v;
}
function chercher(n, apresArticle) {
  const { rang, ecrit, parTaille, parSon, leo, existe, noms } = charger();
  // L'apostrophe oubliée : « daide », « lordi », « quil », « jarrive ». Les vrais mots (« laver », « dinde ») restent.
  const colle = !apresArticle && /^(qu|[dljmtsn])([aeiouyh].+)$/.exec(n), reste = colle ? rang.get(colle[2]) ?? Infinity : Infinity;
  if (colle && COLLES.has(n) || colle && !rang.has(n) && !existe.has(n) && colle?.[2].length > 2 && reste < 3000 && !noms.has(colle[2])) return `${colle[1]}’${ecrit.get(colle[2])}`;
  if (n.length < 4 || n.length > 22 || rang.has(n) || existe.has(n) || !/^[a-z]+$/.test(n) || !/[aeiouy]/.test(n)) return null;
  // « retestée », « cliqués » : un verbe connu, bien accordé, même s'il manque à la liste.
  const verbe = /^(.{3,}?)(?:e|ee|es|ees|ez|ons|ait|aient)$/.exec(n)?.[1]; if (verbe && [verbe, verbe.replace(/^re/, '')].some(v => v.length > 2 && (rang.has(v + 'er') || existe.has(v + 'er')))) return null;
  let mieux = null, note = Infinity;
  const essayer = (m, d) => { const x = d + prix(rang.get(m), leo.has(m)) + (m[0] === n[0] ? 0 : 0.5); if (x < note) { note = x; mieux = m; } };
  const s = parSon.get(son(n)); if (s && s.length > 3 && (leo.has(s) || !noms.has(s))) essayer(s, 1.15);
  const max = n.length >= 7 ? 2 : 1;
  for (let k = Math.max(3, n.length - max); k <= n.length + max; k++) for (const m of parTaille[k] || []) {
    if (m[0] !== n[0] && m[1] !== n[1] && m[1] !== n[0]) continue; // le début d'un mot est rarement faux deux fois
    const d = distance(n, m); if (d > max) continue;
    if (d === 2 && (m[0] !== n[0] || !(leo.has(m) || rang.get(m) < 5000))) continue;
    // Deux lettres inversées, une lettre doublée ou oubliée : la faute de doigts la plus fréquente.
    const meme = n.length === k && [...n].sort().join() === [...m].sort().join(), double = n.replace(/(.)\1+/g, '$1') === m.replace(/(.)\1+/g, '$1');
    // Vers un prénom, une ville ou une marque : seulement si ce sont les mêmes lettres (« mraion » → « marion », mais « lionelo » reste).
    if (noms.has(m) && !leo.has(m) && !meme && !double) continue;
    essayer(m, d - (meme || double ? 0.7 : n.length < k ? 0.3 : 0));
  }
  // Un mot court ne se corrige que vers un mot très courant ou connu de Léo.
  // Un mot rare mais vrai, avec deux lettres inversées ou une lettre doublée : « pohtosynthese ».
  if (!mieux && n.length >= 6) for (let i = 0; i + 1 < n.length; i++) for (const x of [n.slice(0, i) + n[i + 1] + n[i] + n.slice(i + 2), n[i] === n[i + 1] ? n.slice(0, i) + n.slice(i + 1) : '']) if (existe.has(x)) return x;
  if (!mieux || n.length === 4 && !leo.has(mieux) && rang.get(mieux) > 3000) return null;
  return ecrit.get(mieux);
}

// « crepes » → « crêpes » : l'accent oublié revient quand le mot ne s'écrit jamais sans (« installes » reste : tu installes).
function accent(mot) {
  const { ecrit, exact, plusieurs } = charger(), m = mot.toLowerCase(); if (m.length < 4 || !/^[a-z]+$/.test(m) || exact.has(m) || plusieurs.has(m)) return null; // « resume » : résume ou résumé ? On ne choisit pas
  const e = ecrit.get(m); if (!e || e === m) return null;
  const sobre = /[^t]é(?:e?s?)$/.test(e) ? e.replace(/é(e?s?)$/, 'e$1') : e; // « il fige », pas « figé » ; « tu prepares » → « tu prépares »
  return sobre === m ? null : sobre;
}

// Ce qu'on ne touche jamais : guillemets, adresses, chemins, noms de fichiers, identifiants, clés, balises, commandes.
const INTACT = /«[^»]*»|"[^"]*"|“[^”]*”|`[^`]*`|\S*[@\\/_~#=<>{}|$]\S*|\S*\p{L}\.\p{L}\S*|\S*\d\S*/gu;
const sms = (m, avant, apres, majuscules) => {
  const n = nu(m), bon = SMS[n]; if (!bon || !majuscules && m !== m.toLowerCase()) return null;
  if (n === 'g') return /^(?:un|une|des|du|de|le|la|les|mon|ma|mes|besoin|pas|plus|trop|perdu|oubli|re[cç]u|fai|vu|tout|deja|jamais|envie|mal|rien)/.test(nu(apres)) && !/\d$/.test(avant) ? bon : null;
  if (n === 'pr' && /^(?:n|num|\d|$)/i.test(apres)) return null; // « la pr 45 »
  if (n === 'fr') return /^(?:peux|veux|sais|doi[st]|pour|a|de)$/.test(nu(avant)) ? bon : null; // « le site .fr »
  return bon;
};

const ARTICLE = /^(?:une?|l[ea]s?|des|du|m(?:on|a|es)|t(?:on|a|es)|s(?:on|a|es)|ces?|cette|nos|vos|leurs?|votre|notre)$/;
export function remettreAuPropre(texte) {
  const t = String(texte ?? '');
  // Un long texte collé (lettre, article, code) n'est pas une demande tapée à la main : on n'y touche pas.
  if (t.length < 4 || t.length > 500 || /\n.*\n.*\n/s.test(t)) return t;
  // Le texte d'un bouton (« document ab3xyz : oui, en ligne ») porte un code : une lettre changée, et ton oui irait ailleurs.
  if (/^\p{L}+ \S+ : \S/u.test(t)) return t;
  const garde = []; const s = t.replace(INTACT, x => { garde.push(x); return `\u0001${garde.length - 1}\u0002`; });
  const majuscules = s === s.toUpperCase() && /\p{L}{3}/u.test(s);
  const mots = [...s.matchAll(/\p{L}+/gu)], total = mots.length; if (!total) return t;
  let inconnus = 0, out = '', fin = 0; const change = [];
  for (const [i, x] of mots.entries()) {
    const m = x[0], avant = mots[i - 1]?.[0] || '', apres = s.slice(x.index + m.length).trimStart().match(/^[\p{L}\d]+/u)?.[0] || '';
    let bon = sms(m, avant, apres, majuscules);
    if (bon === null && /^[cC]$/.test(m) && /^(?:koi|quoi|kan|quand|qui|ki|ou|bon|pas|ca|le|la|un|une|combien|possible|normal|fini|cher|gratuit)$/.test(nu(apres)) && s[x.index + 1] === ' ') bon = 'c’est';
    if (bon === null) {
      // Un mot avec une majuscule au milieu de la phrase est un nom : « écris à Kouame ».
      const nom = !majuscules && m[0] !== m[0].toLowerCase() && (i > 0 && !/[.!?…:]\s*$/.test(s.slice(0, x.index)) || m.slice(1) !== m.slice(1).toLowerCase());
      const colle = !majuscules && /\p{Ll}\p{Lu}/u.test(m); // « lesCartes » : un nom de code
      bon = nom || colle ? null : corriger(m, { apresArticle: ARTICLE.test(nu(avant)) }); if (bon) inconnus++; else if (!nom && !colle) bon = accent(m);
    }
    if (bon) change.push([x.index, m, majuscules ? bon.toUpperCase() : m[0] !== m[0].toLowerCase() ? bon[0].toUpperCase() + bon.slice(1) : bon]);
  }
  // La moitié des mots inconnus : c'est une autre langue, pas des fautes.
  if (total >= 5 && inconnus > total * 0.6) return t;
  for (const [i, m, bon] of change) { out += s.slice(fin, i) + bon; fin = i + m.length; }
  return (out + s.slice(fin)).replace(/\u0001(\d+)\u0002/g, (_, k) => garde[k]);
}
