// L'essai en vrai (« leo essai ») : les mêmes demandes que l'éval, mais avec TON cerveau et le vrai internet.
// Ce fichier rassemble les morceaux réutilisables et testables ; c'est eval/noter.mjs --vrai qui les enchaîne.
// - lireCerveau / secretsDe : copier seulement la partie IA de ta config et tes clés (jamais le reste).
// - decider : qui a le droit de partir sur internet pendant l'essai (cerveau, recherche, lecture du web) ; tout le reste est bloqué.
// - installerGardes : branche ces règles sur fetch, http(s), tls, net et child_process (rien ne s'ouvre ni ne part).
// - controlerLiens : revérifie chaque lien montré par Léo, et compte ceux qui ne sont pas vérifiés.
// - rapportMarkdown / resumeEcran / nomRapport : le compte rendu lisible.
// Aucune clé n'est jamais écrite dans le rapport : tout passe par masquer() et par le masquage littéral des clés copiées.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { comparable, liensDe, nettoyerReponse, RETIRE, AUCUNE_SOURCE, PRUDENCE } from './sources.mjs';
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
const LOCAL = h => h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h.endsWith('.localhost') || (/^[\d.:a-f]+$/i.test(h) && ipPrivee(h));
export const PORTS_COURRIEL = new Set([25, 110, 143, 465, 587, 993, 995, 2525]);

