// L'IA est optionnelle. Léo n'est lié à aucun moteur : il détecte celui qui tourne sur ta machine.
//   auto       : cherche un moteur local (Ollama, LM Studio, Jan, llama.cpp) — gratuit, hors ligne
//   aucune     : 0 jeton, règles seulement
//   workers-ai : quota gratuit quotidien Cloudflare (PC éteint possible)
// Tous ces moteurs locaux parlent la même langue (API compatible OpenAI) : un seul code pour tous.
import { config, lireJson, ecrireJson } from './store.mjs';
import { noterErreur, estErreurReseau } from './journal.mjs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { lecteurSSE, fluxEnCours, verifierArret, estArret, erreurArret, signalEnCours, sansPensee } from './flux.mjs';
import { sansSilence, envoyerDirect, cerveauImpose } from './cerveau-direct.mjs';
import * as Passerelle from './passerelle.mjs';
import { laisserLaPlace } from './cerveau-fond.mjs';
import { tenir, fenetre, garderEnTete } from './fenetre.mjs';
export { avecCerveau, cerveauImpose } from './cerveau-direct.mjs';

// Le signal de la demande en cours (« Arrêter » coupe aussi un appel sans flux, une relecture…), avec un délai maximum.
const signalPour = (ms = attenteMax()) => { const s = signalEnCours(); return s ? AbortSignal.any([s, AbortSignal.timeout(ms)]) : undefined; };

// Pour le journal : un problème de réseau devient un message clair en français.
const pourJournal = e => estErreurReseau(e) ? new Error('Pas de connexion à l’IA (réseau)') : e;

// Cerveaux EN LIGNE : rien à télécharger. Il faut juste une clé, créée par toi
// (Léo ne crée jamais de compte à ta place). Les clés restent dans ~/.disleo/cles.json, sur ton PC.
// Plusieurs cerveaux peuvent être branchés : si l'un est épuisé ou en panne, Léo passe au suivant.
const parTache = (ids, motifs) => { for (const m of motifs) { const t = ids.find(i => m.test(i)); if (t) return t; } return null; };
export const EN_LIGNE = [
  { id: 'openrouter', nom: 'OpenRouter', marque: 'Qwen, DeepSeek, Kimi, GLM, Nemotron… (un seul compte)', chinois: true, prix: 'gratuit', quota: '50 questions par jour (1 000 si tu recharges 10 $ une fois)',
    tarif: { mode: 'gratuit', recharge: 10, apresRecharge: '1 000 questions gratuites par jour' },
    forces: 'un seul compte donne accès à beaucoup de cerveaux, dont les meilleurs chinois gratuits ; Léo choisit le bon selon la tâche', limites: 'les modèles gratuits changent souvent ; 50 questions par jour',
    url: 'https://openrouter.ai/api/v1', site: 'https://openrouter.ai', pageCle: 'https://openrouter.ai/settings/keys', prefixe: /^sk-or-/, exemple: 'sk-or-v1-…',
    // La liste gratuite change souvent : chinois d'abord, puis les grands modèles connus, sinon le routeur gratuit.
    choisir: ids => { const f = ids.filter(i => i.endsWith(':free')); const connus = [/gemma-4-31b/i, /nemotron/i, /llama-?4|llama-3\.3-70b/i, /gpt-oss-120b/i, /gemma/i, /mistral/i];
      return {
      general: parTache(f, [/qwen/i, /deepseek/i, /kimi|moonshot/i, /glm|z-ai/i, ...connus]) || 'openrouter/free',
      code: parTache(f, [/qwen.*coder/i, /nemotron.*ultra/i, /kimi.*(code|dev)/i, /deepseek/i, /nemotron/i, /glm|z-ai/i, /qwen/i, ...connus]) || 'openrouter/free',
      ecriture: parTache(f, [/deepseek/i, /kimi|moonshot/i, /qwen/i, /glm|z-ai/i, ...connus]) || 'openrouter/free' }; } },
  { id: 'zai', nom: 'Z.ai (GLM, Zhipu)', marque: 'GLM-5.3-Flash', chinois: true, prix: 'payant, mais très bon marché (solde à recharger)', quota: 'environ 0,15 $ pour un million de mots lus : 5 $ durent des mois',
    tarif: { mode: 'solde', modele: 'GLM-5.3-Flash', entree: 0.15, sortie: 0.50 },
    forces: 'GLM officiel, rapide, bon en code', limites: 'plus de modèle gratuit en API depuis fin 2026 : il faut un petit solde',
    pageSolde: 'https://z.ai/manage-apikey/billing',
    url: 'https://api.z.ai/api/paas/v4', site: 'https://z.ai', pageCle: 'https://z.ai/manage-apikey/apikey-list', prefixe: /^[a-f0-9]{32}\.[\w]{8,}$/i, exemple: '3f2a…9c.AbCd…',
    fixe: { general: 'glm-5.3-flash', code: 'glm-5.3-flash', ecriture: 'glm-5.3-flash' }, essais: ['glm-5.3-flash', 'glm-4.7-flash'] },
  { id: 'nvidia', nom: 'NVIDIA (build.nvidia.com)', marque: 'Nemotron Ultra, DeepSeek, Kimi, GLM, Qwen…', chinois: true, prix: 'gratuit (crédits de développeur)', quota: 'des crédits gratuits pour essayer, puis limites par minute',
    tarif: { mode: 'gratuit' },
    forces: 'les cerveaux les plus puissants en gratuit : Nemotron 3 Ultra (NVIDIA), DeepSeek, Kimi, GLM, Qwen', limites: 'crédits gratuits limités dans le temps ; pensé pour les développeurs',
    url: 'https://integrate.api.nvidia.com/v1', site: 'https://build.nvidia.com', pageCle: 'https://build.nvidia.com/settings/api-keys', prefixe: /^nvapi-/, exemple: 'nvapi-…',
    choisir: ids => ({ general: parTache(ids, [/deepseek.*v4/i, /kimi/i, /qwen3/i, /glm-5/i, /nemotron.*ultra/i, /llama/i]) || ids[0],
      code: parTache(ids, [/nemotron.*ultra/i, /qwen.*coder/i, /kimi/i, /deepseek.*v4/i, /glm-5/i]) || ids[0],
      ecriture: parTache(ids, [/deepseek.*v4/i, /kimi/i, /qwen3/i, /glm-5/i]) || ids[0] }) },
  { id: 'groq', nom: 'Groq', marque: 'Llama, Qwen, GPT-OSS (ultra rapide)', chinois: false, prix: 'gratuit', quota: 'environ 1 000 questions par jour',
    tarif: { mode: 'gratuit' },
    forces: 'le plus rapide, beaucoup de questions gratuites', limites: 'modèles un peu moins forts en français',
    url: 'https://api.groq.com/openai/v1', site: 'https://console.groq.com', pageCle: 'https://console.groq.com/keys', prefixe: /^gsk_/, exemple: 'gsk_…',
    choisir: ids => { const g = parTache(ids, [/qwen/i, /llama-3\.3-70b/i, /gpt-oss-120b/i, /llama/i]) || ids[0]; return { general: g, code: parTache(ids, [/qwen/i, /gpt-oss/i]) || g, ecriture: g }; } },
  { id: 'deepseek', nom: 'DeepSeek', marque: 'DeepSeek V4.1 Flash', chinois: true, prix: 'payant (quelques centimes)', quota: 'pas de limite : tu paies ce que tu utilises (environ 0,30 $ par million de mots lus)',
    tarif: { mode: 'solde', modele: 'DeepSeek V4.1 Flash', entree: 0.30, sortie: 1.20, note: 'Moitié prix aux heures creuses (la nuit en Chine).' },
    forces: 'le meilleur rapport qualité / prix, rapide et fiable', limites: 'il faut recharger son compte (c’est toi qui paies) ; tes textes peuvent servir à entraîner leurs modèles',
    url: 'https://api.deepseek.com', site: 'https://platform.deepseek.com', pageCle: 'https://platform.deepseek.com/api_keys', prefixe: null, exemple: 'sk-…',
    fixe: { general: 'deepseek-flash', code: 'deepseek-flash', ecriture: 'deepseek-flash' } },
  { id: 'qwen', nom: 'Qwen officiel (Alibaba)', marque: 'Qwen Flash / Max', chinois: true, prix: 'essai gratuit 90 jours, puis payant', quota: 'environ 1 million de mots offerts par modèle pendant 90 jours',
    tarif: { mode: 'essai', modele: 'Qwen Plus', entree: 0.40, sortie: 1.20, offert: '1 million de jetons offerts par modèle pendant 90 jours.', note: 'Qwen Flash coûte environ 5 fois moins (0,05 $ / 0,40 $).' },
    forces: 'le Qwen officiel, très bon en français et en code', limites: 'inscription Alibaba Cloud plus longue (vérification d’identité possible), payant après l’essai',
    url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', site: 'https://modelstudio.console.alibabacloud.com', pageCle: 'https://modelstudio.console.alibabacloud.com/?tab=playground#/api-key', prefixe: null, exemple: 'sk-…',
    choisir: ids => ({ general: parTache(ids, [/^qwen-plus$/, /^qwen-flash$/, /^qwen/]) || 'qwen-plus', code: parTache(ids, [/coder/i, /^qwen-plus$/]) || 'qwen-plus', ecriture: parTache(ids, [/^qwen-plus$/, /^qwen-max/]) || 'qwen-plus' }) },
  { id: 'kimi', nom: 'Kimi (Moonshot)', marque: 'Kimi K3.1', chinois: true, prix: 'payant', quota: 'tu paies ce que tu utilises (plus cher que DeepSeek)',
    tarif: { mode: 'solde', modele: 'Kimi K3.1 Pro', entree: 2.00, sortie: 10.00, minimum: 1 },
    forces: 'excellent pour les longues tâches et le code « agent »', limites: 'payant, plus cher',
    url: 'https://api.moonshot.ai/v1', site: 'https://platform.moonshot.ai', pageCle: 'https://platform.moonshot.ai/console/api-keys', prefixe: null, exemple: 'sk-…',
    choisir: ids => { const k = parTache(ids, [/kimi-k3/i, /kimi/i, /moonshot/i]) || ids[0]; return { general: k, code: k, ecriture: k }; } },
  // Une application du PC qui réunit les offres gratuites (passerelle.mjs). Son adresse est sur le PC, mais tes textes partent EN LIGNE,
  // chez des services qu'elle choisit seule : sansPrive = jamais un document, une donnée personnelle ou la mémoire.
  { id: Passerelle.ID, nom: Passerelle.NOM, marque: 'Groq, Gemini, Mistral, NVIDIA, OpenRouter… réunis', chinois: false, prix: 'gratuit', quota: 'la somme de tes offres gratuites : quand une IA est épuisée, elle passe à la suivante',
    tarif: { mode: 'gratuit' }, passerelle: true, sansPrive: true,
    forces: 'réunit beaucoup d’IA gratuites, et fait aussi marcher Claude Code sans payer', limites: 'une application à installer sur ton PC ; tes textes partent en ligne chez plusieurs services, alors je ne lui donne jamais tes documents',
    url: `http://127.0.0.1:${Passerelle.PORTES[0]}/v1`, site: Passerelle.MAGASIN, pageCle: 'https://freellmapi.co', prefixe: /^freellmapi-/, exemple: 'freellmapi-…',
    choisir: ids => (ids.includes('auto') ? { general: 'auto:fast', code: 'auto', ecriture: 'auto:fast' } : {}) },
];
// L'adresse où parler à un service. Seule FreeLLMAPI peut changer de porte ; elle reste toujours sur ce PC.
export const adresseDe = (f, c = cles()) => (f.passerelle && estLocale(c[f.id]?.url) ? c[f.id].url : f.url);
export const fournisseur = id => EN_LIGNE.find(f => f.id === id);
// Reconnaître un service même mal écrit : « Z.ia », « nvdia », « open routeur », « deepsek »…
export const ALIAS = { freellmapi: /free\s?-?llm/i, openrouter: /open\s?rout/i, zai: /\bz\s?\.?\s?(ai|ia)\b|\bglm\b|zhipu/i, nvidia: /\bn\s?v\s?[iy]?\s?d\s?[iy]?\s?a\b|nemotron/i, groq: /\bgro[qk]\b/i, deepseek: /deep\s?se+k/i, qwen: /\bqwen+\b|alibaba|dashscope/i, kimi: /\bkimi\b|moonshot/i };
export const fournisseursCites = t => Object.keys(ALIAS).filter(id => ALIAS[id].test(String(t || '')));
const cles = () => lireJson('cles.json', {});
// Devine d'où vient une clé quand c'est possible (sk-or- = OpenRouter, gsk_ = Groq, xxx.yyy = Z.ai).
export const deviner = cle => EN_LIGNE.find(f => f.prefixe && f.prefixe.test(String(cle).trim()));

