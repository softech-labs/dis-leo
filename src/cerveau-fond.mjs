// Ollama ne fait qu'une chose à la fois. Ce que Léo lui donne d'avance (lire sa notice, résumer une vieille discussion) passe donc
// toujours APRÈS toi : dès que tu écris, le travail de fond s'arrête et laisse la place. Un résumé interrompu est repris plus tard.
// La préparation, elle, n'est pas du temps perdu quand c'est une discussion qui commence : elle lit exactement ce que ta demande va relire.
import { AsyncLocalStorage } from 'node:async_hooks';
const travaux = new Set(), DEDANS = new AsyncLocalStorage(); // DEDANS : un travail de fond ne se chasse pas lui-même
// Lance fn(signal) en fond. nom : 'preparation' ou autre chose. Rend une promesse qui ne rejette jamais ; null si interrompu ou raté.
export async function enFond(nom, fn) {
  const t = { nom, ctrl: new AbortController() }; travaux.add(t);
  try { return await DEDANS.run(true, () => fn(t.ctrl.signal)); } catch { return null; } finally { travaux.delete(t); }
}
export function laisserLaPlace({ garder = null } = {}) { if (DEDANS.getStore()) return; for (const t of travaux) if (t.nom !== garder) { t.ctrl.abort(new Error('Une vraie demande passe avant')); travaux.delete(t); } }

// Les résumés de discussion : un seul à la fois, quand Léo est tranquille depuis un moment. Interrompu, il attend le prochain calme.
const CALME_MS = 20_000;
let attend = new Map(), minuteur = null, enCours = 0, calme = CALME_MS;
export const reglerCalme = ms => { calme = ms; }; // pour les tests
const armer = () => { clearTimeout(minuteur); if (attend.size && !enCours) { minuteur = setTimeout(faire, calme); minuteur.unref?.(); } };
async function faire() {
  if (enCours || !attend.size) return;
  const [cle, fn] = attend.entries().next().value; let interrompu = false;
  await enFond('resume', async s => { s.addEventListener('abort', () => { interrompu = true; }, { once: true }); await fn(s); });
  if (!interrompu && attend.get(cle) === fn) attend.delete(cle);
  armer();
}
export function auCalme(cle, fn) { attend.set(cle, fn); armer(); }
// Autour d'une demande de la personne : rien en fond pendant qu'elle attend sa réponse.
export async function passerDevant(fn, { garder = 'preparation' } = {}) {
  enCours++; clearTimeout(minuteur); laisserLaPlace({ garder });
  try { return await fn(); } finally { enCours--; armer(); }
}
