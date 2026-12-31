// Le tableau : une page web locale (127.0.0.1 uniquement), protégée par un jeton de session.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cartes } from './store.mjs';
import { preparer, decider, cascade, relancerFile, effacer, retirerPerimees, PUBLICS } from './moteur.mjs';
import { qualite } from './reseau.mjs';
import { climat } from './climat.mjs';
import { creerSession } from './mcp.mjs';
import { repondre, relance } from './discussion.mjs';
import { idCarte } from './conversation.mjs';
import * as boutique from './modules/boutique.mjs';
import * as travaux from './travaux.mjs';
import { economies } from './outils.mjs';
import { lireJson, ecrireJson, dossier } from './store.mjs';
import * as ext from './extension.mjs';
import { VERSION } from './version.mjs';
import { noterErreur, estPanne } from './journal.mjs';
import { masquer } from './memoire.mjs';
import * as bureau from './bureau.mjs';
import * as vitrine from './vitrine.mjs';
import { nomDemande, occupations, couperClaude } from './arret.mjs';

const PAGE = fileURLToPath(new URL('../public/tableau.html', import.meta.url));
// Fichiers publics (icône de Léo, manifeste pour l'écran d'accueil du téléphone)
const STATIQUES = { '/icone.svg': 'image/svg+xml', '/icone-192.png': 'image/png', '/icone-512.png': 'image/png', '/icone-180.png': 'image/png', '/manifest.webmanifest': 'application/manifest+json', '/favicon.ico': 'image/png', '/archivo-latin.woff2': 'font/woff2', '/archivo-latin-ext.woff2': 'font/woff2', '/claude-bureau.js': 'text/javascript; charset=utf-8', '/claude-page.js': 'text/javascript; charset=utf-8', '/rendu.js': 'text/javascript; charset=utf-8' };

function corps(req) {
  return new Promise((ok, ko) => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 5e6) ko(new Error('Trop gros')); });
    req.on('end', () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { ko(e); } });
  });
}

// Clé MCP stable (pour ChatGPT & co) : générée une fois, gardée dans ~/.disleo/mcp.json.
export function cleMcp() {
  let m = lireJson('mcp.json', null);
  if (!m?.cle) { m = { cle: randomBytes(24).toString('hex') }; ecrireJson('mcp.json', m); }
  return m.cle;
}

// Seules les demandes du PC lui-même ouvrent le tableau. Une page piégée qui se fait passer pour 127.0.0.1
// (« DNS rebinding ») arrive avec un autre nom d'hôte ; un tunnel (cloudflared, ngrok…) ajoute ses en-têtes de relais.
// Dans les deux cas, seule la porte /mcp (protégée par sa clé) reste ouverte.
const HOTE_LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i;
const ENTETES_RELAIS = ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port', 'x-forwarded-server',
  'forwarded', 'x-real-ip', 'true-client-ip', 'via', 'cdn-loop', 'cf-connecting-ip', 'cf-ray', 'cf-visitor', 'cf-ipcountry',
  'cf-warp-tag-id', 'tailscale-user-login'];
export function demandeLocale(req) {
  if (ENTETES_RELAIS.some(e => e in req.headers)) return false;
  if (req.url && !req.url.startsWith('/')) return false; // « GET http://… » : jamais envoyé par un navigateur
  const hotes = (req.rawHeaders || []).filter((v, i) => i % 2 === 0 && v.toLowerCase() === 'host');
  if (req.rawHeaders && hotes.length !== 1) return false; // un seul en-tête Host
  return HOTE_LOCAL.test(String(req.headers.host || ''));
}

// Comparaison de clés en temps constant : le temps de réponse ne trahit pas les bons caractères.
const empreinte = v => createHash('sha256').update(String(v)).digest();
export const memeCle = (a, b) => typeof a === 'string' && a.length > 0 && timingSafeEqual(empreinte(a), empreinte(b));

// Où la porte MCP lit la clé. L'en-tête « Authorization: Bearer <clé> » est le bon endroit.
// L'adresse /mcp/<clé> reste acceptée pendant la transition (ChatGPT sans authentification n'envoie pas d'en-tête),
// mais elle finit dans les journaux du tunnel : « "mcp": { "cleDansAdresse": false } » dans config.json la refuse.
export function cleFournie(req, chemin, { adresseAutorisee = () => true } = {}) {
  const entete = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '')?.[1]?.trim();
  if (entete) return entete;
  if (!chemin.startsWith('/mcp/') || !adresseAutorisee()) return '';
  try { return decodeURIComponent(chemin.slice(5)); } catch { return ''; } // adresse mal formée : pas de clé
}

