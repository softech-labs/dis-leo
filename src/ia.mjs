// L'IA est optionnelle. Léo n'est lié à aucun moteur : il détecte celui qui tourne sur ta machine.
//   auto       : cherche un moteur local (Ollama, LM Studio, Jan, llama.cpp) — gratuit, hors ligne
//   aucune     : 0 jeton, règles seulement
//   workers-ai : quota gratuit quotidien Cloudflare (PC éteint possible)
// Tous ces moteurs locaux parlent la même langue (API compatible OpenAI) : un seul code pour tous.
import { config, lireJson, ecrireJson } from './store.mjs';

// Cerveaux EN LIGNE : rien à télécharger. Il faut juste une clé gratuite, créée par toi
// (Léo ne crée jamais de compte à ta place). La clé reste dans ~/.mandat/cles.json, sur ton PC.
export const EN_LIGNE = [
  { id: 'openrouter', nom: 'OpenRouter (Qwen et autres, modèles gratuits)', url: 'https://openrouter.ai/api/v1', pageCle: 'https://openrouter.ai/settings/keys', prix: 'gratuit (modèles « :free », nombre de demandes limité par jour)', prefixe: /^sk-or-/,
    choisir: ids => ids.filter(i => i.endsWith(':free')).sort((a, b) => /qwen/i.test(b) - /qwen/i.test(a))[0] },
  { id: 'groq', nom: 'Groq (très rapide)', url: 'https://api.groq.com/openai/v1', pageCle: 'https://console.groq.com/keys', prix: 'gratuit avec limites', prefixe: /^gsk_/,
    choisir: ids => ids.find(i => /qwen/i.test(i)) || ids.find(i => /llama-3\.3-70b/i.test(i)) || ids.find(i => /llama/i.test(i)) },
  { id: 'qwen', nom: 'Qwen officiel (Alibaba Model Studio)', url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', pageCle: 'https://www.alibabacloud.com/en/product/modelstudio', prix: 'quota gratuit à l’inscription, puis payant (c’est toi qui paies)', prefixe: /^sk-(?!or-)/,
    choisir: ids => ids.find(i => i === 'qwen-plus') || ids.find(i => /^qwen/i.test(i)) },
];
const cles = () => lireJson('cles.json', {});
export const deviner = cle => EN_LIGNE.find(f => f.prefixe.test(String(cle).trim()));

// Vérifie la clé auprès du service, choisit le meilleur modèle gratuit, et la garde.
export async function enregistrerCle(cle, id) {
  cle = String(cle || '').trim();
  const f = id ? EN_LIGNE.find(x => x.id === id) : deviner(cle);
  if (!f) throw new Error('Je ne reconnais pas cette clé. Dis-moi de quel service elle vient : OpenRouter, Groq ou Qwen.');
  const r = await fetch(f.url + '/models', { headers: { Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(15000) });
  if (r.status === 401 || r.status === 403) throw new Error(`${f.nom} refuse cette clé : vérifie que tu l’as copiée en entier.`);
  if (!r.ok) throw new Error(`${f.nom} ne répond pas (${r.status}). Réessaie plus tard.`);
  const ids = ((await r.json()).data || []).map(x => x.id);
  const modele = f.choisir(ids) || ids[0];
  if (!modele) throw new Error(`${f.nom} ne propose aucun modèle utilisable avec cette clé.`);
  const c = cles(); c[f.id] = { cle, modele, ajoute: new Date().toISOString() }; ecrireJson('cles.json', c);
  detecte = null;
  return { fournisseur: f, modele };
}
export function oublierCle(id) { const c = cles(); delete c[id]; ecrireJson('cles.json', c); detecte = null; }

export function moteurEnLigne() {
  const c = cles();
  const f = EN_LIGNE.find(x => c[x.id]?.cle);
  return f ? { nom: f.nom, url: f.url, modele: c[f.id].modele, cle: c[f.id].cle, enLigne: true, id: f.id } : null;
}

// Le cerveau que Léo utilise maintenant : local s'il tourne (gratuit, privé, hors ligne), sinon en ligne.
export async function cerveau() {
  const { ia } = config();
  if (ia.fournisseur === 'aucune') return null;
  const local = await moteurLocal();
  const ligne = moteurEnLigne();
  if (ia.priorite === 'en-ligne' && ligne) return ligne;
  return local || ligne;
}

// Ce que Léo sait utiliser en ligne, et ce qui doit rester sur ta machine.
export async function etatCerveaux() {
  const c = cles();
  return { local: await moteurLocal(), enLigne: EN_LIGNE.map(f => ({ id: f.id, nom: f.nom, prix: f.prix, pageCle: f.pageCle, branche: !!c[f.id], modele: c[f.id]?.modele })) };
}

export const MOTEURS = [
  { nom: 'Ollama', url: 'http://127.0.0.1:11434/v1' },
  { nom: 'LM Studio', url: 'http://127.0.0.1:1234/v1' },
  { nom: 'Jan', url: 'http://127.0.0.1:1337/v1' },
  { nom: 'llama.cpp', url: 'http://127.0.0.1:8080/v1' },
];

let detecte = null;
export async function moteurLocal({ force = false } = {}) {
  if (!force && detecte && Date.now() - detecte.t < 60_000) return detecte.m;
  const { ia } = config();
  const candidats = ia.url ? [{ nom: ia.nom || 'moteur configuré', url: ia.url }, ...MOTEURS] : MOTEURS;
  let m = null;
  for (const c of candidats) {
    try {
      const r = await fetch(c.url + '/models', { signal: AbortSignal.timeout(700) });
      if (!r.ok) continue;
      const modeles = ((await r.json()).data || []).map(x => x.id);
      if (!modeles.length) continue;
      const prefere = ia.modele && modeles.find(x => x.includes(ia.modele));
      m = { ...c, modeles, modele: prefere || modeles.find(x => /qwen/i.test(x)) || modeles[0] };
      break;
    } catch { /* pas lancé : suivant */ }
  }
  detecte = { m, t: Date.now() };
  return m;
}

export async function rediger(consigne, { repli } = {}) {
  const { ia } = config();
  try {
    if (ia.fournisseur !== 'aucune' && ia.fournisseur !== 'workers-ai') {
      const m = await cerveau();
      if (m) {
        const r = await fetch(m.url + '/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json', ...(m.cle ? { Authorization: `Bearer ${m.cle}`, 'HTTP-Referer': 'https://dis-leo.local', 'X-Title': 'Dis Leo' } : {}) },
          body: JSON.stringify({ model: m.modele, messages: [{ role: 'user', content: consigne }], temperature: 0.4 }),
          signal: AbortSignal.timeout(120_000),
        });
        if (r.ok) return (await r.json()).choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, '').trim() || repli;
      }
    }
    if (ia.fournisseur === 'workers-ai' && ia.compte && process.env.CLOUDFLARE_API_TOKEN) {
      const modele = ia.modele || '@cf/qwen/qwen3-30b-a3b-fp8';
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ia.compte}/ai/run/${modele}`, {
        method: 'POST', headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` },
        body: JSON.stringify({ messages: [{ role: 'user', content: consigne }] }),
      });
      if (r.ok) return (await r.json()).result?.response?.trim() || repli;
    }
  } catch { /* hors ligne ou mal configuré : repli sans IA */ }
  return repli;
}
