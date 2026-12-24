// Sources vérifiables : Léo ne montre un lien que s'il a vérifié qu'il existe vraiment.
// - verifierLien : le lien répond-il (code 2xx) ? Sans jamais toucher ton ordinateur ni ton réseau local.
// - verifierSources : vérifie une liste en parallèle, garde l'ordre, ne garde que les liens vivants (4 au plus).
// - nettoyerReponse : retire d'une réponse tout lien non vérifié (inventé) et les renvois [n] sans source.
// - finaliserReponse : l'enchaînement commun (nettoyer, garder les sources citées, phrase honnête).
// - lirePage : lit une page web avec le même garde-fou (taille et durée plafonnées).
// - questionMonde : la phrase parle-t-elle du monde (prix, horaires, météo…) et pas de Léo ?
// Tout est remplaçable pour les tests (résolveur DNS, requête) : aucun test ne touche le vrai réseau.
//
// CONTRAT UNIQUE des réponses avec sources (recherche.mjs, reflexion.mjs, discussion.mjs) :
//   { texte, sources? } — « sources » = liste [{ n, titre, url, site }] de liens VÉRIFIÉS et CITÉS,
//   numérotés par leur position (1, 2, 3…). La clé « sources » est ABSENTE quand il n'y a aucune source
//   (jamais de liste vide). Le texte garde les renvois [1], [2] mais aucun lien non vérifié.
import { request as requeteHttps } from 'node:https';
import { request as requeteHttp } from 'node:http';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { qualite, ipPrivee, lookupFixe } from './reseau.mjs';

export const DELAI_MS = 5_000;          // délai court par requête de vérification
export const ECHEANCE_MS = 15_000;      // durée totale au plus : une vérification de liste, une lecture de pages
export const MAX_SAUTS = 3;             // redirections suivies au plus (chacune revérifiée)
export const DUREE_CACHE_MS = 600_000;  // un lien vérifié l'est pour 10 minutes
export const DUREE_ECHEC_MS = 30_000;   // un échec passager (délai, connexion) n'est gardé que 30 secondes
export const MAX_CACHE = 500;           // au-delà, les plus vieilles entrées sont oubliées
export const TAILLE_PAGE = 300_000;     // une page lue pour la recherche : 300 Ko au plus
export const MAX_CANDIDATS = 8, MAX_SOURCES = 4; // 8 liens essayés au plus, 4 gardés au plus
export const MAX_SOURCES_ACTU = 5; // une réponse d'actualité cite jusqu'à 5 pages lues (actualite.mjs)
export const RETIRE = '(lien retiré : je n’ai pas pu le vérifier)';
// Les deux phrases honnêtes, écrites ici seulement (reflexion.mjs et recherche.mjs les reprennent).
export const PRUDENCE = 'Je n’ai cité aucune source vérifiée ici : prends cette réponse avec prudence.';
export const AUCUNE_SOURCE = 'Je n’ai trouvé aucune source que j’ai pu vérifier. Je préfère te le dire plutôt que d’inventer.';
// Sans connexion, la recherche le dit en tête de sa réponse (recherche.mjs la reprend).
export const HORS_LIGNE_WEB = 'Je n’arrive pas à aller sur internet. Vérifie ton Wi-Fi ou tes données mobiles, puis redemande-moi.';
const PARALLELE = 5;
const ENTETES = { 'User-Agent': 'Mozilla/5.0 DisLeo', Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };

