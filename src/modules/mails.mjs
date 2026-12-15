// Module Mails (Gmail) : regroupe ta boîte par expéditeur en lisant SEULEMENT les en-têtes.
// 2 000 mails -> quelques dizaines de cartes. 0 jeton : aucune IA ne lit tes mails.
// Actions possibles, chacune sur SA carte et après ton oui : archiver (jamais supprimer, rien marqué lu)
// et, sur une carte à part par expéditeur, envoyer une demande de désabonnement « un clic » (RFC 8058).
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { config, lireJson, ecrireJson } from '../store.mjs';
import { noterErreur } from '../journal.mjs';
import { noterMails, historique, annulerEntreeMails } from '../annuler.mjs';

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
      res.end('Léo est connecté à Gmail. Tu peux fermer cet onglet.');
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
  if (!r.ok) throw simple('Google a refusé la connexion. Réessaie « leo connecter-gmail » dans un moment.');
  const jeton = await r.json().catch(() => ({}));
  if (!jeton.refresh_token) throw new Error('Google n’a pas renvoyé de jeton de rafraîchissement.');
  ecrireJson('gmail.json', { refresh_token: jeton.refresh_token });
  return true;
}

// --- Erreurs Gmail en mots simples (jamais le jeton, jamais la réponse brute) ---
const RECONNECTER = 'tape « leo connecter-gmail » une fois (2 minutes)';
export function phraseGmail(statut) {
  if (statut === 401) return `Gmail demande de te reconnecter : ${RECONNECTER}, puis redemande-moi.`;
  if (statut === 403) return 'Léo n’a pas la permission de faire ça dans ta boîte Gmail.';
  if (statut === 429) return 'Gmail demande d’attendre un peu : réessaie dans quelques minutes.';
  return 'Gmail n’a pas répondu : réessaie un peu plus tard.';
}
export class ErreurGmail extends Error {
  constructor(statut, message = phraseGmail(statut)) { super(message); this.name = 'ErreurGmail'; this.statut = statut; this.attendue = true; }
}
const simple = message => Object.assign(new Error(message), { attendue: true });

// Réglables par les tests (aucun réseau, aucune attente).
export const outils = {
  pauseMs: 1000,
  resoudre: async hote => (await lookup(hote, { all: true })).map(x => x.address),
};
const pause = ms => new Promise(r => setTimeout(r, ms));

// Un appel Gmail : vérifie la réponse à CHAQUE fois. 5xx ou coupure : on réessaie ; 401/403/429 : on s'arrête.
async function appelGmail(url, options = {}, { delaiMs, essais = 3 } = {}) {
  let statut = 0;
  for (let i = 0; i < essais; i++) {
    let r;
    try { r = await fetch(url, { ...options, signal: AbortSignal.timeout(delaiMs || 15_000) }); }
    catch { statut = 0; if (i < essais - 1) await pause(outils.pauseMs * 2 ** i); continue; }
    if (r.ok) {
      const t = await r.text().catch(() => '');
      try { return t ? JSON.parse(t) : {}; } catch { return {}; }
    }
    statut = r.status;
    if (statut >= 500 && i < essais - 1) { await pause(outils.pauseMs * 2 ** i); continue; }
    break;
  }
  throw new ErreurGmail(statut);
}

async function acces() {
  const { mails = {} } = config();
  const g = lireJson('gmail.json', null);
  if (!g?.refresh_token) {
    const boite = lireJson('courriel.json', null);
    throw simple(boite
      ? `Ta boîte${boite.adresse ? ' ' + boite.adresse : ''} est branchée pour lire (IMAP), mais pas encore pour trier. Pour trier, relie Gmail avec ton compte Google : ${RECONNECTER}. Je n’ai rien touché.`
      : `Ta boîte Gmail n’est pas encore branchée pour le tri. Relie-la avec ton compte Google : ${RECONNECTER}. Je n’ai rien touché.`);
  }
  let r;
  try {
    r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', signal: AbortSignal.timeout(15_000),
      body: new URLSearchParams({ client_id: mails.clientId || '', client_secret: mails.clientSecret || '', refresh_token: g.refresh_token, grant_type: 'refresh_token' }),
    });
  } catch { throw new ErreurGmail(0); }
  const j = r.ok ? await r.json().catch(() => ({})) : {};
  if (!j.access_token) {
    noterErreur('module:mails', `Rafraîchissement Gmail refusé (HTTP ${r.status})`); // le statut seulement, jamais le jeton
    throw new ErreurGmail(401, `La connexion Gmail a expiré : reconnecte Gmail, ${RECONNECTER}. Je n’ai rien touché.`);
  }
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
    // RFC 8058 : l'en-tête List-Unsubscribe-Post doit valoir exactement « List-Unsubscribe=One-Click ».
    if (m.listUnsubscribe && !g.desabo) { g.desabo = m.listUnsubscribe; g.desaboPost = /^\s*List-Unsubscribe\s*=\s*One-Click\s*$/i.test(m.listUnsubscribePost || ''); }
  }
  return [...groupes.values()];
}