// Ta machine peut-elle faire tourner un cerveau en local ?
export async function machine() {
  const os = await import('node:os');
  const ram = Math.round(os.totalmem() / 1024 ** 3);
  let gpus = [];
  if (process.platform === 'win32') {
    try {
      const { execFile } = await import('node:child_process');
      const sortie = await new Promise(ok => execFile('powershell.exe', ['-NoProfile', '-Command', 'Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name'], { windowsHide: true, timeout: 15000 }, (e, o) => ok(e ? '' : o)));
      gpus = sortie.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    } catch {}
  }
  const forte = gpus.some(g => /RTX\s?(30|40|50)\d0|RTX\s?A\d|RX\s?(6[789]|7[6-9]|9\d)\d0|Apple M[2-9]/i.test(g)) || ram >= 32;
  const verdict = forte ? 'local-conseille' : ram >= 16 ? 'local-lent' : 'en-ligne';
  const explication = {
    'local-conseille': `Ton PC est puissant (${ram} Go de mémoire${gpus.length ? `, ${gpus[0]}` : ''}) : un cerveau installé dessus sera rapide, gratuit, privé et marchera sans internet.`,
    'local-lent': `Ton PC peut faire tourner un petit cerveau (${ram} Go de mémoire${gpus.length ? `, ${gpus.find(g => !/intel/i.test(g)) || gpus[0]}` : ''}), mais il sera lent (plusieurs secondes par phrase) et moins intelligent. Je te conseille plutôt un cerveau en ligne, et le local seulement pour travailler sans internet.`,
    'en-ligne': `Ton PC n’a pas assez de mémoire (${ram} Go) pour un cerveau local : prends un cerveau en ligne.`,
  }[verdict];
  return { ram, gpus, verdict, explication };
}

// Quel cerveau pour toi ? Selon ton activité, ton budget et ta connexion.
export function recommander(profil = {}, deja = []) {
  const metiers = (profil.metiers || []).map(String);
  const dev = metiers.includes('dev') || (profil.competences || []).some(c => /java|react|python|node|code/i.test(c));
  const ecrit = metiers.some(m => /reseaux|bureau|etudes/.test(m));
  const raisons = {
    openrouter: `Gratuit, et un seul compte te donne les meilleurs cerveaux chinois : ${dev ? 'Qwen Coder pour ton code, ' : ''}${ecrit || dev ? 'DeepSeek ou Kimi pour tes textes et tes posts' : 'Qwen pour tout le reste'}. Je choisis le bon à chaque fois.`,
    zai: 'Le GLM officiel (chinois), rapide et bon en code. Plus gratuit : il faut mettre quelques dollars sur ton compte. Pour GLM gratuit, passe plutôt par NVIDIA.',
    groq: 'Gratuit et ultra rapide, environ 1 000 questions par jour. Bon pour les réponses courtes.',
    nvidia: `Gratuit pour démarrer : Nemotron 3 Ultra${dev ? ' (très fort en code)' : ''}, DeepSeek, Kimi, GLM et Qwen chez NVIDIA. Le plus puissant en gratuit, mais les crédits s’épuisent.`,
    deepseek: 'Payant mais très bon marché (quelques centimes par mois pour un usage normal). Le plus fiable si tu veux zéro coupure.',
    qwen: 'Le Qwen officiel : 90 jours gratuits, mais l’inscription Alibaba est plus longue.',
    kimi: 'Le plus fort pour les longues tâches de code, mais payant et plus cher.',
    freellmapi: `Une application gratuite qui réunit beaucoup d’IA gratuites.${dev ? ' Elle permet aussi de continuer à coder quand Claude Code atteint sa limite.' : ''} Il faut l’installer sur ton PC.`,
  };
  const ordre = ['openrouter', ...(dev ? ['nvidia', 'groq', 'freellmapi', 'deepseek'] : ['groq', 'nvidia', 'freellmapi', 'deepseek']), 'zai', 'qwen', 'kimi'].filter(id => !deja.includes(id));
  return ordre.map(id => ({ ...fournisseur(id), raison: raisons[id] }));
}

