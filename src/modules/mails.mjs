// Module Mails (Gmail) : regroupe ta boîte par expéditeur en lisant SEULEMENT les en-têtes.
// 2 000 mails -> quelques dizaines de cartes. 0 jeton : aucune IA ne lit tes mails.
// Actions possibles après ton oui : archiver (jamais supprimer) et se désabonner en un clic.
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { config, lireJson, ecrireJson } from '../store.mjs';
import { requete } from '../reseau.mjs';

export const besoinReseau = true;
const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SCOPE = 'https://www.googleapis.com/auth/gmail.modify';

// --- Connexion Google (OAuth "application de bureau", PKCE, retour sur 127.0.0.1) ---
export async function connecter({ ouvrir = console.log } = {}) {
  const { mails = {} } = config();
  if (!mails.clientId) throw new Error('Ajoute mails.clientId et mails.clientSecret dans config.json (voir README).');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const etat = randomBytes(16).toString('hex');
  const code = await new Promise((ok, ko) => {
    const srv = createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.searchParams.get('state') !== etat) { res.end('État invalide.'); return; }
      res.end('Mandat est connecté à Gmail. Tu peux fermer cet onglet.');
      srv.close();
      u.searchParams.get('code') ? ok(u.searchParams.get('code')) : ko(new Error('Connexion refusée.'));
    }).listen(0, '127.0.0.1', () => {
      const retour = `http://127.0.0.1:${srv.address().port}`;
      srv.retour = retour;
      const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: mails.clientId, redirect_uri: retour, response_type: 'code', scope: SCOPE,
        code_challenge: challenge, code_challenge_method: 'S256', state: etat, access_type: 'offline', prompt: 'consent',
      });
      ouvrir(url);
    });
    connecter.srv = srv;
  });
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code, client_id: mails.clientId, client_secret: mails.clientSecret || '',
      redirect_uri: connecter.srv.retour, grant_type: 'authorization_code', code_verifier: verifier,
    }),
  });
  const jeton = await r.json();
  if (!jeton.refresh_token) throw new Error('Google n’a pas renvoyé de jeton de rafraîchissement.');
  ecrireJson('gmail.json', { refresh_token: jeton.refresh_token });
  return true;
}

async function acces() {
  const { mails = {} } = config();
  const g = lireJson('gmail.json', null);
  if (!g?.refresh_token) throw new Error('Ta boîte Gmail n’est pas encore branchée. Va dans ⚙ Paramètres › Connecteurs › Gmail : 2 minutes, je te guide. En attendant, je peux déjà préparer tes mails en brouillon une fois la boîte branchée.');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: mails.clientId, client_secret: mails.clientSecret || '', refresh_token: g.refresh_token, grant_type: 'refresh_token' }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('La connexion Gmail a expiré : rebranche-la dans ⚙ Paramètres › Connecteurs › Gmail.');
  return j.access_token;
}

// --- Analyse : en-têtes seulement ---
export function adresse(from) {
  const m = /<([^>]+)>/.exec(from || '');
  return (m ? m[1] : String(from || '')).trim().toLowerCase();
}
export function nom(from) {
  const n = String(from || '').replace(/<[^>]+>/, '').replace(/"/g, '').trim();
  return n || adresse(from);
}

export function regrouper(messages) {
  const groupes = new Map();
  for (const m of messages) {
    const a = adresse(m.from);
    if (!groupes.has(a)) groupes.set(a, { adresse: a, nom: nom(m.from), ids: [], desabo: null, desaboPost: false, nonLus: 0 });
    const g = groupes.get(a);
    g.ids.push(m.id);
    if (m.nonLu) g.nonLus++;
    if (m.listUnsubscribe && !g.desabo) { g.desabo = m.listUnsubscribe; g.desaboPost = /one-click/i.test(m.listUnsubscribePost || ''); }
  }
  return [...groupes.values()];
}

export function versCartes(groupes) {
  const cartes = [];
  for (const g of groupes.sort((a, b) => b.ids.length - a.ids.length)) {
    const masse = g.desabo || g.ids.length >= 5;
    if (!masse) continue; // mails de vraies personnes : Mandat n'y touche pas
    const lienDesabo = /<(https:[^>]+)>/.exec(g.desabo || '')?.[1] || null;
    cartes.push({
      cle: 'expediteur:' + g.adresse,
      titre: `${g.nom} : ${g.ids.length} mail(s)`,
      resume: g.desabo
        ? `Lettre d'info ou promo${g.nonLus ? `, ${g.nonLus} non lus` : ''}. Archiver tout${lienDesabo && g.desaboPost ? ' et se désabonner' : ''} ?`
        : `Expéditeur en masse${g.nonLus ? `, ${g.nonLus} non lus` : ''}. Tout archiver ?`,
      details: [g.adresse],
      besoinReseau: true,
      donnees: { ids: g.ids, desabo: g.desaboPost ? lienDesabo : null },
    });
  }
  return cartes;
}

async function parLots(elements, parallele, fn) {
  const sortie = [];
  for (let i = 0; i < elements.length; i += parallele) {
    sortie.push(...await Promise.all(elements.slice(i, i + parallele).map(fn)));
  }
  return sortie;
}

export async function preparer({ reglages, requeteGmail = 'in:inbox', max = 3000 }) {
  const jeton = await acces();
  const h = { Authorization: `Bearer ${jeton}` };
  const ids = [];
  let page;
  do {
    const r = await requete(`${API}/messages?` + new URLSearchParams({ q: requeteGmail, maxResults: '500', ...(page ? { pageToken: page } : {}) }), { headers: h }, { delaiMs: reglages.delaiMs });
    const j = await r.json();
    ids.push(...(j.messages || []).map(m => m.id));
    page = j.nextPageToken;
  } while (page && ids.length < max);

  const parallele = reglages.lot >= 100 ? 10 : 3; // connexion lente : moins de requêtes en même temps
  const messages = await parLots(ids.slice(0, max), parallele, async id => {
    try {
      const r = await requete(`${API}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=List-Unsubscribe&metadataHeaders=List-Unsubscribe-Post`, { headers: h }, { delaiMs: reglages.delaiMs });
      const j = await r.json();
      const en = Object.fromEntries((j.payload?.headers || []).map(x => [x.name.toLowerCase(), x.value]));
      return { id, from: en.from, listUnsubscribe: en['list-unsubscribe'], listUnsubscribePost: en['list-unsubscribe-post'], nonLu: (j.labelIds || []).includes('UNREAD') };
    } catch { return null; }
  });
  return versCartes(regrouper(messages.filter(Boolean)));
}

export async function agir(carte) {
  const jeton = await acces();
  const h = { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' };
  const { ids, desabo } = carte.donnees;
  for (let i = 0; i < ids.length; i += 1000) {
    await requete(`${API}/messages/batchModify`, {
      method: 'POST', headers: h, body: JSON.stringify({ ids: ids.slice(i, i + 1000), removeLabelIds: ['INBOX', 'UNREAD'] }),
    });
  }
  let desabonne = false;
  if (desabo) {
    try { // désabonnement "un clic" standard (RFC 8058)
      const r = await requete(desabo, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
      desabonne = r.ok;
    } catch {}
  }
  return { message: `${ids.length} mail(s) archivé(s)${desabonne ? ', désabonné' : ''}. Rien n'est supprimé.` };
}