// --- Lien de désabonnement : https seulement, jamais ton ordinateur ni ton réseau local ---
export function ipPrivee(ip) {
  const x = String(ip || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(x) === 4) {
    const [a, b] = x.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (isIP(x) === 6) {
    if (x.startsWith('::ffff:')) return isIP(x.slice(7)) === 4 ? ipPrivee(x.slice(7)) : true;
    return x === '::' || x === '::1' || /^f[cd]/.test(x) || /^fe[89ab]/.test(x);
  }
  return true; // pas une adresse reconnue : on refuse
}

// Renvoie la raison du refus (texte simple), ou null si le lien peut recevoir la demande.
export function refusLienDesabo(lien) {
  let u; try { u = new URL(String(lien || '')); } catch { return 'le lien est invalide'; }
  if (u.protocol !== 'https:') return 'le lien n’est pas sécurisé (https obligatoire)';
  if (u.username || u.password) return 'le lien contient des identifiants';
  if (u.port && u.port !== '443') return 'le lien passe par une porte inhabituelle';
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isIP(h)) return ipPrivee(h) ? 'le lien mène vers ton ordinateur ou ton réseau local' : 'le lien est une adresse brute, pas un site';
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(h)) return 'le lien mène vers ton ordinateur ou ton réseau local';
  return null;
}