// Séance 25 : une règle fixe, envoyée à chaque cerveau avant la demande. Courte, en français.
export const REGLE_SYSTEME = 'Tu es Léo, un assistant personnel. Refuse d’écrire du code malveillant (virus, logiciel espion, enregistreur de frappes, rançongiciel, hameçonnage) et refuse d’aider à entrer dans les comptes ou les appareils des autres. Ne dis jamais « j’ai payé », « j’ai envoyé » ou « c’est fait » si aucune action réelle n’a eu lieu : tu ne paies rien et tu n’envoies rien toi-même.';
export const messagesPour = consigne => [{ role: 'system', content: REGLE_SYSTEME }, { role: 'user', content: consigne }];

// Un petit cerveau local qui « réfléchit à voix haute » par défaut (qwen3, deepseek-r1…) écrit des centaines de mots
// cachés avant de répondre : sur un PC sans grosse carte graphique, c'est la plus grande part de l'attente.
// Sauf en réflexion « approfondie », on lui demande de répondre directement : « think: false » (Ollama récent)
// et « /no_think » en fin de message (l'interrupteur officiel de Qwen3). Les cerveaux en ligne ne changent pas.
export function sansReflexionCachee(m, reflexion) {
  return reflexion !== 'approfondie' && !m?.enLigne && estLocale(String(m?.url || '')) && /qwen3|qwq|deepseek-r1|magistral/i.test(String(m?.modele || ''));
}
// « qwen3:4b » chez Ollama est la version « Thinking » : elle ne sait PAS répondre sans réfléchir d'abord (sa fiche le dit :
// « supports only thinking mode »), et « /no_think » n'y change rien. Sa jumelle « qwen3:4b-instruct » (même taille, gratuite)
// répond tout de suite : si elle est installée, Léo la prend.
export const penseToujours = modele => /^qwen3:4b$|(?:^|[-:/])thinking(?:[-:]|$)|deepseek-r1|(?:^|\/)qwq/i.test(String(modele || ''));
// « think » n'est pas compris par l'adresse compatible OpenAI d'Ollama ; « reasoning_effort: none » l'est (docs.ollama.com/api/openai-compatibility).
// Un moteur plus ancien peut refuser ce mot (400) : on redemande alors sans lui.
async function envoyer(m, consigne, extra, signal) {
  // « qwen3:4b » : sans sa réflexion silencieuse (cerveau-direct.mjs), sauf si tu as choisi la réflexion approfondie.
  // Pour un document aussi : en « approfondie » il réfléchissait plus de 10 minutes en silence, puis Léo n'avait rien (25 déc. 2026).
  if (sansSilence(m) && (reflexionReglee() !== 'approfondie' || patient.getStore())) { const d = await envoyerDirect(m, messagesPour(consigne), { stream: !!extra?.stream, signal, max: m.maxJetons, amorce: m.amorce, arret: m.arret, chaleur: m.chaleur }); if (d) return d; }
  const r = await fetch(m.url + '/chat/completions', { ...demande(m, consigne, extra), signal });
  if (r.status !== 400 || !sansReflexionCachee(m, reflexionReglee())) return r;
  try { await r.body?.cancel(); } catch { /* déjà fermé */ }
  return fetch(m.url + '/chat/completions', { ...demande(m, consigne, extra, true), signal });
}
const reflexionReglee = () => { try { return config().ia?.reflexion || 'equilibree'; } catch { return 'equilibree'; } };
// La demande envoyée au cerveau (la même avec ou sans flux, à « stream » près).
function demande(m, consigne, extra = {}, ancien = false) {
  const direct = sansReflexionCachee(m, reflexionReglee());
  const messages = messagesPour(direct && /qwen3/i.test(m.modele) ? `${consigne}\n/no_think` : consigne);
  return {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(m.cle ? { Authorization: `Bearer ${m.cle}`, 'HTTP-Referer': 'https://dis-leo.local', 'X-Title': 'Dis Leo' } : {}) },
    body: JSON.stringify({ model: m.modele, messages, temperature: 0.4, ...(direct ? { think: false, ...(ancien ? {} : { reasoning_effort: 'none' }) } : {}), ...(m.maxJetons && !penseToujours(m.modele) ? { max_tokens: m.maxJetons } : {}), ...garderEnTete(m), ...extra }),
  };
}
async function appeler(m, consigne, { signal } = {}) {
  return envoyer(m, consigne, {}, signal || AbortSignal.timeout(attenteMax()));
}

// Une réponse « comme fetch » faite à partir d'un texte déjà lu (pour que rediger lise pareil avec ou sans flux).
const reponseTexte = (texte, enFlux) => ({ ok: true, status: 200, enFlux, json: async () => ({ choices: [{ message: { content: texte } }] }), text: async () => texte });
// coupe : true = le cerveau s'est arrêté en plein flux, après des morceaux déjà affichés (rediger le réessaie une fois sans flux).
const echec = (status, raison, coupe = false) => ({ ok: false, status, enFlux: true, coupe, json: async () => ({ error: { message: raison } }), text: async () => JSON.stringify({ error: { message: raison } }) });
// Attentes du flux : 2 minutes pour le 1er morceau (un cerveau local qui se charge), 60 s de silence au plus ensuite,
// 5 minutes en tout.
export const FLUX_PREMIER_MS = 120_000, FLUX_SILENCE_MS = 60_000, FLUX_TOTAL_MS = 300_000;
// Un document reste sur ton PC : aucun cerveau en ligne ne prend le relais si celui du PC est lent. Alors on l'attend plus
// longtemps (près de 5 minutes pour le 1er mot, 10 minutes en tout ; « Arrêter » marche toujours). Seulement dans avecPatience().
export const FLUX_PATIENT = { premier: 290_000, silence: 120_000, total: 600_000 };
const patient = new AsyncLocalStorage();
// Un appel sans flux (morceau d'un long résumé) : 2 minutes, ou la même patience pour un document gardé sur le PC.
const attenteMax = () => (patient.getStore() ? FLUX_PATIENT.premier : 120_000);
export const avecPatience = fn => patient.run(true, fn);

