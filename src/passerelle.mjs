// FreeLLMAPI (https://github.com/tashfeenahmed/freellmapi, licence MIT) : une application à part, installée par l'utilisateur, qui
// réunit les offres gratuites de beaucoup d'IA derrière une seule adresse. Léo ne contient pas son code : il lui parle, c'est tout.
//
// ATTENTION : son adresse est sur le PC (127.0.0.1), mais les textes repartent EN LIGNE, chez des services que Léo ne choisit pas.
// Elle n'est donc JAMAIS un cerveau « sur ton PC », et elle ne reçoit jamais un document, une donnée personnelle ou la mémoire (voir ia.mjs).
import { existsSync, statSync } from 'node:fs';
import { lireJson } from './store.mjs';

export const ID = 'freellmapi', NOM = 'FreeLLMAPI';
// L'application Windows ouvre la porte 31415 (ou une des suivantes si elle est prise) ; l'installation « serveur » ouvre la 3001.
export const PORTES = [31415, 31416, 31417, 31418, 31419, 3001];
export const MAGASIN = 'https://apps.microsoft.com/detail/9PBN6G8K2B7F', TELECHARGER = 'https://github.com/tashfeenahmed/freellmapi/releases/latest';

const surCePc = url => { try { return ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname.toLowerCase()); } catch { return false; } };
// Est-ce bien FreeLLMAPI qui répond là ? Sa fiche publique porte son nom, et se lit sans clé : la clé n'est jamais
// envoyée à un autre programme qui aurait pris la même porte.
export async function estElle(url, attente = 3000) {
  if (!surCePc(url)) return false;
  try {
    const r = await fetch(`${url}/openapi.json`, { signal: AbortSignal.timeout(attente), redirect: 'error' });
    return r.ok && (await r.json())?.info?.title === NOM;
  } catch { return false; }
}
// L'adresse de l'application si elle est ouverte (« http://127.0.0.1:31415/v1 »), sinon null. La dernière adresse connue d'abord.
export async function trouver({ portes = PORTES, attente } = {}) {
  const connue = lireJson('cles.json', {})[ID]?.url;
  if (connue && await estElle(connue, attente)) return connue;
  const urls = portes.map(p => `http://127.0.0.1:${p}/v1`), vues = await Promise.all(urls.map(u => estElle(u, attente)));
  return urls[vues.indexOf(true)] || null;
}

