// L'auto-critique : avant d'envoyer une réponse, Léo la relit.
//  1. Contrôles gratuits (0 jeton) sur TOUTES les réponses : texte vide, « undefined », trous à remplir,
//     clé secrète, phrase répétée, anglais au lieu du français, leçon du carnet non respectée.
//  2. Pour les textes rédigés par un cerveau : s'il y a un problème, ou si le texte est long (lettre, post),
//     le cerveau le relit et le corrige une fois. Réglage : config.ia.autocritique = auto | toujours | jamais.
import { config, lireJson, ecrireJson } from './store.mjs';

const BUGS = /\b(undefined|NaN|null|\[object Object\])\b/;
const TROUS = /\[(nom|prénom|prenom|entreprise|date|poste|ville|xxx|à compléter|a completer|insérer|inserer)[^\]]*\]|\bXXX+\b|\bTODO\b|\{\{[^}]+\}\}|<[A-Z_]{3,}>/i;
const SECRET = /\b(sk-[\w-]{12,}|gsk_[\w]{12,}|nvapi-[\w-]{12,})\b/;
const ANGLAIS = /\b(the|and|you|your|with|this|that|have|will|please|thanks)\b/gi;
const FRANCAIS = /\b(le|la|les|de|des|et|tu|ton|ta|pour|avec|est|une|un|je|vous)\b/gi;

export function estJson(t) { const x = String(t || '').trim(); return /^[[{]/.test(x) && /[\]}]$/.test(x); }

// Ce qu'une leçon interdit : « jamais X », « pas de X », « ne … plus X », « sans X », « évite X »
function interdits(lecons) {
  const r = [];
  for (const l of lecons) {
    const m = /\b(?:jamais|pas de|pas d'|pas d’|plus de|sans|[ée]vite[rz]?)\s+(?:le |la |les |l'|l’|du |de |des |un |une )?([\wàâçéèêëîïôûùüÿœ-]{4,})/i.exec(l.texte);
    if (m) r.push({ mot: m[1].toLowerCase(), lecon: l.texte });
  }
  return r;
}

export function verifier(texte, { francais = true, lecons = [] } = {}) {
  let t = String(texte ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const problemes = [];
  if (!t) problemes.push('réponse vide');
  if (BUGS.test(t)) problemes.push('un bout de code (« undefined », « NaN »…) apparaît dans le texte');
  if (TROUS.test(t)) problemes.push('il reste des trous à remplir ([Nom], XXX…)');
  if (SECRET.test(t)) { problemes.push('une clé secrète apparaît : masquée'); t = t.replace(SECRET, '[clé masquée]'); }
  const phrases = t.split(/(?<=[.!?])\s+/).map(p => p.trim().toLowerCase()).filter(p => p.length > 25);
  if (phrases.length !== new Set(phrases).size) problemes.push('une phrase est répétée');
  if (francais && t.length > 80) { const en = (t.match(ANGLAIS) || []).length, fr = (t.match(FRANCAIS) || []).length; if (en > 4 && en > fr) problemes.push('le texte est en anglais au lieu du français'); }
  for (const x of interdits(lecons)) if (t.toLowerCase().includes(x.mot)) problemes.push(`ne respecte pas la leçon « ${x.lecon} »`);
  return { texte: t, problemes };
}

function compter(corrige) {
  const s = lireJson('critique.json', { relues: 0, corrigees: 0 });
  s.relues++; if (corrige) s.corrigees++;
  ecrireJson('critique.json', s);
}
export const stats = () => lireJson('critique.json', { relues: 0, corrigees: 0 });

// Relecture d'un texte rédigé par un cerveau. demander(consigne) -> texte corrigé (le même cerveau).
export async function relire(texte, consigne, demander, { lecons = [] } = {}) {
  if (estJson(texte)) return texte;                                   // une réponse technique (JSON) n'est jamais réécrite
  const mode = config().ia?.reflexion === 'approfondie' ? 'toujours' : config().ia?.autocritique || 'auto';
  const v = verifier(texte, { lecons });
  const long = v.texte.length > 600;
  if (mode === 'jamais' || (mode === 'auto' && !v.problemes.length && !long)) { compter(false); return v.texte; }
  const prompt = `Tu relis un texte avant qu'il soit envoyé à l'utilisateur. Corrige-le s'il le faut, sinon renvoie-le tel quel.
Vérifie : il répond bien à la demande ; il est en français simple et clair ; aucun fait inventé (chiffres, noms, promesses) ; aucun trou à remplir ; ton chaleureux et bref ; respecte les leçons.
${v.problemes.length ? `Problèmes déjà repérés : ${v.problemes.join(' ; ')}.\n` : ''}${lecons.length ? `Leçons : ${lecons.slice(0, 5).map(l => l.texte).join(' | ')}\n` : ''}Demande d'origine : ${String(consigne).slice(-1200)}
---
Texte à relire :
${v.texte}
---
Réponds UNIQUEMENT par le texte final, sans commentaire.`;
  try {
    const corrige = String(await demander(prompt) || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    // On garde la correction seulement si elle est saine : pas vide, pas tronquée, et pas pire.
    const v2 = verifier(corrige, { lecons });
    if (corrige && corrige.length > v.texte.length * .45 && v2.problemes.length <= v.problemes.length) { compter(corrige !== v.texte); return v2.texte; }
  } catch { /* le cerveau ne répond pas : on garde la première version nettoyée */ }
  compter(false);
  return v.texte;
}