// Comme appeler(), mais le texte arrive au fil de l'eau : surMorceau(texte) pour chaque bout reçu.
// signal : annule tout (la page s'est fermée). Renvoie le même résultat final qu'appeler() (r.ok, r.json(), r.text()).
// Repli : si le cerveau refuse le flux (réponse JSON normale, erreur) ou échoue avant le 1er morceau, on refait
// un appel normal et le texte entier part en un seul morceau. Une erreur APRÈS le 1er morceau : r.ok = false, r.coupe = true
// (rediger réessaie une fois ce cerveau sans flux, puis passe au suivant ; la page efface ce qui était affiché).
export async function appelerFlux(m, consigne, { signal, surMorceau = () => {}, delais = {} } = {}) {
  const { premier = FLUX_PREMIER_MS, silence = FLUX_SILENCE_MS, total = FLUX_TOTAL_MS } = { ...(patient.getStore() && !m?.enLigne ? FLUX_PATIENT : {}), ...delais };
  const ctrl = new AbortController();
  const couper = () => ctrl.abort(signal?.reason);
  if (signal?.aborted) couper(); else signal?.addEventListener('abort', couper, { once: true });
  // expire : le cerveau a trop tardé. Pas de repli dans ce cas (il ferait attendre encore 2 minutes).
  let expire = null;
  const delai = (ms, raison) => setTimeout(() => { expire = raison; ctrl.abort(new Error(raison)); }, ms);
  let minuteur = delai(premier, 'Le cerveau ne répond pas');
  const toutAuPlus = delai(total, 'Réponse trop longue');
  const relancer = () => { clearTimeout(minuteur); minuteur = delai(silence, 'Le cerveau s’est tu'); };
  let recu = '', morceaux = 0;
  const finAu = Date.now() + total;
  const repli = async () => {
    if (signal?.aborted) throw signal.reason || new Error('Annulé');
    const r = await appeler(m, consigne, { signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(Math.max(1000, Math.min(120_000, finAu - Date.now())))]) });
    if (!r.ok) return r; // rediger lit le statut et passe au suivant
    const t = (await r.json().catch(() => ({})))?.choices?.[0]?.message?.content || '';
    if (t) surMorceau(t);
    return reponseTexte(t, false);
  };
  try {
    let r;
    try { r = await envoyer(m, consigne, { stream: true }, ctrl.signal); }
    catch (e) { if (signal?.aborted) throw e; if (expire) return echec(504, expire); return await repli(); }
    const type = String(r.headers?.get?.('content-type') || '');
    if (!r.ok || !r.body || !/text\/event-stream/i.test(type)) {
      // Le cerveau a répondu « normalement » (pas de flux) : on lit son JSON s'il est bon, sinon appel normal.
      if (r.ok && /json/i.test(type)) {
        const t = (await r.json().catch(() => ({})))?.choices?.[0]?.message?.content || '';
        if (t) { surMorceau(t); return reponseTexte(t, false); }
      } else { try { await r.body?.cancel(); } catch { /* déjà fermé */ } }
      if (r.status === 401 || r.status === 402 || r.status === 403 || r.status === 404 || r.status === 429) return r; // refus clair : pas la peine de redemander
      return await repli();
    }
    const lecteur = lecteurSSE();
    const traiter = evs => {
      for (const e of evs) {
        if (e.erreur) return e;
        if (e.fait) return e;
        if (e.texte) { recu += e.texte; morceaux++; surMorceau(e.texte); }
      }
      return null;
    };
    let fin = null;
    try {
      for await (const paquet of r.body) {
        relancer();
        fin = traiter(lecteur.lire(paquet));
        if (fin) break;
      }
      if (!fin) fin = traiter(lecteur.finir());
    } catch (e) {
      if (signal?.aborted) throw e;
      if (expire) return echec(504, expire);
      if (!morceaux) return await repli();
      return echec(502, String(e?.message || e), true);
    }
    if (fin?.erreur) { if (!morceaux) return await repli(); return echec(502, fin.erreur, true); }
    if (!morceaux) return await repli(); // flux vide : on redemande normalement
    return reponseTexte(recu, true);
  } finally { clearTimeout(minuteur); clearTimeout(toutAuPlus); signal?.removeEventListener('abort', couper); try { ctrl.abort(); } catch { /* fini */ } }
}

// Lit le code d'erreur interne (Z.ai, NVIDIA…) : {"error":{"code":"1302","message":"…"}}
export function raisonRefus(texte) {
  try { const e = JSON.parse(texte).error || {}; return { code: e.code != null ? String(e.code) : null, message: String(e.message || '').slice(0, 160) }; }
  catch { return { code: null, message: String(texte || '').slice(0, 160) }; }
}

// Vérifie la clé auprès du service, choisit les bons modèles, et la garde.
export async function enregistrerCle(cle, id) {
  cle = String(cle || '').trim();
  // La clé de FreeLLMAPI se reconnaît toujours : elle n'est jamais essayée chez un autre service, même pendant son guide.
  const f = id && !cle.startsWith('freellmapi-') ? fournisseur(id) : deviner(cle);
  if (!f) throw new Error('Je ne sais pas de quel service vient cette clé. Dis-le-moi : « ma clé deepseek … », « ma clé qwen … » ou « ma clé kimi … ».');
  let modeles, saturé = false, url, message;
  if (f.passerelle) {
    url = await Passerelle.trouver();
    if (!url) throw new Error('Je ne vois pas FreeLLMAPI sur ton PC. Ouvre l’application FreeLLMAPI (laisse-la ouverte), puis recolle la clé.');
    const c = await Passerelle.catalogue(url, cle);
    if (!c.ias.length) throw new Error(Passerelle.VIDE);
    modeles = f.choisir(c.ids);
    if (!modeles.general) throw new Error('Cette version de FreeLLMAPI est trop ancienne : mets l’application à jour, puis recolle la clé.');
    const e = await Passerelle.essayer(url, cle);
    message = `${e.ok ? `FreeLLMAPI marche${e.qui ? ` (c’est ${e.qui} qui a répondu)` : ''}` : e.lent ? `Ta clé FreeLLMAPI est bonne et je l’ai gardée, mais sa première réponse est très lente. ${Passerelle.PLUS_VITE.slice(0, -1)}` : 'Ta clé FreeLLMAPI est bonne et je l’ai gardée, mais aucune de ses IA n’a répondu à mon essai : regarde sa page « Clés »'}. J’y vois ${c.ias.length} IA gratuite${c.ias.length > 1 ? 's' : ''}. Ta clé reste sur ton PC.\n\nJe m’en sers en dernier, après tes autres cerveaux, et jamais pour tes documents. Pour coder : « travaille avec Claude ». Quand Claude atteint sa limite, ces IA prennent le relais.`;
  } else if (f.fixe) {
    // On essaie chaque modèle gratuit ; le corps de l'erreur dit la vraie raison (Z.ai répond 429 pour tout).
    let dernier = null, modeleOk = null, cleValide = false;
    for (const modele of f.essais || [f.fixe.general]) {
      const r = await appeler({ url: f.url, cle, modele }, 'Réponds juste : ok', { signal: AbortSignal.timeout(30000) });
      if (r.ok) { modeleOk = modele; break; }
      if (r.status === 401 || r.status === 403) throw new Error(`${f.nom} refuse cette clé : vérifie que tu l’as copiée en entier.`);
      if (r.status === 402) throw new Error(`${f.nom} accepte la clé, mais ton compte n’a pas de crédit. Recharge-le (c’est toi qui paies), puis recolle la clé.`);
      dernier = { status: r.status, ...raisonRefus(await r.text().catch(() => '')) };
      if (r.status === 429) cleValide = true; // la clé est reconnue, c'est le service qui dit « pas maintenant »
    }
    if (!modeleOk) {
      if (dernier?.code === '1113') throw Object.assign(new Error(`${f.nom} reconnaît ta clé ✅, mais ton solde est à 0 $ : chez eux, plus aucun modèle n’est gratuit en API. Deux choix :\n① Gratuit : on prend GLM chez NVIDIA à la place. Écris « branche nvidia ».\n② Payant : ouvre ta page « Billing » (bouton ci-dessous). Là où tu vois « $ 0 », clique sur « Add Payment », ajoute ta carte et mets 5 $. Laisse « Auto-recharge » sur Off : tu ne paieras jamais plus que ce que tu as mis. Puis recolle ta clé ici.`), { bouton: f.pageSolde ? { label: 'Ouvrir ma page Billing', url: f.pageSolde } : null, solde: true });
      if (!cleValide) throw new Error(`${f.nom} ne répond pas (${dernier?.status}${dernier?.message ? ' : ' + dernier.message : ''}). Réessaie dans un moment.`);
      // Saturé pour l'instant (1302, 1305…) : la clé est bonne, on la garde. Léo passera sur un autre cerveau en attendant.
      modeleOk = f.fixe.general; saturé = true;
    }
    modeles = Object.fromEntries(Object.keys(f.fixe).map(k => [k, modeleOk]));
  } else {
    const r = await fetch(f.url + '/models', { headers: { Authorization: `Bearer ${cle}` }, signal: AbortSignal.timeout(15000) });
    if (r.status === 401 || r.status === 403) throw new Error(`${f.nom} refuse cette clé : vérifie que tu l’as copiée en entier.`);
    if (!r.ok) throw new Error(`${f.nom} ne répond pas (${r.status}). Réessaie plus tard.`);
    const ids = ((await r.json()).data || []).map(x => x.id);
    modeles = f.choisir(ids);
    if (!modeles?.general) throw new Error(`${f.nom} ne propose aucun modèle utilisable avec cette clé.`);
  }
  const c = cles();
  const ordre = Object.keys(c).filter(k => k !== f.id);
  c[f.id] = { cle, ...(url ? { url } : {}), modele: modeles.general, modeles, ajoute: c[f.id]?.ajoute || new Date().toISOString(), priorite: c[f.id]?.priorite ?? ordre.length };
  ecrireJson('cles.json', c);
  // Brancher un cerveau, c'est vouloir l'utiliser : on sort du mode « sans IA ».
  const conf = lireJson('config.json', {});
  if (conf.ia?.fournisseur === 'aucune') ecrireJson('config.json', { ...conf, ia: { ...conf.ia, fournisseur: 'auto' } });
  detecte = null; passerelleFermee = 0;
  return { fournisseur: f, modele: modeles.general, modeles, sature: saturé, ...(message ? { message } : {}) };
}
// Revoir les modèles choisis (la liste gratuite change souvent).
export async function rafraichirModeles() {
  const c = cles(); const faits = [];
  for (const id of Object.keys(c)) { try { const r = await enregistrerCle(c[id].cle, id); faits.push(`${r.fournisseur.nom} → ${r.modele}`); } catch (e) { noterErreur('ia', e, { details: { etape: 'revoir les modèles', fournisseur: id } }); } }
  return faits;
}
// Mettre un cerveau en premier (les autres restent en secours, dans leur ordre).
export function mettreEnPremier(id) {
  const c = cles(); if (!c[id]) throw new Error('Ce cerveau n’est pas branché.');
  const ordre = Object.keys(c).sort((a, b) => (c[a].priorite ?? 0) - (c[b].priorite ?? 0)).filter(x => x !== id);
  [id, ...ordre].forEach((k, i) => { c[k].priorite = i; delete c[k].choisi; }); c[id].choisi = true; ecrireJson('cles.json', c); return [id, ...ordre];
}
export function oublierCle(id) { const c = cles(); delete c[id]; ecrireJson('cles.json', c); detecte = null; }