// Les « modèles » qui sont en fait des aiguillages de FreeLLMAPI (auto, fusion, noms de Claude) : pas de vraies IA.
const AIGUILLAGE = /^(auto(:.*)?|fusion|claude-.*)$/i;
// Ce que l'application peut vraiment faire maintenant : ses IA branchées, et la taille de texte qu'elle accepte.
export async function catalogue(url, cle, attente = 10_000) {
  const r = await fetch(`${url}/models?available=true`, { headers: { Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(attente), redirect: 'error' });
  if (r.status === 401 || r.status === 403) throw new Error('FreeLLMAPI refuse cette clé. Dans l’application, clique sur « Copier la clé », puis recolle-la ici.');
  if (!r.ok) throw new Error(`FreeLLMAPI ne répond pas bien (${r.status}). Ferme l’application, rouvre-la, puis réessaie.`);
  const tous = (await r.json()).data || [];
  const fenetre = Number(tous.find(m => m.id === 'auto')?.context_window) || 0;
  return { ids: tous.map(m => m.id).filter(Boolean), ias: tous.filter(m => m.id && !AIGUILLAGE.test(m.id) && m.available !== false), fenetre };
}
// Les formes de secrets d'un projet (en plus de celles que memoire.masquer connaît), les e-mails et les téléphones. Chaque motif est borné :
// un long texte collé ne doit pas bloquer Léo.
export const sansSecrets = t => String(t || '')
  .replace(/-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,40}PRIVATE KEY-----|$)/g, '[clé masquée]').replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, '[clé masquée]')
  .replace(/\b(?:(?:sk|pk|rk|whsec)_(?:live_|test_)?\w{10,}|glpat-[\w-]{10,}|npm_\w{20,}|SG\.[\w.-]{20,}|hooks\.slack\.com\/services\/[\w/]+)/g, '[clé masquée]')
  .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]{8,}/gi, '$1 [masqué]').replace(/\b([a-z][a-z\d+.-]{0,20}:\/\/)[^\s:/@"'<>]{0,100}:[^\s"'<>]{1,200}@/gi, '$1[masqué]@')
  .replace(/((?:key|token|secret|password|passwd|pwd|mot de passe)\w{0,30}["']?[ \t]{0,3}[:=][ \t]{0,3})(?:"[^"\n]{4,300}"|'[^'\n]{4,300}'|[^\s"'`]{6,300})/gi, '$1[masqué]')
  .replace(/(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,10}/g, '[e-mail masqué]').replace(/(?<![\w.])(?:(?:\+\d{1,3}|0\d)(?:[ .-]?\d{2,3}){3,5}|[62](?:[ .-]?\d){8})(?![\w.])/g, '[téléphone masqué]');

// Un vrai essai, une petite question : { ok, qui, lent } (« groq », d'après l'en-tête que FreeLLMAPI ajoute à chaque réponse).
export async function essayer(url, cle, attente = 45_000) {
  try {
    const r = await fetch(`${url}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(attente), redirect: 'error',
      body: JSON.stringify({ model: 'auto:fast', messages: [{ role: 'user', content: 'Réponds juste : ok' }], max_tokens: 200 }) });
    const qui = String(r.headers.get('x-routed-via') || '').split('/')[0].replace(/[^\w .-]/g, '').slice(0, 40);
    return { ok: r.ok && !!(await r.json())?.choices?.[0]?.message, qui };
  } catch (e) { return { ok: false, qui: '', lent: e?.name === 'TimeoutError' }; }
}
// Elle essaie ses IA l'une après l'autre, et peut attendre 3 minutes celle qui ne répond pas avant de passer à la suivante.
export const ATTENTE_MS = 240_000, PLUS_VITE = 'Dans FreeLLMAPI, page « Modèles », « Stratégie de routage », choisis « Le plus rapide ».';
export const VIDE = 'FreeLLMAPI est ouvert et ta clé est bonne, mais aucune IA n’est encore branchée dedans. Dans l’application, page « Clés », ajoute au moins une clé gratuite (Groq est la plus rapide à créer), puis recolle la clé de FreeLLMAPI ici.';

// Prête à servir : { url, cle, ias, fenetre }, ou { souci: 'cle' | 'fermee' | 'vide' | 'refus', texte }.
export async function prete(options = {}) {
  const cle = lireJson('cles.json', {})[ID]?.cle;
  if (!cle) return { souci: 'cle', texte: 'FreeLLMAPI n’est pas encore branché à Léo. Dans Léo, écris « branche freellmapi » : je te guide.' };
  const url = await trouver(options);
  if (!url) return { souci: 'fermee', texte: 'FreeLLMAPI est fermé. Ouvre l’application FreeLLMAPI.' };
  try {
    const c = await catalogue(url, cle);
    return c.ias.length ? { url, cle, ...c } : { souci: 'vide', texte: VIDE };
  } catch (e) { return { souci: 'refus', texte: /FreeLLMAPI/.test(e.message) ? e.message : 'FreeLLMAPI ne répond pas. Ferme l’application, rouvre-la, puis réessaie.' }; }
}

// ---------- L'équipe gratuite ----------
// Chaque rôle prend une famille d'IA différente quand c'est possible : celle qui relit n'est pas celle qui a écrit.
const famille = id => (/(qwen|deepseek|kimi|glm|nemotron|gpt-oss|llama|mistral|devstral|codestral|gemini|gemma|minimax|command)/i.exec(id)?.[1] || String(id).split(/[/:-]/)[0]).toLowerCase().replace(/devstral|codestral/, 'mistral');
const petite = id => /(?:^|[^\d.])(?:[1-9]|1\d)b\b|nano|mini(?!max)|tiny|lite|embed|whisper|tts|guard|image|ocr/i.test(id);
export function choisirEquipe(ias = []) {
  const outils = ias.filter(m => m.supports_tools !== false && !(Array.isArray(m.supported_parameters) && !m.supported_parameters.includes('tools')));
  const libres = (outils.length ? outils : ias).map(m => m.id).filter(id => !petite(id)), prises = new Set();
  const prendre = (motifs, repli) => {
    for (const re of motifs) { const id = libres.find(x => re.test(x) && !prises.has(famille(x))); if (id) { prises.add(famille(id)); return id; } }
    return repli;
  };
  const code = prendre([/qwen.*coder/i, /devstral|codestral/i, /kimi/i, /deepseek/i, /glm/i, /gpt-oss-120b/i, /qwen/i], 'auto:smart');
  const relire = prendre([/deepseek/i, /glm/i, /kimi/i, /nemotron/i, /gpt-oss-120b/i, /qwen/i, /llama/i, /gemini/i, /mistral/i], 'auto:smart');
  return { chef: 'auto', explorer: 'auto:fast', code, relire };
}

// ---------- Claude Code, branché sur les IA gratuites ----------
// Seulement dans l'environnement du programme lancé : jamais dans Windows, jamais dans les réglages de Claude Code.
// Les accès personnels à Claude (clé, jeton, autre fournisseur) sont retirés : ils ne partent pas chez FreeLLMAPI.
const A_RETIRER = /^(ANTHROPIC_.*|CLAUDECODE|CLAUDE_CODE_(OAUTH_.*|USE_(ANTHROPIC_AWS|ANTHROPIC_GOOGLE_CLOUD|BEDROCK|VERTEX|FOUNDRY|MANTLE)|SKIP_.*_AUTH|ENTRYPOINT|SSE_PORT|SESSION_.*|SUBAGENT_MODEL.*|AUTO_MODE_SERVER|AUTO_COMPACT_WINDOW|ENABLE_GATEWAY_MODEL_DISCOVERY)|FREELLMAPI_API_KEY)$/i;
const propre = env => Object.fromEntries(Object.entries(env).filter(([k]) => !A_RETIRER.test(k)));
const sansMandataire = env => { const c = Object.keys(env).find(k => /^no_proxy$/i.test(k)) || 'NO_PROXY'; return { [c]: [env[c], '127.0.0.1', 'localhost'].filter(Boolean).join(',') }; };
export function envClaude({ url, cle, fenetre = 0, equipe = choisirEquipe() }, env = process.env) {
  const e = propre(env);
  return { ...e, ...sansMandataire(e),
    ANTHROPIC_BASE_URL: url.replace(/\/v1$/, ''), ANTHROPIC_AUTH_TOKEN: cle, ANTHROPIC_MODEL: equipe.chef,
    // « opus », « sonnet », « haiku » dans les équipes d'un projet (.claude/agents) deviennent des IA gratuites différentes.
    ANTHROPIC_DEFAULT_OPUS_MODEL: equipe.relire, ANTHROPIC_DEFAULT_FABLE_MODEL: equipe.relire, ANTHROPIC_DEFAULT_SONNET_MODEL: equipe.code, ANTHROPIC_DEFAULT_HAIKU_MODEL: equipe.explorer,
    CLAUDE_CODE_AUTO_MODE_SERVER: '0', CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    ...(fenetre >= 100_000 ? { CLAUDE_CODE_AUTO_COMPACT_WINDOW: String(fenetre) } : {}) };
}
export const estUnDossier = d => { try { return existsSync(d) && statSync(d).isDirectory(); } catch { return false; } };
