// Popup de l'extension : appairage avec Léo (code à 6 chiffres), puis « regarde cette page » et « colle le brouillon ».
const LEO = 'http://127.0.0.1:4747';
const m = document.getElementById('m');
const el = (t, a = {}, ...e) => { const n = document.createElement(t); Object.assign(n, a); n.append(...e); return n; };
const get = k => new Promise(r => chrome.storage.local.get(k, v => r(v[k])));
const set = o => new Promise(r => chrome.storage.local.set(o, r));

// Séance 24 : sources vérifiées. Le moteur les a déjà vérifiées ; on revérifie le protocole et on construit avec textContent.
function lienSur(u) { if (typeof u !== 'string' || !/^https?:\/\//i.test(u.trim())) return null; try { const x = new URL(u.trim()); return x.protocol === 'https:' || x.protocol === 'http:' ? x : null; } catch { return null; } }
function blocSources(sources) {
  if (!Array.isArray(sources)) return '';
  const ol = el('ol');
  for (const s of sources) {
    if (ol.children.length >= 4) break;
    const x = s && typeof s === 'object' ? lienSur(s.url) : null; if (!x) continue;
    const n = Number.isInteger(s.n) && s.n > 0 && s.n < 100 ? s.n : ol.children.length + 1;
    const site = String(s.site || x.hostname.replace(/^www\./, '')).slice(0, 60);
    ol.append(el('li', {}, el('a', { href: x.href, target: '_blank', rel: 'noopener noreferrer', textContent: `[${n}] ${String(s.titre || site).trim().slice(0, 140) || site}` }), el('span', { className: 'site', textContent: site })));
  }
  return ol.children.length ? el('div', { className: 'sources' }, el('p', { className: 'titre', textContent: 'Sources vérifiées' }), ol) : '';
}
// Séance 26 : la carte que Léo présente s'affiche sous sa bulle. Oui / Non / Plus tard renvoient le texte par le chat
// (avec carte: id), comme si on l'avait tapé. Une carte « cliquer » ne se décide pas ici : seulement sur le tableau de Léo.
// Les textes après un clic sont les mêmes que sur le tableau. Pas de « Tout accepter » ici : la popup reste simple.
let questionLeo = null; // posée par ecranPrincipal : envoie un texte à Léo et affiche sa réponse (renvoie true si c'est parti)
const txt = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const NOTES = { 'Oui': 'Ta réponse : Oui.', 'Non': 'Ta réponse : Non.', 'Plus tard': 'Ta réponse : Plus tard.', echec: 'Pas fait, réessaie depuis le tableau.' };
const REPONSES_CARTE = new Set(['oui', 'non', 'plus tard']);
// Fige une carte. Une carte dont la réponse est en route (dataset.attente) attend sa réponse pour se figer.
function figerCarte(k) {
  if (!k || k.classList.contains('figee') || k.dataset.attente) return; k.classList.add('figee'); clearTimeout(k._minuteur);
  k.querySelectorAll('.cb-actions, .cb-raison').forEach(x => x.remove());
  const id = k.dataset.carte, rep = k.dataset.reponse, connue = !!rep && Object.hasOwn(NOTES, rep);
  const pied = el('div', { className: 'cb-pied' }, el('p', { className: 'cb-note', textContent: connue ? NOTES[rep] : 'Plus valable ici.' }));
  if (!connue && id) { const b = el('button', { type: 'button', className: 'cb-revoir', textContent: 'Revoir cette carte' }); b.onclick = () => { b.disabled = true; questionLeo?.('Montre la décision', id); }; pied.append(b); }
  k.append(pied);
}
function blocCarte(c) {
  if (!c || typeof c !== 'object') return '';
  const id = typeof c.id === 'string' || Number.isInteger(c.id) ? String(c.id) : ''; if (!/^[\w-]{1,64}$/.test(id)) return ''; // même règle que le serveur
  const titre = txt(c.titre, 160) || 'Une décision', rang = Number.isInteger(c.rang) && c.rang > 0 ? c.rang : null, total = Number.isInteger(c.total) && c.total > 0 ? c.total : null;
  const k = el('div', { className: 'carte-bulle' }); k.setAttribute('role', 'group'); k.setAttribute('aria-label', 'Décision : ' + titre); k.dataset.carte = id;
  const tete = el('div', { className: 'cb-tete' });
  if (txt(c.nomModule, 60)) tete.append(el('span', { textContent: txt(c.nomModule, 60) }));
  if (rang) tete.append(el('span', { className: 'cb-rang', textContent: total ? `Décision ${rang} sur ${total}` : `Décision ${rang}` }));
  k.append(tete, el('p', { className: 'cb-titre', textContent: titre }));
  if (txt(c.resume, 600)) k.append(el('p', { className: 'cb-resume', textContent: txt(c.resume, 600) }));
  const details = Array.isArray(c.details) ? c.details.filter(x => typeof x === 'string' && x.trim()).slice(0, 4) : [];
  if (details.length) k.append(el('details', {}, el('summary', { textContent: 'Voir le détail' }), ...details.map(x => el('div', { textContent: x.trim().slice(0, 300) }))));
  const z = el('div', { className: 'cb-actions' });
  const bouton = (cls, texte) => { const b = el('button', { type: 'button', className: cls, textContent: texte });
    b.onclick = async () => {
      k.dataset.attente = '1'; k.querySelectorAll('button').forEach(x => { x.disabled = true; });
      let parti = false;
      try { parti = (await questionLeo?.(texte, id, k)) === true; } finally { delete k.dataset.attente; k.dataset.reponse = parti ? texte : 'echec'; figerCarte(k); }
    }; return b; };
  if (c.cliquer === true) {
    const raison = txt(c.raison, 240);
    k.append(el('p', { className: 'cb-raison', textContent: 'Celle-ci se valide sur le tableau de Léo' + (raison ? ` (${raison}).` : '.') }));
    z.append(bouton('', 'Plus tard'));
  } else z.append(bouton('cb-oui', 'Oui'), bouton('cb-non', 'Non'), bouton('', 'Plus tard'));
  k.append(z);
  k._minuteur = setTimeout(() => figerCarte(k), Number.isFinite(c.expireDans) && c.expireDans > 0 ? Math.min(c.expireDans, 3600000) : 600000);
  return k;
}
// Les autres puces utiles (ex. « La suivante ») : de petits boutons qui renvoient leur texte au chat, sans carte.
// Oui / Non / Plus tard sont déjà sur la carte, et « Tout accepter » reste sur le tableau.
function pucesPopup(choix) {
  if (!Array.isArray(choix)) return [];
  return choix.filter(x => typeof x === 'string' && x.trim() && x.trim().length <= 60)
    .map(x => x.trim()).filter(x => !REPONSES_CARTE.has(x.toLowerCase()) && !/tout accepter/i.test(x)).slice(0, 4);
}
function blocPuces(choix) {
  const l = pucesPopup(choix); if (!l.length) return '';
  const z = el('div', { className: 'puces' });
  for (const x of l) { const b = el('button', { type: 'button', textContent: x }); b.onclick = () => { z.querySelectorAll('button').forEach(y => { y.disabled = true; }); questionLeo?.(x); }; z.append(b); }
  return z;
}
// Séance 27 : la popup montre aussi le mode de sa discussion (apprendre, réviser, rechercher ; rien en mode normal).
const NOMS_MODES = { apprendre: 'Mode apprendre', reviser: 'Mode réviser', rechercher: 'Mode rechercher' };
const blocMode = m => typeof m === 'string' && Object.hasOwn(NOMS_MODES, m) ? el('p', { className: 'mode-leo', textContent: NOMS_MODES[m] }) : '';
const reponse = r => [blocMode(r.mode), el('div', { className: 'bulle', textContent: r.texte }), blocSources(r.sources), blocCarte(r.carteBulle), blocPuces(r.choix)];

async function api(chemin, corps) {
  const jeton = await get('jeton');
  const r = await fetch(LEO + chemin, { method: corps ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-leo-ext': jeton || '' }, body: corps ? JSON.stringify(corps) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { await set({ jeton: null }); throw new Error('Léo ne te reconnaît plus : refais l’appairage.'); }
  if (!r.ok) throw new Error(j.erreur || 'Léo ne répond pas.');
  return j;
}

function ecranAppairage(erreur) {
  const champ = el('input', { inputMode: 'numeric', maxLength: 6, placeholder: '••••••' });
  const b = el('button', { className: 'p', textContent: 'Connecter' });
  b.onclick = async () => {
    try { const { jeton } = await fetch(LEO + '/api/ext/appairer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: champ.value, navigateur: navigator.userAgent.match(/(Edg|OPR|Brave|Chrome|Firefox)\/[\d.]+/)?.[0] || 'navigateur' }) }).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.erreur); return j; });
      await set({ jeton }); ecranPrincipal(); } catch (e) { ecranAppairage(e.message); }
  };
  m.replaceChildren(el('p', { textContent: 'Connecte-moi à Léo, une seule fois :' }),
    el('ol', { className: 'etapes' }, el('li', { textContent: 'Ouvre Léo (son tableau) et écris : « connecte mon navigateur ».' }), el('li', { textContent: 'Il t’affiche un code à 6 chiffres.' }), el('li', { textContent: 'Tape-le ici :' })),
    champ, b, erreur ? el('p', { className: 'err', textContent: erreur }) : '');
  champ.focus();
}

async function pageActive() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => ({ url: location.href, titre: document.title, selection: String(getSelection() || ''), texte: (document.querySelector('main, article') || document.body).innerText.slice(0, 20000) }) });
  return { tab, page: result };
}

async function ecranPrincipal() {
  let etat;
  try { etat = await api('/api/ext/etat'); } catch (e) { if (/reconnaît plus/.test(e.message)) return ecranAppairage(e.message); m.replaceChildren(el('p', { className: 'err', textContent: 'Léo est fermé. Lance-le sur ton PC (commande : leo tableau), puis rouvre-moi.' })); return; }
  const sortie = el('div');
  const voir = el('button', { textContent: '👀  Léo, regarde cette page' });
  voir.onclick = async () => { voir.disabled = true; sortie.replaceChildren(el('div', { className: 'bulle', textContent: 'Je lis…' }));
    try { const { page } = await pageActive(); const r = await api('/api/ext/page', page); sortie.replaceChildren(...reponse(r)); }
    catch (e) { sortie.replaceChildren(el('p', { className: 'err', textContent: e.message.includes('Cannot access') ? 'Je ne peux pas lire cette page (page système du navigateur).' : e.message })); }
    voir.disabled = false; };
  const coller = el('button', { textContent: etat.brouillon ? `✍️  Coller : ${etat.brouillon.titre}` : '✍️  Aucun brouillon prêt pour l’instant', disabled: !etat.brouillon });
  coller.onclick = async () => {
    const { tab } = await pageActive();
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [etat.brouillon.texte], func: texte => {
      const cible = document.activeElement?.isContentEditable || /textarea|input/i.test(document.activeElement?.tagName) ? document.activeElement : document.querySelector('[contenteditable="true"], textarea');
      if (!cible) return false; cible.focus();
      if (cible.isContentEditable) document.execCommand('insertText', false, texte); else { cible.value = texte; cible.dispatchEvent(new Event('input', { bubbles: true })); }
      return true; } });
    sortie.replaceChildren(el('div', { className: 'bulle', textContent: result ? 'C’est collé. Relis, puis clique toi-même sur Envoyer ou Publier.' : 'Clique d’abord dans la zone où écrire (message ou post), puis reclique ici.' }));
  };
  const champ = el('input', { placeholder: 'Parle à Léo…', style: 'letter-spacing:normal;text-align:left' });
  // Séance 26 : la popup garde SA discussion (distincte de celle du tableau) et dit sur quelle carte on a cliqué.
  // garder : la carte sur laquelle on a cliqué reste en haut (elle affichera « Ta réponse : … »).
  questionLeo = async (q, carte, garder) => {
    sortie.querySelectorAll('.carte-bulle').forEach(k => { if (k !== garder) clearTimeout(k._minuteur); });
    const haut = garder ? [garder] : [];
    sortie.replaceChildren(...haut, el('div', { className: 'bulle', textContent: '…' }));
    try {
      const corps = { message: q, session: (await get('sessionPopup')) || undefined }; if (carte) corps.carte = carte;
      const r = await api('/api/ext/discuter', corps);
      if (typeof r.session === 'string' && r.session) await set({ sessionPopup: r.session });
      sortie.replaceChildren(...reponse(r)); if (garder) sortie.prepend(garder);
      return true;
    } catch (er) { sortie.replaceChildren(...haut, el('p', { className: 'err', textContent: er.message })); return false; }
  };
  champ.onkeydown = e => { if (e.key !== 'Enter' || !champ.value.trim()) return; const q = champ.value; champ.value = ''; questionLeo(q); };
  const objectif = el('input', { placeholder: 'Ex. : explique-moi cette page et prépare une réponse', style: 'letter-spacing:normal;text-align:left' });
  const main = el('button', { className: 'p', textContent: '🦁  Léo, prends la main' });
  main.onclick = async () => {
    // Pour qu'il puisse continuer de page en page, Léo a besoin d'une autorisation (demandée une seule fois).
    try { if (!(await chrome.permissions.contains({ origins: ['<all_urls>'] }))) await chrome.permissions.request({ origins: ['<all_urls>'] }); } catch {}
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['agent.js'] });
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [objectif.value.trim() || 'Comprends cette page, explique-la-moi simplement et demande-moi ce que je veux faire.'], func: o => window.__leoAgent?.lancer(o) });
      window.close();
    } catch (e) { sortie.replaceChildren(el('p', { className: 'err', textContent: 'Je ne peux pas agir sur cette page (page système du navigateur).' })); }
  };
  m.replaceChildren(objectif, main, voir, coller, champ, sortie, el('p', { className: 'doux', textContent: 'Léo ne clique jamais à ta place sur Envoyer, Publier ou Payer.' }));
}

get('jeton').then(j => j ? ecranPrincipal() : ecranAppairage());