// Lecture sans effet de bord : un config.json illisible ferme l'adresse (on ne rouvre rien par erreur).
// Seul « true » ou l'absence du réglage laisse passer la clé dans l'adresse.
export function cleDansAdresseAutorisee() {
  const lu = lireJson('config.json', undefined);
  if (lu === undefined) return !existsSync(join(dossier(), 'config.json'));
  return (lu?.mcp?.cleDansAdresse ?? true) === true;
}

// Suivi en direct du bureau (Server-Sent Events). Le tableau lit ce flux avec fetch() et l'en-tête x-mandat :
// le jeton ne passe jamais dans l'adresse. 3 suivis ouverts au plus ; un signal de vie toutes les 20 s.
export const MAX_FLUX = 3;
export const VIE_MS = 20_000;
const messageBureau = l => `id: ${l.n}\nevent: bureau\ndata: ${JSON.stringify(l)}\n\n`;

function ouvrirFlux(req, res, u, flux) {
  if (flux.size >= MAX_FLUX) {
    res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ erreur: 'Trop de suivis ouverts' }));
  }
  const depuis = Number(req.headers['last-event-id'] || u.searchParams.get('depuis')) || 0;
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' });
  let suivi = null;
  // Un client qui ne lit plus laisse s'empiler les messages : au-delà de 64 Ko en attente, on le coupe.
  const ecrire = t => { try { if (res.writableEnded || res.destroyed) return; res.write(t); if (res.writableLength > 64 * 1024) suivi?.arreter(); } catch { /* client parti */ } };
  ecrire(': bonjour\n\n'); // envoie les en-têtes tout de suite : sans ça, un journal vide laisse le tableau attendre 20 s
  for (const l of bureau.lire({ depuis, n: 20 })) ecrire(messageBureau(l));
  const desabonner = bureau.abonner(l => ecrire(messageBureau(l)));
  const vie = setInterval(() => ecrire(': vie\n\n'), VIE_MS);
  vie.unref?.();
  suivi = {
    fermer() { // appelé une seule fois : client parti ou serveur arrêté
      if (!flux.has(suivi)) return;
      flux.delete(suivi); desabonner(); clearInterval(vie);
    },
  };
  flux.add(suivi);
  // « close » de la réponse : la connexion est finie (onglet fermé, fetch annulé…).
  res.on('close', () => suivi.fermer());
  req.socket.once('end', () => suivi.arreter()); // client qui ferme à moitié la connexion : il ne garde pas sa place
  suivi.arreter = () => { suivi.fermer(); try { res.destroy(); } catch { /* déjà fermé */ } };
}

// Réponse vivante (séance Léo collègue, étape 2) : POST /api/discuter/flux. Même corps, même jeton x-mandat et même
// contrôle d'hôte que /api/discuter, mais la réponse arrive en Server-Sent Events :
//   event: etape    data: {"id":"web","texte":"Je cherche sur le web…","etat":"en-cours"|"fait"}  (même id = même ligne)
//   event: morceau  data: {"texte":"…"}   (phrases entières, déjà nettoyées : clés masquées, liens et lignes d'outils retirés)
//   event: dossier  data: le dossier d'une recherche approfondie (dossier.mjs), renvoyé en entier à chaque enrichissement
//   event: efface   data: {}              (le cerveau recommence : la page efface le texte reçu jusque-là)
//   event: fin      data: <exactement le JSON que /api/discuter aurait renvoyé> (la page l'affiche À LA PLACE du texte en flux)
//   event: erreur   data: {"erreur":"…"}
//   « : ping » toutes les 15 s. 3 réponses vivantes au plus en même temps, 5 minutes au plus chacune.
// Si la page se ferme, l'appel au cerveau est annulé (AbortController).
export const MAX_FLUX_DISCUSSION = 3;
export const PING_MS = 15_000;
export const DUREE_MAX_DISCUSSION_MS = 5 * 60_000;
export const DUREE_PATIENTE_MS = 11 * 60_000; // un document gardé sur le PC (ia.mjs, FLUX_PATIENT)
const evenement = (nom, v) => `event: ${nom}\ndata: ${JSON.stringify(v)}\n\n`;
// Les arguments de repondre pour /api/discuter et /api/discuter/flux (une seule copie).
export const argsDiscuter = b => [String(b?.message || '').slice(0, 8000), { session: b?.session, pieces: b?.pieces, nouvelle: !!b && 'session' in b && !b.session, carteVisee: idCarte(b?.carte) }];
// Le message d'erreur montré à la page : jamais une clé ni un mot de passe, même cité par un service.
export const messageErreur = e => masquer(String(e?.message || e)).slice(0, 300);

