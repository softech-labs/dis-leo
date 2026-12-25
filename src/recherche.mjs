// Léo cherche de façon réfléchie, en local ou sur le web, et ne renvoie que l'essentiel.
// Local : noms + contenus de fichiers dans tes espaces, classés par pertinence.
// Web : plusieurs formulations, doublons retirés, meilleures pages lues, phrases utiles extraites.
// Sans connexion : il le dit et cherche en local. Résultats mis en cache (la même recherche ne coûte qu'une fois).
// Sources vérifiables : les pages sont lues avec le garde-fou réseau (jamais ton ordinateur ni ton réseau local,
// 300 Ko au plus) et la synthèse ne cite que des liens vérifiés (voir sources.mjs).
import { verifierArret, signalEnCours, erreurArret, estArret } from './flux.mjs';
import { chercherLibre } from './moteurs-libres.mjs';
import { readdir, stat, readFile } from 'node:fs/promises';
import { join, relative, extname, basename } from 'node:path';
import { espaces } from './espaces.mjs';
import { config, lireJson } from './store.mjs';
import { qualite } from './reseau.mjs';
import { normaliser } from './comprendre.mjs';
import { CORBEILLES } from './corbeille.mjs';
import { rediger, cerveau as moteurLocal } from './ia.mjs';
import { lirePage, verifierSources, finaliserReponse, entites, ECHEANCE_MS, MAX_CANDIDATS, MAX_SOURCES, AUCUNE_SOURCE, HORS_LIGNE_WEB } from './sources.mjs';
import { dateDePage, imageDePage, lireDate, estRecente, dateFr, moisFr, moisEn, plusAncienne, RIEN_DE_RECENT, PLUS_SIMPLE } from './actualite.mjs';
import { lirePageValable, lireExtrait, statutPage, estPageRobot, estOfficiel, anciennEdition, phraseStatut, contredit, horairesLus } from './validite.mjs';

const IGNORER = new Set(['node_modules', '.git', 'dist', 'build', 'target', '__pycache__', '.venv', 'venv', ...CORBEILLES, '.next']);
const TEXTE = new Set(['.txt', '.md', '.json', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.java', '.py', '.php', '.html', '.css', '.csv', '.xml', '.yml', '.yaml', '.sql', '.kt', '.dart', '.env.example', '.ini', '.toml']);
const VIDES = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'et', 'ou', 'a', 'au', 'aux', 'en', 'pour', 'sur', 'dans', 'par', 'avec', 'que', 'qui', 'quoi', 'est', 'sont', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'cherche', 'recherche', 'trouve', 'moi', 'me', 'stp', 'the', 'of', 'to', 'and', 'in', 'what', 'how']);

const cache = new Map();
const enCache = (cle, ms, fn) => { const c = cache.get(cle); if (c && Date.now() - c.t < ms) return c.v; const v = fn(); cache.set(cle, { v, t: Date.now() }); Promise.resolve(v).catch(() => { if (cache.get(cle)?.v === v) cache.delete(cle); }); return v; };

export function motsCles(question) { return [...new Set(normaliser(question).filter(m => m.length > 1 && !VIDES.has(m)))]; }
const pertinence = (texte, mots) => { const t = normaliser(texte).join(' '); return mots.reduce((s, m) => s + (t.includes(m) ? 1 : 0), 0); };

// ---------- Local ----------
async function* fichiers(dir, prof = 8) {
  let e; try { e = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const x of e) {
    if (IGNORER.has(x.name) || x.name.startsWith('.')) continue;
    const p = join(dir, x.name);
    if (x.isDirectory() && prof > 0) yield* fichiers(p, prof - 1);
    else if (x.isFile()) yield p;
  }
}

export async function rechercheLocale(question, { max = 10 } = {}) {
  const mots = motsCles(question);
  if (!mots.length) return { mots, resultats: [] };
  const resultats = [];
  let vus = 0;
  for (const racine of espaces()) {
    for await (const f of fichiers(racine)) {
      if (++vus > 20000) break;
      const nom = basename(f);
      let score = pertinence(nom, mots) * 3;
      let extrait = '';
      if (TEXTE.has(extname(f).toLowerCase())) {
        try {
          const s = await stat(f);
          if (s.size < 300_000) {
            const lignes = (await readFile(f, 'utf8')).split('\n');
            for (let i = 0; i < lignes.length; i++) {
              const p = pertinence(lignes[i], mots);
              if (p) { score += p; if (!extrait) extrait = `ligne ${i + 1} : ${lignes[i].trim().slice(0, 160)}`; }
            }
          }
        } catch {}
      }
      if (score) resultats.push({ fichier: relative(racine, f), racine, score, extrait });
    }
  }
  resultats.sort((a, b) => b.score - a.score);
  return { mots, resultats: resultats.slice(0, max) };
}