// ---------- Une question sur le monde ? (une seule règle, pour la discussion et la réflexion) ----------
// Frontières de mots qui comprennent les accents : « écoutes » ne contient pas le mot « coûte ».
const mots = liste => new RegExp(`(?<![\\p{L}\\p{N}])(?:${liste})(?![\\p{L}\\p{N}])`, 'iu');
// Les vrais sujets du monde. « aujourd'hui » ou « en ce moment » ne sont que des précisions : seuls, ils ne suffisent pas.
const SUJETS = 'prix|tarifs?|co[uû]ts?|co[uû]tent|co[uû]te|m[ée]t[ée]o|taux|horaires?|(?:lien|site)s? officiels?';
// En mode large (réflexion avec l'IA), quelques indices de plus qu'une source web aidera.
const LARGE = 'actus?|actualit[ée]s?|r[ée]cents?|r[ée]centes?|derni[eè]re?s?|nouveaut[ée]s?|combien|qui est|c.est quoi|meilleure?s?|compar\\p{L}*|cherche|trouve|en ligne|sur (?:le )?web|internet|202\\d|adresse|loi|version';
const RE_SUJET = mots(SUJETS), RE_LARGE = mots(`${SUJETS}|${LARGE}`);
// La phrase parle de Léo lui-même (son prix, ce qu'il sait faire, comment l'utiliser) : ce n'est pas une question sur le monde.
// Seulement les tournures où Léo est vraiment le sujet : « tu peux me donner la météo ? » ou « tu sais combien coûte
// le ciment ? » restent des questions sur le monde (« tu peux », « tu sais » seuls ne suffisent pas).
const RE_LEO = mots([
  'tu (?:co[uû]tes?|m.[ée]coutes?|m.entends)',                                 // combien tu coûtes, tu m'écoutes
  '(?:ton|tes|ta) (?:prix|tarifs?|co[uû]ts?|abonnements?|offres?|forfaits?)',    // tes tarifs, ton prix
  't.utilise\\p{L}*', 't.utiliser',                                             // comment je t'utilise
  '(?:tu|t) (?:peux|pourrais|sais|fais) faire(?! (?:une |des )?recherches?)',  // tu sais faire quoi (mais « tu peux faire une recherche sur… » cherche)
  'comment tu (?:fais|marches?|fonctionnes?)',                                 // comment tu fais pour trier mes mails
  'de toi', 'pour toi', 'chez toi', 'l[ée]o (?:co[uû]te|est)(?!-ce)',
].join('|'));
// « Léo, … » ou « Dis Léo, … » en tête : on parle à Léo, pas forcément de lui.
export const sansAppel = t => String(t || '').replace(/^\s*(?:dis\s+)?l[ée]o\s*[,:!]\s*/iu, '');
export function parleDeLeo(texte) { return RE_LEO.test(sansAppel(texte)); }
export function questionMonde(texte, { large = false } = {}) {
  const t = sansAppel(texte);
  return (large ? RE_LARGE : RE_SUJET).test(t) && !RE_LEO.test(t);
}

// Les entités HTML (« &#224; », « &eacute; », « &amp;#232; » encodé deux fois) redeviennent des lettres.
// Le texte reste du texte : le tableau l'affiche avec textContent, jamais comme du HTML.
const NOMMEES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”',
  hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û',
  ugrave: 'ù', icirc: 'î', iuml: 'ï', oelig: 'œ', euro: '€', Eacute: 'É', Egrave: 'È', Agrave: 'À', Ccedil: 'Ç' };
export function entites(s) {
  let t = String(s ?? '');
  for (let i = 0; i < 3; i++) {
    const avant = t;
    t = t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, c) => {
      if (c[0] === '#') { const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : parseInt(c.slice(1), 10); if (!(n > 31 && n < 0x110000) || (n >= 0xd800 && n <= 0xdfff)) return m; return (n >= 127 && n <= 159) || (n >= 0x202a && n <= 0x202e) || (n >= 0x2066 && n <= 0x2069) || n === 0x200e || n === 0x200f ? ' ' : String.fromCodePoint(n); } // caractères de contrôle et inversions du sens d'écriture : une espace
      return NOMMEES[c] ?? NOMMEES[c.toLowerCase()] ?? m;
    });
    if (t === avant) break;
  }
  return t;
}

// Le nom du site, sans « www. » : « https://www.exemple.org/a » → « exemple.org ».
export function site(url) { try { return new URL(url).hostname.replace(/^www\./i, '').replace(/\.$/, ''); } catch { return ''; } }