async function discuterEnFlux(req, res, flux, { duree = DUREE_MAX_DISCUSSION_MS } = {}) {
  const b = await corps(req); // corps illisible : erreur 400 normale, avant d'ouvrir le flux
  if (flux.size >= MAX_FLUX_DISCUSSION) {
    res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ erreur: 'Trop de réponses en cours : attends la fin de la précédente.' }));
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' });
  const ctrl = new AbortController();
  let fini = false;
  const ecrire = t => { try { if (flux.has(suivi) && !res.writableEnded && !res.destroyed) res.write(t); } catch { /* page partie */ } };
  const suivi = {
    arreter() { // page fermée, délai dépassé ou serveur arrêté : on annule le cerveau et on ferme
      if (!flux.has(suivi)) return;
      flux.delete(suivi); clearInterval(ping); clearTimeout(limite);
      if (!fini) ctrl.abort(new Error('Réponse annulée'));
      try { res.end(); } catch { /* déjà fermé */ }
    },
  };
  flux.add(suivi);
  const ping = setInterval(() => ecrire(': ping\n\n'), PING_MS); ping.unref?.();
  const trop = () => { ecrire(evenement('erreur', { erreur: 'La réponse a pris trop de temps. Réessaie.' })); suivi.arreter(); };
  let limite = setTimeout(trop, duree); limite.unref?.();
  res.on('close', () => suivi.arreter());
  ecrire(': bonjour\n\n'); // en-têtes envoyés tout de suite
  let texteEnvoye = false;
  const rappels = {
    signal: ctrl.signal,
    surEtape: e => ecrire(evenement('etape', e)),
    surMorceau: t => { texteEnvoye = true; ecrire(evenement('morceau', { texte: t })); },
    surDossier: d => ecrire(evenement('dossier', d)),
    surPatience: () => { if (!flux.has(suivi) || duree >= DUREE_PATIENTE_MS) return; clearTimeout(limite); limite = setTimeout(trop, DUREE_PATIENTE_MS); limite.unref?.(); },
    surEfface: () => { texteEnvoye = false; ecrire(evenement('efface', {})); },
  };
  try {
    const [message, options] = argsDiscuter(b);
    const r = await repondre(message, { ...options, flux: rappels });
    fini = true;
    if (ctrl.signal.aborted) return; // arrêtée : pas de « fin » (la discussion a noté « (réponse arrêtée) »)
    if (r?.carte || r?.carteBulle) ecrire(evenement('etape', { id: 'carte', texte: 'Carte préparée', etat: 'fait' }));
    // Une réponse toute faite (action, carte, règle) arrive en un seul morceau.
    if (!texteEnvoye && r?.texte) ecrire(evenement('morceau', { texte: r.texte }));
    ecrire(evenement('fin', r ?? null));
  } catch (e) {
    fini = true;
    if (ctrl.signal.aborted || e?.arret) return; // « Arrêter » ou page fermée : on ferme proprement, sans « fin » ni erreur
    if (estPanne(e)) noterErreur('serveur', e, { details: { route: '/api/discuter/flux' } });
    ecrire(evenement('erreur', { erreur: messageErreur(e) }));
  } finally { suivi.arreter(); }
}

// Images d'aperçu : seulement celles des sources gardées par Léo (liste blanche de sources.mjs).
// Cache : 60 images et 20 Mo au plus, 1 heure ; un échec est gardé 5 minutes (pas de nouvelle requête à chaque affichage).
const apercus = new Map();
async function apercu(url) {
  if (!url || url.length > 2000) return null;
  const S = await import('./sources.mjs');
  if (!S.imageConnue(url)) return null; // seulement les images des sources que Léo a montrées (jamais un proxy ouvert)
  const c = apercus.get(url);
  if (c && Date.now() - c.t < (c.img ? 3_600_000 : 300_000)) return c.img;
  let img = null;
  try { img = await S.lireImage(url); } catch { img = null; }
  apercus.set(url, { img, t: Date.now() });
  let poids = 0; for (const x of apercus.values()) poids += x.img?.octets?.length || 0;
  for (const [u, x] of apercus) { if (apercus.size <= 60 && poids <= 20_000_000) break; poids -= x.img?.octets?.length || 0; apercus.delete(u); }
  return img;
}

