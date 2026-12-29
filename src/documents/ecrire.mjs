// Faire écrire le cerveau du PC (Ollama) dans une forme imposée, et montrer la réponse pendant qu'il l'écrit.
// Pourquoi : laissé libre, « qwen3:4b » raconte ce qu'il va faire (« Je dois répondre… ») ou dit « je ne le trouve pas » sur un document
// d'une page (mesuré avec le vrai Ollama le 25 décembre 2026). Avec des cases à remplir, il répond. Tout reste sur le PC.
import { invite, sansSilence } from '../cerveau-direct.mjs';
import { jetons } from './passages.mjs';
import { garderEnTete } from '../fenetre.mjs';
import { laisserLaPlace } from '../cerveau-fond.mjs';
import { REGLE_SYSTEME } from '../ia.mjs';

const T = { type: 'string' }, COURT = { type: 'string', maxLength: 500 }, N = { type: 'integer' };
const objet = champs => ({ type: 'object', properties: champs, required: Object.keys(champs) });
const liste = (champs, min, max) => ({ type: 'array', items: objet(champs), minItems: min, maxItems: max });
// Les formes : les cases demandées au cerveau, et comment chaque case est écrite à l'écran [avant, après].
// 500 lettres au plus par explication : sinon « qwen3:4b » parle d'un seul point pendant 4 minutes.
// Les noms des cases sont dans l'ordre de l'alphabet EXPRÈS : certains modèles d'Ollama les remplissent dans cet ordre-là, pas dans
// celui du schéma (mesuré avec « qwen3:4b-instruct » : le titre arrivait après l'explication).
export const FORMES = {
  points: { schema: ([min, max] = [4, 7], plus = false) => objet({ document: COURT, points: liste({ aspect: T, explication: COURT, passage: N }, min, max), ...(plus ? { verifier: COURT } : {}) }),
    ecrit: { document: ['', '\n\n'], aspect: [n => `${n}. **`, '** : '], explication: ['', ''], passage: [' [', ']\n'], verifier: ['\n**À vérifier** : ', ''] } },
  question: { schema: () => objet({ direct: T, passage: N, suite: liste({ aspect: T, info: T, passage: N }, 0, 8) }),
    ecrit: { direct: ['', ''], passage: [' [', ']\n'], aspect: [n => `${n === 1 ? '\n' : ''}- **`, '** : '], info: ['', ''] } },
  notes: { schema: () => objet({ notes: liste({ note: T, passage: N }, 2, 6) }), ecrit: { note: ['', ''], passage: [' [', ']\n'] } },
};

// Lit le JSON lettre par lettre pendant que le cerveau l'écrit, même pas fini : sur(case, 'debut' | 'suite' | 'fin', texte).
export function lecteurForme(sur) {
  const pile = []; let cle = '', dans = null, nombre = '', echap = null, texte = '';
  const envoyer = () => { if (texte && dans === 'valeur') { sur(cle, 'suite', texte); texte = ''; } };
  return morceau => {
    for (const c of morceau) {
      const o = pile.at(-1);
      if (dans) {
        if (echap !== null) {
          echap += c; if (echap[0] === 'u' && echap.length < 5) continue;
          texte += echap[0] === 'u' ? String.fromCharCode(parseInt(echap.slice(1), 16) || 32) : { n: ' ', t: ' ', r: '', b: '', f: '' }[c] ?? c; echap = null;
        } else if (c === '\\') echap = '';
        else if (c === '"') { if (dans === 'cle') cle = texte; else { envoyer(); sur(cle, 'fin', ''); } texte = ''; dans = null; }
        else texte += c === '\n' ? ' ' : c;
        continue;
      }
      if (/[\d.-]/.test(c)) { nombre += c; continue; }
      if (nombre) { sur(cle, 'debut', ''); sur(cle, 'suite', nombre); sur(cle, 'fin', ''); nombre = ''; }
      if (c === '"') { dans = o?.type === '{' && !o.valeur ? 'cle' : 'valeur'; if (dans === 'valeur') sur(cle, 'debut', ''); }
      else if (c === '{' || c === '[') pile.push({ type: c, valeur: c === '[' });
      else if (c === '}' || c === ']') pile.pop();
      else if (c === ':' && o) o.valeur = true;
      else if (c === ',' && o?.type === '{') o.valeur = false;
    }
    envoyer(); // un texte part tout de suite ; un nom de case coupé attend la suite
  };
}
// Les cases → du texte lisible, au fil de l'eau. Une case ouverte puis fermée sans rien dedans n'écrit rien.
function versTexte(forme, dire) {
  const { ecrit } = FORMES[forme], n = {}; let vide = true;
  return lecteurForme((cle, etat, t) => {
    const e = ecrit[cle]; if (!e) return;
    if (etat === 'debut') { vide = true; n[cle] = (n[cle] || 0) + 1; return; }
    if (etat === 'suite') { if (vide) { t = t.trimStart(); if (!t) return; dire(typeof e[0] === 'function' ? e[0](n[cle]) : e[0]); vide = false; if (cle === 'aspect') t = t[0].toUpperCase() + t.slice(1); } dire(t); return; }
    if (!vide) dire(e[1]);
  });
}

