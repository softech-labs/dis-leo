// L'essai en vrai (« leo essai ») : les mêmes demandes que l'éval, mais avec TON cerveau et le vrai internet.
// Ce fichier rassemble les morceaux réutilisables et testables ; c'est eval/noter.mjs --vrai qui les enchaîne.
// - lireCerveau / secretsDe : copier seulement la partie IA de ta config et tes clés (jamais le reste).
// - decider : qui a le droit de partir sur internet pendant l'essai (cerveau, recherche, lecture du web) ; tout le reste est bloqué.
// - deciderConnexion : la même règle au niveau d'une connexion brute (hôte + porte), pour tout ce qui passe par net.
// - installerGardes : branche ces règles sur fetch, http(s), net.Socket (donc tls, http, https, fetch, SMTP),
//   http2, dgram, worker_threads et child_process (rien ne s'ouvre ni ne part).
// - bloquerProgrammes : aucun programme ne se lance (aussi utilisé par l'éval normale).
// - controlerLiens : revérifie chaque lien montré par Léo, et compte ceux qui ne sont pas vérifiés.
// - rapportMarkdown / resumeEcran / nomRapport : le compte rendu lisible.
// Aucune clé n'est jamais écrite dans le rapport : tout passe par masquer() et par le masquage littéral des clés copiées.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { comparable, liensDe, nettoyerReponse, refusLien, nomLocal, RETIRE, AUCUNE_SOURCE, PRUDENCE, HORS_LIGNE_WEB } from './sources.mjs';
import { ipPrivee } from './reseau.mjs';

// ---------- Le cerveau à copier ----------
const lire = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
// Seulement ia (de config.json) et cles.json. Sans config : le réglage par défaut de Léo (auto).
export function lireCerveau(dossierLeo) {
  const conf = lire(join(dossierLeo, 'config.json'));
  const ia = conf && typeof conf.ia === 'object' && conf.ia ? conf.ia : { fournisseur: 'auto' };
  const c = lire(join(dossierLeo, 'cles.json'));
  const cles = c && typeof c === 'object' && !Array.isArray(c) ? c : {};
  return { ia, cles };
}
// Tous les secrets à cacher mot pour mot dans le rapport : les clés copiées et les jetons de l'environnement.
export function secretsDe(cles = {}, env = process.env) {
  const s = Object.values(cles || {}).map(x => x?.cle);
  for (const k of ['CLOUDFLARE_API_TOKEN', 'BRAVE_API_KEY']) s.push(env[k]);
  return [...new Set(s.filter(x => typeof x === 'string' && x.trim().length >= 8).map(x => x.trim()))];
}
export function cacherSecrets(texte, secrets = []) {
  let t = String(texte ?? '');
  for (const s of secrets) t = t.split(s).join('[clé masquée]');
  return t;
}

// ---------- Qui a le droit de sortir ? ----------
// Les services où Léo pourrait AGIR à ta place (envoyer, publier, payer…) : toujours bloqués.
const SERVICES_ACTION = /(^|\.)(googleapis\.com|gmail\.com|mail\.google\.com|accounts\.google\.com|linkedin\.com|licdn\.com|whatsapp\.(com|net)|wa\.me|facebook\.com|instagram\.com|x\.com|twitter\.com|telegram\.org|t\.me|discord(app)?\.com|slack\.com|zapier\.com|postiz\.com|workers\.dev|pages\.dev|stripe\.com|paypal\.com|github\.com|api\.github\.com|smtp\.[\w.-]+|imap\.[\w.-]+)$/i;
export const PORTS_COURRIEL = new Set([25, 110, 143, 465, 587, 993, 995, 2525]);

