// L'extension de navigateur de Léo (Chrome, Edge, Opera, Brave…).
// Appairage : Léo affiche un code à 6 chiffres sur son tableau, tu le tapes dans l'extension.
// L'extension reçoit alors un jeton à elle, révocable, qui n'ouvre QUE les routes /api/ext/*.
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { lireJson, ecrireJson, cartes } from './store.mjs';
import { rediger } from './ia.mjs';

const F = 'extension.json';
const etat = () => lireJson(F, { jetons: [] });

export function nouveauCode() {
  const e = etat(); e.code = String(randomInt(100000, 1000000)); e.codeExpire = Date.now() + 10 * 60000; ecrireJson(F, e);
  return e.code;
}
export function appairer(code, navigateur = 'navigateur') {
  const e = etat();
  if (!e.code || Date.now() > e.codeExpire || String(code).replace(/\s/g, '') !== e.code) throw new Error('Code invalide ou expiré. Demande un nouveau code à Léo.');
  const jeton = randomBytes(24).toString('hex');
  e.jetons = [...(e.jetons || []).slice(-4), { jeton, navigateur: String(navigateur).slice(0, 40), depuis: new Date().toISOString() }];
  delete e.code; delete e.codeExpire; ecrireJson(F, e);
  return jeton;
}
export function autorise(jeton) {
  if (!jeton) return false;
  return etat().jetons.some(j => j.jeton.length === jeton.length && timingSafeEqual(Buffer.from(j.jeton), Buffer.from(jeton)));
}
export function revoquer() { ecrireJson(F, { jetons: [] }); }
export const appareils = () => etat().jetons.map(j => ({ navigateur: j.navigateur, depuis: j.depuis }));

// « Léo, regarde cette page » : il résume et propose des actions utiles, avec son cerveau.
export async function regarder({ url, titre, texte, selection }) {
  const extrait = String(selection || texte || '').replace(/\s+/g, ' ').slice(0, 9000);
  if (/password|mot de passe|carte bancaire|iban|cvv/i.test(String(titre)) && !selection) return { texte: 'Cette page semble sensible (mot de passe, paiement) : je préfère ne pas la lire.' };
  const t = await rediger(`Tu es Léo, l’assistant personnel de l’utilisateur. Il te montre une page web.
Page : ${String(titre).slice(0, 200)} (${String(url).slice(0, 300)})
${selection ? 'Passage sélectionné' : 'Contenu'} : ${extrait}

En français simple : 1) dis en 2 phrases ce que c’est ; 2) propose 1 à 3 actions concrètes que tu peux préparer pour lui (brouillon de réponse, rappel, résumé à garder…). Court.`, { repli: null });
  return { texte: t || 'Je n’ai pas de cerveau branché pour lire cette page. Branche-en un sur mon tableau (« branche un cerveau »).' };
}

// Le dernier brouillon prêt (post ou message LinkedIn) : l'extension le colle là où tu cliques.
export function dernierBrouillon() {
  const c = cartes().filter(x => x.module === 'linkedin' && x.statut === 'attente' && x.donnees?.texte).pop();
  return c ? { titre: c.titre, texte: c.donnees.texte } : null;
}