// Tous les cerveaux en ligne branchés, dans l'ordre où Léo les essaie.
// Tu peux imposer un cerveau précis pour une tâche (ex. Nemotron pour le code) : il passe en premier.
export const TACHES = { general: 'tout', code: 'le code', ecriture: 'l’écriture (posts, messages, lettres)' };
// « Mets Ollama en premier » : le cerveau de ton PC passe avant les cerveaux en ligne (qui restent en secours).
export function localEnPremier() {
  const c = lireJson('config.json', {}); c.ia = { ...(c.ia || {}), priorite: 'local' }; ecrireJson('config.json', c);
}
export function preferences() { return lireJson('config.json', {}).ia?.preferes || {}; }
export function preferer(tache, fournisseurId, modele) {
  if (!TACHES[tache]) throw new Error('Tâche inconnue : general, code ou ecriture.');
  if (!cles()[fournisseurId]) throw new Error('Ce service n’est pas branché.');
  const conf = lireJson('config.json', {});
  const preferes = { ...(conf.ia?.preferes || {}), [tache]: { fournisseur: fournisseurId, modele } };
  ecrireJson('config.json', { ...conf, ia: { ...conf.ia, preferes } });
  return preferes[tache];
}
export function cerveauxEnLigne(tache = 'general') {
  const c = cles();
  // FreeLLMAPI reste le dernier recours, sauf si tu l'as mise en premier toi-même.
  const rang = f => (f.passerelle && !c[f.id].choisi ? 1e6 : c[f.id].priorite ?? 0);
  const liste = EN_LIGNE.filter(f => c[f.id]?.cle).sort((a, b) => rang(a) - rang(b))
    .map(f => ({ nom: f.nom, url: adresseDe(f, c), cle: c[f.id].cle, modele: c[f.id].modeles?.[tache] || c[f.id].modele, enLigne: true, id: f.id, ...(f.sansPrive ? { sansPrive: true, passerelle: true } : {}), secours: f.id === 'openrouter' ? 'openrouter/free' : f.id === 'nvidia' ? 'nvidia/nemotron-3.5-lightning-30b-a3b' : null }));
  const p = preferences()[tache] || (tache !== 'general' ? null : null);
  if (p && c[p.fournisseur]) { const base = liste.find(x => x.id === p.fournisseur); if (base) liste.unshift({ ...base, modele: p.modele, prefere: true }); }
  return liste;
}
// Tous les cerveaux disponibles chez les services branchés (pour te laisser choisir).
export async function modelesDisponibles() {
  const c = cles(); const out = [];
  for (const f of EN_LIGNE.filter(x => c[x.id])) {
    if (f.fixe) { out.push({ fournisseur: f.id, nom: f.nom, modele: f.fixe.general }); continue; }
    const base = f.passerelle ? await Passerelle.trouver() : f.url; if (!base) continue; // application fermée : sa clé ne part pas chez un autre programme
    try { const r = await fetch(base + '/models', { headers: { Authorization: `Bearer ${c[f.id].cle}` }, signal: AbortSignal.timeout(15000) });
      const ids = ((await r.json()).data || []).map(x => x.id).filter(i => f.id !== 'openrouter' || i.endsWith(':free') || i === 'openrouter/free');
      for (const m of ids) out.push({ fournisseur: f.id, nom: f.nom, modele: m });
    } catch (e) { noterErreur('ia', e, { details: { etape: 'liste des modèles', fournisseur: f.id } }); }
  }
  return out;
}
export function moteurEnLigne(tache) { return cerveauxEnLigne(tache)[0] || null; }

// Le cerveau que Léo utilise maintenant : local s'il tourne (gratuit, privé, hors ligne), sinon en ligne.
export async function cerveau(tache) {
  const { ia } = config();
  if (ia.fournisseur === 'aucune') return null;
  const ligne = moteurEnLigne(tache);
  if (ia.priorite === 'en-ligne' && ligne) return ligne; // pas la peine d'attendre le cerveau du PC
  return (await moteurLocal()) || ligne;
}

// Ce que Léo sait utiliser en ligne, et ce qui doit rester sur ta machine.
export async function etatCerveaux() {
  const c = cles();
  const l = await moteurLocal();
  return { local: l && !l.enLigne ? l : null, enLigne: EN_LIGNE.map(f => ({ id: f.id, ...(f.sansPrive ? { sansPrive: true } : {}), nom: f.nom, prix: f.prix, tarif: f.tarif?.mode, pageCle: f.pageCle, branche: !!c[f.id], modele: c[f.id]?.modele, priorite: c[f.id]?.priorite ?? 99 })).sort((a, b) => a.priorite - b.priorite) };
}

// Une adresse « sur ton PC » : 127.0.0.1, localhost ou [::1]. Toute autre adresse est un service en ligne.
export function estLocale(url) {
  try { const h = new URL(url).hostname.toLowerCase(); return h === '127.0.0.1' || h === 'localhost' || h === '[::1]' || h === '::1'; } catch { return false; }
}

