// Léo se prépare avant ta question. Un cerveau du PC lit d'abord toute la notice de Léo (qui il est, ce qu'il sait faire, ce dont vous parliez), et
// c'est le plus long. Il peut le faire dès que la page s'ouvre, puis quand tu commences à écrire : ta question n'a plus qu'à lire sa propre phrase.
// Il lit ici mot pour mot le même début que ta prochaine demande (debutProchain), et rien ne sort du PC.
import { config } from './store.mjs';
import { enFond } from './cerveau-fond.mjs';
import { GARDER } from './fenetre.mjs';
import { inviteDebut, sansSilence } from './cerveau-direct.mjs';

const ENCORE_CHAUD = 4 * 60_000; // Ollama garde ce qu'il a lu ; après, on le rafraîchit
let derniere = { cle: '', t: 0 }, enCours = null;
export const oublier = () => { derniere = { cle: '', t: 0 }; enCours = null; }; // pour les tests

// → 'prepare' | 'deja' | 'inutile' | 'interrompu'. Ne rejette jamais.
export function preparer(id) { return (enCours ||= faire(id).catch(() => 'interrompu').finally(() => { enCours = null; })); }
async function faire(id) {
  const c = config().ia || {}, I = await import('./ia.mjs');
  // En « approfondie », le cerveau réfléchit autrement ; avec un cerveau en ligne devant, celui du PC n'est qu'un secours.
  if (c.fournisseur === 'aucune' || c.reflexion === 'approfondie' || (c.priorite === 'en-ligne' && I.moteurEnLigne('general'))) return 'inutile';
  const m = await I.moteurLocal(); if (!m || m.enLigne || m.nom !== 'Ollama') return 'inutile';
  const texte = await (await import('./reflexion.mjs')).debutProchain(id); if (!texte) return 'inutile';
  const debut = (await import('./memoire.mjs')).masquer(texte), cle = `${m.modele}\n${debut}`;
  if (cle === derniere.cle && Date.now() - derniere.t < ENCORE_CHAUD) return 'deja';
  const messages = I.messagesPour(debut), direct = sansSilence(m);
  const corps = direct ? { model: m.modele, raw: true, stream: false, keep_alive: GARDER, prompt: inviteDebut(messages), options: { num_predict: 1 } }
    : { model: m.modele, messages, stream: false, keep_alive: GARDER, max_tokens: 1 };
  const ok = await enFond('preparation', async signal => {
    const r = await fetch(direct ? m.url.replace(/\/v1$/, '/api/generate') : `${m.url}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.any([signal, AbortSignal.timeout(240_000)]) });
    await r.arrayBuffer(); return r.ok;
  });
  if (!ok) return 'interrompu';
  derniere = { cle, t: Date.now() }; return 'prepare';
}