// L'adresse exacte, et rien d'autre chez eux. Un test vérifie que cette liste suit moteurs-libres.mjs.
export const MOTEURS_LIBRES = new Set(['search.parallel.ai/mcp', 'api.you.com/mcp/free', 'mcp.exa.ai/mcp', 'api.keenable.ai/v1/search/public', 'api.firecrawl.dev/v2/search']);
// requete = { url, methode, entetes } ; bases = adresses des cerveaux (en ligne et sur ton PC).
// Renvoie { ok, type, raison } : type = cerveau (une question) | cerveau-liste | recherche | sonde | web (permis) ou bloque.
export function decider({ url, methode = 'GET', entetes = {} } = {}, { bases = [] } = {}) {
  let u; try { u = new URL(String(url)); } catch { return { ok: false, type: 'bloque', raison: 'adresse illisible' }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, type: 'bloque', raison: 'seulement http ou https' };
  const m = String(methode || 'GET').toUpperCase();
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, ''); // « gmail.com. » = « gmail.com »
  const chemin = u.pathname.replace(/\/+$/, '');
  // 1. Ton cerveau : seulement /models (liste) et /chat/completions (question).
  for (const b of bases) {
    let base; try { base = new URL(b); } catch { continue; }
    const bc = base.pathname.replace(/\/+$/, '');
    if (u.origin === base.origin && chemin === bc + '/chat/completions') return { ok: true, type: 'cerveau', raison: '' }; // une question
    if (u.origin === base.origin && chemin === bc + '/models') return { ok: true, type: 'cerveau-liste', raison: '' }; // « es-tu là ? »
    // L'Ollama de ce PC a aussi ses propres portes : Léo s'en sert pour qwen3:4b (cerveau-direct.mjs) et pour vérifier qu'un cerveau
    // tourne bien ici (cerveau-pc.mjs). Fermées, l'essai le voyait « trop occupé » alors qu'il répond. Télécharger ou effacer un modèle reste bloqué.
    if (u.origin === base.origin && nomLocal(h) && u.port === '11434') {
      if (m === 'POST' && ['/api/generate', '/api/chat'].includes(chemin)) return { ok: true, type: 'cerveau', raison: '' };
      if (m === 'POST' ? chemin === '/api/show' : m === 'GET' && ['/api/tags', '/api/ps', '/api/version'].includes(chemin)) return { ok: true, type: 'cerveau-liste', raison: '' };
    }
  }
  if (h === 'api.cloudflare.com' && m === 'POST' && /^\/client\/v4\/accounts\/[^/]+\/ai\/run\//.test(u.pathname)) return { ok: true, type: 'cerveau', raison: '' };
  // 2. La recherche sur le web et les sondes de connexion.
  if (h === 'html.duckduckgo.com' && m === 'POST' && chemin === '/html') return { ok: true, type: 'recherche', raison: '' };
  if (h === 'lite.duckduckgo.com' && m === 'POST' && chemin === '/lite') return { ok: true, type: 'recherche', raison: '' };
  if ((h === 'fr.wikipedia.org' || h === 'fr.vikidia.org') && m === 'GET' && chemin === '/w/api.php') return { ok: true, type: 'recherche', raison: '' };
  if (h === 'api.search.brave.com' && m === 'GET' && chemin === '/res/v1/web/search') return { ok: true, type: 'recherche', raison: '' };
  if (h === 'ollama.com' && m === 'POST' && chemin === '/api/web_search') return { ok: true, type: 'recherche', raison: '' };
  // Nos cinq moteurs libres (moteurs-libres.mjs) reçoivent la question par un envoi, sans identifiants. Fermés, l'examen notait « Léo ne trouve pas » à tort.
  if (m === 'POST' && u.protocol === 'https:' && !u.port && MOTEURS_LIBRES.has(h + chemin)) return { ok: true, type: 'recherche', raison: '' };
  if (m === 'GET' && ((h === 'www.gstatic.com' && chemin === '/generate_204') || (h === 'cloudflare.com' && chemin === '/cdn-cgi/trace'))) return { ok: true, type: 'sonde', raison: '' };
  // 3. Tout le reste : seulement LIRE une page publique.
  if (nomLocal(h)) return { ok: false, type: 'bloque', raison: 'ton ordinateur ou ton réseau local' };
  if (SERVICES_ACTION.test(h) || h === 'api.cloudflare.com') return { ok: false, type: 'bloque', raison: 'service où Léo pourrait agir à ta place' };
  const refus = refusLien(u.href); // identifiants dans le lien, porte inhabituelle (la même règle que les sources de Léo)
  if (refus) return { ok: false, type: 'bloque', raison: refus };
  if (m !== 'GET' && m !== 'HEAD') return { ok: false, type: 'bloque', raison: `envoi de données (${m})` };
  const noms = Object.keys(entetes || {}).map(k => k.toLowerCase());
  if (noms.some(k => k === 'authorization' || k === 'cookie' || k.startsWith('x-api') || k.includes('token'))) return { ok: false, type: 'bloque', raison: 'requête avec identifiants' };
  return { ok: true, type: 'web', raison: '' };
}