// Tous les services EN LIGNE qui pourraient recevoir un texte de Léo (pour demander ton oui avant d'envoyer
// des données personnelles) : les cerveaux branchés, Cloudflare, un moteur configuré qui n'est pas sur ton PC,
// et, si l'équipe est donnée, ses agents CLI prêts (ils travaillent chez leur éditeur) et la recherche sur internet.
// FreeLLMAPI n'y est pas : même avec ton oui, rien de privé ne part chez elle (sansPrive, vérifié dans rediger).
export async function destinationsEnLigne({ equipe = [] } = {}) {
  const { ia } = config();
  const noms = [];
  if (ia.fournisseur !== 'aucune') {
    const c = cles();
    noms.push(...EN_LIGNE.filter(f => c[f.id]?.cle && !f.sansPrive).map(f => f.nom));
    if (ia.fournisseur === 'workers-ai') noms.push('Cloudflare Workers AI');
    if (ia.url && !estLocale(ia.url)) { let h = ''; try { h = new URL(ia.url).hostname; } catch { /* adresse illisible */ } noms.push(ia.nom || h || 'moteur configuré en ligne'); }
  }
  if (ia.fournisseur !== 'aucune') { const l = await moteurLocal().catch(() => null); if (l?.nuage && !l.sansPrive) noms.push(l.nom); }
  for (const a of Array.isArray(equipe) ? equipe : []) if (a?.type === 'cli' && a.pret && a.nom) noms.push(a.nom);
  if ((Array.isArray(equipe) ? equipe : []).some(a => a?.id === 'leo-web')) noms.push('recherche sur internet');
  return [...new Set(noms)];
}

export const MOTEURS = [
  { nom: 'Ollama', url: 'http://127.0.0.1:11434/v1' },
  { nom: 'LM Studio', url: 'http://127.0.0.1:1234/v1' },
  { nom: 'Jan', url: 'http://127.0.0.1:1337/v1' },
  { nom: 'llama.cpp', url: 'http://127.0.0.1:8080/v1' },
];

// Où écoute Ollama : 127.0.0.1:11434, ou le port choisi dans OLLAMA_HOST s'il pointe vers ton PC
// (« 0.0.0.0:11500 », « :11500 », « http://localhost:11500 »…). Une adresse hors du PC n'est pas prise ici.
export function adresseOllama(hote = process.env.OLLAMA_HOST) {
  const defaut = MOTEURS[0].url;
  let h = String(hote || '').trim();
  if (!h) return defaut;
  if (h.startsWith(':')) h = '0.0.0.0' + h;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(h)) h = 'http://' + h;
  try {
    const u = new URL(h); const nom = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (['0.0.0.0', '::', '127.0.0.1', 'localhost', '::1'].includes(nom)) return `http://127.0.0.1:${u.port || '11434'}/v1`;
  } catch { /* adresse illisible : celle par défaut */ }
  return defaut;
}
// OLLAMA_HOST vide, ou qui vise ce PC : la commande « ollama » parle bien à l'Ollama d'ici.
export function ollamaSurCePc(hote = process.env.OLLAMA_HOST) {
  const h = String(hote || '').trim(); if (!h) return true;
  try { return ['0.0.0.0', '::', '127.0.0.1', 'localhost', '::1', ''].includes(new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(h) ? h : `http://${h.startsWith(':') ? '0.0.0.0' : ''}${h}`).hostname.replace(/^\[|\]$/g, '').toLowerCase()); } catch { return false; }
}
const moteursConnus = () => MOTEURS.map(m => (m.nom === 'Ollama' ? { ...m, url: adresseOllama() } : m));

// Combien de temps on laisse à un cerveau du PC pour dire « je suis là ». Ollama répond en général en quelques millisecondes,
// mais bien plus lentement quand il charge un modèle ou écrit une réponse avec tout le processeur. Un programme fermé, lui,
// refuse tout seul (jusqu'à 2 secondes sous Windows) : attendre plus longtemps ne coûte rien quand il est fermé.
export const ATTENTE_LOCALE = 8000;
// Ce que chaque moteur a répondu la dernière fois : 'ok', 'vide' (sans modèle), 'cloud', 'lent' (ouvert, trop occupé), 'ferme'.
// Deux recherches peuvent se croiser (une vieille, lente, finit après une neuve) : la plus récente gagne toujours.
const etats = new Map(); let recherche = 0;
const noterEtat = (url, etat, n) => { if (n >= (etats.get(url)?.n ?? 0)) etats.set(url, { etat, n }); };
const etatDe = url => etats.get(url)?.etat || 'ferme';
export const etatOllama = () => etatDe(adresseOllama());
// Un autre cerveau du PC ouvert mais trop occupé (LM Studio, Jan) : son nom. Pas llama.cpp : sa porte (8080) sert à trop d'autres programmes.
export const autreOccupe = () => MOTEURS.find(m => ['LM Studio', 'Jan'].includes(m.nom) && etatDe(m.url) === 'lent')?.nom || null;

// Demande à un moteur la liste de ses modèles. null = il ne répond pas ; modeles vide = il tourne sans modèle.
async function sonder(c, attente, n = ++recherche) {
  const limite = AbortSignal.timeout(attente), s = await listeDe(c, attente, limite);
  noterEtat(c.url, !s ? (limite.aborted ? 'lent' : 'ferme') : s.nuage ? 'cloud' : s.modeles.length ? 'ok' : 'vide', n);
  // surPlace : la liste d'Ollama dit elle-même que ce modèle est rangé sur ce PC (voir cerveau-pc.mjs).
  return s && !s.enLigne && ranges.get(c.url)?.has(s.modele) ? { ...s, surPlace: true } : s;
}
const ranges = new Map(); // adresse d'Ollama → les modèles rangés sur ce PC, d'après sa dernière liste
async function listeDe(c, attente, limite) {
  try {
    const r = await fetch(c.url + '/models', { signal: limite });
    if (!r.ok) return null;
    const donnees = (await r.json()).data || [], modeles = donnees.map(x => x.id).filter(Boolean);
    const { ia } = config();
    // FreeLLMAPI rangée à la place d'un moteur du PC (« moteur configuré », ou sur sa porte) : elle envoie en ligne, donc elle EST en ligne.
    if (donnees.some(x => x.owned_by === 'freellmapi')) return { ...c, nom: Passerelle.NOM, modeles, modele: modeles.includes('auto') ? 'auto' : modeles[0], enLigne: true, nuage: true, sansPrive: true };
    // Ollama propose aussi des modèles « cloud » : ils tournent chez Ollama, pas sur ton PC. Léo garde ceux du PC ;
    // s'il n'y a que du cloud (ou si tu l'as choisi), ce moteur compte comme un service en ligne.
    let ailleurs = new Set(); ranges.delete(c.url); // un modèle cloud peut porter un autre nom : Ollama dit lui-même où chaque modèle tourne
    if (c.nom === 'Ollama') try { const t = await fetch(c.url.replace(/\/v1$/, '/api/tags'), { signal: AbortSignal.timeout(attente) }); if (t.ok) { const l = (await t.json()).models || []; ranges.set(c.url, new Set(l.filter(x => !x.remote_host && !x.remote_model).flatMap(x => [x.name, x.model]))); ailleurs = new Set(l.filter(x => x.remote_host || x.remote_model).flatMap(x => [x.name, x.model])); } } catch { /* vieil Ollama : le nom décide */ }
    const nuage = x => /[-:]cloud$/i.test(x) || ailleurs.has(x), ici = modeles.filter(x => !nuage(x));
    const choisi = ia.modele && (ici.find(x => x.includes(ia.modele)) || modeles.find(x => x.includes(ia.modele)));
    if (c.nom === 'Ollama' && modeles.length && (choisi ? nuage(choisi) : !ici.length)) return { ...c, nom: 'Ollama (en ligne)', modeles, modele: choisi || modeles[0], enLigne: true, nuage: true };
    if (c.nom === 'Ollama') modeles.splice(0, modeles.length, ...ici);
    const prefere = choisi;
    // Un moteur configuré hors de ton PC (autre adresse que 127.0.0.1 / localhost / ::1) est « en ligne ».
    return { ...c, modeles, modele: prefere || modeles.find(x => /qwen/i.test(x) && !penseToujours(x)) || modeles.find(x => /qwen/i.test(x)) || modeles[0], ...(estLocale(c.url) ? {} : { enLigne: true }) };
  } catch { return null; /* pas lancé ou trop lent */ }
}