// Format d'une source pour le chat : { n, titre, url, site } (toujours un lien déjà vérifié).
// Après une redirection, url est l'adresse FINALE (celle qu'on a vraiment vérifiée) : le site montré est le bon.
export function versSourceChat(r, n) { const image = imageSure(r?.image); if (image) noterImage(image); return { n, titre: entites(String(r?.titre || site(r?.url) || 'Source')).replace(/\s+/g, ' ').trim().slice(0, 160), url: r.url, site: nomJournal(r) || site(r.url), ...(image ? { image } : {}) }; }
// Google Actualités : le lien passe par news.google.com ; on montre le nom du journal (balise <source> du flux).
const nomJournal = r => (/(^|\.)news\.google\.com$/i.test(site(r?.url)) && r?.journal ? String(r.journal).replace(/\s+/g, ' ').trim().slice(0, 60) : '');
// L'image d'aperçu d'un article (celle que le site donne pour les partages) : une adresse https publique, sinon rien.
// Les images d'aperçu que Léo a lui-même gardées (sources d'une réponse, discussions ouvertes) : la route /api/apercu
// ne sert qu'elles. 2000 au plus, les plus anciennes oubliées.
const imagesConnues = new Set();
export function noterImage(u) { const s = imageSure(u); if (!s) return; imagesConnues.delete(s); imagesConnues.add(s); if (imagesConnues.size > 2000) imagesConnues.delete(imagesConnues.values().next().value); }
export const imageConnue = u => imagesConnues.has(String(u || ''));
export function imageSure(u) { const s = String(u || '').trim(); return /^https:\/\//i.test(s) && s.length <= 2000 && !refusLien(s) ? s : null; }

// Raison du refus d'un lien AVANT tout appel réseau (texte simple), ou null s'il peut être essayé.
export function refusLien(lien) {
  let u; try { u = new URL(String(lien || '')); } catch { return 'lien invalide'; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'seulement http ou https';
  if (u.username || u.password) return 'le lien contient des identifiants';
  if (u.port && u.port !== '80' && u.port !== '443') return 'porte inhabituelle';
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isIP(h)) return ipPrivee(h) ? 'le lien mène vers ton ordinateur ou ton réseau local' : null;
  if (nomLocal(h)) return 'le lien mène vers ton ordinateur ou ton réseau local';
  return null;
}

// Un nom qui mène (presque sûrement) vers ton ordinateur ou ton réseau local, sans même demander au DNS :
// nom sans point, .local, .lan, .home.arpa, .internal…, localtest.me (toujours 127.0.0.1),
// et les services qui écrivent l'adresse dans le nom (10.0.0.1.nip.io, app-192-168-1-2.sslip.io) quand elle est privée.
export function nomLocal(hote) {
  const h = String(hote || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!h) return true;
  if (isIP(h)) return ipPrivee(h);
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa|localtest\.me)$/.test(h)) return true;
  const m = /^(.*)\.(?:nip\.io|sslip\.io|xip\.io)$/.exec(h);
  if (m) { const ip = ipDansNom(m[1]); return ip ? ipPrivee(ip) : false; }
  return false;
}
// « app.10.0.0.1 », « 10-0-0-1 », « app-10-0-0-1 », « 0a000001 », « --1 » (IPv6 ::1) → l'adresse écrite dedans, ou null.
function ipDansNom(debut) {
  const points = /(?:^|\.)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(debut);
  if (points && isIP(points[1]) === 4) return points[1];
  const dernier = debut.split('.').pop();
  const tirets = /(?:^|-)(\d{1,3}(?:-\d{1,3}){3})$/.exec(dernier);
  if (tirets) { const ip = tirets[1].replace(/-/g, '.'); if (isIP(ip) === 4) return ip; }
  const hexa = /(?:^|-)([0-9a-f]{8})$/.exec(dernier);
  if (hexa) return hexa[1].match(/../g).map(x => parseInt(x, 16)).join('.');
  if (dernier.includes('--')) { const ip6 = dernier.replace(/-/g, ':'); if (isIP(ip6) === 6) return ip6; }
  return null;
}

// Une promesse bornée dans le temps : après « ms », on rend « repli » (ou on lève repli si c'est une erreur).
function borne(promesse, ms, repli) {
  let minuteur;
  const fin = new Promise((ok, ko) => { minuteur = setTimeout(() => (repli instanceof Error ? ko(repli) : ok(repli)), Math.max(0, ms)); });
  return Promise.race([Promise.resolve(promesse), fin]).finally(() => clearTimeout(minuteur));
}

// Résolution DNS réelle : toutes les adresses du nom.
async function resoudreDns(hote) { return (await lookup(hote, { all: true })).map(x => x.address); }

