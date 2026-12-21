// Service de fond : c'est lui (et lui seul) qui parle à Léo sur ton PC, avec le jeton d'appairage.
// La page web ne voit jamais le jeton.
const LEO = 'http://127.0.0.1:4747';
// Navigation : quand Léo ouvre un lien, il reprend sur la nouvelle page (si tu l'y as autorisé).
chrome.runtime.onMessage.addListener((msg, envoyeur) => {
  if (msg?.leoSuite && envoyeur.tab) chrome.storage.session.set({ ['suite:' + envoyeur.tab.id]: { objectif: msg.objectif, historique: msg.historique, restant: msg.restant, quand: Date.now() } });
});
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete') return;
  const cle = 'suite:' + tabId; const { [cle]: s } = await chrome.storage.session.get(cle);
  if (!s || Date.now() - s.quand > 60000 || s.restant <= 0) return;
  await chrome.storage.session.remove(cle);
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['agent.js'] });
    await chrome.scripting.executeScript({ target: { tabId }, args: [s.objectif, s.historique], func: (o, h) => window.__leoAgent?.continuer(o, h) });
  } catch { /* pas d'autorisation pour ce site : l'utilisateur relance Léo d'un clic */ }
});
// Les scripts de page (agent.js) n'ont droit qu'à ces chemins : une page piégée ne peut pas discuter avec Léo
// ni répondre « oui » à une carte. (La popup parle à Léo directement, sans passer par ici.)
const CHEMINS_PERMIS = ['/api/ext/agent', '/api/ext/suite'];
chrome.runtime.onMessage.addListener((msg, envoyeur, repondre) => {
  if (msg?.leo !== true) return;
  if (!CHEMINS_PERMIS.includes(msg.chemin)) { repondre({ erreur: 'Chemin refusé.' }); return; }
  (async () => {
    const { jeton } = await chrome.storage.local.get('jeton');
    if (!jeton) return { erreur: 'Extension pas encore connectée à Léo.' };
    const r = await fetch(LEO + msg.chemin, { method: 'POST', headers: { 'content-type': 'application/json', 'x-leo-ext': jeton }, body: JSON.stringify(msg.corps || {}) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { erreur: j.erreur || 'Léo ne répond pas.' };
  })().then(repondre, e => repondre({ erreur: 'Léo est injoignable : est-il lancé sur ton PC ?' }));
  return true;
});
