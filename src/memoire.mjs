// La mémoire de Léo, gardée uniquement sur ta machine (~/.disleo) :
//  - conversations.json : ce que vous vous êtes dit (les 400 derniers échanges) ;
//  - lecons.json : le carnet de leçons. Une correction de ta part devient une leçon ;
//    Léo relit les leçons utiles avant chaque tâche qu'il confie à un cerveau, et les autres IA aussi (MCP).
import { randomUUID } from 'node:crypto';
import { lireJson, ecrireJson } from './store.mjs';
import { normaliser } from './comprendre.mjs';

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
// « mot de passe gmail c'est X », « mdp: X », « code pin est X » : on cache X (pas seulement le mot qui suit).
const MOT = String.raw`(?:mots?[ -]de[ -]passe|mdp|password|passwd|pwd|code(?:\s+(?:pin|secret|d.acc[eè]s|de\s+(?:ma\s+|la\s+)?carte))|pin|cvv|cvc)`;
const RE_MDP = new RegExp(String.raw`\b(${MOT})((?:\s+[\wÀ-ÿ'’.-]+){0,3}?)(\s*(?:[:=]|\b(?:est|c.?est)\b)\s*|\s*[:=]?\s+(?=\S*\d))(["«“]\s*)?((?<=["«“]\s*)[^"»”]+|[^\s"»”]+)`, 'gi');
const RE_IBAN = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g;
// 13 à 19 chiffres (espaces ou tirets permis). Pas après « + » ni commençant par « 00 » : c'est un téléphone international.
const RE_CARTE = /(?<![+\d])\d(?:[ -]?\d){12,18}(?!\d)/g;
export function masquerSecrets(t) {
  return String(t || '').replace(RE_IBAN, '[IBAN masqué]')
    .replace(RE_CARTE, n => n.startsWith('00') ? n : '[carte masquée]')
    .replace(RE_MDP, (_, m, mi, l) => `${m}${mi}${l}[masqué]`);
}
export function masquer(t) {
  return masquerSecrets(String(t || '').replace(/\b(sk-[\w-]{8,}|gsk_[\w]{8,}|nvapi-[\w-]{8,}|[a-f0-9]{32}\.[\w]{8,})\b/gi, '[clé masquée]'));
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
  if (RETIENS.test(t)) return { texte: t.replace(RETIENS, '').replace(/^./, c => c.toUpperCase()), source: 'toi' };
  if (CORRIGE.test(t) && t.split(/\s+/).length >= 4) return { texte: t, source: 'correction' };
  return null;
}

// ---------- Ce que Léo relit avant une tâche ----------
// Compact : quelques leçons utiles et les derniers échanges, jamais plus de ~1 200 caractères (économie de jetons).
export function contexte(tache = '', { echanges = 4, max = 1200 } = {}) {
  const q = mots(tache);
  const l = lecons();
  const utiles = l.map((x, i) => ({ x, s: score(x.texte + ' ' + x.sujet, q) * 3 + (x.fois || 1) + (l.length - i) / l.length })).sort((a, b) => b.s - a.s).slice(0, 6).map(y => y.x);
  if (utiles.length) { for (const x of utiles) x.relue = (x.relue || 0) + 1; ecrireJson(LECONS, l); }
  let txt = '';
  if (utiles.length) txt += 'Ce que l’utilisateur m’a demandé de retenir (à respecter) :\n' + utiles.map(x => '- ' + x.texte).join('\n') + '\n';
  // La discussion en cours et les anciennes discussions sur le même sujet : il n'a jamais à réexpliquer un travail.
  let session = '';
  try { session = sessions?.contexteSession(tache) || ''; } catch {}
  if (session) return (txt + session).slice(0, max + 3200);
  const recents = conversations().slice(-echanges);
  const anciens = q.length ? rechercherConversations(tache, 2).filter(e => !recents.includes(e)) : [];
  const fil = [...anciens, ...recents];
  if (fil.length) txt += 'Échanges utiles :\n' + fil.map(e => `- Lui : ${court(e.moi, 160)} | Léo : ${court(e.leo, 160)}`).join('\n') + '\n';
  return txt.slice(0, max);
}

export function texteLecons() {
  const l = lecons();
  return l.length ? l.slice(0, 30).map((x, i) => `${i + 1}. ${x.texte}${x.fois > 1 ? ` (rappelé ${x.fois} fois)` : ''}`).join('\n') : 'Le carnet de leçons est vide pour l’instant.';
}