// Requête réelle vers l'IP DÉJÀ vérifiée (pas de 2e résolution du nom), sans suivre les redirections.
// lire = 0 : on s'arrête aux en-têtes (le corps n'est jamais lu). lire > 0 : on lit au plus « lire » octets.
export function requeteVersIp({ url, ip, methode = 'GET', delaiMs = DELAI_MS, lire = 0, binaire = false, connexionMs = 0, surReponse = () => {} }) {
  const entetes = binaire ? { ...ENTETES, Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9' } : ENTETES;
  const u = new URL(url), https = u.protocol === 'https:';
  const hote = u.hostname.replace(/^\[|\]$/g, '');
  return new Promise((ok, ko) => {
    const req = (https ? requeteHttps : requeteHttp)({
      hostname: hote, port: u.port || (https ? 443 : 80), path: u.pathname + u.search, method: methode,
      ...(https && !isIP(hote) ? { servername: hote } : {}), lookup: lookupFixe(ip), agent: false, headers: entetes, timeout: delaiMs,
    }, res => {
      clearTimeout(attente); surReponse();
      const reponse = { statut: res.statusCode || 0, location: res.headers.location || null, type: String(res.headers['content-type'] || '') };
      if (!lire) { res.destroy(); ok(reponse); return; } // abandon dès les en-têtes
      const morceaux = []; let taille = 0;
      res.on('data', m => { morceaux.push(m); taille += m.length; if (taille > lire) res.destroy(); }); // un octet de trop suffit : « coupe » est alors sûr
      const fin = () => { const b = Buffer.concat(morceaux); ok({ ...reponse, coupe: b.length > lire, corps: binaire ? b.subarray(0, lire) : b.subarray(0, lire).toString('utf8') }); };
      res.on('end', fin); res.on('close', fin); res.on('error', fin);
    });
    req.on('timeout', () => req.destroy(new Error('délai dépassé')));
    // Délai maximum, même si le serveur répond au goutte-à-goutte.
    const attente = connexionMs ? setTimeout(() => req.destroy(new Error('délai dépassé')), connexionMs) : null; attente?.unref?.();
    const limite = setTimeout(() => req.destroy(new Error('délai dépassé')), delaiMs); limite.unref?.();
    req.on('close', () => clearTimeout(limite));
    req.on('error', ko);
    req.end();
  });
}

// Suit un lien à la main : chaque saut est revérifié (forme du lien, DNS, IP privée), 3 sauts au plus.
// Le DNS et chaque requête sont bornés par le délai ; le tout par une échéance globale (15 s par défaut).
// Renvoie { ok, statut, url (demandée), finale (adresse vraiment vérifiée), raison, corps? }.
async function suivre(url, { resoudre = resoudreDns, requete = requeteVersIp, delaiMs = DELAI_MS, echeanceMs = ECHEANCE_MS, maxSauts = MAX_SAUTS, lire = 0, binaire = false, httpsSeulement = false, methodes = ['HEAD', 'GET'] } = {}) {
  const echeance = Date.now() + echeanceMs;
  const reste = () => Math.min(delaiMs, echeance - Date.now());
  const DELAI = new Error('délai dépassé');
  let courant = String(url || '');
  for (let saut = 0; ; saut++) {
    const refus = refusLien(courant) || (httpsSeulement && !/^https:/i.test(courant) ? 'seulement https' : null);
    if (refus) return { ok: false, statut: 0, url, finale: courant, raison: refus };
    if (reste() <= 0) return { ok: false, statut: 0, url, finale: courant, raison: 'délai dépassé' };
    const hote = new URL(courant).hostname.toLowerCase().replace(/^\[|\]$/g, '');
    let adresses;
    if (isIP(hote)) adresses = [hote];
    else { try { adresses = (await borne(resoudre(hote), reste(), DELAI)) || []; } catch { adresses = []; } }
    if (!adresses.length) return { ok: false, statut: 0, url, finale: courant, raison: 'site introuvable' };
    if (adresses.some(ipPrivee)) return { ok: false, statut: 0, url, finale: courant, raison: 'le lien mène vers ton ordinateur ou ton réseau local' };
    // Un site a souvent plusieurs adresses, dont une « IPv6 » que beaucoup de connexions n'acheminent pas. Avant, Léo n'essayait que la
    // première : la page ne répondait jamais alors qu'elle s'ouvrait dans un navigateur. Les IPv4 d'abord, puis une autre adresse si la 1re se tait.
    adresses = [...adresses].sort((a, b) => isIP(a) - isIP(b)).filter((ip, i, l) => i === 0 || i === 1 || (isIP(ip) === 6 && isIP(l[i - 1]) === 4)).slice(0, 3);
    const essai = async methode => {
      for (let i = 0; ; i++) {
        const d = reste(); if (d <= 0) throw DELAI;
        const derniere = i >= adresses.length - 1, part = derniere ? d : Math.max(Math.min(d, 1500), Math.min(d / 2, 5000));
        // « part » ne compte que jusqu'au début de la réponse : une page qui arrive lentement garde tout son temps.
        let commence = false, minuteur; const muette = new Promise((_, ko) => { minuteur = setTimeout(() => { if (!commence) ko(DELAI); }, part); });
        try { return await Promise.race([muette, borne(requete({ url: courant, ip: adresses[i], methode, delaiMs: d, connexionMs: part, surReponse: () => { commence = true; }, lire, ...(binaire ? { binaire } : {}) }), d, DELAI)]); }
        catch (e) { if (derniere) throw e; } finally { clearTimeout(minuteur); }
      }
    };
    let r;
    try { r = await essai(methodes[0]); }
    catch {
      // HEAD qui échoue (certains serveurs coupent la connexion) : un seul nouvel essai en GET.
      if (!methodes[1]) return { ok: false, statut: 0, url, finale: courant, raison: 'pas de réponse' };
      try { r = await essai(methodes[1]); } catch { return { ok: false, statut: 0, url, finale: courant, raison: 'pas de réponse' }; }
      methodes = [methodes[1]];
    }
    // Certains sites refusent HEAD : on réessaie en GET (sans lire le corps).
    if (methodes[1] && [403, 405, 501].includes(r.statut)) {
      try { r = await essai(methodes[1]); } catch { return { ok: false, statut: 0, url, finale: courant, raison: 'pas de réponse' }; }
    }
    if (r.statut >= 300 && r.statut < 400 && r.location) {
      if (saut >= maxSauts) return { ok: false, statut: r.statut, url, finale: courant, raison: 'trop de redirections' };
      try { courant = new URL(r.location, courant).href; } catch { return { ok: false, statut: r.statut, url, finale: courant, raison: 'redirection invalide' }; }
      continue;
    }
    const ok = r.statut >= 200 && r.statut < 300;
    return { ok, statut: r.statut, url, finale: courant, raison: ok ? '' : `code ${r.statut}`, ...(lire ? { corps: r.corps || '', type: r.type || '', coupe: !!r.coupe } : {}) };
  }
}

// Cache des verdicts : 10 minutes, 30 secondes pour un échec passager (statut 0 : délai, connexion), 500 entrées au plus.
const cache = new Map();
export function viderCache() { cache.clear(); }
export function tailleCache() { return cache.size; }
function lireCache(cle) {
  const c = cache.get(cle);
  if (!c) return null;
  if (Date.now() - c.t < (c.v.statut === 0 ? DUREE_ECHEC_MS : DUREE_CACHE_MS)) return c.v;
  cache.delete(cle); return null;
}
function ecrireCache(cle, v) {
  cache.delete(cle); cache.set(cle, { v, t: Date.now() }); // en dernier : la plus récente
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value); // les plus vieilles partent d'abord
}

