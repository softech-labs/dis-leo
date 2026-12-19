// Léo cherche de façon réfléchie, en local ou sur le web, et ne renvoie que l'essentiel.
// Local : noms + contenus de fichiers dans tes espaces, classés par pertinence.
// Web : plusieurs formulations, doublons retirés, meilleures pages lues, phrases utiles extraites.
// Sans connexion : il le dit et cherche en local. Résultats mis en cache (la même recherche ne coûte qu'une fois).
import { readdir, stat, readFile } from 'node:fs/promises';
import { join, relative, extname, basename } from 'node:path';
import { espaces } from './espaces.mjs';
import { config } from './store.mjs';
import { qualite } from './reseau.mjs';
import { normaliser } from './comprendre.mjs';
import { CORBEILLES } from './corbeille.mjs';
import { rediger, cerveau as moteurLocal } from './ia.mjs';

const IGNORER = new Set(['node_modules', '.git', 'dist', 'build', 'target', '__pycache__', '.venv', 'venv', ...CORBEILLES, '.next']);
const TEXTE = new Set(['.txt', '.md', '.json', '.js', '.mjs', '.ts', '.tsx', '.jsx', '.java', '.py', '.php', '.html', '.css', '.csv', '.xml', '.yml', '.yaml', '.sql', '.kt', '.dart', '.env.example', '.ini', '.toml']);
const VIDES = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'et', 'ou', 'a', 'au', 'aux', 'en', 'pour', 'sur', 'dans', 'par', 'avec', 'que', 'qui', 'quoi', 'est', 'sont', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'cherche', 'recherche', 'trouve', 'moi', 'me', 'stp', 'the', 'of', 'to', 'and', 'in', 'what', 'how']);

const cache = new Map();
const enCache = (cle, ms, fn) => { const c = cache.get(cle); if (c && Date.now() - c.t < ms) return c.v; const v = fn(); cache.set(cle, { v, t: Date.now() }); return v; };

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
function decoder(s) { return s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); }

async function moteurWeb(q) {
  const r = config().recherche || {};
  if (r.searxng) { // ton propre moteur SearXNG (gratuit, sans pistage)
    const j = await (await fetch(`${r.searxng.replace(/\/$/, '')}/search?format=json&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(12000) })).json();
    return (j.results || []).map(x => ({ titre: x.title, url: x.url, extrait: x.content || '' }));
  }
  if (r.brave && process.env.BRAVE_API_KEY) { // offre gratuite de Brave Search (clé personnelle)
    const j = await (await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}`, { headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY }, signal: AbortSignal.timeout(12000) })).json();
    return (j.web?.results || []).map(x => ({ titre: x.title, url: x.url, extrait: decoder(x.description || '') }));
  }
  const html = await (await fetch('https://html.duckduckgo.com/html/', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0 DisLeo' },
    body: 'q=' + encodeURIComponent(q), signal: AbortSignal.timeout(12000),
  })).text();
  const out = [];
  const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html)) && out.length < 12) {
    let url = m[1];
    const u = /uddg=([^&]+)/.exec(url); if (u) url = decodeURIComponent(u[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    out.push({ titre: decoder(m[2]), url, extrait: decoder(m[3]) });
  }
  return out;
}

export function extrairePhrases(html, mots, max = 4) {
  const texte = decoder(html.replace(/<(script|style|nav|footer|header|noscript)[\s\S]*?<\/\1>/gi, ' '));
  const phrases = texte.split(/(?<=[.!?])\s+/).filter(p => p.length > 40 && p.length < 400);
  return phrases.map(p => ({ p, s: pertinence(p, mots) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, max).map(x => x.p);
}

export async function rechercheWeb(question, { pages = 2 } = {}) {
  const mots = motsCles(question);
  if ((await qualite()) === 'hors-ligne') {
    const local = await rechercheLocale(question);
    return { horsLigne: true, mots, resultats: [], local };
  }
  return enCache('web:' + mots.join(' '), 600_000, async () => {
    // Recherche réfléchie : la question telle quelle + une version resserrée sur les mots importants + l'année.
    const annee = new Date().getFullYear();
    const formulations = [...new Set([question, mots.join(' '), `${mots.join(' ')} ${annee}`])].slice(0, 3);
    const vus = new Map();
    for (const q of formulations) {
      try {
        for (const r of await moteurWeb(q)) {
          const cle = r.url.replace(/[?#].*$/, '').replace(/\/$/, '');
          if (!vus.has(cle)) vus.set(cle, { ...r, score: pertinence(r.titre + ' ' + r.extrait, mots) });
          else vus.get(cle).score += 1; // trouvé par plusieurs formulations : plus fiable
        }
      } catch { /* une formulation qui échoue n'arrête pas les autres */ }
    }
    const resultats = [...vus.values()].sort((a, b) => b.score - a.score).slice(0, 6);
    for (const r of resultats.slice(0, pages)) {
      try {
        const h = await (await fetch(r.url, { headers: { 'User-Agent': 'Mozilla/5.0 DisLeo' }, signal: AbortSignal.timeout(10000) })).text();
        r.phrases = extrairePhrases(h, mots);
      } catch { r.phrases = []; }
    }
    return { mots, formulations, resultats };
  });
}

// Synthèse : par l'IA locale si elle est là (gratuit), sinon les meilleurs extraits.
// redigerAvec : remplaçable (une mission y passe son garde-fou). La synthèse ne s'appuie que sur les sources :
// la mémoire n'y est jamais jointe (elle ne part donc pas vers un cerveau en ligne).
export async function synthese(question, res, { redigerAvec = rediger } = {}) {
  if (res.horsLigne) {
    const l = res.local.resultats.slice(0, 5);
    return `Pas de connexion pour chercher sur le web. ${l.length ? `Sur ta machine, j’ai trouvé :\n${l.map(x => `• ${x.fichier}${x.extrait ? ` (${x.extrait})` : ''}`).join('\n')}` : 'Et rien de proche sur ta machine.'}`;
  }
  if (!res.resultats.length) return 'Je n’ai rien trouvé de fiable. Essaie avec d’autres mots, ou plus précis.';
  const sources = res.resultats.map((r, i) => `[${i + 1}] ${r.titre} — ${r.url}\n${[r.extrait, ...(r.phrases || [])].join(' ')}`).join('\n\n');
  if (await moteurLocal()) {
    const t = await redigerAvec(`Réponds en français, en 4 phrases simples maximum, à : « ${question} ». Appuie-toi UNIQUEMENT sur ces sources et cite-les avec [n]. Si elles ne suffisent pas, dis-le.\n\n${sources}`, { repli: null, memoire: false });
    if (t) return `${t}\n\nSources :\n${res.resultats.slice(0, 4).map((r, i) => `[${i + 1}] ${r.url}`).join('\n')}`;
  }
  return `Voici ce que j’ai trouvé de plus pertinent :\n${res.resultats.slice(0, 4).map((r, i) => `[${i + 1}] ${r.titre}\n${(r.phrases?.[0] || r.extrait).slice(0, 220)}\n${r.url}`).join('\n\n')}`;
}