const PREMIER_MOT = 480_000, SILENCE = 120_000;
// → { texte, fini, raison } : texte = ce qui est écrit (gardé même si le cerveau s'arrête au milieu) ; raison = pourquoi il n'a pas fini.
// null : ce cerveau ne connaît pas les cases à remplir (pas Ollama, modèle ancien) ; l'appelant passe par le chemin habituel.
// schema et sur : une forme donnée par l'appelant, et ses cases reçues une par une (animation/scenario.mjs) au lieu d'un texte pour l'écran.
export async function ecrireForme(m, consigne, { forme, args = [], schema = null, sur = null, max = 1100, signal, dire = () => {}, finAu = Date.now() + 600_000 } = {}) {
  const messages = [{ role: 'system', content: REGLE_SYSTEME }, { role: 'user', content: consigne }], base = m.url.replace(/\/v1$/, ''), format = schema || FORMES[forme].schema(...args);
  // Ollama garde 4 096 jetons (question + réponse) : la réponse prend ce qui reste, sinon il oublierait le début sans le dire.
  max = Math.max(300, Math.min(max, 3950 - messages.reduce((t, x) => t + jetons(x.content), 0)));
  // Les qwen3 reçoivent leur texte prêt à lire : phase de réflexion déjà fermée pour « qwen3:4b », pas de réflexion pour « instruct ».
  const direct = sansSilence(m) || /^qwen3:[\w.-]*instruct/i.test(m.modele), texteDirect = () => { const t = invite(messages); return sansSilence(m) ? t : t.replace(/<think>\s*<\/think>\s*$/, ''); };
  const corps = { model: m.modele, stream: true, format, ...garderEnTete(m), options: { temperature: 0.2, num_predict: max }, ...(direct ? { raw: true, prompt: texteDirect() } : { think: false, messages }) };
  laisserLaPlace(); // rien en fond pendant que tu attends ton document
  const ctrl = new AbortController(), arreter = () => ctrl.abort(signal.reason); if (signal?.aborted) throw signal.reason; signal?.addEventListener('abort', arreter, { once: true });
  const debut = Date.now(); let texte = '', raison = null, mots = 0, minuteur;
  const attendre = ms => { clearTimeout(minuteur); minuteur = setTimeout(() => { raison = mots ? 'silence' : 'aucun-mot'; ctrl.abort(new Error(raison)); }, Math.max(1000, Math.min(ms, finAu - Date.now()))); };
  attendre(PREMIER_MOT);
  const lire = sur ? lecteurForme(sur) : versTexte(forme, t => { texte += t; dire(t); });
  const rendre = () => ({ texte: texte.trim(), fini: !raison, raison, secondes: Math.round((Date.now() - debut) / 1000), mots });
  try {
    const demander = () => fetch(`${base}/api/${direct ? 'generate' : 'chat'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal, body: JSON.stringify(corps) });
    // Node abandonne après 5 minutes sans réponse. Sur un PC lent, Ollama lit encore : on redemande une fois, il garde ce qu'il a déjà lu.
    const r = await demander().catch(e => { if (e?.cause?.code !== 'UND_ERR_HEADERS_TIMEOUT' || ctrl.signal.aborted) throw e; return demander(); });
    if (!r.ok || !r.body) { try { await r.body?.cancel(); } catch { /* fermé */ } if ([400, 404, 405, 501].includes(r.status)) return null; raison = `erreur ${r.status}`; return rendre(); }
    const dec = new TextDecoder(); let reste = '', fin = null, blancs = 0;
    const ligne = l => {
      let j; try { j = JSON.parse(l); } catch { return; }
      if (j.error) { raison = `erreur ${String(j.error).slice(0, 80)}`; return; }
      const t = j.response ?? j.message?.content ?? ''; if (t) { mots++; blancs = t.trim() ? 0 : blancs + t.length; lire(t); } if (j.done) fin = j;
    };
    for await (const bloc of r.body) {
      reste += dec.decode(bloc, { stream: true }); let k;
      while ((k = reste.indexOf('\n')) >= 0) {
        ligne(reste.slice(0, k)); reste = reste.slice(k + 1);
      }
      if (raison) break; // Ollama a dit qu'il était en panne : inutile d'attendre la suite
      attendre(SILENCE);
      if (Date.now() > finAu) { raison = 'trop-long'; break; }
      if (blancs > 150) { raison = 'boucle'; break; } // il n'écrit plus que des espaces
    }
    if (reste.trim()) ligne(reste);
    if (!mots && !fin) return null; // une réponse qui n'est pas celle d'Ollama
    raison ??= !fin ? 'coupe' : fin.done_reason === 'length' ? 'trop-long' : null;
  } catch (e) {
    if (signal?.aborted) throw signal.reason ?? e;
    if (!raison && !mots && !/^(?:AbortError|TimeoutError)$/.test(e?.name) && e?.cause?.code !== 'UND_ERR_HEADERS_TIMEOUT' && Date.now() - debut < 2000) return null; // rien au bout du fil : le chemin habituel essaie
    raison ??= e?.cause?.code === 'UND_ERR_HEADERS_TIMEOUT' ? 'aucun-mot' : `erreur ${e?.cause?.code || e?.name || ''}`.trim();
  } finally { clearTimeout(minuteur); signal?.removeEventListener('abort', arreter); try { ctrl.abort(); } catch { /* fini */ } }
  return rendre();
}