// ---------- Web ----------
function decoder(s) { return entites(String(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); }

// recent : questions d'actualité (actualite.mjs). SearXNG en catégorie « actualités » du dernier mois, DuckDuckGo limité au
// dernier mois, puis Bing Actualités et Google Actualités (flux RSS gratuits, datés). Pas de Wikipédia : une encyclopédie n'est pas une actualité.
// large : ce qui est valable aujourd'hui (rechercheValable) : DuckDuckGo et Wikipédia en même temps, sans filtre de date.
// noter({ moteur, etat: 'ok' | 'vide' | 'bloque' | 'panne', n }) : ce que chaque moteur a vraiment répondu (pour dire la vraie raison d'un échec).
// poli (recherche approfondie) : DuckDuckGo est interrogé une requête à la fois ; s'il bloque, Léo n'insiste pas pendant 10 minutes.
// cles : les mots importants seuls, pour Wikipédia (elle veut TOUS les mots de la phrase, donc « regarde les bourses… » ne donnait rien).
export async function moteurWeb(q, { recent = false, large = false, poli = false, cles = '', encyclopedie = true, noter = () => {} } = {}) {
  // Une clé collée par erreur ne part jamais, quel que soit le chemin qui mène ici.
  try { const { masquer } = await import('./memoire.mjs'); q = masquer(q); cles = masquer(cles); } catch { /* sans carnet */ }
  const r = config().recherche || {};
  const cleOllama = !recent && cleRechercheOllama();
  const suivi = (moteur, f) => f().then(l => { noter({ moteur, etat: l.length ? 'ok' : 'vide', n: l.length }); return l; }, e => { noter({ moteur, etat: e?.bloque || /bloque/.test(String(e?.message)) ? 'bloque' : 'panne', n: 0 }); throw e; });
  if (r.searxng) { // ton propre moteur SearXNG (open source, gratuit, sans pistage) ; en panne : les moteurs gratuits prennent le relais
    try { const l = await suivi('SearXNG', () => chercherSearxng(r.searxng, q, { recent })); if (l.length) return l; } catch {}
    if (recent) { try { const l = await chercherSearxng(r.searxng, q); if (l.length) return l; } catch {} } // pas d'actualité : sa recherche normale
  }
  if (cleOllama) { try { const l = await suivi('Ollama', () => chercherOllama(cleOllama, q)); if (l.length) return l; } catch {} } // en panne ou quota du jour atteint : les moteurs gratuits prennent le relais
  if (r.brave && process.env.BRAVE_API_KEY) { // offre gratuite de Brave Search (clé personnelle)
    const j = await (await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}${recent ? '&freshness=pm' : ''}`, { headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY }, signal: AbortSignal.timeout(12000) })).json();
    return (j.web?.results || []).map(x => ({ titre: x.title, url: x.url, extrait: decoder(x.description || ''), ...(x.page_age ? { date: x.page_age } : {}) }));
  }
  // Sans réglage : cinq moteurs ouverts aux assistants, sans clé ni compte (moteurs-libres.mjs), deux à la fois. Puis, en secours,
  // DuckDuckGo et Wikipédia. Avant, tout reposait sur DuckDuckGo : quand il refusait Léo, il ne restait que Wikipédia.
  // Réglage « recherche.libres: false » (config.json) : ces cinq moteurs ne sont jamais interrogés.
  const libre = (n = noter) => (r.libres === false ? Promise.reject(new Error('moteurs sans clé coupés')) : chercherLibre(q, { noter: n }));
  // Actualité : les moteurs gratuits en même temps, résultats mis bout à bout : un moteur qui refuse ne vide plus la recherche.
  if (recent) {
    const lots = await Promise.allSettled([libre(), ...MOTEURS_ACTU.map(essai => essai(q))]);
    if (lots.every(l => l.status === 'rejected')) throw new Error('Aucun moteur de recherche gratuit n’a répondu.');
    return lots.flatMap(l => (l.status === 'fulfilled' ? l.value : []));
  }
  const wikipedia = () => suivi('Wikipédia', () => MOTEURS_GRATUITS[2](cles || q)).then(l => l.map(x => ({ ...x, encyclopedie: true })));
  let premiers = null, erreur = null;
  try { premiers = await libre(); } catch (e) { if (estArret(e)) throw e; erreur = e; }
  if (large) {
    // encyclopedie: false (ce qui est ouvert, une bourse, un concours…) : une encyclopédie ne le sait pas, elle ne fait que tromper.
    if (premiers?.length >= 4) { if (!encyclopedie) return premiers; return [...premiers, ...await wikipedia().catch(() => [])]; }
    const lots = await Promise.allSettled([suivi('DuckDuckGo', () => (poli ? ddgPoli(q) : ddgOuLite(q))), ...(encyclopedie ? [wikipedia()] : [])]);
    const l = [...(premiers || []), ...lots.flatMap(x => (x.status === 'fulfilled' ? x.value : []))];
    if (!l.length && erreur && lots.every(x => x.status === 'rejected')) throw new Error('Aucun moteur de recherche gratuit n’a répondu.');
    return l;
  }
  if (premiers?.length) return premiers;
  const moteurs = MOTEURS_GRATUITS;
  let erreurs = 0;
  for (const essai of moteurs) {
    try { const l = await essai(q); if (l.length) return l; } catch { erreurs++; }
  }
  if (erreur && erreurs === moteurs.length) throw new Error('Aucun moteur de recherche gratuit n’a répondu.');
  return [];
}

// SearXNG : moteur de recherche open source (AGPL, comme Léo) que tu fais tourner chez toi. Il doit accepter le format JSON.
// recent : catégorie « actualités », dernier mois (la date de chaque résultat est gardée quand SearXNG la donne).
export async function chercherSearxng(base, q, { recent = false } = {}) {
  const r = await fetch(`${String(base).replace(/\/+$/, '')}/search?format=json&q=${encodeURIComponent(q)}${recent ? '&categories=news&time_range=month' : ''}`, { signal: AbortSignal.timeout(12000) });
  if (r.status === 403) throw Object.assign(new Error('SearXNG refuse le format JSON'), { json: false });
  if (!r.ok) throw new Error(`SearXNG a répondu ${r.status}`);
  const j = await r.json();
  if (!Array.isArray(j?.results)) throw new Error('ce n’est pas un SearXNG');
  return j.results.filter(x => /^https?:\/\//i.test(String(x.url || ''))).map(x => ({ titre: x.title, url: x.url, extrait: x.content || '', ...(x.publishedDate ? { date: x.publishedDate } : {}) }));
}

// Recherche web d'Ollama (docs.ollama.com/capabilities/web-search) : faite pour les assistants, gratuite avec un compte Ollama gratuit.
// La clé est créée par toi sur ollama.com ; elle reste sur ton PC (cles-recherche.json) et ne sert qu'à ce service.
export const cleRechercheOllama = () => { try { return lireJson('cles-recherche.json', {}).ollama || null; } catch { return null; } };
export async function chercherOllama(cle, q) {
  const r = await fetch('https://ollama.com/api/web_search', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cle}` }, body: JSON.stringify({ query: q, max_results: 10 }), signal: AbortSignal.timeout(12000) });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error('Ollama refuse cette clé'), { cle: false });
  if (!r.ok) throw new Error(`La recherche Ollama a répondu ${r.status}`);
  const j = await r.json();
  return (Array.isArray(j?.results) ? j.results : []).filter(x => /^https?:\/\//i.test(String(x?.url || ''))).map(x => ({ titre: decoder(x.title || ''), url: x.url, extrait: decoder(x.content || '').slice(0, 600) }));
}