const horsLigne = async opts => (await (opts.qualite ? opts.qualite() : qualite())) === 'hors-ligne';

// Le lien existe-t-il vraiment ? ok seulement si le statut final est 2xx. Résultat gardé 10 minutes.
export async function verifierLien(url, opts = {}) {
  if (await horsLigne(opts)) return { ok: false, statut: 0, url, raison: 'hors-ligne' }; // aucun appel réseau
  const cle = String(url || '');
  const c = opts.cache === false ? null : lireCache(cle);
  if (c) return c;
  const v = await suivre(url, opts);
  if (opts.cache !== false) ecrireCache(cle, v);
  return v;
}

// Vérifie une liste de sources ({ titre, url, extrait }) : 5 à la fois, l'ordre est gardé,
// seuls les liens vivants restent (4 au plus), 8 essayés au plus, 15 secondes en tout au plus.
// Les liens non http(s) et les doublons sont écartés d'office. Après une redirection, la source garde
// l'adresse FINALE (url) et son adresse d'origine (origine) : on montre toujours le site vraiment vérifié.
export async function verifierSources(liste, opts = {}) {
  const max = opts.max ?? MAX_SOURCES, verifier = opts.verifierLien || verifierLien;
  const vus = new Set();
  const candidats = (Array.isArray(liste) ? liste : [])
    .filter(r => /^https?:\/\//i.test(String(r?.url || '')) && !vus.has(r.url) && vus.add(r.url))
    .slice(0, opts.candidats ?? MAX_CANDIDATS);
  if (!candidats.length) return [];
  const echeance = Date.now() + (opts.echeanceMs ?? ECHEANCE_MS);
  const verdicts = new Array(candidats.length);
  let suivant = 0;
  const ouvrier = async () => {
    while (suivant < candidats.length && Date.now() < echeance) {
      const k = suivant++;
      try { verdicts[k] = await verifier(candidats[k].url, { ...opts, echeanceMs: Math.max(0, echeance - Date.now()) }); } catch { verdicts[k] = { ok: false }; }
    }
  };
  // Échéance globale : ce qui n'a pas répondu à temps est simplement écarté.
  await borne(Promise.all(Array.from({ length: Math.min(opts.parallele ?? PARALLELE, candidats.length) }, ouvrier)), echeance - Date.now(), null);
  return candidats.map((r, k) => ({ r, v: verdicts[k] })).filter(({ v }) => v?.ok).slice(0, max)
    .map(({ r, v }) => {
      const finale = typeof v.finale === 'string' && v.finale && v.finale !== r.url ? v.finale : null;
      return finale ? { ...r, url: finale, origine: r.url } : r;
    });
}

// Une page lue compte comme vérifiée, à son adresse de départ ET à son adresse d'arrivée (« a.org » mène à « www.a.org »).
function garderVerdict(url, r) { const { corps, ...verdict } = r; ecrireCache(String(url || ''), verdict); if (verdict.finale && verdict.finale !== url) ecrireCache(String(verdict.finale), verdict); }

// Lit une page web pour la recherche, avec le même garde-fou que verifierLien (pas d'hôte privé,
// redirections revérifiées), 300 Ko lus au plus, 15 secondes au plus. Renvoie le texte, ou '' si illisible.
// Une page lue avec succès compte comme un lien vérifié (pas de 2e requête pour la vérifier ensuite).
export async function lirePage(url, opts = {}) {
  if (await horsLigne(opts)) return '';
  const r = await suivre(url, { delaiMs: 10_000, ...opts, lire: opts.taille ?? TAILLE_PAGE, methodes: ['GET'] });
  opts.noter?.({ ok: r.ok, statut: r.statut, finale: r.finale }); // pour savoir pourquoi une page n'a pas pu être lue (validite.mjs : un site qui refuse les robots)
  if (r.ok && opts.cache !== false) garderVerdict(url, r);
  return r.ok ? (r.corps || '') : '';
}

// Un PDF public (guide de candidature, règlement…), avec le même garde-fou réseau : 6 Mo au plus. Renvoie les octets ou null.
export const TAILLE_PDF = 6_000_000;
export async function lirePdfWeb(url, opts = {}) {
  if (await horsLigne(opts)) return null;
  const r = await suivre(url, { delaiMs: 12_000, ...opts, lire: TAILLE_PDF, binaire: true, methodes: ['GET'] });
  if (!r.ok || r.coupe || !Buffer.isBuffer(r.corps) || r.corps.subarray(0, 1024).indexOf('%PDF') < 0) return null;
  if (opts.cache !== false) garderVerdict(url, r);
  return r.corps;
}

// L'image d'aperçu d'une source, lue par Léo lui-même (le site de l'image ne voit pas ton navigateur) :
// https seulement (à chaque redirection aussi), même garde-fou que lirePage (jamais ton ordinateur ni ton réseau local, redirections revérifiées),
// 900 Ko et 4000 × 4000 au plus, et seulement une vraie image JPEG, PNG, GIF, WebP ou AVIF (jamais de SVG, qui peut contenir du code).
// Renvoie { type, octets } ou null.
export const TAILLE_IMAGE = 900_000; // beaucoup d'images d'aperçu font 300 à 800 Ko
const SIGNATURES = [
  ['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['image/gif', b => b.subarray(0, 4).toString('latin1') === 'GIF8'],
  ['image/webp', b => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'],
  ['image/avif', b => b.subarray(4, 12).toString('latin1') === 'ftypavif'],
];
// Largeur et hauteur lues dans l'en-tête (PNG, GIF, JPEG, WebP) : une petite image qui annonce 30 000 × 30 000 ferait ramer l'onglet.
export const COTE_MAX = 4000;
export function dimensions(b, type) {
  try {
    if (type === 'image/png') return { l: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (type === 'image/gif') return { l: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    if (type === 'image/webp') {
      const f = b.subarray(12, 16).toString('latin1');
      if (f === 'VP8X') return { l: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      if (f === 'VP8 ') return { l: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
      if (f === 'VP8L') { const v = b.readUInt32LE(21); return { l: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
    }
    if (type === 'image/jpeg') {
      for (let i = 2; i + 9 < b.length; ) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { l: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch { /* en-tête trop court */ }
  return null; // AVIF ou en-tête illisible : la taille du fichier (900 Ko) reste le plafond
}
export function typeImage(octets) { const b = Buffer.isBuffer(octets) ? octets : Buffer.alloc(0); return b.length >= 12 ? (SIGNATURES.find(([, t]) => t(b))?.[0] || null) : null; }
export async function lireImage(url, opts = {}) {
  if (!imageSure(url) || await horsLigne(opts)) return null;
  const r = await suivre(url, { delaiMs: 8_000, echeanceMs: 10_000, ...opts, lire: TAILLE_IMAGE, binaire: true, httpsSeulement: true, methodes: ['GET'] });
  if (!r.ok || r.coupe || !Buffer.isBuffer(r.corps) || !/^https:/i.test(String(r.finale || ''))) return null;
  const type = typeImage(r.corps);
  if (!type) return null;
  const d = dimensions(r.corps, type);
  if (d && (!d.l || !d.h || d.l > COTE_MAX || d.h > COTE_MAX)) return null;
  return { type, octets: r.corps };
}

// ---------- Nettoyer une réponse ----------
// Un lien : http(s)://… ou www.…, parenthèses équilibrées permises (« …/Paris_(ville) »).
const URL_SRC = String.raw`(?:https?:\/\/|www\.)(?:[^\s()<>"'\x60\[\]{}]|\([^\s()<>"'\x60\[\]{}]*\))+`;
// Un nom de domaine suivi d'un chemin, sans http ni www : « impots.gouv.fr/particulier » ou « //impots.gouv.fr/… ».
// Seulement avec une extension connue : « Node.js/Express » ou « notes.md/ » ne sont pas des liens.
const EXTENSIONS = 'com|org|net|fr|cm|ca|be|ch|info|edu|gov|gouv|eu|io|co|africa|app|dev|xyz|online|site|tech|biz|news|shop|store|tv|me|int|uk|de|us|sn|ci|ga|cg|cd|ma|tn|dz|bj|tg|ml|bf|ne|td|cf|gq|mg|rw|ke|ng|gh|za';
const DOMAINE_SRC = String.raw`(?<![\p{L}\p{N}@._\/-])(?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:${EXTENSIONS})\/(?:[^\s()<>"'\x60\[\]{}]|\([^\s()<>"'\x60\[\]{}]*\))*`;
// Lien Markdown [texte](lien) ou [texte](lien "titre") ou [texte](<lien>).
const MD_SRC = String.raw`\[([^\]\n]{1,200})\]\(\s*<?(${URL_SRC}|${DOMAINE_SRC})>?(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)`;
const RE_TOUT = () => new RegExp(`${MD_SRC}|(${URL_SRC})|(${DOMAINE_SRC})`, 'giu');

// Fin de phrase retirée ; une parenthèse fermante ne part que si elle n'a pas d'ouvrante.
function finPropre(u) {
  let x = u;
  for (;;) {
    const avant = x;
    x = x.replace(/[.,;:!?»”’'"]+$/, '');
    if (x.endsWith(')') && (x.match(/\(/g) || []).length < (x.match(/\)/g) || []).length) x = x.slice(0, -1);
    if (x === avant) return x;
  }
}
// Forme comparable d'un lien : protocole, hôte en minuscules sans « www. », chemin en respectant la casse.
// Le protocole compte : un « https://… » permis ne permet pas « http://… » (et l'inverse). Un lien écrit sans
// protocole (« www.… », « site.fr/… », « //site.fr/… ») compte comme https, ce que fait un navigateur aujourd'hui.
// Un lien avec identifiants (moi:secret@…) n'est jamais comparable : il n'est donc jamais permis.
export function comparable(u) {
  let brut = String(u || '').trim().replace(/^\/\//, '');
  if (!/^https?:\/\//i.test(brut)) brut = 'https://' + brut;
  try {
    const x = new URL(brut);
    if (x.username || x.password) return null;
    return x.protocol + '//' + x.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '') + (x.port ? ':' + x.port : '') + x.pathname.replace(/\/+$/, '') + x.search;
  } catch { return null; }
}
// Tous les liens d'un texte (http, www, domaine/chemin), sous forme comparable.
export function liensDe(texte) {
  const out = [];
  for (const m of String(texte || '').matchAll(RE_TOUT())) { const c = comparable(finPropre(m[2] || m[3] || m[4] || '')); if (c) out.push(c); }
  return out;
}

// Retire d'une réponse : tout lien (http, www, domaine/chemin) qui n'est pas une source vérifiée, et tout renvoi [n] sans source n.
// sources : liste vérifiée, numérotée par sa position (1, 2…). Seule l'adresse url compte : après une redirection,
// c'est déjà l'adresse finale vérifiée (l'adresse d'origine, gardée dans « origine », n'est pas permise).
// autorises : textes dont les liens sont permis sans être des sources (ton message, ton profil) : ils ne sont pas
// inventés, mais ils ne deviennent pas des « sources vérifiées » pour autant.
export function nettoyerReponse(texte, sources = [], { autorises = [] } = {}) {
  const liste = Array.isArray(sources) ? sources : [];
  const permis = new Set([...liste.map(s => s?.url).filter(Boolean).map(comparable), ...autorises.flatMap(liensDe)].filter(Boolean));
  const nb = liste.length;
  const verifie = u => { const c = comparable(u); return !!c && permis.has(c); };
  let t = String(texte || '');
  t = t.replace(RE_TOUT(), (tout, mots, lienMd, nu, domaine) => {
    // Lien Markdown : on garde le texte, on retire le lien non vérifié.
    if (lienMd !== undefined) return verifie(finPropre(lienMd)) ? tout : `${mots} ${RETIRE}`;
    // Un « domaine/chemin » sans http ni www avec des majuscules (ASP.NET/Core, Socket.io/Redis) est un nom technique, pas un lien.
    if (domaine !== undefined && /[A-Z]/.test(domaine.split('/')[0].replace(/^\/\//, ''))) return tout;
    const brut = nu ?? domaine, lien = finPropre(brut), reste = brut.slice(lien.length);
    return (verifie(lien) ? lien : RETIRE) + reste;
  });
  // « (lien retiré…) » entre chevrons ou parenthèses en double : on simplifie.
  t = t.split(`<${RETIRE}>`).join(RETIRE).split(`(${RETIRE})`).join(RETIRE);
  // Renvois groupés « [1, 7] » ou « [1-3] » : seuls les numéros qui existent restent, écrits [1][2].
  t = t.replace(/([ \t]?)\[(\d{1,3}(?:\s*(?:[,;]|-|–)\s*\d{1,3})+)\](?!\()/g, (tout, avant, corps) => {
    const n = [];
    for (const morceau of corps.split(/\s*[,;]\s*/)) {
      const p = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(morceau);
      if (p) { const a = Number(p[1]), b = Number(p[2]); if (b >= a && b - a <= 50) for (let k = a; k <= b; k++) n.push(k); }
      else n.push(Number(morceau));
    }
    const garde = [...new Set(n)].filter(k => k >= 1 && k <= nb).map(k => `[${k}]`).join('');
    return garde ? avant + garde : '';
  });
  // Renvois [n] qui ne correspondent à aucune source (le cerveau en a inventé un).
  t = t.replace(/[ \t]?\[(\d{1,3})\](?!\()/g, (tout, n) => (Number(n) >= 1 && Number(n) <= nb ? tout : ''));
  return t.replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}

// Les sources citées dans un texte (renvois [n], n = position dans la liste), au format du chat.
export function sourcesCitees(texte, sources = []) {
  const t = String(texte || '');
  return (Array.isArray(sources) ? sources : []).map((r, k) => ({ r, n: k + 1 }))
    .filter(({ n }) => new RegExp(`\\[${n}\\](?!\\()`).test(t))
    .map(({ r, n }) => versSourceChat(r, n));
}

// L'enchaînement commun à reflexion.mjs et recherche.mjs (voir le contrat en tête du fichier) :
// numérotation par position (un « n » entrant est ignoré), liens non vérifiés retirés, seules les sources citées gardées,
// puis UNE phrase honnête : PRUDENCE (des sources, aucune citée) ou AUCUNE_SOURCE (une recherche faite, rien de vérifié).
export function finaliserReponse(texte, sources = [], { rechercheFaite = false, autorises = [] } = {}) {
  const liste = (Array.isArray(sources) ? sources : []).filter(s => /^https?:\/\//i.test(String(s?.url || ''))).map(({ n, ...s }) => s);
  let t = nettoyerReponse(texte, liste, { autorises });
  const citees = sourcesCitees(t, liste);
  const ajouter = phrase => { if (!t.includes(phrase)) t = t ? `${t}\n\n${phrase}` : phrase; };
  if (liste.length && !citees.length && t) ajouter(PRUDENCE);
  else if (!liste.length && rechercheFaite) ajouter(AUCUNE_SOURCE);
  return citees.length ? { texte: t, sources: citees } : { texte: t };
}

// Pour les usages sans affichage des sources (outil MCP, missions) : le texte suivi de la liste des liens vérifiés.
export function texteAvecSources(r) {
  if (typeof r === 'string') return r;
  const s = r?.sources || [];
  return (r?.texte || '') + (s.length ? '\n\nSources (liens vérifiés) :\n' + s.map(x => `[${x.n}] ${x.titre} — ${x.url}`).join('\n') : '');
}