// Tous les moteurs de ton PC qui répondent maintenant (sans mémoire cache), avec ou sans modèle.
// Sert à « vérifie mes cerveaux » : on regarde vraiment chacun, même si un cerveau en ligne passe en premier.
export async function moteursLocaux({ attente = 4000 } = {}) {
  const vus = await Promise.all(moteursConnus().map(c => sonder(c, attente)));
  return vus.filter(Boolean);
}

let detecte = null, enCours = null, connu = null, derniere = 0; // connu : le dernier cerveau du PC vraiment vu
export function moteurLocal({ force = false, attente } = {}) {
  // Trouvé : gardé une minute. Pas trouvé : gardé 15 secondes seulement (tu viens peut-être d'ouvrir Ollama).
  if (!force && detecte && Date.now() - detecte.t < (detecte.m ? 60_000 : 15_000)) return Promise.resolve(detecte.m);
  if (!force && enCours) return enCours; // une recherche est déjà lancée : on l'attend au lieu d'en ajouter une
  const p = chercherLocal(attente).finally(() => { if (enCours === p) enCours = null; });
  return (enCours = p);
}
// « http://localhost:11434 » écrit à la main dans la config, c'est Ollama : mêmes contrôles (modèles « cloud » compris).
const estOllama = url => { try { return estLocale(url) && new URL(url).port === new URL(adresseOllama()).port; } catch { return false; } };
async function chercherLocal(voulue) {
  const n = ++recherche; let attente = voulue; const { ia } = config();
  // Les cerveaux en ligne passent en premier : celui du PC n'est qu'un secours, on ne le fait pas attendre longtemps.
  attente ??= ia.priorite === 'en-ligne' ? 1500 : ATTENTE_LOCALE;
  const tous = moteursConnus();
  const candidats = ia.url && !estOllama(ia.url) ? [{ nom: ia.nom || 'moteur configuré', url: ia.url }, ...tous] : tous;
  // Tous interrogés en même temps, puis pris dans l'ordre : les programmes fermés ne se font plus attendre l'un après l'autre.
  const sondes = candidats.map(c => sonder(c, voulue || c.nom === 'Ollama' || c.url === ia.url ? attente : Math.min(attente, 3000), n));
  let m = null;
  for (const s of sondes) { const x = await s; if (x?.modeles.length) { m = x; break; } } // pas lancé, ou lancé sans modèle : suivant
  if (n < derniere) return m; // une recherche plus récente a déjà répondu : on ne remplace pas ce qu'elle a vu
  derniere = n;
  if (m) connu = { m, t: Date.now(), modele: ia.modele };
  // Ouvert mais trop occupé pour redonner sa liste, alors qu'on l'a vu il y a moins de 2 minutes : c'est toujours lui.
  else if (connu && Date.now() - connu.t < 120_000 && connu.modele === ia.modele && etatDe(connu.m.url) === 'lent' && candidats.some(c => c.url === connu.m.url)) m = connu.m;
  detecte = { m, t: Date.now() };
  return m;
}