STATIQUES['/dossier.js'] = 'text/javascript; charset=utf-8'; // le dossier d'une recherche approfondie
STATIQUES['/entraineur.js'] = 'text/javascript; charset=utf-8'; // les pouces du chat et la page « Progrès de Léo »
STATIQUES['/neige.js'] = 'text/javascript; charset=utf-8'; // la neige de l'accueil
// « Explication animée détaillée » : les deux moteurs de dessin, les dessins libres, la carte du chat, et la bibliothèque libre qui fabrique la vidéo dans la page.
STATIQUES['/tiers/fluent/dessins.json'] = 'application/json; charset=utf-8';
STATIQUES['/animation-scene.js'] = STATIQUES['/animation.js'] = STATIQUES['/animation-page.js'] = STATIQUES['/tiers/mediabunny.mjs'] = 'text/javascript; charset=utf-8';
STATIQUES['/animation-chiffres.js'] = STATIQUES['/simulation.js'] = 'text/javascript; charset=utf-8'; // la simulation : Noé, ses chiffres, et le calcul que les curseurs refont dans la page
// Les fichiers publics dont l'adresse n'est pas le chemin dans public/.
const CHEMINS = { '/favicon.ico': 'icone-192.png', '/tiers/mediabunny.mjs': 'tiers/mediabunny/mediabunny.min.mjs' };