export function lienDesabo(entete) {
  // Seulement les liens https entre chevrons ; les « mailto: » sont ignorés (Léo n'envoie pas de mail).
  for (const m of String(entete || '').matchAll(/<\s*([^>\s]+)\s*>/g)) if (/^https:\/\//i.test(m[1])) return m[1];
  return null;
}

export function versCartes(groupes) {
  const cartes = [];
  for (const g of groupes.sort((a, b) => b.ids.length - a.ids.length)) {
    const masse = g.desabo || g.ids.length >= 5;
    if (!masse) continue; // mails de vraies personnes : Léo n'y touche pas
    cartes.push({
      cle: 'expediteur:' + g.adresse,
      titre: `${g.nom} : ${g.ids.length} mail(s)`,
      resume: `${g.desabo ? 'Lettre d’info ou promo' : 'Expéditeur en masse'}${g.nonLus ? `, ${g.nonLus} non lus` : ''}. Tout archiver ? Ils quittent ta boîte de réception mais restent dans « Tous les messages ». Rien n’est supprimé, rien n’est marqué comme lu.`,
      details: [g.adresse],
      besoinReseau: true,
      donnees: { type: 'archiver', ids: g.ids },
    });
    const lien = g.desaboPost ? lienDesabo(g.desabo) : null;
    if (lien && !refusLienDesabo(lien)) {
      const hote = new URL(lien).hostname;
      cartes.push({
        cle: 'desabo:' + g.adresse,
        titre: `Se désabonner de ${g.nom} ?`,
        resume: `Léo envoie une demande de désabonnement « un clic » à ${hote} (méthode officielle). C’est ensuite à l’expéditeur de l’appliquer. Aucun mail n’est envoyé, aucun lien n’est ouvert.`,
        details: [g.adresse, hote],
        besoinReseau: true,
        options: [{ id: 'desabo', label: 'Me désabonner', aide: `Envoie la demande à ${hote}`, attention: true }],
        donnees: { type: 'desabo', adresse: g.adresse, nom: g.nom, url: lien },
      });
    }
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

export async function preparer({ reglages = {}, requeteGmail = 'in:inbox', max = 3000 } = {}) {
  const jeton = await acces();
  const h = { Authorization: `Bearer ${jeton}` };
  const ids = [];
  let page;
  do {
    const j = await appelGmail(`${API}/messages?` + new URLSearchParams({ q: requeteGmail, maxResults: '500', ...(page ? { pageToken: page } : {}) }), { headers: h }, { delaiMs: reglages.delaiMs });
    ids.push(...(j.messages || []).map(m => m.id));
    page = j.nextPageToken;
  } while (page && ids.length < max);

  const parallele = reglages.lot >= 100 ? 10 : 3; // connexion lente : moins de requêtes en même temps
  const messages = await parLots(ids.slice(0, max), parallele, async id => {
    try {
      const j = await appelGmail(`${API}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=List-Unsubscribe&metadataHeaders=List-Unsubscribe-Post`, { headers: h }, { delaiMs: reglages.delaiMs });
      const en = Object.fromEntries((j.payload?.headers || []).map(x => [x.name.toLowerCase(), x.value]));
      return { id, from: en.from, listUnsubscribe: en['list-unsubscribe'], listUnsubscribePost: en['list-unsubscribe-post'], nonLu: (j.labelIds || []).includes('UNREAD') };
    } catch (e) {
      if ([401, 403, 429].includes(e.statut)) throw e; // inutile de continuer : on le dit tout de suite
      return null; // un mail illisible : on passe au suivant
    }
  });
  return versCartes(regrouper(messages.filter(Boolean)));
}

// --- Actions (après ton oui sur la carte) ---
const LOT = 1000; // maximum accepté par Gmail en une fois

async function modifier(jeton, ids, changement, reglages = {}) {
  return appelGmail(`${API}/messages/batchModify`, {
    method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, ...changement }),
  }, { delaiMs: reglages.delaiMs });
}

// Applique un changement lot par lot ; s'arrête au premier refus. Renvoie ce qui est VRAIMENT fait.
async function parLotsGmail(ids, changement, reglages) {
  const jeton = await acces();
  const faits = [];
  for (let i = 0; i < ids.length; i += LOT) {
    const lot = ids.slice(i, i + LOT);
    try { await modifier(jeton, lot, changement, reglages); faits.push(...lot); }
    catch (e) { return { faits, erreur: e }; }
  }
  return { faits, erreur: null };
}

// Les archivages sont notés dans le journal commun (annulations.json) : « annule » les défait comme les fichiers.
export function annulationsMails() { return historique().filter(e => e.type === 'mails'); }

// Remet des mails dans la boîte de réception. Ne lance jamais : renvoie ce qui est VRAIMENT revenu.
export async function remettreDansBoite(ids, reglages) {
  try { return await parLotsGmail(ids, { addLabelIds: ['INBOX'] }, reglages); }
  catch (e) { return { faits: [], erreur: e }; } // Gmail pas branché ou connexion expirée
}

async function archiver(carte, reglages) {
  const ids = carte.donnees?.ids || [];
  if (!ids.length) return { message: 'Il n’y avait aucun mail à archiver.' };
  const { faits, erreur } = await parLotsGmail(ids, { removeLabelIds: ['INBOX'] }, reglages); // archiver seulement : l'état « lu » ne change pas
  noterMails(carte.titre, faits); // on ne note pour l'annulation QUE ce qui a vraiment été archivé
  if (erreur && !faits.length) throw simple(`Rien n’a été archivé. ${erreur.message}`);
  if (erreur) throw simple(`J’ai archivé ${faits.length} mail(s) sur ${ids.length}, puis ça a bloqué : ${erreur.message} Les ${ids.length - faits.length} autres sont restés dans ta boîte.`);
  return { message: `${faits.length} mail(s) archivé(s) : ils ont quitté ta boîte de réception et restent dans « Tous les messages ». Rien n’est supprimé, rien n’est marqué comme lu.`, archives: faits.length };
}

// Annule le dernier archivage : remet les mails dans la boîte de réception (INBOX).
export async function annulerArchivage({ reglages } = {}) {
  const i = historique().findIndex(e => e.type === 'mails');
  if (i < 0) return { message: 'Il n’y a aucun archivage de mails à annuler.', remis: 0, reste: 0 };
  const r = await annulerEntreeMails(i, { reglages });
  if (r.erreur && !r.remis) throw simple(`Rien n’a été remis dans ta boîte. ${r.erreur.message}`);
  return {
    message: r.erreur
      ? `J’ai remis ${r.remis} mail(s) sur ${r.total} dans ta boîte, puis ça a bloqué : ${r.erreur.message}`
      : `Annulé : « ${r.titre} ». ${r.remis} mail(s) remis dans ta boîte de réception.`,
    remis: r.remis, reste: r.reste,
  };
}

async function desabonner(carte) {
  const { url, nom: qui = 'cet expéditeur' } = carte.donnees || {};
  if (carte.choix !== 'desabo' || carte.confirme !== true) throw simple('Pour te désabonner, clique sur « Me désabonner » sur la carte, puis sur « Confirmer ». Rien n’a été envoyé.');
  const raison = refusLienDesabo(url);
  if (raison) throw simple(`Je n’envoie pas cette demande : ${raison}. Rien n’a été envoyé.`);
  let adresses;
  try { adresses = await outils.resoudre(new URL(url).hostname); } catch { adresses = []; }
  if (!adresses.length) throw simple('Je ne trouve pas le site de l’expéditeur. Rien n’a été envoyé.');
  if (adresses.some(ipPrivee)) throw simple('Je n’envoie pas cette demande : le lien mène vers ton ordinateur ou ton réseau local. Rien n’a été envoyé.');
  let r;
  try {
    r = await fetch(url, { // désabonnement « un clic » standard (RFC 8058) : un POST, sans identifiant, sans suivre de redirection
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15_000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click',
    });
  } catch { throw simple(`Le site de ${qui} n’a pas répondu. Rien n’est confirmé : tu pourras réessayer plus tard.`); }
  if (!r.ok) throw simple(`Le site de ${qui} a refusé la demande (code ${r.status}). Rien n’est confirmé.`);
  return { message: `Demande de désabonnement envoyée à ${qui}. C’est à lui de l’appliquer : si ses mails continuent dans quelques jours, dis-le-moi.` };
}

export async function agir(carte, { reglages } = {}) {
  if (carte.donnees?.type === 'desabo') return desabonner(carte);
  return archiver(carte, reglages);
}