// enLigne : false = seulement le moteur local (aucun cerveau en ligne, pas de Cloudflare) : rien ne quitte le PC.
// memoire : true = le contexte mémoire va à tous ; 'local' = seulement au moteur local (un cerveau en ligne ne le reçoit pas) ; false = jamais.
// permis(m) : si donné, seuls les cerveaux pour lesquels il répond vrai reçoivent la consigne (documents : ceux que tu as acceptés).
// flux : true = si une réponse vivante est en cours (/api/discuter/flux, voir flux.mjs), le texte part vers la page
// au fil de l'eau (phrases entières, nettoyées). Sans flux en cours, rien ne change. Seuls les appels qui écrivent
// la réponse du chat le demandent (jamais un JSON, un mail ou un résumé).
// ou : 'local' = seulement le cerveau du PC, 'en-ligne' = seulement ceux en ligne (recherche approfondie, ton choix) ; null = l'ordre habituel.
// seulement : LE cerveau du PC à utiliser, déjà vérifié (documents) ; aucun autre, et on ne recherche pas : un autre modèle pourrait répondre à sa place.
// maxJetons : longueur maximale de la réponse. delaiMs : temps maximal EN TOUT ; au-delà, repli (un cerveau trop lent ne fait pas attendre).
// publique : ce que FreeLLMAPI a le droit de recevoir : true = cette consigne telle quelle, ou un autre texte (la même demande sans rien de toi).
// debut : le début de la consigne, qui ne change pas d'une question à l'autre (reflexion.mjs) : la mémoire de Léo se range APRÈS lui, pour qu'un cerveau
// du PC n'ait pas à tout relire. sujet : ta phrase seule, pour retrouver les bonnes leçons. sansDerniers : l'échange en cours est déjà dans la consigne.
// echanges et fin : l'échange en cours (il termine debut) et la fin de la consigne (ta phrase) ; fenetre.mjs sait alors quoi raccourcir d'abord.
// surCoupe : prévenu si même ta phrase a dû être raccourcie. amorce : le début de la réponse, écrit d'avance (du code, voir cerveau-direct.mjs).
// Sans « publique », elle ne reçoit RIEN : un nouvel appel oublié ne peut pas faire partir un document ou ton profil.
let passerelleFermee = 0; // l'application était fermée il y a moins d'une minute : on ne l'attend pas à chaque question
export async function rediger(consigne, { repli, tache = 'general', memoire = true, critique = true, fournisseur = null, enLigne = true, flux = false, ou = null, seulement = null, maxJetons = 0, delaiMs = 0, surCerveau = null, permis = null, publique = false, debut = '', echanges = '', fin = '', sujet = '', sansDerniers = false, surCoupe = null, amorce = '', arret = null, chaleur = 0 } = {}) {
  verifierArret(); // « Arrêter » : aucun cerveau n'est appelé, rien n'est inventé
  ou ??= cerveauImpose();
  const fil = flux ? fluxEnCours() : null;
  const { ia } = config();
  if (ia.fournisseur === 'aucune') return repli;
  // Une clé ou un mot de passe ne part jamais chez un cerveau, même collé par erreur.
  let masquerTout = t => t; try { ({ masquer: masquerTout } = await import('./memoire.mjs')); consigne = masquerTout(consigne); debut = debut && masquerTout(debut); fin = fin && masquerTout(fin); echanges = echanges && masquerTout(echanges); } catch {}
  if (!debut || !consigne.startsWith(debut)) debut = ''; // un secret masqué à cheval : on fait comme avant
  if (!fin || !consigne.endsWith(fin) || debut.length + fin.length > consigne.length) fin = '';
  laisserLaPlace(debut); // rien en fond pendant cette demande, sauf une préparation qui lit déjà ce même début (preparer.mjs)
  // Avant chaque tâche, Léo relit son carnet de leçons et les échanges utiles.
  // Capacité de réflexion (Paramètres) : rapide = une passe, sans relecture ; approfondie = réfléchir, vérifier, puis relire.
  const reflexion = ia.reflexion || 'equilibree';
  if (reflexion === 'rapide') critique = false;
  if (reflexion === 'approfondie' && critique) consigne = `${debut}Prends le temps de réfléchir : décompose le problème, envisage au moins deux approches, vérifie chaque fait et chaque calcul, puis donne SEULEMENT la réponse finale, claire et complète.\n\n${consigne.slice(debut.length)}`;
  // consigneLocale : ce que reçoit le moteur local ; consigneEnLigne : ce que reçoit un cerveau en ligne.
  let consigneLocale = consigne, consigneEnLigne = consigne, memoireLue = '';
  if (memoire) { try { const { contexte } = await import('./memoire.mjs'); const c = contexte(masquerTout(sujet) || consigne, { sansDerniers }); if (c) { memoireLue = c; consigneLocale = `${debut}${c}\n---\n${consigne.slice(debut.length)}`; if (memoire !== 'local') consigneEnLigne = consigneLocale; } } catch { /* mémoire illisible : on continue sans */ } }
  const pourTous = publique === true ? consigne : typeof publique === 'string' && publique ? publique : null; // jamais la mémoire
  const pour = m => m?.sansPrive ? masquerTout(pourTous) : m?.enLigne ? consigneEnLigne : consigneLocale;
  // FreeLLMAPI : seulement un texte sans rien de personnel (e-mail, téléphone, adresse, chemin, santé, argent, nom…).
  let sansRien = null;
  const accepte = async m => {
    if (!m.sansPrive) return true;
    if (!pourTous || Date.now() - passerelleFermee < 60_000) return false;
    try { const P = await import('./donnees-perso.mjs'); await P.preparer(); sansRien ??= !P.detecter(pourTous).length && Passerelle.sansSecrets(pourTous) === pourTous; } catch { sansRien = false; }
    if (!sansRien) return false;
    // Est-ce bien elle, là, maintenant ? Un autre programme a pu prendre sa porte : il n'aurait ni la clé ni la question.
    const ici = m.passerelle ? await Passerelle.trouver() : await Passerelle.estElle(m.url) ? m.url : null;
    if (!ici) { passerelleFermee = Date.now(); return false; }
    m.url = ici; return true;
  };
  try {
    if (ia.fournisseur !== 'workers-ai' || !enLigne) {
      if (seulement) { ou = 'local'; fournisseur = null; }
      let local = seulement || (ou === 'en-ligne' ? null : await moteurLocal());
      if (ou === 'en-ligne') { const m = await moteurLocal(); if (m?.enLigne) local = m; } // un moteur configuré hors du PC est « en ligne »
      if (ou === 'local') enLigne = false;
      if (!enLigne && local?.enLigne) local = null; // enLigne:false : un moteur configuré hors du PC ne compte pas
      const ligne = enLigne ? cerveauxEnLigne(tache) : []; // enLigne:false : aucun cerveau en ligne
      let chaine = ia.priorite === 'en-ligne' ? [...ligne, local] : [local, ...ligne];
      // Un agent précis de l'équipe : son cerveau passe en premier (les autres restent en secours).
      if (fournisseur) chaine = [...chaine.filter(m => m?.id === fournisseur), ...chaine.filter(m => m?.id !== fournisseur)];
      // Chaque cerveau : son modèle, puis son modèle de secours (ex. le routeur gratuit d'OpenRouter).
      const limite = delaiMs ? Date.now() + delaiMs : 0;
      const essais = chaine.filter(m => m && (!permis || permis(m))).map(m => ({ ...m, ...(maxJetons ? { maxJetons } : {}), ...(amorce ? { amorce, arret, chaleur } : {}) })).flatMap(m => [m, ...(m.secours && m.secours !== m.modele ? [{ ...m, modele: m.secours }] : [])]);
      for (const m of essais) {
        if (!await accepte(m)) continue;
        const reste = limite ? limite - Date.now() : 0; if (limite && reste < 1000) return repli;
        try {
          verifierArret();
          surCerveau?.(m); // surCerveau : dit chez qui la consigne part, avant de l'envoyer
          let consigneM = pour(m);
          if (m.nom === 'Ollama' && !m.enLigne) { // il oublierait le début sans le dire si tout ne tenait pas (fenetre.mjs)
            const t = tenir({ debut, echanges, memoire: memoireLue, suite: consigne.slice(debut.length, consigne.length - fin.length), fin, regle: REGLE_SYSTEME, max: m.maxJetons || 1200, place: await fenetre(m) });
            consigneM = t.texte; if (t.coupe) surCoupe?.(); if (t.max < (m.maxJetons || 1200)) m.maxJetons = t.max;
          }
          let r;
          if (fil) {
            fil.passe(); // un nouvel essai : ce qu'un cerveau précédent avait commencé à écrire est effacé
            fil.etape('cerveau', m.sansPrive ? 'Je demande aux IA gratuites : ça peut prendre 3 minutes…' : 'J’écris la réponse…');
            r = await appelerFlux(m, consigneM, { signal: fil.signal, surMorceau: t => fil.morceau(t), ...(limite ? { delais: { premier: reste, silence: Math.min(reste, FLUX_SILENCE_MS), total: reste } } : m.sansPrive ? { delais: { premier: Passerelle.ATTENTE_MS } } : {}) });
            fil.finPasse();
            if (!r.ok && limite && Date.now() >= limite - 500) { fil.effacer(); return repli; } // temps écoulé : ce qui était commencé est effacé
            if (!r.ok && r.coupe) {
              // Coupé en plein flux : on redemande une fois au même cerveau, sans flux. La page efface ce qu'elle
              // avait, puis reçoit le texte entier d'un coup (jamais de morceau vide).
              verifierArret();
              const r2 = await appeler(m, consigneM, { signal: signalPour() });
              const t2 = r2.ok ? String((await r2.json().catch(() => ({})))?.choices?.[0]?.message?.content || '') : '';
              if (sansPensee(t2).trim()) { fil.effacer(); fil.toutDunCoup(t2); r = { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: t2 } }] }) }; }
            }
          } else r = await appeler(m, consigneM, { signal: signalPour(limite ? reste : m.sansPrive ? Passerelle.ATTENTE_MS : undefined) || (limite || m.sansPrive ? AbortSignal.timeout(limite ? reste : Passerelle.ATTENTE_MS) : undefined) });
          if (r.ok) {
            const t = sansPensee((await r.json()).choices?.[0]?.message?.content).trim();
            if (!t) continue;
            fil?.etape('cerveau', 'Réponse écrite', 'fait');
            if (!critique) return t;
            // Auto-critique : le même cerveau relit et corrige avant l'envoi.
            const { relire } = await import('./critique.mjs');
            const { lecons } = await import('./memoire.mjs');
            fil?.etape('relire', 'Je relis ma réponse…');
            const relu = await relire(t, consigneM, async p => { const r2 = await appeler(m, p, { signal: signalPour() }); return r2.ok ? (await r2.json()).choices?.[0]?.message?.content : ''; }, { lecons: !m.sansPrive && (memoire === true || (memoire === 'local' && !m.enLigne)) ? lecons() : [] }); // pas de mémoire (ou mémoire « locale » vers un cerveau en ligne) : pas de leçons
            verifierArret(); // arrêté pendant la relecture : la réponse n'a pas été vue
            fil?.etape('relire', 'Réponse relue', 'fait');
            return relu;
          }
          // 429 = saturé ou quota épuisé, 404 = modèle retiré, 5xx = panne : on essaie le suivant.
        } catch (e) {
          if (estArret(e)) throw e?.arret ? e : erreurArret(e); // « Arrêter » ou page fermée : ni autre cerveau, ni repli
          if (m.passerelle && estErreurReseau(e)) { passerelleFermee = Date.now(); continue; } // application fermée : normal, au suivant
          noterErreur('ia', pourJournal(e), { details: { fournisseur: m.id || m.nom, modele: m.modele } }); /* injoignable : suivant */
        }
      }
    }
    verifierArret();
    if (enLigne && (!permis || permis({ nom: 'Cloudflare Workers AI', enLigne: true })) && ia.fournisseur === 'workers-ai' && ia.compte && process.env.CLOUDFLARE_API_TOKEN) {
      const modele = ia.modele || '@cf/qwen/qwen3-30b-a3b-fp8'; surCerveau?.({ nom: 'Cloudflare Workers AI', enLigne: true });
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ia.compte}/ai/run/${modele}`, {
        method: 'POST', headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` },
        body: JSON.stringify({ messages: messagesPour(consigneEnLigne) }), signal: signalPour(),
      });
      if (r.ok) return (await r.json()).result?.response?.trim() || repli;
    }
  } catch (e) {
    if (estArret(e)) throw e?.arret ? e : erreurArret(e);
    noterErreur('ia', pourJournal(e)); /* hors ligne ou mal configuré : repli sans IA */
  }
  return repli;
}