const ENTETES_DDG = { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0 DisLeo' };
const urlDdg = url => { url = url.replace(/&amp;/g, '&'); const u = /[?&]uddg=([^&]+)/.exec(url); if (u) url = decodeURIComponent(u[1]); return url.startsWith('//') ? 'https:' + url : url; };
// Un résultat = un lien de la classe donnée ; l'extrait est cherché seulement jusqu'au lien suivant.
// Les publicités (duckduckgo.com/y.js…) et les liens internes de DuckDuckGo sont écartés.
function lireDdg(html, classeLien, reExtrait) {
  const liens = [...String(html).matchAll(new RegExp(`<a\\b([^>]*\\bclass\\s*=\\s*['"][^'"]*\\b${classeLien}\\b[^'"]*['"][^>]*)>([\\s\\S]*?)<\\/a>`, 'gi'))];
  const out = [];
  liens.forEach((m, i) => {
    const href = /\bhref\s*=\s*(['"])(.*?)\1/i.exec(m[1])?.[2]; if (!href || out.length >= 12) return;
    const url = urlDdg(href);
    let h; try { h = new URL(url).hostname; } catch { return; }
    if (!/^https?:/i.test(url) || /(^|\.)duckduckgo\.com$/i.test(h)) return;
    const bloc = html.slice(m.index + m[0].length, i + 1 < liens.length ? liens[i + 1].index : html.length);
    out.push({ titre: decoder(m[2]), url, extrait: decoder(reExtrait.exec(bloc)?.[1] || '') });
  });
  return out;
}
export const lireDdgHtml = html => lireDdg(html, 'result__a', /<a\b[^>]*\bclass\s*=\s*['"][^'"]*\bresult__snippet\b[^'"]*['"][^>]*>([\s\S]*?)<\/a>/i);
export const lireDdgLite = html => lireDdg(html, 'result-link', /<td\b[^>]*\bclass\s*=\s*['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/i);
// La page anti-robot de DuckDuckGo arrive sans erreur : on la traite comme une panne, pas comme « aucun résultat ».
// df=m : seulement les pages du dernier mois (questions d'actualité).
async function pageDdg(url, q, { recent = false } = {}) {
  if (reposDdg()) throw bloque(); // il nous a dit non il y a moins de 10 minutes : on n'insiste pas, quelle que soit la question
  const r = await fetch(url, { method: 'POST', headers: ENTETES_DDG, body: 'q=' + encodeURIComponent(q) + (recent ? '&df=m' : ''), signal: AbortSignal.timeout(8000) });
  const html = await r.text();
  if (!r.ok || r.status === 202 || /anomaly-modal|challenge-form|bots use DuckDuckGo/i.test(html)) throw new Error('DuckDuckGo bloque la recherche');
  return html;
}
const ddgOuLite = async q => { try { const l = lireDdgHtml(await pageDdg('https://html.duckduckgo.com/html/', q)); if (l.length) return l; } catch {} return lireDdgLite(await pageDdg('https://lite.duckduckgo.com/lite/', q)); };
// Recherche approfondie : 9 requêtes d'un coup, c'est exactement ce qui fait bloquer. Une à la fois, avec une pause entre deux ;
// et quand DuckDuckGo dit « tu es un robot », on le respecte : plus aucune demande pendant 10 minutes.
export const PAUSE_DDG_MS = 1200, REPOS_DDG_MS = 600_000;
const ddg = { file: Promise.resolve(), repos: 0, dernier: 0 };
export const reposDdg = () => (ddg.repos > Date.now() ? new Date(ddg.repos) : null);
export function oublierReposDdg() { ddg.repos = 0; ddg.dernier = 0; }
const bloque = () => Object.assign(new Error('DuckDuckGo bloque la recherche'), { bloque: true });
function ddgPoli(q) {
  const signal = signalEnCours(), arretee = () => { if (signal?.aborted) throw erreurArret(signal.reason); }; // « Arrêter » : les demandes en attente ne partent plus
  const tour = ddg.file.then(async () => {
    arretee(); if (reposDdg()) throw bloque();
    const attente = ddg.dernier + PAUSE_DDG_MS - Date.now(); if (attente > 0) await new Promise(ok => setTimeout(ok, attente)); arretee();
    try { return lireDdgHtml(await pageDdg('https://html.duckduckgo.com/html/', q)); }
    catch (e) { if (/bloque/.test(String(e?.message))) ddg.repos = Date.now() + REPOS_DDG_MS; throw e; }
    finally { ddg.dernier = Date.now(); }
  });
  ddg.file = tour.catch(() => {});
  return tour;
}
const MOTEURS_GRATUITS = [
  async q => lireDdgHtml(await pageDdg('https://html.duckduckgo.com/html/', q)),
  async q => lireDdgLite(await pageDdg('https://lite.duckduckgo.com/lite/', q)),
  async q => { // Wikipédia : pas d'actualité fraîche, mais des pages sûres et toujours joignables.
    const j = await (await fetch(`https://fr.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=5&srsearch=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': 'DisLeo (https://github.com/softech-labs/dis-leo)' }, signal: AbortSignal.timeout(8000) })).json();
    return (j.query?.search || []).map(x => ({ titre: x.title, url: `https://fr.wikipedia.org/wiki/${encodeURIComponent(x.title.replace(/ /g, '_'))}`, extrait: decoder(x.snippet || '') }));
  },
];

// Bing Actualités en RSS (gratuit, sans clé) : chaque article a sa date. Le lien passe par un renvoi de Bing
// (…apiclick.aspx?…&url=…) : on garde l'adresse de l'article lui-même, et seulement une adresse http(s).
export function lireBingRss(xml) {
  const x = String(xml).slice(0, 300_000); // 300 Ko au plus, comme une page lue
  const out = [];
  for (let i = x.indexOf('<item>'); i >= 0 && out.length < 12; ) {
    const fin = x.indexOf('</item>', i);
    if (fin < 0) break;
    const bloc = x.slice(i + 6, fin);
    i = x.indexOf('<item>', fin);
    const champ = k => { const a = bloc.indexOf(`<${k}>`), b = bloc.indexOf(`</${k}>`); return a >= 0 && b > a ? bloc.slice(a + k.length + 2, b).replace(/^<!\[CDATA\[|\]\]>$/g, '') : ''; };
    let url = decoder(champ('link'));
    const cible = /[?&]url=([^&]+)/i.exec(url); if (cible) { try { url = decodeURIComponent(cible[1]); } catch { continue; } }
    let h; try { h = new URL(url).hostname; } catch { continue; }
    if (!/^https?:\/\//i.test(url) || /(^|\.)bing\.com$/i.test(h)) continue;
    const date = decoder(champ('pubDate'));
    out.push({ titre: decoder(champ('title')), url, extrait: decoder(champ('description')), ...(date ? { date } : {}) });
  }
  return out;
}
const MOTEURS_ACTU = [
  // DuckDuckGo : la version « lite » seulement si la version HTML bloque (moins de requêtes, moins de pages anti-robot).
  async q => { try { return lireDdgHtml(await pageDdg('https://html.duckduckgo.com/html/', q, { recent: true })); } catch { return lireDdgLite(await pageDdg('https://lite.duckduckgo.com/lite/', q, { recent: true })); } },
  async q => {
    const r = await fetch(`https://www.bing.com/news/search?format=rss&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': 'Mozilla/5.0 DisLeo' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Bing Actualités a répondu ${r.status}`);
    return lireBingRss(await r.text());
  },
  // Google Actualités en RSS (gratuit, sans clé, rarement bloqué) : titres datés de grands journaux. Le lien passe par
  // news.google.com (il mène à l'article) ; la page n'est pas lisible, mais le titre et la date suffisent pour un fait daté.
  async q => {
    const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=fr&gl=FR&ceid=FR:fr`, { headers: { 'User-Agent': 'Mozilla/5.0 DisLeo' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`Google Actualités a répondu ${r.status}`);
    return lireGoogleRss(await r.text());
  },
];
// Google Actualités : <item><title>Titre - Journal</title><link>https://news.google.com/rss/articles/…</link><pubDate>…</pubDate><source url="…">Journal</source></item>
export function lireGoogleRss(xml) {
  const x = String(xml).slice(0, 300_000);
  const out = [];
  for (let i = x.indexOf('<item>'); i >= 0 && out.length < 12; ) {
    const fin = x.indexOf('</item>', i);
    if (fin < 0) break;
    const bloc = x.slice(i + 6, fin);
    i = x.indexOf('<item>', fin);
    const champ = k => { const a = bloc.indexOf(`<${k}`), d = a >= 0 ? bloc.indexOf('>', a) : -1, b = bloc.indexOf(`</${k}>`); return d >= 0 && b > d ? bloc.slice(d + 1, b).replace(/^<!\[CDATA\[|\]\]>$/g, '') : ''; };
    const url = decoder(champ('link'));
    let h; try { h = new URL(url).hostname; } catch { continue; }
    if (!/^https:\/\//i.test(url) || !/(^|\.)news\.google\.com$/i.test(h)) continue;
    const journal = decoder(champ('source'));
    const titre = decoder(champ('title'));
    const date = decoder(champ('pubDate'));
    out.push({ titre, url, extrait: journal ? `${titre} (${journal})` : titre, ...(journal ? { journal: journal.slice(0, 60) } : {}), ...(date ? { date } : {}) });
  }
  return out;
}

export function extrairePhrases(html, mots, max = 4) {
  const texte = decoder(html.replace(/<(script|style|nav|footer|header|noscript)[\s\S]*?<\/\1>/gi, ' '));
  const phrases = texte.split(/(?<=[.!?])\s+/).filter(p => p.length > 40 && p.length < 400);
  return phrases.map(p => ({ p, s: pertinence(p, mots) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, max).map(x => x.p);
}

export async function rechercheWeb(question, { pages = 2, lire = lirePage, echeanceMs = ECHEANCE_MS } = {}) {
  const mots = motsCles(question);
  if ((await qualite()) === 'hors-ligne') {
    const local = await rechercheLocale(question);
    return { horsLigne: true, mots, resultats: [], local };
  }
  const cle = 'web:' + mots.join(' ');
  const res = await enCache(cle, 600_000, async () => {
    // Recherche réfléchie : la question telle quelle + une version resserrée sur les mots importants + l'année.
    const annee = new Date().getFullYear();
    const formulations = [...new Set([question, mots.join(' '), `${mots.join(' ')} ${annee}`])].slice(0, 3);
    const vus = new Map();
    let pannes = 0;
    for (const q of formulations) {
      if (pannes) break; // tous les moteurs en panne pour la 1re formulation : inutile d'insister (attente plafonnée)
      try {
        for (const r of await moteurWeb(q)) {
          const cle = r.url.replace(/[?#].*$/, '').replace(/\/$/, '');
          if (!vus.has(cle)) vus.set(cle, { ...r, score: pertinence(r.titre + ' ' + r.extrait, mots) });
          else vus.get(cle).score += 1; // trouvé par plusieurs formulations : plus fiable
        }
      } catch { verifierArret(); pannes++; /* une formulation qui échoue n'arrête pas les autres */ }
    }
    // Tous les moteurs ont échoué à chaque formulation : ce n'est pas « rien trouvé », c'est « pas pu chercher ».
    if (pannes && !vus.size) return { mots, formulations, resultats: [], moteurEnPanne: true, t: Date.now() };
    // Autant de résultats que de liens essayés à la vérification (MAX_CANDIDATS = 8) : 4 au plus seront gardés.
    const resultats = [...vus.values()].sort((a, b) => b.score - a.score).slice(0, MAX_CANDIDATS);
    // Les meilleures pages sont lues en même temps, 15 secondes en tout au plus (une page trop lente est laissée de côté).
    // Même garde-fou que la vérification des liens : pas d'hôte privé, redirections revérifiées, taille et durée plafonnées.
    const aLire = resultats.slice(0, pages);
    for (const r of aLire) r.phrases = [];
    let minuteur;
    const echeance = new Promise(ok => { minuteur = setTimeout(ok, echeanceMs); });
    await Promise.race([
      Promise.all(aLire.map(async r => { try { const html = await lire(r.url, { echeanceMs }); r.phrases = extrairePhrases(html, mots); } catch { r.phrases = []; } })),
      echeance,
    ]).finally(() => clearTimeout(minuteur));
    return { mots, formulations, resultats };
  });
  if (res.moteurEnPanne && Date.now() - res.t > 10_000) { cache.delete(cle); return rechercheWeb(question, { pages, lire, echeanceMs }); } // une panne n'est gardée que 10 secondes : « Réessaie » doit vraiment réessayer
  return res;
}

// Questions d'actualité (actualite.mjs) : la recherche passe d'office, sans laisser le choix au cerveau.
// 1. Deux formulations : le sujet + « actualités » (« news » en anglais), le sujet + le mois et l'année (« l'IA décembre 2026 »), moteurs limités au dernier mois.
// 2. Les 5 meilleurs résultats sont OUVERTS et lus (même garde-fou que lirePage, 15 secondes en tout au plus), 6 phrases utiles par page.
// 3. Chaque page reçoit sa date de publication (la plus ancienne de celle de la page et de celle du moteur). Plus d'un mois : écartée.
//    Sans date trouvée, ou hors sujet (aucun mot du sujet), ou guide / page pub : écartée.
// Renvoie le même format que rechercheWeb, plus recentes (pages de moins d'un mois) et anciennes (pages écartées).
// moteur, lire, maintenant : remplaçables pour les tests.
export async function rechercheActualite(sujet, { pages = 5, lire = lirePage, moteur = moteurWeb, maintenant = new Date(), echeanceMs = ECHEANCE_MS, langue = 'fr' } = {}) {
  const mots = motsCles(sujet);
  if ((await qualite()) === 'hors-ligne') return { horsLigne: true, actualite: true, mots, resultats: [], local: await rechercheLocale(sujet) };
  const cle = `actu:${langue}:${mots.join(' ')}:${moisFr(maintenant)}`;
  const res = await enCache(cle, 600_000, async () => {
    const formulations = langue === 'en' ? [`${sujet} news`, `${sujet} ${moisEn(maintenant)}`] : [`${sujet} actualités`, `${sujet} ${moisFr(maintenant)}`];
    const vus = new Map();
    let pannes = 0;
    // Les deux formulations en même temps : la recherche dure le temps du moteur le plus lent, pas la somme.
    const lots = await Promise.allSettled(formulations.map(q => moteur(q, { recent: true })));
    verifierArret(); // « Arrêter » n'est pas une panne : rien n'est gardé
    for (const lot of lots) {
      if (lot.status === 'rejected') { pannes++; continue; }
      {
        for (const r of lot.value || []) {
          if (!/^https?:\/\//i.test(String(r?.url || ''))) continue;
          const k = r.url.replace(/[?#].*$/, '').replace(/\/$/, '');
          const date = lireDate(r.date, maintenant);
          // Un résultat que le moteur date de moins d'un mois passe devant.
          if (!vus.has(k)) vus.set(k, { titre: r.titre, url: r.url, extrait: r.extrait || '', date, ...(r.journal ? { journal: r.journal } : {}), score: pertinence(`${r.titre} ${r.extrait}`, mots) + (estRecente(date, maintenant) ? 2 : 0) });
          else vus.get(k).score += 1;
        }
      }
    }
    if (pannes && !vus.size) return { mots, formulations, resultats: [], moteurEnPanne: true, t: Date.now() };
    // Une page que le moteur date déjà de plus d'un mois n'est même pas ouverte, ni un guide ou une page pub
    // (« Les 7 avantages du PEA », « Comment investir… ») : ce n'est pas une nouvelle.
    const candidats = [...vus.values()].filter(r => (!r.date || estRecente(r.date, maintenant)) && !estGuide(r.titre)).sort((a, b) => b.score - a.score).slice(0, pages);
    let minuteur;
    const echeance = new Promise(ok => { minuteur = setTimeout(ok, echeanceMs); });
    await Promise.race([
      Promise.all(candidats.map(async r => {
        try {
          const html = await lire(r.url, { echeanceMs });
          r.phrases = html ? extrairePhrases(html, mots, 6) : [];
          r.date = plusAncienne(dateDePage(html, r.url, maintenant), r.date); // la plus ancienne des deux : la plus prudente
          r.image = imageDePage(html, r.url); // l'image d'aperçu du site (montrée en petit, jamais recopiée)
        } catch { r.phrases = []; }
      })),
      echeance,
    ]).finally(() => clearTimeout(minuteur));
    // Gardées : les pages datées de moins d'un mois ET qui parlent du sujet (un mot du sujet dans le titre, l'extrait ou la page).
    // Une page sans date est écartée : on ne peut pas dire qu'elle est récente.
    const surLeSujet = r => !mots.length || pertinence(`${r.titre} ${r.extrait} ${(r.phrases || []).join(' ')}`, mots) > 0;
    const recentes = candidats.filter(r => r.date && estRecente(r.date, maintenant) && surLeSujet(r)).sort((a, b) => b.date - a.date);
    const sansDate = candidats.filter(r => !r.date).length;
    const anciennes = [...vus.values()].filter(r => r.date && !estRecente(r.date, maintenant)).length; // datées de plus d'un mois (par le moteur ou par la page)
    const resultats = recentes.map(r => ({ ...r, phrases: r.phrases || [], dateTexte: dateFr(r.date) }));
    return { mots, formulations, resultats, recentes: recentes.length, anciennes, sansDate, actualite: true, t: Date.now() };
  });
  if (res.moteurEnPanne && Date.now() - res.t > 10_000) { cache.delete(cle); return rechercheActualite(sujet, { pages, lire, moteur, maintenant, echeanceMs, langue }); }
  return res;
}

// Ce qui est ouvert, valable ou en vigueur aujourd'hui (validite.mjs) : la date de PUBLICATION ne fait jeter aucune page.
// 1. Trois formulations en même temps, sans filtre de date : le sujet, le sujet + « date limite » + l'année visée, le sujet + « site officiel ».
// 2. 6 pages ouvertes et lues : dates limites, conditions, et un statut calculé par Léo (pas par le cerveau) pour chaque chose trouvée.
// 3. Une page qui refuse les robots (souvent le site officiel lui-même) n'est pas perdue : l'extrait du moteur sert, et Léo dit
//    qu'il ne l'a pas ouverte. Une page « vérification anti-robot » n'est jamais prise pour une réponse.
// Renvoie { valable, ouverture, mots, resultats: [{ titre, url, officiel, date, elements, passages, statutPage… }], nonLues: [{ site, titre, extrait, statutPage }] }.
const MOTS_VALIDITE = new Set(['ouvert', 'ouverte', 'open', 'encore', 'toujours', 'still', 'date', 'limite', 'deadline', 'vigueur', 'valable', 'valide', 'actuellement', 'jusqu', 'quand', 'condition', 'obtenir', 'avoir', 'the', 'for', 'are', 'is']);
const racine = m => (m.length > 3 ? m.replace(/s$/, '') : m);
export async function rechercheValable(sujet, { pages = 6, lire = lirePage, moteur = moteurWeb, maintenant = new Date(), echeanceMs = ECHEANCE_MS, langue = 'fr', ouverture = true } = {}) {
  const mots = [...new Set(motsCles(sujet).map(racine))].filter(m => !MOTS_VALIDITE.has(m) && !/^20\d\d$/.test(m));
  if ((await qualite()) === 'hors-ligne') return { horsLigne: true, valable: true, ouverture, mots, resultats: [], nonLues: [], local: await rechercheLocale(sujet) };
  const cle = `valable:${langue}:${ouverture}:${motsCles(sujet).join(' ')}:${dateFr(maintenant)}`; // le statut change avec le jour
  const res = await enCache(cle, 600_000, async () => {
    // À partir de septembre, les appels ouverts visent l'année suivante.
    const annee = maintenant.getFullYear() + (ouverture && maintenant.getMonth() >= 8 ? 1 : 0), en = langue === 'en';
    const formulations = [...new Set([sujet, `${sujet} ${ouverture ? (en ? 'deadline ' : 'date limite ') : ''}${annee}`, `${sujet} ${en ? 'official site' : 'site officiel'}`])];
    const vus = new Map();
    const etats = [];
    const lots = await Promise.allSettled(formulations.map(q => moteur(q, { large: true, encyclopedie: !ouverture, cles: mots.slice(0, 4).join(' '), noter: x => etats.push(x) })));
    verifierArret(); // « Arrêter » n'est pas une panne : rien n'est gardé
    const pannes = lots.filter(l => l.status === 'rejected').length;
    const trouves = lots.flatMap(l => (l.status === 'fulfilled' && l.value) || []).filter(r => /^https?:\/\//i.test(String(r?.url || '')));
    // Hors sujet : au moins deux mots du sujet (« bourse » seul ramène la Bourse de Paris). Un seul suffit sur un site qui a déjà
    // donné une page du sujet : l'organisme belge n'écrit pas « Belgique » partout, et c'est souvent lui qui dit « clôturé ».
    const mesurer = r => pertinence(`${entites(String(r.titre || ''))} ${entites(String(r.extrait || ''))}`, mots);
    const seuil = Math.min(2, mots.length), sites = new Set(trouves.filter(r => mesurer(r) >= seuil).map(r => hoteDe(r.url)));
    for (const r of trouves) {
      const k = r.url.replace(/[?#].*$/, '').replace(/\/$/, '');
      if (vus.has(k)) { vus.get(k).score += 1; continue; }
      const titre = entites(String(r.titre || '')), extrait = entites(String(r.extrait || ''));
      const n = mesurer(r);
      if (n < seuil && !(n && sites.has(hoteDe(r.url)))) continue;
      const vu = lireExtrait(titre, extrait, { maintenant, langue });
      vus.set(k, { titre, url: r.url, extrait, date: lireDate(r.date, maintenant), officiel: estOfficiel(r.url), vu, vieille: anciennEdition(titre, maintenant),
        score: n + (estOfficiel(r.url) ? 2 : 0) + (statutPage(vu) === 'ouvert' ? 2 : 0) - (anciennEdition(titre, maintenant) ? 3 : 0) - (r.encyclopedie && ouverture ? 2 : 0) });
    }
    if (pannes && !vus.size) return { mots, formulations, resultats: [], nonLues: [], valable: true, ouverture, moteurEnPanne: true, t: Date.now() };
    const candidats = [...vus.values()].sort((a, b) => b.score - a.score).slice(0, pages);
    let minuteur;
    const echeance = new Promise(ok => { minuteur = setTimeout(ok, echeanceMs); });
    await Promise.race([
      Promise.all(candidats.map(async r => {
        r.etat = 'muette'; // pas encore répondu
        try {
          let verdict = null;
          const html = await lire(r.url, { echeanceMs, noter: v => { verdict = v; } });
          if (!html) { r.etat = [404, 410].includes(verdict?.statut) ? 'disparue' : [401, 403, 429, 503].includes(verdict?.statut) ? 'refus' : 'muette'; return; }
          if (estPageRobot(html)) { r.etat = 'refus'; return; }
          r.page = /^\s*%PDF/.test(html) ? { titre: '', elements: [], dit: null, passages: [] } : lirePageValable(html, { mots, maintenant, langue, titre: r.titre });
          r.date = plusAncienne(dateDePage(html, r.url, maintenant), r.date);
          r.image = imageDePage(html, r.url);
          r.etat = 'lue';
        } catch { /* reste « muette » */ }
      })),
      echeance,
    ]).finally(() => clearTimeout(minuteur));
    const lues = [], nonLues = [];
    for (const r of candidats) {
      if (r.etat === 'disparue') continue;
      const source = r.page?.elements.length || r.page?.dit ? r.page : { ...r.vu }; // rien de daté sur la page : l'extrait du moteur peut aider
      const s = statutPage(source);
      if (r.etat !== 'lue') { nonLues.push({ site: hoteDe(r.url), titre: r.titre, extrait: r.extrait, refus: r.etat === 'refus', statutPage: s, officiel: r.officiel }); continue; }
      lues.push({ titre: r.titre, url: r.url, extrait: r.extrait, officiel: r.officiel, vieille: r.vieille, score: r.score, date: r.date, dateTexte: r.date ? dateFr(r.date) : null, image: r.image, elements: source.elements || [], dit: source.dit || null, passages: r.page.passages, statutPage: s });
    }
    // Ce qui est ouvert d'abord, puis le plus officiel et le plus proche du sujet ; deux pages fermées au plus (« fermé » est aussi une réponse).
    const poids = r => (ouverture ? { ouvert: 6, bientot: 4, 'a-confirmer': 2, ferme: 0 }[r.statutPage] : fraicheur(r.date)) + r.score;
    // Un prix ou une règle : à sujet égal, la page la plus récente passe devant une page de 2023.
    function fraicheur(d) { const j = d ? (maintenant - d) / 86_400_000 : null; return j === null ? 0 : j <= 31 ? 5 : j <= 366 ? 3 : j <= 730 ? 0 : -4; }
    let fermees = 0;
    const resultats = lues.sort((a, b) => poids(b) - poids(a)).filter(r => !ouverture || r.statutPage !== 'ferme' || ++fermees <= 2).slice(0, 5);
    return { valable: true, ouverture, mots, formulations, resultats, nonLues: parSite(nonLues), etats, trouves: trouves.length, t: Date.now() };
  });
  if (res.moteurEnPanne && Date.now() - res.t > 10_000) { cache.delete(cle); return rechercheValable(sujet, { pages, lire, moteur, maintenant, echeanceMs, langue, ouverture }); }
  return res;
}
// Une ligne par site, celle qui dit le plus (« clôturé », une date) ; trois sites au plus, l'officiel d'abord.
const parSite = l => { const m = new Map(), note = x => (x.statutPage !== 'a-confirmer' ? 2 : 0) + (x.officiel ? 1 : 0); for (const x of l) if (x.site && (!m.has(x.site) || note(x) > note(m.get(x.site)))) m.set(x.site, x); return [...m.values()].sort((a, b) => note(b) - note(a)).slice(0, 3); };
const hoteDe = url => { try { return new URL(url).hostname.replace(/^www\./i, ''); } catch { return ''; } };

// Les pages lues, prêtes pour le cerveau : chaque extrait commence par ce que Léo a calculé lui-même.
export function versSourcesValable(res, { maintenant = new Date() } = {}) {
  return (res?.resultats || []).map(r => {
    const infos = [r.officiel ? 'site officiel' : '', r.dateTexte ? `publié le ${r.dateTexte}` : '', r.vieille ? 'édition d’une année passée' : ''].filter(Boolean).join(', ');
    const elements = r.elements.slice(0, 8).map(e => `${e.nom} → ${phraseStatut(e, maintenant)}`);
    const calcul = !res.ouverture && !elements.length ? '' : `Calculé par Léo : ${elements.length ? elements.join(' ; ') : r.statutPage === 'ferme' ? 'la page dit que c’est fermé' : `${r.dit === 'ouvert' ? 'la page dit « ouvert » sans date limite' : 'aucune date limite sur la page'}, à confirmer`}.`;
    return { titre: r.titre, url: r.url, date: r.dateTexte, ...(r.image ? { image: r.image } : {}), statutPage: r.statutPage, dit: r.dit, elements: r.elements, officiel: r.officiel, passages: r.passages,
      extrait: [infos ? `(${infos})` : '', calcul, r.passages.join(' ') || r.extrait].filter(Boolean).join(' ') };
  });
}

// La consigne donnée au cerveau. Le statut est déjà calculé : il n'a qu'à le recopier et à expliquer.
export function reglesValable({ maintenant = new Date(), ouverture = true, repli = false } = {}) {
  return `Question sur ce qui est vrai AUJOURD’HUI, le ${dateFr(maintenant)}. Appuie-toi UNIQUEMENT sur les résultats web, jamais sur ta mémoire.${repli ? '\nIl demandait des nouvelles, mais rien n’a moins d’un mois : dis-le, et donne la date de ce que tu cites.' : ''}
${ouverture ? `Respecte cette forme :
D’abord une phrase qui répond (combien de choses ouvertes, et la date limite la plus proche).
Puis une ligne par chose, celles qui sont ouvertes d’abord : **nom** : ouvert, pas encore ouvert, fermé ou à confirmer, la date limite, pour qui ou à quelles conditions si c’est écrit, et sa source [n].
- Recopie le statut et les dates de « Calculé par Léo » : ils sont justes. Une page qui dit « ouvert » avec une date limite passée, c’est FERMÉ.
- Sans date limite, écris « à confirmer », jamais « ouvert ». Pour un lieu (musée, bureau), donne ses horaires s’ils sont écrits.` : `D’abord la réponse en une phrase, avec sa source [n]. Puis ce qu’il faut savoir en plus (conditions, montants, dates), si c’est écrit.
- Préfère la page la plus récente. Si une page est ancienne, dis sa date. Si les pages se contredisent, dis-le et préfère le site officiel.`}
- Écarte un résultat qui ne parle pas du sujet. N’invente ni nom ni date.
- S’il manque quelque chose, finis par une phrase qui dit quoi. Pas de question à la fin.

`;
}

// Sans cerveau (ou s'il s'est trompé) : la réponse écrite par Léo, chose par chose.
export function listeValable(sources, { maintenant = new Date(), ouverture = true } = {}) {
  const net = t => String(t || '').replace(/[[\]*_`<>|#→]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!ouverture && !sources.some(s => s.elements?.length)) return `Voici ce que j’ai lu, au ${dateFr(maintenant)} (liens vérifiés) :\n${sources.map((s, i) => `- **${net(s.titre).slice(0, 120)}**${s.officiel ? ' (site officiel)' : ''}${s.date ? `, publié le ${s.date}` : ''} : ${net((s.passages || []).slice(0, 2).join(' ') || s.extrait).slice(0, 300)} [${i + 1}]`).join('\n')}`;
  const lignes = { ouvert: [], bientot: [], ferme: [], 'a-confirmer': [] }, vus = new Set();
  sources.forEach((s, i) => {
    let mis = 0;
    for (const e of s.elements || []) {
      const cle = `${net(e.nom).toLowerCase()}|${e.statut}`;
      if (vus.has(cle) || (e.statut === 'ferme' && mis && s.statutPage !== 'ferme')) continue; // la même chose sur deux pages, ou les fermées d'une page qui a de l'ouvert
      vus.add(cle); mis++;
      lignes[e.statut].push({ t: `- **${couper(net(e.nom), 100)}** : ${phraseStatut(e, maintenant)} [${i + 1}]`, d: e.limite || e.ouverture || e.reprise });
    }
    if (!mis && !(s.elements || []).length) lignes[s.statutPage].push({ t: `- **${net(s.titre).slice(0, 120)}** : ${s.statutPage === 'ferme' ? 'fermé, d’après la page' : s.dit === 'ouvert' ? 'la page dit « ouvert », mais sans date limite'  : horairesLus(s.passages) ? `horaires lus sur la page : ${couper(net(horairesLus(s.passages)), 200)}` : 'pas de date limite sur la page'} [${i + 1}]` });
  });
  for (const k of ['ouvert', 'bientot']) lignes[k].sort((a, b) => a.d - b.d);
  const n = lignes.ouvert.length;
  const tete = n ? `Au ${dateFr(maintenant)}, j’ai trouvé ${n} chose${n > 1 ? 's' : ''} encore ouverte${n > 1 ? 's' : ''}, d’après la date limite écrite sur la page.` : `Au ${dateFr(maintenant)}, je n’ai rien trouvé d’ouvert avec une date limite sûre. Voici ce que j’ai lu.`;
  const bloc = (titre, l, max) => (l.length ? `\n\n**${titre}**\n${l.slice(0, max).map(x => x.t).join('\n')}` : '');
  return `${tete}${bloc('Ouvert', lignes.ouvert, 8)}${bloc('Pas encore ouvert', lignes.bientot, 4)}${bloc('À confirmer', lignes['a-confirmer'], 4)}${bloc('Fermé', lignes.ferme, 3)}`;
}

// Ce que Léo n'a pas pu ouvrir lui-même : le nom du site (pas de lien : il n'est pas vérifié) et ce que le moteur en dit.
export function texteNonLues(nonLues) {
  const l = (nonLues || []).filter(x => x.site); if (!l.length) return '';
  const net = t => String(t || '').replace(/[[\]*_`<>|#]/g, ' ').replace(/https?:\/\/\S+|\S+@\S+|(?<![\p{L}\p{N}])(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/giu, ' ').replace(/\s+/g, ' ').trim(); // ni lien, ni adresse mail, ni nom de site venu de l'extrait
  return `**À ouvrir toi-même**\n${l.map(x => `- ${x.site} (${x.refus ? 'il ne me laisse pas entrer' : 'il ne m’a pas répondu'}). On y lit : « ${couper(net(x.extrait || x.titre), 200)} »`).join('\n')}`;
}

const couper = (t, n) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
export const RIEN_DE_VALABLE = 'J’ai cherché ce qui est valable aujourd’hui sur ce sujet, avec trois recherches différentes, et je n’ai trouvé aucune page que j’ai pu lire et vérifier. Je ne te réponds pas de mémoire : elle peut être dépassée. Précise un nom, un pays ou un niveau, et je recommence.';
export function texteSansValable(res) {
  if (res?.horsLigne) return `${HORS_LIGNE_WEB} Je ne te réponds pas de mémoire : elle peut être dépassée.`;
  if (res?.moteurEnPanne) return MOTEUR_EN_PANNE;
  const autres = texteNonLues(res?.nonLues);
  if (autres) return `Je n’ai pas pu ouvrir les pages qui parlent de ce sujet, alors rien n’est vérifié ici. Voici où regarder.\n\n${autres}`;
  const raison = raisonVide(res?.etats, res?.trouves);
  return raison && !res?.trouves ? MOTEUR_EN_PANNE : RIEN_DE_VALABLE;
}
// La vraie raison d'une recherche vide, d'après ce que les moteurs ont répondu. Avant, DuckDuckGo qui bloque et Wikipédia qui n'a rien
// donnaient « je n'ai trouvé aucune page » : c'était faux, la recherche n'avait pas eu lieu.
export function raisonVide(etats = [], trouves = 0) {
  const par = new Map(); for (const e of etats || []) { const x = par.get(e.moteur) || { n: 0 }; x.n += e.n; x[e.etat] = true; par.set(e.moteur, x); }
  const muets = [...par].filter(([, x]) => !x.n);
  const bloques = muets.filter(([, x]) => x.bloque).map(([m]) => m), pannes = muets.filter(([, x]) => !x.bloque && x.panne).map(([m]) => m), vides = muets.filter(([, x]) => !x.bloque && !x.panne).map(([m]) => m);
  if (!bloques.length && !pannes.length) return trouves ? `les ${trouves} résultats reçus ne parlaient pas vraiment de ce sujet. Donne-moi un nom, un pays ou un niveau, et je recommence.` : '';
  const et = l => l.join(' et ');
  return [bloques.length ? `${et(bloques)} ${bloques.length > 1 ? 'm’ont pris pour un robot et ont refusé' : 'm’a pris pour un robot et a refusé'} ma recherche` : '', pannes.length ? `${et(pannes)} ${pannes.length > 1 ? 'n’ont' : 'n’a'} pas répondu` : '', vides.length ? `${et(vides)} ${vides.length > 1 ? 'n’ont' : 'n’a'} rien sur cette phrase` : ''].filter(Boolean).join(', ') + '. Ta question n’y est pour rien.';
}
export const PAS_OFFICIEL = 'Je n’ai pas reconnu de site officiel parmi ces pages : vérifie la date sur le site de l’organisme avant d’envoyer ton dossier.';
export const AVANT_REPLI = 'Rien de moins d’un mois sur ce sujet. Voici ce que j’ai trouvé de plus ancien, avec les dates.';

// La réponse complète, de la recherche à la phrase. ecrire(regles, sources) → { texte, sources? } ou null (pas de cerveau, panne, rien cité).
// Le texte du cerveau est gardé seulement s'il cite une page et ne contredit pas les dates (validite.mjs) ; sinon Léo écrit la liste.
export async function repondreValable(res, { ecrire = null, verifier = verifierSources, maintenant = new Date(), repli = false } = {}) {
  if (!res?.resultats?.length) return { texte: texteSansValable(res) };
  let sources = [];
  try { sources = (await verifier(versSourcesValable(res, { maintenant }), { max: 5 })) || []; } catch { sources = []; }
  sources = sources.filter(r => /^https?:\/\//i.test(String(r?.url || ''))).slice(0, 5);
  if (!sources.length) return { texte: texteSansValable(res) };
  const finir = f => {
    const autres = texteNonLues(res.nonLues);
    const citees = sources.filter(s => f.sources?.some(c => c.url === s.url));
    const prudence = res.ouverture && citees.some(s => s.statutPage === 'ouvert') && !citees.some(s => s.officiel && s.statutPage === 'ouvert') ? PAS_OFFICIEL : '';
    return { ...f, texte: [repli ? AVANT_REPLI : '', f.texte, prudence, autres].filter(Boolean).join('\n\n') };
  };
  if (ecrire) {
    const f = await ecrire(reglesValable({ maintenant, ouverture: res.ouverture, repli }), sources);
    if (f?.texte && f.sources?.length && !contredit(f.texte, sources, maintenant)) return finir({ ...f, choix: [...new Set([...(f.choix || []).slice(0, 3), PLUS_SIMPLE])] });
  }
  const f = finaliserReponse(listeValable(sources, { maintenant, ouverture: res.ouverture }), sources, { rechercheFaite: true });
  return finir({ ...f, choix: [PLUS_SIMPLE] });
}

// Un titre de guide, de comparatif ou de page pub, pas une nouvelle : seulement en tête de titre
// (« Grève SNCF : tout savoir sur le mouvement » ou « Les 3 raisons de la chute du CAC 40 » restent des nouvelles).
const RE_GUIDE = /^\s*(?:(?:les |nos |top |the )?\d+\s+(?:avantages|conseils|astuces|erreurs|meilleur(?:e)?s|façons|étapes|tips|ways|best)(?![\p{L}])|(?:comment (?:bien )?(?:choisir|investir|ouvrir|faire|utiliser|devenir|gagner)|guide (?:complet|pratique|ultime|du débutant)|tout savoir sur|qu.est-ce qu(?:e|.un|.une)|définition|tutoriel|mode d.emploi|how to|beginner.s guide|what is an?)(?![\p{L}]))/iu;
export const estGuide = titre => RE_GUIDE.test(entites(String(titre || '')));

// Une source datée pour le cerveau : « (publié le 15 décembre 2026) » ou « (date non trouvée) » devant l'extrait.
export function versSourcesActu(res) {
  return (res?.resultats || []).map(x => ({ titre: x.titre, url: x.url, date: x.dateTexte || null, ...(x.image ? { image: x.image } : {}), ...(x.journal ? { journal: x.journal } : {}), extrait: `(${x.dateTexte ? `publié le ${x.dateTexte}` : 'date non trouvée'}) ${(x.phrases || []).join(' ') || x.extrait || ''}`.trim() }));
}

// Le message quand la recherche d'actualité ne donne rien de lisible : jamais une réponse de mémoire.
export function texteSansActu(res) {
  if (res?.horsLigne) return `${HORS_LIGNE_WEB} Je ne te réponds pas de mémoire : elle peut être dépassée.`;
  if (res?.moteurEnPanne) return MOTEUR_EN_PANNE;
  const vieilles = res?.anciennes || 0, sansDate = res?.sansDate || 0;
  const detail = [vieilles ? `${vieilles} page${vieilles > 1 ? 's' : ''} de plus d’un mois` : '', sansDate ? `${sansDate} page${sansDate > 1 ? 's' : ''} sans date` : ''].filter(Boolean).join(' et ');
  return detail ? `${RIEN_DE_RECENT}\n\nJ’ai écarté ${detail} : je ne peux pas te les donner comme des nouvelles.` : RIEN_DE_RECENT;
}

// Sans cerveau (ou s'il n'a cité aucune source) : la liste datée des pages lues, la plus récente d'abord.
export function listeActu(sources) {
  return `Voici les nouvelles les plus récentes que j’ai lues (liens vérifiés) :\n${sources.map((r, i) => `[${i + 1}] ${r.date ? `${r.date} : ` : '(date non trouvée) '}${r.titre}\n${String(r.extrait || '').replace(/^\((?:publié le [^)]*|date non trouvée)\)\s*/, '').slice(0, 260)}`).join('\n\n')}`;
}

// La consigne d'actualité donnée au cerveau (synthèse ci-dessous et reflexion.mjs).
export function reglesActualite({ maintenant = new Date(), recentes = 1 } = {}) {
  return `Question d’actualité. Nous sommes le ${dateFr(maintenant)}. Ta mémoire s’arrête à la date de ton entraînement : pour tout fait récent, appuie-toi UNIQUEMENT sur les résultats web, jamais sur ta mémoire.
Ne fais pas une liste de titres : explique, comme un journaliste qui fait le point pour un ami. Respecte cette forme :
**L’essentiel :** une phrase qui dit ce qui se passe de plus important en ce moment sur le sujet.
Puis 3 points (4 au plus), du plus important au moins important. Chaque point : ce qui s’est passé (avec sa date), puis pourquoi ça compte ou ce que ça change, en une ou deux phrases, et sa source [n].
**À surveiller :** une phrase sur ce qui peut arriver ensuite, seulement si les résultats le disent.
- Écarte un résultat qui ne parle pas vraiment du sujet de la question.
- Pas de question à la fin.${recentes ? '' : '\n- Aucune de ces pages n’a une date sûre de moins d’un mois : dis-le dans « L’essentiel ».'}

`;
}

// Synthèse : par l'IA locale si elle est là (gratuit), sinon les meilleurs extraits.
// redigerAvec : remplaçable (une mission y passe son garde-fou). La synthèse ne s'appuie que sur les sources :
// la mémoire n'y est jamais jointe (elle ne part donc pas vers un cerveau en ligne).
// Renvoie le contrat de sources.mjs : { texte, sources? } — sources = liens VÉRIFIÉS ({ n, titre, url, site }),
// seulement ceux cités ; clé absente s'il n'y en a aucun. Le texte garde les renvois [1], [2] mais plus aucun lien
// (l'affichage les montre à part ; texteAvecSources sinon). verifier : remplaçable pour les tests (défaut : verifierSources).
// autorises : textes TAPÉS PAR TOI dont les liens restent permis (sans devenir des sources). Rien par défaut :
// une question écrite par une IA (mission, outil MCP) ne doit pas pouvoir faire passer un lien inventé.
export { AUCUNE_SOURCE };
export const MOTEUR_EN_PANNE = 'La recherche n’a pas marché cette fois. Ce n’est pas ta question, c’est la recherche elle-même. Redemande-moi dans un instant.';
export async function synthese(question, res, { redigerAvec = rediger, verifier = verifierSources, autorises = [] } = {}) {
  if (res.valable) return repondreValable(res, { verifier, repli: !!res.repli, maintenant: res.maintenant || new Date(), ecrire: await moteurLocal() ? async (regles, sources) => {
    const t = await redigerAvec(`${regles}Réponds en français à : « ${question} ». Cite les sources avec [n]. N’écris aucun lien.\n\n${sources.map((r, i) => `[${i + 1}] ${r.titre} — ${r.url}\n${r.extrait}`).join('\n\n')}`, { repli: null, memoire: false });
    return t ? finaliserReponse(t, sources, { rechercheFaite: true, autorises }) : null;
  } : null });
  if (res.actualite) return syntheseActu(question, res, { redigerAvec, verifier, autorises });
  if (res.horsLigne) {
    const l = res.local.resultats.slice(0, 5);
    return { texte: `${HORS_LIGNE_WEB} ${l.length ? `Sur ta machine, j’ai trouvé :\n${l.map(x => `• ${x.fichier}${x.extrait ? ` (${x.extrait})` : ''}`).join('\n')}` : 'Et rien de proche sur ta machine.'}` };
  }
  if (res.moteurEnPanne) return { texte: MOTEUR_EN_PANNE };
  if (!res.resultats?.length) return { texte: 'Ma recherche sur le web n’a rien donné pour cette phrase. Tu peux me donner un sujet plus précis (un nom, un pays, une période), ou un site à regarder.' };
  let verifiees = [];
  try { verifiees = (await verifier(res.resultats)) || []; } catch { verifiees = []; }
  verifiees = verifiees.filter(r => /^https?:\/\//i.test(String(r?.url || ''))).slice(0, MAX_SOURCES);
  if (!verifiees.length) return finaliserReponse('', [], { rechercheFaite: true });
  const bloc = verifiees.map((r, i) => `[${i + 1}] ${r.titre} — ${r.url}\n${[r.extrait, ...(r.phrases || [])].join(' ')}`).join('\n\n');
  if (await moteurLocal()) {
    const t = await redigerAvec(`Réponds en français, en 4 phrases simples maximum, à : « ${question} ». Appuie-toi UNIQUEMENT sur ces sources (liens vérifiés) et cite-les avec [n]. N’écris aucun lien. Si elles ne suffisent pas, dis-le.\n\n${bloc}`, { repli: null, memoire: false });
    if (t) return finaliserReponse(t, verifiees, { rechercheFaite: true, autorises });
  }
  return finaliserReponse(`Voici ce que j’ai trouvé de plus pertinent (liens vérifiés) :\n${verifiees.map((r, i) => `[${i + 1}] ${r.titre}\n${String(r.phrases?.[0] || r.extrait || '').slice(0, 220)}`).join('\n\n')}`, verifiees, { rechercheFaite: true });
}

// La synthèse d'une question d'actualité : 5 sources au plus, datées ; rien de récent → on le dit, sans réponse de mémoire.
async function syntheseActu(question, res, { redigerAvec, verifier, autorises }) {
  if (!res.resultats?.length) return { texte: texteSansActu(res) };
  let verifiees = [];
  try { verifiees = (await verifier(versSourcesActu(res), { max: 5 })) || []; } catch { verifiees = []; }
  verifiees = verifiees.filter(r => /^https?:\/\//i.test(String(r?.url || ''))).slice(0, 5);
  if (!verifiees.length) return { texte: texteSansActu(res) };
  const bloc = verifiees.map((r, i) => `[${i + 1}] ${r.titre} — ${r.url}\n${r.extrait}`).join('\n\n');
  if (await moteurLocal()) {
    const t = await redigerAvec(`${reglesActualite({ recentes: res.recentes })}Réponds en français à : « ${question} ». Cite les sources avec [n]. N’écris aucun lien.\n\n${bloc}`, { repli: null, memoire: false });
    if (t) { const f = finaliserReponse(t, verifiees, { rechercheFaite: true, autorises }); if (f.sources?.length) return { ...f, choix: [PLUS_SIMPLE] }; }
  }
  return finaliserReponse(listeActu(verifiees), verifiees, { rechercheFaite: true });
}

export { texteAvecSources } from './sources.mjs';
