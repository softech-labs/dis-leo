// Ollama ne fait qu'une chose à la fois. Ce que Léo lui donne d'avance (lire sa notice, résumer une vieille discussion) passe donc
// toujours APRÈS toi : dès que tu écris, un résumé en cours s'arrête et laisse la place. Il est repris plus tard.
// Une préparation, elle, n'est gardée que si ta demande commence par ce qu'elle est en train de lire : alors rien n'est perdu.
import { AsyncLocalStorage } from 'node:async_hooks';
const travaux = new Set(), DEDANS = new AsyncLocalStorage(); // DEDANS : un travail de fond ne se chasse pas lui-même
let autres = 0; // change quand Ollama a lu autre chose que le début préparé (preparer.mjs)
export const autresLectures = () => autres;
// Lance fn(signal) en fond. debut : le texte qu'il fait lire, pour une préparation. Ne rejette jamais : null si interrompu ou raté.
export async function enFond(fn, { debut = null } = {}) {
  const t = { debut, ctrl: new AbortController() }; travaux.add(t); if (debut === null) autres++;
  try { return await DEDANS.run(true, () => fn(t.ctrl.signal)); } catch { return null; } finally { travaux.delete(t); }
}
// debut : ce par quoi commence la demande qui arrive ('' : elle n'a rien en commun avec une préparation).
export function laisserLaPlace(debut = '') {
  if (DEDANS.getStore()) return;
  if (!debut) autres++;
  chasser(t => t.debut && debut.startsWith(t.debut));
}
function chasser(garder) { for (const t of travaux) if (!garder(t)) { t.ctrl.abort(new Error('Une vraie demande passe avant')); travaux.delete(t); } }

// Les résumés de discussion : un seul à la fois, quand Léo est tranquille depuis un moment. Interrompu, il attend le prochain calme.
const attend = new Map(); let minuteur = null, enCours = 0, calme = 20_000;
export const reglerCalme = ms => { calme = ms; }; // pour les tests
const armer = () => { clearTimeout(minuteur); if (attend.size && !enCours) { minuteur = setTimeout(faire, calme); minuteur.unref?.(); } };
async function faire() {
  if (enCours || !attend.size) return;
  const [cle, fn] = attend.entries().next().value; let interrompu = false;
  await enFond(async s => { s.addEventListener('abort', () => { interrompu = true; }, { once: true }); await fn(s); });
  if (!interrompu && attend.get(cle) === fn) attend.delete(cle);
  armer();
}
export function auCalme(cle, fn) { attend.set(cle, fn); armer(); }
// Tu commences à écrire : le résumé en cours s'arrête, et le calme repart de zéro. Les préparations restent.
export function tuEcris() { chasser(t => t.debut !== null); armer(); }
// Autour d'une demande de la personne : rien en fond pendant qu'elle attend sa réponse.
export async function passerDevant(fn) {
  enCours++; tuEcris();
  try { return await fn(); } finally { enCours--; armer(); }
}