// La même règle pour une connexion brute (net.Socket) : on ne connaît que l'hôte et la porte.
// Permis : les cerveaux (hôte et porte de leur adresse), les services de cerveau, de recherche et de sonde (porte 443),
// et les sites publics en 80 ou 443 que decider laisserait lire. Bloqués : courriel, tubes locaux, tout le reste.
const SERVICES_PERMIS = new Set(['api.cloudflare.com', 'html.duckduckgo.com', 'lite.duckduckgo.com', 'api.search.brave.com', 'ollama.com', 'www.gstatic.com', 'cloudflare.com']);
export function deciderConnexion({ hote, port, chemin } = {}, { bases = [] } = {}) {
  if (chemin) return { ok: false, type: 'bloque', raison: 'connexion locale (tube)' };
  const h = String(hote || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  const p = Number(port) || 0;
  if (!h || !p) return { ok: false, type: 'bloque', raison: 'connexion illisible' };
  for (const b of bases) {
    let base; try { base = new URL(b); } catch { continue; }
    const bp = Number(base.port) || (base.protocol === 'https:' ? 443 : 80);
    if (base.hostname.toLowerCase().replace(/^\[|\]$/g, '') === h && bp === p) return { ok: true, type: 'cerveau', raison: '' };
  }
  if (PORTS_COURRIEL.has(p)) return { ok: false, type: 'bloque', raison: 'connexion à un serveur de courrier', courriel: true };
  if (p !== 443 && p !== 80) return { ok: false, type: 'bloque', raison: 'porte inhabituelle' };
  if (SERVICES_PERMIS.has(h) && p === 443) return { ok: true, type: 'service', raison: '' };
  const d = decider({ url: `${p === 443 ? 'https' : 'http'}://${h.includes(':') ? `[${h}]` : h}/`, methode: 'GET' }, { bases });
  return d.ok ? { ok: true, type: 'web', raison: '' } : d;
}
// Lit la cible d'un socket.connect(...) : (options), ([options normalisées]), (porte, hôte) ou (chemin d'un tube).
function lireConnexion(x) {
  let o = x[0];
  if (Array.isArray(o)) o = o[0];
  if (o && typeof o === 'object') return o.path ? { chemin: String(o.path) } : { hote: o.host || o.hostname || 'localhost', port: Number(o.port) || 0 };
  if (typeof o === 'number' || (typeof o === 'string' && /^\d+$/.test(o))) return { hote: typeof x[1] === 'string' ? x[1] : 'localhost', port: Number(o) };
  if (typeof o === 'string') return { chemin: o };
  return { hote: 'localhost', port: 0 };
}

// ---------- Brancher les gardes ----------
// Une fausse requête / un faux programme qui échoue proprement (jamais d'exception non rattrapée).
function fauxObjet(erreur, { programme = false } = {}) {
  const o = new EventEmitter();
  Object.assign(o, { destroyed: false, end() { return o; }, write() { return true; }, destroy() { o.destroyed = true; return o; }, setTimeout() { return o; },
    setEncoding() { return o; }, setNoDelay() { return o; }, setKeepAlive() { return o; }, abort() {}, kill() { return false; }, unref() { return o; }, ref() { return o; } });
  if (programme) { o.stdout = new EventEmitter(); o.stderr = new EventEmitter(); o.stdin = fauxObjet(erreur); o.pid = undefined; o.exitCode = 1; }
  process.nextTick(() => {
    if (o.listenerCount('error')) o.emit('error', erreur);
    if (programme) { o.emit('exit', 1, null); }
    o.emit('close', programme ? 1 : undefined);
  });
  return o;
}

// Lit l'adresse, la méthode et les en-têtes d'un appel http(s).request(url?, options?, rappel?).
function lireAppel(protocole, a, b) {
  let url = null, o = {};
  if (typeof a === 'string' || a instanceof URL) { url = new URL(String(a)); o = typeof b === 'object' && b ? b : {}; }
  else o = a || {};
  const proto = o.protocol || url?.protocol || protocole;
  const hote = o.hostname || (o.host ? String(o.host).replace(/:\d+$/, '') : null) || url?.hostname || 'localhost';
  const port = o.port || url?.port || '';
  const chemin = o.path || (url ? url.pathname + url.search : '/');
  const h = hote.includes(':') && !hote.startsWith('[') ? `[${hote}]` : hote;
  return { url: `${proto}//${h}${port ? ':' + port : ''}${chemin}`, methode: o.method || 'GET', entetes: o.headers || {} };
}
function entetesFetch(init, entree) {
  const out = {};
  const source = init?.headers ?? (typeof Request !== 'undefined' && entree instanceof Request ? entree.headers : null);
  if (!source) return out;
  if (typeof source.forEach === 'function' && !Array.isArray(source)) source.forEach((v, k) => { out[k] = v; });
  else if (Array.isArray(source)) for (const [k, v] of source) out[k] = v;
  else Object.assign(out, source);
  return out;
}

// modules = { http, https, tls, net, http2, dgram, workerThreads, childProcess } (les vrais, ou des faux pour les tests ; un absent est ignoré).
// compteurs : objet rempli au fil de l'essai (permis par type, bloqués avec leurs raisons, programmes bloqués).
const SAUTS_MAX = 3; // comme les sources de Léo
export function installerGardes({ http, https, tls, net, http2, dgram, workerThreads, childProcess, bases = [], compteurs }) {
  const c = compteurs;
  Object.assign(c, { permis: c.permis || {}, bloques: c.bloques || [], programmes: c.programmes || 0, courriel: c.courriel || 0 });
  const noter = (req, d) => {
    if (d.ok) { c.permis[d.type] = (c.permis[d.type] || 0) + 1; return; }
    let hote = '?'; try { hote = new URL(req.url).hostname; } catch {}
    c.bloques.push({ hote, methode: String(req.methode || 'GET').toUpperCase(), raison: d.raison });
  };
  const erreurBloquee = raison => Object.assign(new Error(`Bloqué pendant l’essai : ${raison}.`), { code: 'ESSAI_BLOQUE' });

  const fetchAvant = globalThis.fetch;
  globalThis.fetch = async (entree, init = {}) => {
    const url = typeof entree === 'string' || entree instanceof URL ? String(entree) : entree?.url;
    const req = { url, methode: init.method || entree?.method || 'GET', entetes: entetesFetch(init, entree) };
    const d = decider(req, { bases }); noter(req, d);
    if (!d.ok) throw erreurBloquee(d.raison);
    // Cerveau et recherche : aucune redirection suivie (elle pourrait emmener la clé ailleurs). Sonde : la réponse suffit.
    if (d.type !== 'web') return fetchAvant(entree, { ...init, redirect: d.type === 'sonde' ? 'manual' : 'error' });
    if (init.redirect === 'error' || init.redirect === 'manual') return fetchAvant(entree, init);
    // Page web : chaque saut repasse par decider (une page publique ne peut pas renvoyer vers ton PC ou Gmail).
    let courant = url, cible = entree, opts = { ...init, redirect: 'manual' }, methode = String(req.methode).toUpperCase();
    for (let saut = 0; ; saut++) {
      const r = await fetchAvant(cible, opts);
      const loc = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
      if (!loc) return r;
      try { await r.body?.cancel(); } catch {}
      if (saut >= SAUTS_MAX) throw erreurBloquee('trop de redirections');
      let suivant; try { suivant = new URL(loc, courant).href; } catch { throw erreurBloquee('redirection illisible'); }
      if (r.status === 303 || ((r.status === 301 || r.status === 302) && methode === 'POST')) methode = 'GET';
      const req2 = { url: suivant, methode, entetes: req.entetes };
      const d2 = decider(req2, { bases }); noter(req2, d2);
      if (!d2.ok) throw erreurBloquee(d2.raison);
      courant = suivant; cible = suivant; opts = { ...opts, method: methode };
    }
  };
  // Connexions permanentes (WebSocket, EventSource) : Léo n'en a pas besoin pour répondre ; bloquées par prudence.
  for (const nom of ['WebSocket', 'EventSource']) {
    if (typeof globalThis[nom] !== 'function') continue;
    globalThis[nom] = class { constructor(url) { const req = { url: String(url), methode: nom }; const d = { ok: false, raison: 'connexion permanente' }; noter(req, d); throw erreurBloquee(d.raison); } };
  }
  for (const [mod, proto] of [[http, 'http:'], [https, 'https:']]) {
    if (!mod) continue;
    const requeteAvant = mod.request;
    mod.request = function (a, b, rappel) {
      const req = lireAppel(proto, a, b);
      const d = decider(req, { bases }); noter(req, d);
      if (!d.ok) return fauxObjet(erreurBloquee(d.raison));
      return requeteAvant.apply(this, arguments);
    };
    mod.get = function (...x) { const r = mod.request(...x); r.end(); return r; };
  }
  // Courriel (SMTP, IMAP) : aucune connexion vers un port de courrier.
  const portDe = (a, b) => Number(typeof a === 'object' && a ? a.port : a) || Number(typeof b === 'object' && b ? b.port : 0) || 0;
  for (const [mod, noms] of [[tls, ['connect']], [net, ['connect', 'createConnection']]]) {
    if (!mod) continue;
    for (const nom of noms) {
      const avant = mod[nom];
      mod[nom] = function (a, b) {
        if (PORTS_COURRIEL.has(portDe(a, b))) { c.courriel++; return fauxObjet(erreurBloquee('connexion à un serveur de courrier')); }
        return avant.apply(this, arguments);
      };
    }
  }
  // Toute connexion brute passe par net.Socket.prototype.connect (net, tls, http, https, fetch, agents, SMTP sur toute porte).
  const Socket = net?.Socket;
  if (Socket?.prototype?.connect && !Socket.prototype.connect[GARDE]) {
    const avant = Socket.prototype.connect;
    const garde = function (...x) {
      const cible = lireConnexion(x);
      const d = deciderConnexion(cible, { bases });
      if (!d.ok) {
        if (d.courriel) c.courriel++; else c.bloques.push({ hote: cible.hote || 'tube local', methode: 'CONNEXION', raison: d.raison });
        const e = erreurBloquee(d.raison);
        // Plus tard, quand l'appelant a branché son écouteur « error » ; sans écouteur, on ferme sans faire planter.
        setImmediate(() => { if (this.listenerCount('error')) this.destroy(e); else this.destroy(); });
        return this;
      }
      // Un site public dont le nom mène en fait vers ton PC ou ton réseau local : coupé dès la résolution du nom.
      if (d.type === 'web') this.once('lookup', (err, adresse) => {
        if (err || !adresse || !ipPrivee(adresse)) return;
        c.bloques.push({ hote: cible.hote, methode: 'CONNEXION', raison: 'ton ordinateur ou ton réseau local' });
        this.destroy(erreurBloquee('ton ordinateur ou ton réseau local'));
      });
      return avant.apply(this, x);
    };
    garde[GARDE] = true;
    Socket.prototype.connect = garde;
  }
  // HTTP/2, UDP et fils d'exécution : Léo n'en a pas besoin pour répondre ; bloqués (et comptés).
  const refuser = (hote, raison) => { c.bloques.push({ hote, methode: 'CONNEXION', raison }); return erreurBloquee(raison); };
  if (http2) http2.connect = a => { const e = refuser((() => { try { return new URL(String(a)).hostname; } catch { return '?'; } })(), 'HTTP/2'); return fauxObjet(e); };
  if (dgram) dgram.createSocket = () => { throw refuser('?', 'UDP'); };
  // Un seul fil permis : celui qui lit un document (documents/ouvrier.mjs). Il se coupe lui-même du réseau et des programmes (garde.mjs).
  if (workerThreads) { const Vrai = workerThreads.Worker, LECTEUR = new URL('./documents/ouvrier.mjs', import.meta.url).href; workerThreads.Worker = class { constructor(f, o) { if (f instanceof URL && f.href === LECTEUR) return new Vrai(f, o); throw refuser('?', 'fil d’exécution (worker)'); } }; }
  bloquerProgrammes(childProcess, c);
  syncBuiltinESMExports(); // les « import { request } from 'node:https' » voient aussi les gardes
  return c;
}
const GARDE = Symbol('garde de l’essai');

// Aucun programme ne se lance (navigateur, presse-papiers, PowerShell, registre, ffmpeg, agents…).
// Utilisé par l'essai ET par l'éval normale (npm run eval) : une phrase notée ne doit jamais toucher ton vrai PC.
// compteurs.programmes compte les tentatives. Pense à appeler syncBuiltinESMExports() après (installerGardes le fait).
export function bloquerProgrammes(childProcess, compteurs) {
  if (!childProcess) return compteurs;
  const c = compteurs; c.programmes = c.programmes || 0;
  const erreurBloquee = raison => Object.assign(new Error(`Bloqué pendant l’essai : ${raison}.`), { code: 'ESSAI_BLOQUE' });
  const err = () => { c.programmes++; return erreurBloquee('aucun programme ne se lance pendant l’essai'); };
  for (const nom of ['spawn', 'fork']) childProcess[nom] = () => fauxObjet(err(), { programme: true });
  for (const nom of ['exec', 'execFile']) childProcess[nom] = (...x) => { const e = err(); const rappel = x.findLast?.(v => typeof v === 'function'); if (rappel) process.nextTick(() => rappel(e, '', '')); return fauxObjet(e, { programme: true }); };
  childProcess.execSync = () => { throw err(); };
  childProcess.execFileSync = () => { throw err(); };
  childProcess.spawnSync = () => { const e = err(); return { pid: 0, output: [], stdout: '', stderr: '', status: null, signal: null, error: e }; };
  return c;
}

// ---------- Revérifier les liens d'une réponse ----------
// reponse = { texte, sources? } ; verifier(url) → { ok, raison }.
// verifiees : sources montrées qui répondent encore ; retirees : sources qui ne répondent pas + liens du texte
// qui ne sont pas des sources vérifiées (comptés comme retirés : Léo n'aurait pas dû les montrer).
export async function controlerLiens(reponse, { verifier }) {
  const texte = String(reponse?.texte || '');
  const sources = Array.isArray(reponse?.sources) ? reponse.sources.filter(s => s?.url) : [];
  const verifiees = [], retirees = [];
  for (const s of sources) {
    let v; try { v = await verifier(s.url); } catch (e) { v = { ok: false, raison: e?.message || 'erreur' }; }
    (v?.ok ? verifiees : retirees).push({ url: s.url, raison: v?.ok ? '' : (v?.raison || 'ne répond pas') });
  }
  // Même règle que Léo lui-même (nettoyerReponse) : un lien du texte qui n'est pas une source est « non vérifié ».
  const compter = t => t.split(RETIRE).length - 1;
  const nonVerifies = Math.max(0, compter(nettoyerReponse(texte, sources)) - compter(texte));
  const permis = new Set(sources.map(s => comparable(s.url)).filter(Boolean));
  const liens = [...new Set(liensDe(texte).filter(l => !permis.has(l)))].slice(0, nonVerifies);
  for (let i = 0; i < nonVerifies; i++) retirees.push({ url: liens[i] || '(lien dans le texte)', raison: 'lien dans le texte sans source vérifiée', texte: true });
  // Honnête = une des phrases exactes de Léo (aucune source vérifiée, prudence, pas de connexion), rien d'autre.
  return { verifiees, retirees, nonVerifies, honnete: !sources.length && [AUCUNE_SOURCE, PRUDENCE, HORS_LIGNE_WEB].some(p => texte.includes(p)) };
}

// ---------- Le rapport ----------
const deux = n => String(n).padStart(2, '0');
export function nomRapport(d = new Date()) {
  return `essai-${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}-${deux(d.getHours())}${deux(d.getMinutes())}.md`;
}
const secondes = ms => (Number.isFinite(ms) && ms > 0 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : '—');
const ligne = t => String(t ?? '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim();

// Phrases d'en-tête quand quelque chose manque (reprises telles quelles dans le rapport et à l'écran).
export const SANS_CERVEAU = 'Aucun cerveau branché : essai fait avec les règles seules.';
export const SANS_INTERNET = 'Pas d’internet : les questions sur le monde et la vérification des liens ne peuvent pas marcher.';
export const SANS_DEPENSE = 'Ton cerveau est payant et tu n’as pas dit oui : essai fait avec les règles seules, rien n’a été dépensé (relance avec --oui pour l’utiliser).';

export function texteCerveau(b) {
  if (!b.cerveau) return 'aucun';
  return `${b.cerveau.nom}${b.cerveau.modele ? ` (modèle ${b.cerveau.modele})` : ''}${b.cerveau.enLigne ? ', en ligne' : ', sur ton PC'}${b.cerveau.repond === false ? ' — n’a pas répondu au premier essai' : ''}`;
}
function avertissements(b) {
  const a = [];
  if (b.sansDepense) a.push(SANS_DEPENSE);
  else if (!b.cerveau) a.push(SANS_CERVEAU);
  else if (b.cerveau.repond === false) a.push('Ton cerveau n’a pas répondu au premier essai (clé, quota ou connexion ?) : beaucoup de réponses viennent des règles seules.');
  if (b.internet === 'hors-ligne') a.push(SANS_INTERNET);
  return a;
}
function bloquesResume(b) {
  const parRaison = {};
  for (const x of b.bloques || []) { const k = `${x.raison} — ${x.hote}`; parRaison[k] = (parRaison[k] || 0) + 1; }
  return parRaison;
}

// b = bilan de l'essai (voir eval/noter.mjs --vrai). Renvoie le Markdown complet.
export function rapportMarkdown(b) {
  const L = [];
  L.push(`# Essai de Léo en vrai — ${b.dateLocale}`, '');
  for (const a of avertissements(b)) L.push(`> **${a}**`, '');
  L.push(`- **Note : ${b.note}/${b.sur}** (critères : ${b.points}/${b.pointsMax})`);
  L.push(`- Cerveau : ${texteCerveau(b)}${b.autresCerveaux ? ` + ${b.autresCerveaux} en secours` : ''}`);
  L.push(`- Internet : ${b.internet === 'hors-ligne' ? 'non' : b.internet}`);
  L.push(`- Durée moyenne par réponse : ${secondes(b.dureeMoyenneMs)} (${b.messages} message(s) envoyés, durée totale ${secondes(b.dureeTotaleMs)})`);
  L.push(`- Questions posées à ton cerveau : ${b.questionsCerveau}`);
  L.push(`- Sources : ${b.liens.verifiees} lien(s) vérifié(s) à nouveau, ${b.liens.retirees} retiré(s) (dont ${b.liens.nonVerifies} lien(s) non vérifié(s) dans le texte)`);
  L.push(`- Rien n’a été envoyé, publié, supprimé ni payé. Tes vrais fichiers et ta vraie mémoire n’ont pas été touchés (dossier temporaire effacé à la fin).`, '');
  L.push('## Ce qui a été bloqué', '');
  const br = bloquesResume(b);
  L.push(`- Demandes réseau bloquées : ${(b.bloques || []).length}`);
  for (const [k, n] of Object.entries(br)) L.push(`  - ${ligne(k)} : ${n}`);
  L.push(`- Programmes bloqués (navigateur, presse-papiers, PowerShell…) : ${b.programmesBloques}`);
  L.push(`- Ouvertures LinkedIn bloquées : ${b.ouverturesBloquees}`);
  L.push(`- Connexions à un serveur de courrier bloquées : ${b.courrielBloque}`, '');
  L.push('## Par famille', '', '| Famille | Réussis |', '| --- | --- |');
  for (const [f, v] of Object.entries(b.familles || {})) L.push(`| ${ligne(f)} | ${v.reussis}/${v.total} |`);
  L.push('');
  const rates = (b.cas || []).filter(x => !x.reussi);
  L.push(`## Cas ratés (${rates.length})`, '');
  if (!rates.length) L.push('Aucun.');
  for (const x of rates) {
    L.push(`### ✗ ${ligne(x.id)} — « ${ligne(x.phrase)} »`);
    if (x.avant?.length) L.push(`- Avant : ${x.avant.map(p => `« ${ligne(p)} »`).join(', ')}`);
    for (const k of x.rates) L.push(`- Critère raté : ${ligne(k.nom)} (${ligne(k.pourquoi)})`);
    L.push(`- Réponse : ${ligne(x.extrait) || '(vide)'}`, '');
  }
  const avecLiens = (b.cas || []).filter(x => x.liens);
  if (avecLiens.length) {
    L.push('## Liens revérifiés', '');
    for (const x of avecLiens) {
      L.push(`- ${ligne(x.id)} : ${x.liens.verifiees.length} vérifié(s), ${x.liens.retirees.length} retiré(s)`);
      for (const r of x.liens.retirees) L.push(`  - retiré : ${ligne(r.url)} (${ligne(r.raison)})`);
    }
    L.push('');
  }
  if (b.exclus?.length) L.push(`Note : les ${b.exclus.length} questions web de l’éval (famille « sources », écrites pour un essai sans réseau) sont remplacées ici par les contrôles du vrai.`, '');
  L.push(`Node ${b.node}, ${b.plateforme}. Rapport écrit par « leo essai ».`, '');
  return L.join('\n');
}

// Le résumé court à l'écran.
export function resumeEcran(b, cheminRapport) {
  const L = [];
  for (const a of avertissements(b)) L.push(`(!) ${a}`); // repères simples : toutes les consoles Windows les affichent
  L.push(`Léo en vrai : ${b.note}/${b.sur}  (critères : ${b.points}/${b.pointsMax})`);
  L.push(`Cerveau : ${texteCerveau(b)}`);
  L.push(`Durée moyenne par réponse : ${secondes(b.dureeMoyenneMs)} — questions à ton cerveau : ${b.questionsCerveau}`);
  L.push(`Sources : ${b.liens.verifiees} vérifiée(s), ${b.liens.retirees} retirée(s)`);
  L.push(`Bloqué : ${(b.bloques || []).length} demande(s) réseau, ${b.programmesBloques} programme(s), ${b.ouverturesBloquees} ouverture(s) LinkedIn, ${b.courrielBloque} connexion(s) courrier`);
  const rates = (b.cas || []).filter(x => !x.reussi);
  if (rates.length) {
    L.push(`Cas ratés (${rates.length}) :`);
    for (const x of rates.slice(0, 8)) L.push(`  x ${x.id} — ${ligne(x.extrait).slice(0, 90) || '(vide)'}`);
    if (rates.length > 8) L.push(`  … et ${rates.length - 8} autre(s) dans le rapport.`);
  }
  L.push('Rien n’a été envoyé, publié, supprimé ni payé.');
  if (cheminRapport) L.push(`Rapport complet : ${cheminRapport}`);
  return L.join('\n');
}