// instance : la fiche de cette copie de Léo (version, date, dossier, empreinte… voir releve.mjs), donnée par bin/leo.mjs.
// surArret : appelé quand Léo a été éteint par POST /api/arreter (bin/leo.mjs y termine le programme).
export function demarrer({ port = 4747, routines = true, vitrine: avecVitrine = routines, instance = null, surArret = null } = {}) {
  // Les routines et la vitrine ne démarrent qu'une fois le port à nous : jamais deux Léo qui préparent les mêmes rappels.
  let arreterVitrine = () => {};
  const auTravail = () => {
    if (routines) import('./modules/routines.mjs').then(r => r.demarrerPlanificateur()).catch(e => noterErreur('routines', e, { details: { etape: 'démarrage du planificateur' } }));
    // L'entraîneur relit une seule fois tes discussions récentes pour noter ce qui avait raté (sur ton PC, 5 s après le démarrage).
    if (routines) setTimeout(() => import('./entraineur/entraineur.mjs').then(e => e.rattraper()).catch(e => noterErreur('entraineur', e)), 5000).unref();
    // Vitrine publique (séance 20) : la boucle ne fait rien tant que tu ne l'as pas activée.
    if (avecVitrine) arreterVitrine = vitrine.demarrerVitrine();
  };
  const jeton = randomBytes(24).toString('hex');
  const cle = cleMcp();
  const sessionMcp = creerSession();
  const flux = new Set(); // suivis du bureau ouverts sur ce serveur
  const fluxDiscussion = new Set(); // réponses vivantes en cours
  const demandes = new Map(); // travaux demandés au serveur et pas encore finis (pour prévenir avant d'éteindre)
  let eteint = false;
  const srv = createServer(async (req, res) => {
    const json = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(v)); };
    let travail = null;
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (eteint) { res.setHeader('Connection', 'close'); return json(503, { erreur: 'Léo s’éteint.' }); }
      const porteMcp = u.pathname === '/mcp' || u.pathname.startsWith('/mcp/');
      if (!porteMcp && !demandeLocale(req)) return json(403, { erreur: 'Le tableau de Léo ne s’ouvre que sur ce PC.' });
      // Noté jusqu'à la fin du travail, même si la page est fermée entre-temps ; un envoi interrompu, lui, ne compte plus.
      travail = nomDemande(req.method, u.pathname);
      if (travail) { demandes.set(req, travail); req.once('close', () => { if (!req.complete) demandes.delete(req); }); }
      if (req.method === 'GET' && u.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' blob:" });
        return res.end(readFileSync(PAGE, 'utf8').replace('__JETON__', jeton));
      }
      // Porte MCP : en-tête "Authorization: Bearer <clé>" (conseillé) ou chemin /mcp/<clé> (transition, ChatGPT).
      if (porteMcp) {
        if (!memeCle(cleFournie(req, u.pathname, { adresseAutorisee: cleDansAdresseAutorisee }), cle)) return json(401, { erreur: 'Clé MCP invalide' });
        if (req.method !== 'POST') { res.writeHead(405, { Allow: 'POST' }); return res.end(); }
        const msg = await corps(req);
        const lot = Array.isArray(msg) ? msg : [msg];
        const reps = (await Promise.all(lot.map(sessionMcp))).filter(Boolean);
        if (!reps.length) { res.writeHead(202); return res.end(); }
        return json(200, Array.isArray(msg) ? reps : reps[0]);
      }
      // Les images de Léo (lion photo) : /leo/<nom>.png, noms simples uniquement
      if (req.method === 'GET' && /^\/leo\/[a-z-]{1,30}\.png$/.test(u.pathname)) {
        const f = fileURLToPath(new URL('../public' + u.pathname, import.meta.url));
        try { const d = readFileSync(f); res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' }); return res.end(d); }
        catch { return json(404, { erreur: 'Image introuvable' }); }
      }
      if (req.method === 'GET' && STATIQUES[u.pathname]) {
        const d = readFileSync(fileURLToPath(new URL('../public/' + (CHEMINS[u.pathname] || u.pathname.slice(1)), import.meta.url)));
        res.writeHead(200, { 'Content-Type': STATIQUES[u.pathname], 'Cache-Control': STATIQUES[u.pathname].startsWith('text/javascript') ? 'no-cache' : 'public, max-age=86400' });
        return res.end(d);
      }
      // Extension de navigateur : seules ses routes acceptent son origine, avec son propre jeton.
      if (u.pathname.startsWith('/api/ext/')) {
        const origine = req.headers.origin || '';
        const okOrigine = /^(chrome|moz)-extension:\/\/[a-z0-9-]+$/i.test(origine);
        // Chrome n'envoie pas toujours d'« Origin » pour un GET d'extension : on l'accepte (le jeton reste exigé),
        // mais toute page web (origine http/https) est refusée.
        const sansOrigine = !origine && req.method !== 'OPTIONS';
        const entetes = okOrigine ? { 'Access-Control-Allow-Origin': origine, 'Access-Control-Allow-Headers': 'content-type, x-leo-ext', 'Access-Control-Allow-Methods': 'GET, POST', Vary: 'Origin' } : {};
        const rep = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...entetes }); res.end(JSON.stringify(v)); };
        if (req.method === 'OPTIONS') { res.writeHead(okOrigine ? 204 : 403, entetes); return res.end(); }
        if (!okOrigine && !sansOrigine) return rep(403, { erreur: 'Origine refusée' });
        if (req.method === 'POST' && u.pathname === '/api/ext/appairer' && okOrigine) { try { const { code, navigateur } = await corps(req); return rep(200, { jeton: ext.appairer(code, navigateur) }); } catch (e) { return rep(400, { erreur: e.message }); } }
        if (!ext.autorise(req.headers['x-leo-ext'])) return rep(401, { erreur: 'Extension non appairée' });
        if (req.method === 'GET' && u.pathname === '/api/ext/etat') return rep(200, { ok: true, brouillon: ext.dernierBrouillon() });
        if (req.method === 'POST' && u.pathname === '/api/ext/page') return rep(200, await ext.regarder(await corps(req)));
        if (req.method === 'POST' && u.pathname === '/api/ext/agent') return rep(200, await ext.agent(await corps(req)));
        if (req.method === 'POST' && u.pathname === '/api/ext/suite') return rep(200, { ok: true });
        // La popup a SA discussion (session « Navigateur · ») et affiche les cartes dans ses bulles ; la discussion
        // courante du tableau ne change pas (garderCourante). carte : l'id de la carte dont on a cliqué un bouton.
        if (req.method === 'POST' && u.pathname === '/api/ext/discuter') {
          const b = await corps(req);
          const session = typeof b.session === 'string' && /^[\w-]{1,20}$/.test(b.session) ? b.session : undefined;
          return rep(200, await repondre(String(b.message || '').slice(0, 2000), { session, carteVisee: idCarte(b.carte), garderCourante: true }));
        }
        return rep(404, { erreur: 'Introuvable' });
      }
      if (!u.pathname.startsWith('/api/')) return json(404, { erreur: 'Introuvable' });
      // Aperçu d'un fichier dans Léo (image, vidéo, son, PDF, texte). Le jeton passe dans l'adresse car <img>/<video> n'envoient pas d'en-tête.
      if (req.method === 'GET' && u.pathname === '/api/fichier') {
        if (u.searchParams.get('j') !== jeton) return json(403, { erreur: 'Jeton de session manquant' });
        const F = await import('./fichiers.mjs');
        const p = F.autorise(u.searchParams.get('c') || '');
        const { statSync, createReadStream } = await import('node:fs');
        const taille = statSync(p).size, ext = p.split('.').pop().toLowerCase();
        const type = F.MIME[ext] || (F.typeDe(p) === 'texte' ? 'text/plain; charset=utf-8' : 'application/octet-stream');
        const entetes = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff', ...(/svg|text|octet/.test(type) ? { 'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox" } : {}) };
        const plage = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
        if (plage) {
          const debut = plage[1] ? Number(plage[1]) : 0, finPlage = plage[2] ? Math.min(Number(plage[2]), taille - 1) : Math.min(debut + 4_000_000, taille - 1);
          res.writeHead(206, { ...entetes, 'Content-Range': `bytes ${debut}-${finPlage}/${taille}`, 'Content-Length': finPlage - debut + 1 });
          return createReadStream(p, { start: debut, end: finPlage }).pipe(res);
        }
        res.writeHead(200, { ...entetes, 'Content-Length': taille });
        return createReadStream(p).pipe(res);
      }
      // Image d'aperçu d'une source (actualité) : Léo la lit lui-même avec le garde-fou réseau (le site de l'image ne voit pas
      // ton navigateur), puis la renvoie telle quelle. Seulement une vraie image (JPEG, PNG, GIF, WebP, AVIF), 900 Ko au plus.
      if (req.method === 'GET' && u.pathname === '/api/apercu') {
        if (u.searchParams.get('j') !== jeton) return json(403, { erreur: 'Jeton de session manquant' });
        const img = await apercu(u.searchParams.get('u') || '');
        if (!img) { res.writeHead(404, { 'Cache-Control': 'no-store' }); return res.end(); }
        res.writeHead(200, { 'Content-Type': img.type, 'Content-Length': img.octets.length, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Referrer-Policy': 'no-referrer' });
        return res.end(img.octets);
      }
      if (req.headers['x-mandat'] !== jeton) return json(403, { erreur: 'Jeton de session manquant' });
      // Quelle copie de Léo tourne ici, et l'éteindre. Même protection que le reste : le jeton de la page, que seul
      // un programme de ce PC peut lire (une page web n'a ni le jeton, ni le droit d'envoyer l'en-tête x-mandat).
      if (u.pathname === '/api/instance') return req.method === 'GET' ? json(200, { version: VERSION, ...instance, occupe: await occupations(demandes.values()) }) : json(405, { erreur: 'Méthode refusée' });
      if (u.pathname === '/api/arreter') {
        if (req.method !== 'POST') return json(405, { erreur: 'Méthode refusée' });
        const force = (await corps(req).catch(() => ({})))?.force === true;
        const occupe = await occupations(demandes.values());
        if (occupe.length && !force) return json(409, { occupe });
        eteint = true;
        // Même si celui qui demande est déjà parti : on s'éteint, sinon Léo garderait le port sans plus répondre.
        if (res.destroyed) eteindre(occupe.length > 0); else res.once('close', () => { eteindre(occupe.length > 0); });
        res.setHeader('Connection', 'close');
        return json(200, { ok: true });
      }
      // Journal du bureau : les dernières lignes, et le suivi en direct.
      if (req.method === 'GET' && u.pathname === '/api/bureau/journal') return json(200, { lignes: bureau.lire({ depuis: Number(u.searchParams.get('depuis')) || 0, n: Number(u.searchParams.get('n')) || 50 }) });
      if (req.method === 'GET' && u.pathname === '/api/bureau/flux') return ouvrirFlux(req, res, u, flux);
      // Vitrine publique (séance 20) : l'état (jamais le jeton) et les réglages. Le jeton n'est jamais renvoyé.
      if (u.pathname === '/api/vitrine') {
        try {
          if (req.method === 'GET') return json(200, await vitrine.etatVitrine());
          if (req.method !== 'POST') return json(405, { erreur: 'Méthode refusée' });
          const b = await corps(req).catch(() => ({}));
          if (b?.action === 'activer') vitrine.activer({ url: b.url, jeton: b.jeton });
          else if (b?.action === 'couper') vitrine.couper();
          else if (b?.action === 'envoyer') { const r = await vitrine.envoyer(); if (!r.ok) return json(400, { erreur: r.erreur }); }
          else return json(400, { erreur: 'Action inconnue' });
          return json(200, await vitrine.etatVitrine());
        } catch (e) { return json(400, { erreur: String(e?.message || 'Réglage refusé') }); }
      }
      // Page « Tâches » : planifiées, en cours, à valider. Pause, reprise et suppression d'une routine par son id.
      // La suppression exige { confirme: true } : la page demande confirmation avant.
      if (u.pathname === '/api/taches' || u.pathname.startsWith('/api/taches/')) {
        const T = await import('./taches.mjs');
        if (u.pathname === '/api/taches') return req.method === 'GET' ? json(200, T.toutes()) : json(405, { erreur: 'Méthode refusée' });
        const m = /^\/api\/taches\/routine\/([a-z0-9]{1,24})\/(pause|reprendre|supprimer)$/.exec(u.pathname);
        if (!m) return json(404, { erreur: 'Introuvable' });
        if (req.method !== 'POST') return json(405, { erreur: 'Méthode refusée' });
        const R = await import('./modules/routines.mjs');
        const [, idRoutine, action] = m;
        if (action === 'supprimer') {
          const b = await corps(req).catch(() => ({}));
          if (b?.confirme !== true) return json(400, { erreur: 'Confirme d’abord la suppression.' });
          if (!R.supprimerParId(idRoutine)) return json(404, { erreur: 'Routine introuvable.' });
        } else if (!R.basculer(idRoutine, action === 'reprendre')) return json(404, { erreur: 'Routine introuvable.' });
        return json(200, { ok: true, ...T.toutes() });
      }
      if (/^\/api\/(parametres|reglages|memoire|skills|connecteurs|projets|artefacts|agents|claude|erreurs|voix|ollama|animations)(\/|$)/.test(u.pathname)) { const r = await (await import('./api-parametres.mjs')).router(req, u, json, corps, (code, h, texte) => { res.writeHead(code, h); res.end(texte); return true; }); if (r !== false) return r; }
      // Fichiers joints : envoyés tels quels (pas de JSON), le nom dans l'en-tête x-nom.
      if (req.method === 'POST' && u.pathname === '/api/piece') {
        const P = await import('./pieces.mjs');
        try { return json(200, await P.enregistrer(req, decodeURIComponent(req.headers['x-nom'] || 'fichier'), String(req.headers['x-session'] || ''))); }
        catch (e) { return json(400, { erreur: e.message }); }
      }
      // L'entraîneur : les pouces du chat et la page « Progrès de Léo » (api-parametres.mjs).
      if (/^\/api\/entraineur(\/|$)/.test(u.pathname)) { const r = await (await import('./api-parametres.mjs')).router(req, u, json, corps); if (r !== false) return r; }
      // Les discussions (sessions), comme dans ChatGPT ou Claude.
      if (u.pathname === '/api/sessions' || u.pathname.startsWith('/api/sessions/')) {
        const S = await import('./sessions.mjs');
        const [, , , id, action] = u.pathname.split('/');
        try {
          if (!id && req.method === 'GET') { const q = u.searchParams.get('q'); return json(200, q ? { liste: S.rechercher(q, 20) } : S.liste()); }
          if (!id && req.method === 'POST') { const b = await corps(req).catch(() => ({})); return json(200, S.creer({ projet: b.projet || null })); }
          if (id && req.method === 'GET') return json(200, S.activer(id));
          if (id && req.method === 'DELETE') { S.supprimer(id); return json(200, { ok: true }); }
          if (id && action === 'renommer') { const { titre } = await corps(req); return json(200, S.renommer(id, titre)); }
          if (id && action === 'epingler') { const { oui } = await corps(req); return json(200, S.epingler(id, oui)); }
        } catch (e) { return json(404, { erreur: e.message }); }
        return json(404, { erreur: 'Action inconnue' });
      }
      if (req.method === 'POST' && u.pathname.startsWith('/api/fichier/')) {
        const F = await import('./fichiers.mjs');
        const { chemin, nom, confirme } = await corps(req);
        const action = { montrer: () => F.montrerEmplacement(chemin), ouvrir: () => F.ouvrir(chemin), corbeille: () => F.corbeille(chemin, { confirme: confirme === true }), renommer: () => F.renommer(chemin, nom) }[u.pathname.split('/').pop()];
        if (!action) return json(404, { erreur: 'Action inconnue' });
        return json(200, await action());
      }

      if (req.method === 'POST' && u.pathname === '/api/extension/code') return json(200, { code: ext.nouveauCode(), appareils: ext.appareils() });
      if (req.method === 'GET' && u.pathname === '/api/climat') return json(200, await climat()); // le temps à Ottawa, pour la neige de l'accueil
      if (req.method === 'POST' && u.pathname.startsWith('/api/effacer/')) return json(200, effacer(u.pathname.split('/').pop()));
      if (req.method === 'GET' && u.pathname === '/api/etat') { try { retirerPerimees(); } catch {} }
      if (req.method === 'GET' && u.pathname === '/api/etat') return json(200, { version: VERSION, reseau: await qualite(), cartes: cartes(), economies: economies(), publics: PUBLICS });
      if (req.method === 'POST' && u.pathname.startsWith('/api/preparer/')) {
        return json(200, await preparer(u.pathname.split('/').pop(), await corps(req)));
      }
      if (req.method === 'POST' && u.pathname.startsWith('/api/decider/')) {
        const { decision, choix, confirme } = await corps(req);
        return json(200, await decider(u.pathname.split('/').pop(), decision, { choix, confirme }));
      }
      if (req.method === 'POST' && u.pathname.startsWith('/api/cascade/')) return json(200, await cascade(u.pathname.split('/').pop()));
      if (req.method === 'POST' && u.pathname === '/api/discuter/flux') return await discuterEnFlux(req, res, fluxDiscussion);
      if (req.method === 'POST' && u.pathname === '/api/discuter') {
        const b = await corps(req);
        try { return json(200, await repondre(...argsDiscuter(b))); }
        catch (e) { if (estPanne(e)) noterErreur('serveur', e, { details: { methode: req.method, route: '/api/discuter' } }); return json(400, { erreur: messageErreur(e) }); }
      }
      if (req.method === 'GET' && u.pathname === '/api/relance') return json(200, relance());
      if (req.method === 'GET' && u.pathname === '/api/inventaire') return json(200, await boutique.inventaireAvecPrix(await boutique.environnement()));
      if (req.method === 'GET' && u.pathname === '/api/tarifs-ia') {
        const [{ tarifsIA }, { EN_LIGNE, etatCerveaux }] = await Promise.all([import('./tarifs.mjs'), import('./ia.mjs')]);
        const [x, e] = await Promise.all([tarifsIA(EN_LIGNE), etatCerveaux()]);
        for (const c of x.cerveaux) c.branche = !!e.enLigne.find(f => f.id === c.id)?.branche;
        return json(200, x);
      }
      if (req.method === 'POST' && u.pathname.startsWith('/api/installer/')) return json(200, boutique.lancerInstallation(decodeURIComponent(u.pathname.split('/').pop())));
      if (req.method === 'GET' && u.pathname === '/api/travaux') return json(200, travaux.liste());
      if (req.method === 'POST' && u.pathname === '/api/relancer') return json(200, await relancerFile());
      return json(404, { erreur: 'Introuvable' });
    } catch (e) {
      // Seulement les vraies pannes : pas les erreurs de saisie prévues (« Projet introuvable. »…).
      if (estPanne(e)) noterErreur('serveur', e, { details: { methode: req.method, route: String(req.url || '').split('?')[0].slice(0, 120) } });
      return json(400, { erreur: String(e.message || e) });
    } finally { if (travail) demandes.delete(req); }
  });
  // Un suivi en direct ne se termine jamais tout seul : à l'arrêt du serveur, on les ferme pour que srv.close() aboutisse.
  const fermerServeur = srv.close.bind(srv);
  srv.close = cb => { for (const f of [...flux, ...fluxDiscussion]) f.arreter(); arreterVitrine(); return fermerServeur(cb); };
  // Arrêt demandé : on ferme les suivis (une réponse coupée est notée « arrêtée » dans sa discussion), on laisse
  // une demi-seconde aux dernières écritures, puis le programme se termine.
  async function eteindre(occupe) {
    srv.close();
    if (occupe) await couperClaude();
    await new Promise(r => setTimeout(r, 500));
    srv.closeAllConnections?.();
    surArret?.();
  }
  import('./skills.mjs').then(m => m.installerBase()).catch(() => { /* skills de base : on réessaiera au prochain démarrage */ });
  // Corbeille des fichiers : ce qui y dort depuis plus de 30 jours part pour de bon (aussi à chaque ouverture de la corbeille).
  import('./artefacts.mjs').then(m => m.purger()).catch(() => { /* on réessaiera au prochain démarrage */ });
  // Quand le cerveau occupe tout le PC, Léo peut se figer quelques secondes : à 5 s (le réglage de Node), la page perdait sa connexion au réveil (vu sous Windows le 30 décembre 2026).
  srv.keepAliveTimeout = 65_000;
  return new Promise((ok, ko) => { srv.once('error', ko); srv.listen(port, '127.0.0.1', () => { auTravail(); ok({ srv, jeton, url: `http://127.0.0.1:${srv.address().port}` }); }); });
}
