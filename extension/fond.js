// Service de fond : c'est lui (et lui seul) qui parle à Léo sur ton PC, avec le jeton d'appairage.
// La page web ne voit jamais le jeton.
const LEO = 'http://127.0.0.1:4747';
chrome.runtime.onMessage.addListener((msg, envoyeur, repondre) => {
  if (msg?.leo !== true) return;
  (async () => {
    const { jeton } = await chrome.storage.local.get('jeton');
    if (!jeton) return { erreur: 'Extension pas encore connectée à Léo.' };
    const r = await fetch(LEO + msg.chemin, { method: 'POST', headers: { 'content-type': 'application/json', 'x-leo-ext': jeton }, body: JSON.stringify(msg.corps || {}) });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { erreur: j.erreur || 'Léo ne répond pas.' };
  })().then(repondre, e => repondre({ erreur: 'Léo est injoignable : est-il lancé sur ton PC ?' }));
  return true;
});