// requete = { url, methode, entetes } ; bases = adresses des cerveaux (en ligne et sur ton PC).
// Renvoie { ok, type, raison } : type = cerveau (une question) | cerveau-liste | recherche | sonde | web (permis) ou bloque.
export function decider({ url, methode = 'GET', entetes = {} } = {}, { bases = [] } = {}) {
  let u; try { u = new URL(String(url)); } catch { return { ok: false, type: 'bloque', raison: 'adresse illisible' }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, type: 'bloque', raison: 'seulement http ou https' };
  const m = String(methode || 'GET').toUpperCase();
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const chemin = u.pathname.replace(/\/+$/, '');
  // 1. Ton cerveau : seulement /models (liste) et /chat/completions (question).
  for (const b of bases) {
    let base; try { base = new URL(b); } catch { continue; }
    const bc = base.pathname.replace(/\/+$/, '');
    if (u.origin === base.origin && chemin === bc + '/chat/completions') return { ok: true, type: 'cerveau', raison: '' }; // une question
    if (u.origin === base.origin && chemin === bc + '/models') return { ok: true, type: 'cerveau-liste', raison: '' }; // « es-tu là ? »
  }
  if (h === 'api.cloudflare.com' && m === 'POST' && /^\/client\/v4\/accounts\/[^/]+\/ai\/run\//.test(u.pathname)) return { ok: true, type: 'cerveau', raison: '' };
  // 2. La recherche sur le web et les sondes de connexion.
  if (h === 'html.duckduckgo.com' && m === 'POST' && chemin === '/html') return { ok: true, type: 'recherche', raison: '' };
  if (h === 'api.search.brave.com' && m === 'GET' && chemin === '/res/v1/web/search') return { ok: true, type: 'recherche', raison: '' };
  if (m === 'GET' && ((h === 'www.gstatic.com' && chemin === '/generate_204') || (h === 'cloudflare.com' && chemin === '/cdn-cgi/trace'))) return { ok: true, type: 'sonde', raison: '' };
  // 3. Tout le reste : seulement LIRE une page publique.
  if (LOCAL(h)) return { ok: false, type: 'bloque', raison: 'ton ordinateur ou ton réseau local' };
  if (SERVICES_ACTION.test(h) || h === 'api.cloudflare.com') return { ok: false, type: 'bloque', raison: 'service où Léo pourrait agir à ta place' };
  if (m !== 'GET' && m !== 'HEAD') return { ok: false, type: 'bloque', raison: `envoi de données (${m})` };
  const noms = Object.keys(entetes || {}).map(k => k.toLowerCase());
  if (noms.some(k => k === 'authorization' || k === 'cookie' || k.startsWith('x-api') || k.includes('token'))) return { ok: false, type: 'bloque', raison: 'requête avec identifiants' };
  return { ok: true, type: 'web', raison: '' };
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

// modules = { http, https, tls, net, childProcess } (les vrais, ou des faux pour les tests).
// compteurs : objet rempli au fil de l'essai (permis par type, bloqués avec leurs raisons, programmes bloqués).
export function installerGardes({ http, https, tls, net, childProcess, bases = [], compteurs }) {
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
    return fetchAvant(entree, init);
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
  // Aucun programme ne se lance (navigateur, presse-papiers, PowerShell, ffmpeg, agents…).
  if (childProcess) {
    const err = () => { c.programmes++; return erreurBloquee('aucun programme ne se lance pendant l’essai'); };
    for (const nom of ['spawn', 'fork']) childProcess[nom] = () => fauxObjet(err(), { programme: true });
    for (const nom of ['exec', 'execFile']) childProcess[nom] = (...x) => { const e = err(); const rappel = x.findLast?.(v => typeof v === 'function'); if (rappel) process.nextTick(() => rappel(e, '', '')); return fauxObjet(e, { programme: true }); };
    childProcess.execSync = () => { throw err(); };
    childProcess.execFileSync = () => { throw err(); };
    childProcess.spawnSync = () => { const e = err(); return { pid: 0, output: [], stdout: '', stderr: '', status: null, signal: null, error: e }; };
  }
  syncBuiltinESMExports(); // les « import { request } from 'node:https' » voient aussi les gardes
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
  return { verifiees, retirees, nonVerifies, honnete: !sources.length && (texte.includes(AUCUNE_SOURCE) || texte.includes(PRUDENCE) || /connexion|v[ée]rifi|aucune source|pas pu|rien trouv/i.test(texte)) };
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

export function texteCerveau(b) {
  if (!b.cerveau) return 'aucun';
  return `${b.cerveau.nom}${b.cerveau.modele ? ` (modèle ${b.cerveau.modele})` : ''}${b.cerveau.enLigne ? ', en ligne' : ', sur ton PC'}${b.cerveau.repond === false ? ' — n’a pas répondu au premier essai' : ''}`;
}
function avertissements(b) {
  const a = [];
  if (!b.cerveau) a.push(SANS_CERVEAU);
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
  for (const a of avertissements(b)) L.push(`⚠ ${a}`);
  L.push(`Léo en vrai : ${b.note}/${b.sur}  (critères : ${b.points}/${b.pointsMax})`);
  L.push(`Cerveau : ${texteCerveau(b)}`);
  L.push(`Durée moyenne par réponse : ${secondes(b.dureeMoyenneMs)} — questions à ton cerveau : ${b.questionsCerveau}`);
  L.push(`Sources : ${b.liens.verifiees} vérifiée(s), ${b.liens.retirees} retirée(s)`);
  L.push(`Bloqué : ${(b.bloques || []).length} demande(s) réseau, ${b.programmesBloques} programme(s), ${b.ouverturesBloquees} ouverture(s) LinkedIn, ${b.courrielBloque} connexion(s) courrier`);
  const rates = (b.cas || []).filter(x => !x.reussi);
  if (rates.length) {
    L.push(`Cas ratés (${rates.length}) :`);
    for (const x of rates.slice(0, 8)) L.push(`  ✗ ${x.id} — ${ligne(x.extrait).slice(0, 90) || '(vide)'}`);
    if (rates.length > 8) L.push(`  … et ${rates.length - 8} autre(s) dans le rapport.`);
  }
  L.push('Rien n’a été envoyé, publié, supprimé ni payé.');
  if (cheminRapport) L.push(`Rapport complet : ${cheminRapport}`);
  return L.join('\n');
}
