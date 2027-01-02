// La mémoire de Léo, gardée uniquement sur ta machine (~/.disleo) :
//  - conversations.json : ce que vous vous êtes dit (les 400 derniers échanges) ;
//  - lecons.json : le carnet de leçons. Une correction de ta part devient une leçon ;
//    Léo relit les leçons utiles avant chaque tâche qu'il confie à un cerveau, et les autres IA aussi (MCP).
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson } from './store.mjs';
import { normaliser } from './comprendre.mjs';
import { resserrer } from './lignes.mjs';

// Chargé à part (sessions.mjs importe ce fichier) pour éviter une boucle d'imports.
let sessions = null; import('./sessions.mjs').then(m => { sessions = m; }).catch(() => {});
const CONV = 'conversations.json', LECONS = 'lecons.json';
const MAX_CONV = 400, MAX_LECONS = 200;
const VIDES = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'et', 'ou', 'a', 'au', 'aux', 'en', 'je', 'tu', 'il', 'on', 'me', 'te', 'se', 'ce', 'ca', 'que', 'qui', 'pour', 'pas', 'ne', 'plus', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'est', 'sur', 'dans', 'avec', 'moi', 'toi']);
const mots = t => [...new Set(normaliser(String(t || '')).filter(m => m.length > 2 && !VIDES.has(m)))];
const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// ---------- Conversations ----------
export function conversations() { return lireJson(CONV, []); }
export function noter(moi, leo) {
  if (!String(moi || '').trim()) return;
  const l = conversations();
  l.push({ quand: new Date().toISOString(), moi: court(masquer(moi), 600), leo: court(masquer(leo), 900) });
  ecrireJson(CONV, l.slice(-MAX_CONV));
}
// On ne garde jamais une clé, un mot de passe, un code ni un numéro de carte ou d'IBAN dans la mémoire.
// Tout se fait en un seul passage (temps linéaire) : même un très long texte piégé ne bloque pas Léo.

