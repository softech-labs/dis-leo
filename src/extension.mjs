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
  if (t) { const l = lireJson('pages-vues.json', []); l.unshift({ url: String(url).slice(0, 500), titre: String(titre).slice(0, 200), resume: t.slice(0, 1500), quand: new Date().toISOString() }); ecrireJson('pages-vues.json', l.slice(0, 10)); }
  return { texte: t || 'Je n’ai pas de cerveau branché pour lire cette page. Branche-en un sur mon tableau (« branche un cerveau »).' };
}

// Le dernier brouillon prêt (post ou message LinkedIn) : l'extension le colle là où tu cliques.
export function dernierBrouillon() {
  const c = cartes().filter(x => x.module === 'linkedin' && x.statut === 'attente' && x.donnees?.texte).pop();
  return c ? { titre: c.titre, texte: c.donnees.texte } : null;
}

// ---------- Mémoire : ce que Léo retient de ce qu'il voit (offres, contacts, dates, leçons) ----------
export const souvenirs = () => lireJson('souvenirs.json', []);
export function retenir(liste, page = {}) {
  const l = souvenirs();
  for (const t of (liste || []).map(x => String(x).trim()).filter(Boolean).slice(0, 5)) {
    if (l.some(s => s.texte.toLowerCase() === t.toLowerCase())) continue;
    l.unshift({ texte: t.slice(0, 300), source: String(page.titre || '').slice(0, 120), url: String(page.url || '').slice(0, 300), quand: new Date().toISOString() });
  }
  ecrireJson('souvenirs.json', l.slice(0, 200));
}

// ---------- « Léo prend la main » : un pas de réflexion à chaque tour ----------
function memoriser(page, resume) {
  const l = lireJson('pages-vues.json', []);
  l.unshift({ url: String(page.url).slice(0, 500), titre: String(page.titre).slice(0, 200), resume: String(resume || '').slice(0, 1500), quand: new Date().toISOString() });
  ecrireJson('pages-vues.json', l.slice(0, 10));
}
export const pagesVues = () => lireJson('pages-vues.json', []);

