// Sources vérifiables : Léo ne montre un lien que s'il a vérifié qu'il existe vraiment.
// - verifierLien : le lien répond-il (code 2xx) ? Sans jamais toucher ton ordinateur ni ton réseau local.
// - verifierSources : vérifie une liste en parallèle, garde l'ordre, ne garde que les liens vivants (4 au plus).
// - nettoyerReponse : retire d'une réponse tout lien non vérifié (inventé) et les renvois [n] sans source.
// - lirePage : lit une page web avec le même garde-fou (taille et durée plafonnées).
// Tout est remplaçable pour les tests (résolveur DNS, requête) : aucun test ne touche le vrai réseau.
import { request as requeteHttps } from 'node:https';
import { request as requeteHttp } from 'node:http';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { qualite, ipPrivee, lookupFixe } from './reseau.mjs';

export const DELAI_MS = 5_000;          // délai court par requête de vérification
export const MAX_SAUTS = 3;             // redirections suivies au plus (chacune revérifiée)
export const DUREE_CACHE_MS = 600_000;  // un lien vérifié l'est pour 10 minutes
export const TAILLE_PAGE = 300_000;     // une page lue pour la recherche : 300 Ko au plus
export const RETIRE = '(lien retiré : je n’ai pas pu le vérifier)';
const PARALLELE = 5, CANDIDATS = 8;
const ENTETES = { 'User-Agent': 'Mozilla/5.0 DisLeo', Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };

// Le nom du site, sans « www. » : « https://www.exemple.org/a » → « exemple.org ».
export function site(url) { try { return new URL(url).hostname.replace(/^www\./i, '').replace(/\.$/, ''); } catch { return ''; } }

// Format d'une source pour le chat : { n, titre, url, site } (toujours un lien déjà vérifié).
export function versSourceChat(r, n) { return { n, titre: String(r?.titre || site(r?.url) || 'Source').replace(/\s+/g, ' ').trim().slice(0, 160), url: r.url, site: site(r.url) }; }

// Raison du refus d'un lien AVANT tout appel réseau (texte simple), ou null s'il peut être essayé.
export function refusLien(lien) {
  let u; try { u = new URL(String(lien || '')); } catch { return 'lien invalide'; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'seulement http ou https';
  if (u.username || u.password) return 'le lien contient des identifiants';
  if (u.port && u.port !== '80' && u.port !== '443') return 'porte inhabituelle';
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isIP(h)) return ipPrivee(h) ? 'le lien mène vers ton ordinateur ou ton réseau local' : null;
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)$/.test(h)) return 'le lien mène vers ton ordinateur ou ton réseau local';
  return null;
}

// Résolution DNS réelle : toutes les adresses du nom.
async function resoudreDns(hote) { return (await lookup(hote, { all: true })).map(x => x.address); }

// Requête réelle vers l'IP DÉJÀ vérifiée (pas de 2e résolution du nom), sans suivre les redirections.
// lire = 0 : on s'arrête aux en-têtes (le corps n'est jamais lu). lire > 0 : on lit au plus « lire » octets.
export function requeteVersIp({ url, ip, methode = 'GET', delaiMs = DELAI_MS, lire = 0 }) {
  const u = new URL(url), https = u.protocol === 'https:';
  const hote = u.hostname.replace(/^\[|\]$/g, '');
  return new Promise((ok, ko) => {
    const req = (https ? requeteHttps : requeteHttp)({
      hostname: hote, port: u.port || (https ? 443 : 80), path: u.pathname + u.search, method: methode,
      ...(https && !isIP(hote) ? { servername: hote } : {}), lookup: lookupFixe(ip), agent: false, headers: ENTETES, timeout: delaiMs,
    }, res => {
      const reponse = { statut: res.statusCode || 0, location: res.headers.location || null, type: String(res.headers['content-type'] || '') };
      if (!lire) { res.destroy(); ok(reponse); return; } // abandon dès les en-têtes
      const morceaux = []; let taille = 0;
      res.on('data', m => { morceaux.push(m); taille += m.length; if (taille >= lire) res.destroy(); });
      const fin = () => ok({ ...reponse, corps: Buffer.concat(morceaux).subarray(0, lire).toString('utf8') });
      res.on('end', fin); res.on('close', fin); res.on('error', fin);
    });
    req.on('timeout', () => req.destroy(new Error('délai dépassé')));
    // Délai maximum, même si le serveur répond au goutte-à-goutte.
    const limite = setTimeout(() => req.destroy(new Error('délai dépassé')), delaiMs); limite.unref?.();
    req.on('close', () => clearTimeout(limite));
    req.on('error', ko);
    req.end();
  });
}

