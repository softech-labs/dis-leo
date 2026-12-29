// Léo se prépare avant ta question. Un cerveau du PC lit d'abord toute la notice de Léo (qui il est, ce qu'il sait faire, ce dont vous parliez), et
// c'est le plus long. Il peut le faire dès que la page s'ouvre, puis quand tu commences à écrire : ta question n'a plus qu'à lire sa propre phrase.
// Il lit ici mot pour mot le même début que ta prochaine demande (debutProchain, reflexion.mjs), et rien ne sort du PC.
import { config } from './store.mjs';
import { enFond, tuEcris, laisserLaPlace, autresLectures } from './cerveau-fond.mjs';
import { garderEnTete } from './fenetre.mjs';
import { inviteDebut, sansSilence } from './cerveau-direct.mjs';

const ENCORE_CHAUD = 4 * 60_000; // après, on rafraîchit ce qu'Ollama garde en tête
let derniere = null, enCours = null; // { cle, t, autres } ; { cle, promesse }
export const oublier = () => { derniere = enCours = null; }; // pour les tests

// id : la discussion ouverte ; false : une discussion neuve ; undefined : la courante.
// → 'prepare' | 'deja' | 'inutile' | 'interrompu'. Ne rejette jamais.
export async function preparer(id) {
  try {
    tuEcris();
    const p = await quoi(id); if (!p) return 'inutile';
    if (enCours?.cle === p.cle) return await enCours.promesse;
    if (derniere?.cle === p.cle && derniere.autres === autresLectures() && Date.now() - derniere.t < ENCORE_CHAUD) return 'deja';
    laisserLaPlace(p.debut); // une préparation pour une autre discussion ne sert plus
    const moi = enCours = { cle: p.cle, promesse: lire(p) };
    return await moi.promesse.finally(() => { if (enCours === moi) enCours = null; });
  } catch { return 'interrompu'; }
}
// Quel cerveau, et quel début lui faire lire. null : ça ne servirait à rien.
async function quoi(id) {
  const c = config().ia || {}, I = await import('./ia.mjs');
  // En « approfondie », le cerveau réfléchit autrement ; avec un cerveau en ligne devant, celui du PC n'est qu'un secours.
  if (c.fournisseur === 'aucune' || c.reflexion === 'approfondie' || (c.priorite === 'en-ligne' && I.moteurEnLigne('general'))) return null;
  const m = await I.moteurLocal(); if (!m || m.enLigne || m.nom !== 'Ollama') return null;
  const texte = await (await import('./reflexion.mjs')).debutProchain(id); if (!texte) return null;
  const debut = (await import('./memoire.mjs')).masquer(texte);
  return { m, debut, cle: `${m.modele}\n${debut}`, messages: I.messagesPour(debut) };
}
async function lire({ m, debut, cle, messages }) {
  const direct = sansSilence(m), autres = autresLectures(), corps = direct
    ? { model: m.modele, raw: true, stream: false, ...garderEnTete(m), prompt: inviteDebut(messages), options: { num_predict: 1 } }
    : { model: m.modele, messages, stream: false, ...garderEnTete(m), max_tokens: 1 };
  const ok = await enFond(async signal => {
    const r = await fetch(direct ? m.url.replace(/\/v1$/, '/api/generate') : `${m.url}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps), signal: AbortSignal.any([signal, AbortSignal.timeout(240_000)]) });
    await r.arrayBuffer(); return r.ok;
  }, { debut });
  if (!ok) return 'interrompu';
  derniere = { cle, t: Date.now(), autres }; return 'prepare';
}