function lireJsonIA(t) {
  const m = String(t || '').replace(/```(json)?/g, '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

export async function agent({ objectif, tour = 0, page = {}, historique = [], reponses = [], video = '' }) {
  const elements = (page.elements || []).slice(0, 140);
  const liste = elements.map(e => `${e.id}|${e.role}|${e.texte}${e.risque ? '|⚠ action irréversible' : ''}${e.sensible ? '|🔒 sensible' : ''}`).join('\n');
  const consigne = `Tu es Léo, un assistant expert qui pilote le navigateur de l’utilisateur À SA DEMANDE et sous ses yeux. Tu travailles comme un professionnel du domaine de la page (recrutement, développement, réseaux sociaux, achats…) : tu vas à l’essentiel et tu proposes la meilleure suite.
Objectif de l’utilisateur : ${String(objectif).slice(0, 500)}
Page : ${String(page.titre).slice(0, 200)} — ${String(page.url).slice(0, 300)}
Texte visible (extrait) : ${String(page.texte || '').replace(/\s+/g, ' ').slice(0, 4000)}
${video ? `Ce qui est dit dans la vidéo (sous-titres) : ${String(video).slice(0, 9000)}\nPour une vidéo : résume les idées clés, liste les étapes concrètes montrées, et propose comment les appliquer à l’utilisateur.` : ''}
Éléments (id|rôle|texte) :
${liste}
Ce que tu as retenu avant pour lui : ${souvenirs().slice(0, 15).map(s => '- ' + s.texte).join('\n') || 'rien encore'}
Tours précédents : ${JSON.stringify(historique).slice(0, 1500)}
Réponses de l’utilisateur depuis le dernier tour : ${JSON.stringify(reponses)}

Règles strictes :
- Réponds UNIQUEMENT par un objet JSON : {"dire": "...", "question": "..." ou null, "attendre": true/false, "fiabilite": "fiable"|"douteux"|"arnaque"|"inconnu", "pourquoi": "...", "retenir": ["..."], "actions": [{"type": "lire"|"surligner"|"defiler"|"ecrire"|"cliquer"|"ouvrir", "id": n, "texte": "..."}], "fini": true/false}
- "ouvrir" : suivre un lien (id d’un élément « lien ») pour continuer sur une autre page quand c’est utile à l’objectif.
- "dire" : en français simple, 3 phrases max. Au premier tour, explique ce qu’est la page et ce que tu y vois d’utile pour lui.
- Pose une question seulement si tu en as besoin ; mets "attendre": true seulement si tu ne peux rien faire sans la réponse.
- Jamais "cliquer" sur un élément ⚠ (envoyer, publier, payer, supprimer, valider…) : dis à l’utilisateur de le faire lui-même.
- Jamais "ecrire" dans un champ 🔒. N’invente aucune information sur l’utilisateur.
- Juge la crédibilité comme un expert : offre d’emploi, annonce, document, information, vendeur. Indices d’arnaque : paiement ou « frais » demandés au candidat, contact uniquement par WhatsApp/Telegram, salaire irréaliste, urgence, fautes, adresse e-mail gratuite pour une grande entreprise, site au nom bizarre. Mets "fiabilite" et explique "pourquoi" en une phrase ; si c’est une arnaque, conseille clairement de l’ignorer.
- "retenir" : 0 à 3 phrases courtes à garder en mémoire pour lui (offre intéressante + date limite, contact, étape apprise). Rien de sensible (santé, argent personnel, papiers).
- Sers-toi de ce que tu as retenu avant pour faire des liens utiles (« ça ressemble à l’offre vue mardi »).
- 5 actions maximum. "fini": true quand l’objectif est atteint ou qu’il ne reste que des actions pour l’utilisateur.`;
  const brut = await rediger(consigne, { repli: null });
  let p = lireJsonIA(brut);
  if (!p) {
    const titres = elements.filter(e => /^h[12]$/.test(e.role)).slice(0, 4).map(e => e.texte).join(' · ');
    p = brut ? { dire: String(brut).slice(0, 600), question: null, attendre: true, actions: [], fini: false }
      : { dire: `Je vois « ${page.titre} »${titres ? ` : ${titres}` : ''}. Sans cerveau branché, je ne peux pas aller plus loin.`, question: 'Branche un cerveau sur mon tableau (« branche un cerveau »), puis relance-moi.', attendre: false, actions: [], fini: true };
  }
  const ids = new Set(elements.map(e => e.id));
  p.actions = (Array.isArray(p.actions) ? p.actions : []).filter(a => ['lire', 'surligner', 'defiler', 'ecrire', 'cliquer', 'ouvrir'].includes(a?.type) && (a.type === 'defiler' || ids.has(Number(a.id))))
    .filter(a => { const e = elements.find(x => x.id === Number(a.id)); return !(a.type === 'cliquer' && e?.risque) && !(a.type === 'ecrire' && e?.sensible) && !(a.type === 'ouvrir' && (e?.risque || !/^lien/.test(e?.role || ''))); }).slice(0, 5);
  if (tour === 0 || p.fini) memoriser(page, p.dire);
  if (Array.isArray(p.retenir) && p.retenir.length) retenir(p.retenir, page);
  const fiabilite = ['fiable', 'douteux', 'arnaque'].includes(p.fiabilite) ? p.fiabilite : null;
  return { fiabilite, pourquoi: fiabilite ? String(p.pourquoi || '').slice(0, 300) : null, retenu: Array.isArray(p.retenir) ? p.retenir.slice(0, 3).map(String) : [], dire: String(p.dire || '').slice(0, 800), question: p.question ? String(p.question).slice(0, 300) : null, attendre: !!p.attendre, actions: p.actions, fini: !!p.fini };
}