// 1) Mots de passe et codes. On repère le mot-clé, puis, dans les 6 mots qui suivent, un séparateur
//    (« : », « = », « , », « est », « c'est », « is »). La valeur, c'est le texte entre guillemets s'il y en a,
//    sinon le mot suivant. Sans séparateur : le mot suivant seulement s'il contient un chiffre ou un symbole.
const RE_MOT_CLE = /(?<![\p{L}\p{N}_])(?:mots?[\s-]de[\s-]passe|mdp|password|passwd|pwd|code\s{1,3}(?:pin|secret|d['’]acc[eè]s|de\s{1,3}(?:(?:ma|la)\s{1,3})?carte)|pin|cvv|cvc)(?![\p{L}\p{N}_])/giu; // \s : un retour à la ligne ne cache rien à Léo
const SEP_MOTS = new Set(['est', "c'est", 'cest', 'is', 'etait', "c'etait"]);
// Mots d'aide ou mots courants : « mot de passe oublié », « le pin est bloqué », « mdp : je l'ai perdu ».
const AIDE = new Set(('oublie oubliee oublies perdu perdue bloque bloquee change changee expire expiree incorrect incorrecte faux fausse '
  + 'trop reinitialise reinitialisee invalide errone erronee refuse refusee vole pirate piratee compromis modifie nouveau nouvelle '
  + 'ancien ancienne faible fort forte robuste simple long longue court courte vide requis requise obligatoire necessaire demande '
  + 'different pareil identique secret prive personnel confidentiel correct correcte bon bonne mauvais valide accepte '
  + 'le la les l un une des de du d mon ma mes ton ta tes son sa ses notre votre leur je j tu il elle on nous vous ils elles '
  + 'et ou mais donc car pas ne n plus ca ce cela quoi ici dans sur en a au aux toujours encore deja bien tres qui que qu '
  + 'hier demain maintenant aussi alors svp stp actuel actuelle the a an my your not wrong forgotten lost expired').split(' '));
const UNITES = /^(caract[eè]res?|lettres?|chiffres?|signes?|fois|minutes?|heures?|jours?|mois|ans?|characters?|digits?)\b/i;
const OUVRE = '"«“', FERME = { '"': '"', '«': '»', '“': '”' };
const SEPARATEURS = ':=,';
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/’/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const estAide = v => { const n = norm(v); return !n || AIDE.has(n); };

function sauterBlancs(t, i) { let n = 0; while (i < t.length && /\s/.test(t[i]) && n < 6) { if (!/[\r\n]/.test(t[i])) n++; i++; } return n < 6 ? i : -1; }
function finMot(t, i) { let j = i; while (j < t.length && j - i < 200 && !/\s/.test(t[j]) && !SEPARATEURS.includes(t[j])) j++; return j; }
function finValeur(t, i) { let j = i; while (j < t.length && j - i < 200 && !/\s/.test(t[j])) j++; return j; }
// Une valeur entre guillemets qui commence en i (t[i] ouvre) : [début, fin] du contenu, ou null.
function entreGuillemets(t, i) {
  const f = FERME[t[i]]; let lignes = 0; // une valeur peut être coupée par un retour à la ligne, pas par deux
  for (let j = i + 1; j < t.length && j - i <= 200; j++) { if (t[j] === '\n' && ++lignes > 1) return null; if (t[j] === f || (f === '»' && t[j] === '"')) { let a = i + 1, b = j; while (a < b && /\s/.test(t[a])) a++; while (b > a && /\s/.test(t[b - 1])) b--; return b > a ? [a, b] : null; } }
  return null;
}
// Cherche, après le mot-clé (fin en i), la valeur à cacher : [début, fin] ou null.
// « libre » : mdp, password… où le mot suivant est presque toujours le secret, même sans chiffre.
function valeurApres(t, i, libre) {
  const apresCle = i;
  let vuSep = false, premier = null;
  for (let mots = 0; mots <= 6;) {
    const k = sauterBlancs(t, i); if (k < 0 || k >= t.length) break;
    const c = t[k];
    if (SEPARATEURS.includes(c)) { vuSep = true; i = k + 1; continue; }
    if (OUVRE.includes(c) && k > apresCle) { const g = entreGuillemets(t, k); if (g) return estAide(t.slice(...g)) ? null : g; }
    const j = finMot(t, k); if (j === k) { i = k + 1; mots++; continue; }
    const mot = t.slice(k, j), n = norm(mot);
    if (SEP_MOTS.has(n) && !/[.!?]$/.test(mot)) { vuSep = true; i = j; continue; }
    if (vuSep) {
      // La valeur : le mot entier jusqu'au prochain blanc (symboles compris).
      const fin = finValeur(t, k), v = t.slice(k, fin);
      if (estAide(v) || /^[ldjnc]['’]/i.test(v) && !/\d/.test(v)) return null;
      if (/^\d{1,3}[.,]?$/.test(v) && UNITES.test(t.slice(fin).trimStart())) return null;
      return [k, fin];
    }
    if (mots === 0) premier = [k, finValeur(t, k)];
    if (AIDE_STOP.has(n) || /[.!?]$/.test(mot)) break;
    i = j; mots++;
  }
  // Pas de séparateur : le mot qui suit directement le mot-clé, s'il a un chiffre ou un symbole (ou toujours, pour mdp).
  if (!premier) return null;
  const v = t.slice(...premier), net = v.replace(/[.,;:!?)»”"]+$/, '');
  if (estAide(v) || UNITES.test(t.slice(premier[1]).trimStart())) return null;
  if (/^[ldjnc]['’]/i.test(v) && !/\d/.test(v)) return null;
  const symbole = /\d|[^\p{L}'’-]/u.test(net);
  return (symbole && net.length >= 3) || (libre && net.length >= 3) ? premier : null;
}
// Ces mots d'aide arrêtent la recherche (« mot de passe oublié, comment faire ? »).
const AIDE_STOP = new Set(['oublie', 'oubliee', 'perdu', 'perdue', 'bloque', 'bloquee', 'change', 'changee', 'expire', 'expiree', 'incorrect', 'incorrecte',
  'faux', 'fausse', 'reinitialise', 'reinitialisee', 'invalide', 'errone', 'erronee', 'refuse', 'refusee', 'vole', 'pirate', 'piratee', 'compromis', 'modifie', 'trop']);
function masquerMotsDePasse(t) {
  let out = '', dernier = 0, m;
  RE_MOT_CLE.lastIndex = 0;
  while ((m = RE_MOT_CLE.exec(t))) {
    const fin = m.index + m[0].length;
    if (m.index < dernier) continue;
    const v = valeurApres(t, fin, /^(mdp|password|passwd|pwd)$/i.test(m[0]));
    if (!v) continue;
    out += t.slice(dernier, v[0]) + '[masqué]';
    dernier = v[1]; RE_MOT_CLE.lastIndex = v[1];
  }
  return out + t.slice(dernier);
}

// 2) Cartes : 13 à 19 chiffres (espaces, points ou tirets permis), seulement s'ils passent le contrôle de Luhn.
//    Pas après « + » ni commençant par « 00 » : c'est un téléphone international.
const RE_CARTE = /(?<![+\d])\d(?:[ .-]{0,2}\d){12,18}(?!\d)/g;
//    Coupée par des lignes : 16 chiffres qui commencent comme une carte (3 à 6, ou 2221 à 2720), ou 15 pour American Express (34, 37).
//    Un morceau d'une colonne de nombres n'est pas une carte : ni nombre juste avant, ni nombre juste après, sauf une date d'expiration ou les 3 chiffres du dos.
//    Trois lignes ou plus, un seul nombre par ligne, tous multiples de 25 (3500, 4500, 5000…) : des prix. Une vraie carte n'a cette forme qu'une fois sur 15 000 au plus.
const RE_CARTE_LIGNES = /(?<![+\d])(?:(?:[3-6]\d{3}|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)(?:[\s.-]{0,3}\d){12}|3[47]\d\d(?:[\s.-]{0,3}\d){11})(?!\d)/g;
const EXPIRE_AVANT = /(?<!\d)(?:0?[1-9]|1[0-2])\s?[/-]\s?(?:20)?\d{2}\s{1,3}$/, NOMBRE_AVANT = /\d\s{1,3}$/, NOMBRE_APRES = /^\s{1,3}\d/;
const DOS_OU_EXPIRE = /^\s{1,3}(?:(?:0?[1-9]|1[0-2])\s?[/-]\s?(?:20)?\d{2}(?!\d)|(?:0[1-9]|1[0-2])(?:2[6-9]|3\d)(?!\d)|\d{3}(?!\s{0,3}\d))/;
const PRIX = /^[1-9]\d*(?:\s*\n\s*[1-9]\d*){2,}$/;
function carteSurLignes(n, pos, t) {
  if (!/[^\d .-]/.test(n) || !luhn(n.replace(/\D/g, ''))) return false;
  const avant = t.slice(Math.max(0, pos - 14), pos), apres = t.slice(pos + n.length, pos + n.length + 14);
  if (NOMBRE_AVANT.test(avant) && !EXPIRE_AVANT.test(avant) || NOMBRE_APRES.test(apres) && !DOS_OU_EXPIRE.test(apres)) return false;
  return !PRIX.test(n) || !n.match(/\d+/g).every(b => b % 25 === 0);
}
function luhn(n) { let s = 0; for (let i = 0; i < n.length; i++) { let d = n.charCodeAt(n.length - 1 - i) - 48; if (i % 2) { d *= 2; if (d > 9) d -= 9; } s += d; } return s % 10 === 0; }

// 3) IBAN (majuscules ou minuscules, blocs de 4 ou blocs RIB comme « CM20 10005 00001 01234567890 12 »).
//    On cache s'il passe le contrôle « modulo 97 », ou s'il suit le mot IBAN ou RIB.
const RE_IBAN = /(?<![\p{L}\p{N}])[a-z]{2}\d{2}(?:\s?[a-z0-9]){11,30}(?![\p{L}\p{N}])/giu;
function ibanValide(s) {
  s = s.toUpperCase(); if (s.length < 15 || s.length > 34) return false;
  let r = 0; for (const c of s.slice(4) + s.slice(0, 4)) { const v = c >= 'A' ? String(c.charCodeAt(0) - 55) : c; for (const d of v) r = (r * 10 + +d) % 97; }
  return r === 1;
}
function masquerIban(t) {
  return t.replace(RE_IBAN, (x, pos) => {
    const annonce = /\b(iban|rib)\b[\s\S]{0,20}$/i.test(t.slice(Math.max(0, pos - 30), pos));
    // Le plus long morceau qui finit à la fin d'un bloc et qui est un IBAN valide ; le reste est rendu tel quel.
    for (let fin = x.length; fin >= 15; fin--) {
      if (fin < x.length && !/\s/.test(x[fin])) continue;
      const morceau = x.slice(0, fin), brut = morceau.replace(/\s/g, '');
      if (ibanValide(brut)) return '[IBAN masqué]' + x.slice(fin);
    }
    // Après « IBAN » ou « RIB », on cache même un IBAN mal recopié (sans les mots qui le suivent).
    const m = annonce && /^\S+(?:\s\S*\d\S*)*/.exec(x);
    return m && m[0].replace(/\s/g, '').length >= 15 ? '[IBAN masqué]' + x.slice(m[0].length) : x;
  });
}

function masquerLu(t) {
  for (let k = 0; k < 3; k++) { const m = masquerIban(t); if (m === t) break; t = m; } // deux IBAN qui se suivent : le premier passage avale le début du second
  t = t.replace(RE_CARTE_LIGNES, (n, pos, tout) => (carteSurLignes(n, pos, tout) ? '[carte masquée]' : n));
  t = t.replace(RE_CARTE, n => { const d = n.replace(/\D/g, ''); return !n.startsWith('00') && luhn(d) ? '[carte masquée]' : n; });
  return masquerMotsDePasse(t);
}
// Un secret coupé (« mon mot \nde passe », lignes vides, caractères invisibles) ne se voit que dans une copie resserrée. Elle n'est gardée que si
// elle en montre un de plus : sinon ton texte ne bouge pas (lignes vides, code et ses espaces au début des lignes).
export function masquerSecrets(t) {
  t = masquerLu(String(t || ''));
  const serre = resserrer(t); if (serre === t) return t;
  const m = masquerLu(serre); return m === serre ? t : m;
}
export function masquer(t) {
  return masquerSecrets(String(t || '').replace(/(recherche\s+ollama\s*:?\s*)[\w.-]{16,}/giu, '$1[clé masquée]').replace(/\b(sk-[\w-]{8,}|gsk_[\w]{8,}|nvapi-[\w-]{8,}|freellmapi-[\w-]{16,}|[a-f0-9]{32}\.[\w-]{8,}|AIza[\w-]{20,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|hf_\w{20,}|AKIA[0-9A-Z]{16}|xox[abprs]-[\w-]{10,})\b/gi, '[clé masquée]'));
}
function score(cible, motsQ) { const m = new Set(mots(cible)); return motsQ.reduce((s, x) => s + (m.has(x) ? 1 : 0), 0); }
export function rechercherConversations(question, max = 5) {
  const q = mots(question); if (!q.length) return [];
  return conversations().map((e, i) => ({ e, s: score(e.moi + ' ' + e.leo, q) + i / 1e5 })).filter(x => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, max).map(x => x.e);
}

// ---------- Carnet de leçons ----------
export function lecons() { return lireJson(LECONS, []); }
export function ajouterLecon(texte, { source = 'toi', sujet = '' } = {}) {
  const t = court(masquer(texte), 300);
  if (t.length < 4) throw new Error('Leçon trop courte.');
  const l = lecons();
  const m = mots(t);
  // déjà dans le carnet (même idée) : on la renforce au lieu de la doubler
  const proche = l.find(x => { const k = mots(x.texte); const commun = k.filter(w => m.includes(w)).length; return commun >= Math.max(3, Math.min(k.length, m.length) * .7); });
  if (proche) { proche.fois = (proche.fois || 1) + 1; proche.maj = new Date().toISOString(); ecrireJson(LECONS, l); return proche; }
  const n = { id: randomUUID().slice(0, 8), texte: t, source, sujet: court(sujet, 60), quand: new Date().toISOString(), fois: 1, relue: 0 };
  l.unshift(n);
  ecrireJson(LECONS, l.slice(0, MAX_LECONS));
  return n;
}
export function oublierLecon(idOuNumero) {
  const l = lecons();
  const i = /^\d+$/.test(String(idOuNumero)) ? Number(idOuNumero) - 1 : l.findIndex(x => x.id === idOuNumero);
  if (i < 0 || i >= l.length) return null;
  const [x] = l.splice(i, 1); ecrireJson(LECONS, l); return x;
}

// Une phrase de l'utilisateur est-elle une correction ou une consigne à retenir ? Renvoie la leçon, ou null.
const RETIENS = /^\s*(retiens|souviens-toi|n.?oublie (pas|jamais)|note bien|rappelle-toi|à l.?avenir|a l.?avenir|dor[ée]navant|d[ée]sormais|la prochaine fois)\s*(que|qu.|:|,)?\s*/i;
const CORRIGE = /^\s*(non[ ,!.]+(tu|il faut|c.?est|je (veux|pr[ée]f[eè]re))|c.?est faux|pas comme [çc]a|tu t.?es tromp[ée]|erreur|je t.?ai d[ée]j[àa] dit|arr[êe]te de|ne fais plus|ne (me )?propose plus|jamais [çc]a|plut[ôo]t)\b/i;
export function detecterLecon(message) {
  const t = String(message || '').trim();
  if (t.length < 8 || t.length > 400) return null;
  if (RETIENS.test(t) && /^(?:.{0,3}|[çc]a|cela|mon|mes|notre|quoi|je|que je|ceci|[çc]a sur moi|une? (?:truc|chose|info)(?: sur moi)?|bien)?[\s:.…!\p{Extended_Pictographic}]*$/iu.test(t.replace(RETIENS, ''))) return null; // « retiens ça : » : la suite arrive
  if (RETIENS.test(t)) return { texte: t.replace(RETIENS, '').replace(/^./, c => c.toUpperCase()), source: 'toi' };
  if (CORRIGE.test(t) && t.split(/\s+/).length >= 4) return { texte: t, source: 'correction' };
  return null;
}

// ---------- Ce que Léo relit avant une tâche ----------
// Compact : quelques leçons utiles et les derniers échanges, jamais plus de ~1 200 caractères (économie de jetons).
// sansDerniers : l'échange en cours est déjà dans la consigne (reflexion.mjs) ; le redire le ferait lire deux fois au cerveau.
export function contexte(tache = '', { echanges = 4, max = 1200, sansDerniers = false } = {}) {
  const q = mots(tache);
  const l = lecons();
  const utiles = l.map((x, i) => ({ x, s: score(x.texte + ' ' + x.sujet, q) * 3 + (x.fois || 1) + (l.length - i) / l.length })).sort((a, b) => b.s - a.s).slice(0, 6).map(y => y.x);
  if (utiles.length) { for (const x of utiles) x.relue = (x.relue || 0) + 1; ecrireJson(LECONS, l); }
  let txt = '';
  if (utiles.length) txt += 'Ce que l’utilisateur m’a demandé de retenir (à respecter) :\n' + utiles.map(x => '- ' + x.texte).join('\n') + '\n';
  // La discussion en cours et les anciennes discussions sur le même sujet : il n'a jamais à réexpliquer un travail.
  let session = '';
  try { session = sessions?.contexteSession(tache, undefined, { sansDerniers }) || ''; } catch {}
  if (session) return (txt + session).slice(0, max + 3200);
  const recents = conversations().slice(-echanges), dits = new Set((sansDerniers ? conversations().slice(-8) : recents).map(e => e.quand + e.moi)); // déjà dits : jamais deux fois
  const anciens = q.length ? rechercherConversations(tache, 2).filter(e => !dits.has(e.quand + e.moi)) : [];
  const fil = [...anciens, ...(sansDerniers ? [] : recents)];
  if (fil.length) txt += 'Échanges utiles :\n' + fil.map(e => `- Lui : ${court(e.moi, 160)} | Léo : ${court(e.leo, 160)}`).join('\n') + '\n';
  return txt.slice(0, max);
}

export function texteLecons() {
  const l = lecons();
  return l.length ? l.slice(0, 30).map((x, i) => `${i + 1}. ${x.texte}${x.fois > 1 ? ` (rappelé ${x.fois} fois)` : ''}`).join('\n') : 'Le carnet de leçons est vide pour l’instant.';
}