// Suit un lien à la main : chaque saut est revérifié (forme du lien, DNS, IP privée), 3 sauts au plus.
// Renvoie { ok, statut, url (demandée), finale, raison, corps? }.
async function suivre(url, { resoudre = resoudreDns, requete = requeteVersIp, delaiMs = DELAI_MS, maxSauts = MAX_SAUTS, lire = 0, methodes = ['HEAD', 'GET'] } = {}) {
  let courant = String(url || '');
  for (let saut = 0; ; saut++) {
    const refus = refusLien(courant);
    if (refus) return { ok: false, statut: 0, url, finale: courant, raison: refus };
    const hote = new URL(courant).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    let adresses;
    if (isIP(hote)) adresses = [hote];
    else { try { adresses = (await resoudre(hote)) || []; } catch { adresses = []; } }
    if (!adresses.length) return { ok: false, statut: 0, url, finale: courant, raison: 'site introuvable' };
    if (adresses.some(ipPrivee)) return { ok: false, statut: 0, url, finale: courant, raison: 'le lien mène vers ton ordinateur ou ton réseau local' };
    let r;
    try {
      r = await requete({ url: courant, ip: adresses[0], methode: methodes[0], delaiMs, lire });
      // Certains sites refusent HEAD : on réessaie en GET (sans lire le corps).
      if (methodes[1] && [403, 405, 501].includes(r.statut)) r = await requete({ url: courant, ip: adresses[0], methode: methodes[1], delaiMs, lire });
    } catch { return { ok: false, statut: 0, url, finale: courant, raison: 'pas de réponse' }; }
    if (r.statut >= 300 && r.statut < 400 && r.location) {
      if (saut >= maxSauts) return { ok: false, statut: r.statut, url, finale: courant, raison: 'trop de redirections' };
      try { courant = new URL(r.location, courant).href; } catch { return { ok: false, statut: r.statut, url, finale: courant, raison: 'redirection invalide' }; }
      continue;
    }
    const ok = r.statut >= 200 && r.statut < 300;
    return { ok, statut: r.statut, url, finale: courant, raison: ok ? '' : `code ${r.statut}`, ...(lire ? { corps: r.corps || '' } : {}) };
  }
}

const cache = new Map();
export function viderCache() { cache.clear(); }

const horsLigne = async opts => (await (opts.qualite ? opts.qualite() : qualite())) === 'hors-ligne';

// Le lien existe-t-il vraiment ? ok seulement si le statut final est 2xx. Résultat gardé 10 minutes.
export async function verifierLien(url, opts = {}) {
  if (await horsLigne(opts)) return { ok: false, statut: 0, url, raison: 'hors-ligne' }; // aucun appel réseau
  const cle = String(url || '');
  const c = opts.cache === false ? null : cache.get(cle);
  if (c && Date.now() - c.t < DUREE_CACHE_MS) return c.v;
  const v = await suivre(url, opts);
  if (opts.cache !== false) cache.set(cle, { v, t: Date.now() });
  return v;
}

