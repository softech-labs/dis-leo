// « qwen3:4b » (Ollama) réfléchit toujours en silence avant d'écrire : des centaines de mots cachés, une à cinq minutes sur un PC
// ordinaire, et souvent aucune réponse à la fin. « think: false » et « /no_think » n'y changent rien (mesuré sur un vrai Windows).
// Ce qui marche, mesuré le 24 décembre 2026 avec le vrai modèle : lui donner sa phase de réflexion déjà fermée, et lui imposer la forme
// de la réponse (du JSON, vérifié par Ollama lui-même). Un conseil sort alors en 30 secondes au lieu de ne pas sortir en 90.
// Tout reste sur le PC : l'adresse est celle de ton Ollama, rien d'autre n'est appelé.
import { AsyncLocalStorage } from 'node:async_hooks';
import { signalEnCours, verifierArret } from './flux.mjs';
import { laisserLaPlace } from './cerveau-fond.mjs';
import { garderEnTete } from './fenetre.mjs';

// « utilise ollama pour répondre : … » : le cerveau choisi vaut pour toute cette réponse, et pour elle seule.
const CHOIX = new AsyncLocalStorage();
export const avecCerveau = (ou, fn) => CHOIX.run(ou, fn);
export const cerveauImpose = () => CHOIX.getStore() || null;

export const sansSilence = m => !m?.enLigne && /^qwen3:4b$|^qwen3.*thinking/i.test(String(m?.modele || '')) && /:\d+\/v1$/.test(String(m?.url || ''));
const T = { type: 'string' };
export const forme = champs => ({ type: 'object', properties: champs, required: Object.keys(champs) });
export const TEXTE = T, liste = (min, max) => ({ type: 'array', items: T, minItems: min, maxItems: max });
// Une page web ne peut pas fabriquer un faux tour de parole : les balises du modèle sont retirées de tout ce qu'il lit.
const net = s => String(s ?? '').replace(/<\|[^|<>]{0,40}\|>|<\/?think>/g, ' ');
export const invite = messages => `${messages.map(m => `<|im_start|>${m.role === 'system' ? 'system' : m.role === 'assistant' ? 'assistant' : 'user'}\n${net(m.content)}<|im_end|>\n`).join('')}<|im_start|>assistant\n<think>\n\n</think>\n\n`;
// Le même texte, arrêté juste après le dernier mot : ce que Léo fait lire d'avance (preparer.mjs), et que la vraie demande continuera.
export const inviteDebut = messages => { const t = invite(messages); return t.slice(0, t.lastIndexOf('<|im_end|>')); };
// repeat_penalty : du code répète les mêmes noms, c'est normal. Puni pour ces répétitions, le modèle écrivait « valide 612345678' » au lieu de « valideNumero('612345678') »
// dans quatre tests sur dix, et « clean 1 » au lieu de « cleanNum[1] » (vu le 31 décembre 2026).
export const generer = (m, messages, format, { stream = false, max = 1200, signal, temperature = 0.3, seed, amorce = '', arret = null } = {}) => fetch(m.url.replace(/\/v1$/, '/api/generate'), {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
  body: JSON.stringify({ model: m.modele, raw: true, stream, ...garderEnTete(m), prompt: invite(messages) + amorce, format, options: { temperature, num_predict: max, ...(amorce ? { repeat_penalty: 1, presence_penalty: 0, frequency_penalty: 0, stop: ['</think>', '<|im_start|>', ...(arret ? [arret] : [])] } : {}), ...(seed === undefined ? {} : { seed }) } }),
});