// Vérifie une liste de sources ({ titre, url, extrait }) : 5 à la fois, l'ordre est gardé,
// seuls les liens vivants restent (4 au plus). Les liens non http(s) et les doublons sont écartés d'office.
export async function verifierSources(liste, opts = {}) {
  const max = opts.max ?? 4, verifier = opts.verifierLien || verifierLien;
  const vus = new Set();
  const candidats = (Array.isArray(liste) ? liste : [])
    .filter(r => /^https?:\/\//i.test(String(r?.url || '')) && !vus.has(r.url) && vus.add(r.url))
    .slice(0, opts.candidats ?? CANDIDATS);
  if (!candidats.length) return [];
  const verdicts = new Array(candidats.length);
  let suivant = 0;
  const ouvrier = async () => {
    while (suivant < candidats.length) {
      const k = suivant++;
      try { verdicts[k] = await verifier(candidats[k].url, opts); } catch { verdicts[k] = { ok: false }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(opts.parallele ?? PARALLELE, candidats.length) }, ouvrier));
  return candidats.filter((_, k) => verdicts[k]?.ok).slice(0, max);
}

// Lit une page web pour la recherche, avec le même garde-fou que verifierLien (pas d'hôte privé,
// redirections revérifiées), 300 Ko lus au plus. Renvoie le texte, ou '' si la page n'est pas lisible.
export async function lirePage(url, opts = {}) {
  if (await horsLigne(opts)) return '';
  const r = await suivre(url, { delaiMs: 10_000, ...opts, lire: opts.taille ?? TAILLE_PAGE, methodes: ['GET'] });
  return r.ok ? (r.corps || '') : '';
}

// Les liens d'un texte (fin de phrase retirée) ; et une forme comparable d'un lien.
const RE_LIEN = /https?:\/\/[^\s<>"'`\]\[(){}]+/gi;
const finPropre = u => u.replace(/[.,;:!?»”’)]+$/, '');
const comparable = u => { try { const x = new URL(u); return (x.host.toLowerCase().replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase(); } catch { return String(u).toLowerCase(); } };

// Retire d'une réponse : tout lien http(s) qui n'est pas une source vérifiée, et tout renvoi [n] sans source n.
// sources : liste vérifiée, numérotée par sa position (1, 2…) ou par son champ n.
export function nettoyerReponse(texte, sources = []) {
  const liste = Array.isArray(sources) ? sources : [];
  const permis = new Set(liste.flatMap(s => [s?.url, s?.finale]).filter(Boolean).map(comparable));
  const numeros = new Set(liste.map((s, k) => Number(s?.n) || k + 1));
  const verifie = u => permis.has(comparable(u));
  let t = String(texte || '');
  // Liens Markdown [texte](lien) : on garde le texte, on retire le lien non vérifié.
  t = t.replace(/\[([^\]\n]{1,200})\]\((https?:\/\/[^)\s]+)\)/gi, (tout, mots, lien) => (verifie(lien) ? tout : `${mots} ${RETIRE}`));
  // Liens nus.
  t = t.replace(RE_LIEN, brut => {
    const lien = finPropre(brut), reste = brut.slice(lien.length);
    return (verifie(lien) ? lien : RETIRE) + reste;
  });
  // « (lien retiré…) » entre chevrons ou parenthèses en double : on simplifie.
  t = t.split(`<${RETIRE}>`).join(RETIRE).split(`(${RETIRE})`).join(RETIRE);
  // Renvois [n] qui ne correspondent à aucune source (le cerveau en a inventé un).
  t = t.replace(/[ \t]?\[(\d{1,3})\](?!\()/g, (tout, n) => (numeros.has(Number(n)) ? tout : ''));
  return t.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}

// Les sources citées dans un texte (renvois [n]), au format du chat, numéros d'origine gardés.
export function sourcesCitees(texte, sources = []) {
  return sources.map((r, k) => ({ r, n: Number(r?.n) || k + 1 }))
    .filter(({ n }) => new RegExp(`\\[${n}\\]`).test(String(texte || '')))
    .map(({ r, n }) => versSourceChat(r, n));
}

// Pour les usages sans affichage des sources (outil MCP, missions) : le texte suivi de la liste des liens vérifiés.
export function texteAvecSources(r) {
  if (typeof r === 'string') return r;
  const s = r?.sources || [];
  return (r?.texte || '') + (s.length ? '\n\nSources (liens vérifiés) :\n' + s.map(x => `[${x.n}] ${x.titre} — ${x.url}`).join('\n') : '');
}