// Le texte d'un champ « reponse » au fil de l'eau, alors que le JSON n'est pas fini : {"reponse":"Bon<ici>…
export function lireChaine() {
  let brut = '', debut = -1, i = 0, fini = false;
  return morceau => {
    brut += morceau; if (fini) return '';
    if (debut < 0) { const m = /"reponse"\s*:\s*"/.exec(brut); if (!m) return ''; debut = i = m.index + m[0].length; }
    let out = '';
    while (i < brut.length) {
      const c = brut[i];
      if (c === '"') { fini = true; break; }
      if (c === '\\') {
        const n = brut[i + 1]; if (n === undefined) break;
        if (n === 'u') { const h = brut.slice(i + 2, i + 6); if (h.length < 4) break; out += String.fromCharCode(parseInt(h, 16) || 32); i += 6; continue; }
        out += { n: '\n', t: ' ', r: '' }[n] ?? n; i += 2; continue;
      }
      out += c; i++;
    }
    return out;
  };
}

// Même contrat que l'adresse « /chat/completions » (avec ou sans flux) : ia.mjs ne voit pas la différence. null : ça n'a pas marché, on passe
// par le chemin habituel.
// amorce : du code, pas une phrase. Le ranger dans du JSON abîme les retours à la ligne et les guillemets : on écrit nous-mêmes le début de la réponse,
// et le modèle continue, sans forme imposée, jusqu'à « arret » s'il y en a un (la fin du bloc de code). La réponse rendue commence par cette amorce. (Sans l'arrêt sur « </think> », il refermait une réflexion
// qu'il n'avait pas ouverte et réécrivait tout une deuxième fois : mesuré le 29 décembre 2026.)
export async function envoyerDirect(m, messages, { stream = false, signal, max, amorce = '', arret = null, chaleur = 0.2 } = {}) {
  if (amorce) {
    let r; try { r = await generer(m, messages, undefined, { max: max || 1200, signal, temperature: chaleur || 0.2, amorce, arret }); } catch (e) { if (signal?.aborted) throw e; return null; }
    const t = r.ok ? String((await r.json().catch(() => ({}))).response || '') : ''; return t.trim() ? Response.json({ choices: [{ message: { content: amorce + t } }] }) : null;
  }
  let r; try { r = await generer(m, messages, forme({ reponse: T }), { stream, max: max || 1200, signal }); } catch (e) { if (signal?.aborted) throw e; return null; }
  if (!r.ok || !r.body) { try { await r.body?.cancel(); } catch { /* fermé */ } return null; }
  if (!stream) {
    const lire = lireChaine(), texte = lire(String((await r.json().catch(() => ({}))).response || '')).trim();
    return texte ? Response.json({ choices: [{ message: { content: texte } }] }) : null;
  }
  const lire = lireChaine(), dec = new TextDecoder(), enc = new TextEncoder(); let reste = '';
  const versSSE = new TransformStream({
    transform(bloc, c) {
      reste += dec.decode(bloc, { stream: true });
      let k; while ((k = reste.indexOf('\n')) >= 0) {
        const l = reste.slice(0, k); reste = reste.slice(k + 1); if (!l.trim()) continue;
        let j; try { j = JSON.parse(l); } catch { continue; }
        const t = lire(String(j.response || '')); if (t) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`));
        if (j.done) c.enqueue(enc.encode('data: [DONE]\n\n'));
      }
    },
  });
  return new Response(r.body.pipeThrough(versSSE), { headers: { 'Content-Type': 'text/event-stream' } });
}

// Le cerveau s'est arrêté au milieu (sa longueur est limitée) : ce qui est déjà écrit reste bon. La dernière phrase coupée est retirée.
export function lireCases(brut, champs) {
  const t = String(brut || ''); try { return JSON.parse(t); } catch { /* coupé : on lit case par case */ }
  const o = {}, chaine = '"((?:[^"\\\\]|\\\\.)*)', texte = (s, finie) => { let x; try { x = JSON.parse(`"${s.replace(/\\(?:u[\da-f]{0,3})?$/i, '')}"`); } catch { return ''; } return finie ? x : x.slice(0, Math.max(x.lastIndexOf('.'), x.lastIndexOf('!'), x.lastIndexOf(']')) + 1); };
  for (const [k, v] of Object.entries(champs)) {
    if (v.type === 'array') {
      const debut = new RegExp(`"${k}"\\s*:\\s*\\[`).exec(t); if (!debut) { o[k] = []; continue; }
      o[k] = []; let reste = t.slice(debut.index + debut[0].length), m;
      while ((m = new RegExp(`^[\\s,]*${chaine}("?)`).exec(reste))) { const x = texte(m[1], !!m[2]); if (x) o[k].push(x); reste = reste.slice(m[0].length); if (!m[2]) break; }
    } else { const m = new RegExp(`"${k}"\\s*:\\s*${chaine}("?)`).exec(t); o[k] = m ? texte(m[1], !!m[2]) : ''; }
  }
  return Object.values(o).some(x => x.length) ? o : null;
}

// Une réponse rangée dans des cases (champs) : { … } ou null. Le cerveau du PC passe par la forme imposée ; un autre cerveau reçoit la même
// demande en mots, et son JSON est lu avec prudence. ou : 'local', 'en-ligne' ou null (ton ordre habituel).
export async function remplir(consigne, champs, { ou = null, max = 260, delaiMs = 60_000, systeme = '' } = {}) {
  verifierArret();
  const I = await import('./ia.mjs'), { config } = await import('./store.mjs'), ia = config().ia || {};
  if (ia.fournisseur === 'aucune') return null;
  ou ??= I.cerveauImpose();
  try { consigne = (await import('./memoire.mjs')).masquer(consigne); } catch { /* sans carnet */ }
  const verifier = o => (o && typeof o === 'object' && Object.keys(champs).every(k => (champs[k].type === 'array' ? Array.isArray(o[k]) : typeof o[k] === 'string')) ? o : null);
  const local = ou === 'en-ligne' ? null : await I.moteurLocal().catch(() => null);
  const enLigneDabord = ou !== 'local' && ia.priorite === 'en-ligne' && I.moteurEnLigne('general');
  if (local && sansSilence(local) && !enLigneDabord) {
    laisserLaPlace();
    const s = signalEnCours(), signal = s ? AbortSignal.any([s, AbortSignal.timeout(delaiMs)]) : AbortSignal.timeout(delaiMs);
    try {
      const r = await generer(local, [{ role: 'system', content: systeme || I.REGLE_SYSTEME }, { role: 'user', content: consigne }], forme(champs), { max, signal });
      if (r.ok) return verifier(lireCases((await r.json()).response, champs));
    } catch { verifierArret(); }
    return null;
  }
  const t = await I.rediger(`${consigne}\n\nRéponds seulement avec un objet JSON, sans rien autour, avec ces champs : ${Object.entries(champs).map(([k, v]) => `"${k}" (${v.type === 'array' ? 'liste de textes' : 'texte'})`).join(', ')}.`, { repli: null, memoire: false, critique: false, ou, delaiMs, maxJetons: max * 2 });
  try { return verifier(JSON.parse(/\{[\s\S]*\}/.exec(String(t || ''))[0])); } catch { return null; }
}
