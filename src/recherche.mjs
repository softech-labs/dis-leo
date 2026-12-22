// Léo cherche de façon réfléchie, en local ou sur le web, et ne renvoie que l'essentiel.
// Local : noms + contenus de fichiers dans tes espaces, classés par pertinence.
// Web : plusieurs formulations, doublons retirés, meilleures pages lues, phrases utiles extraites.
// Sans connexion : il le dit et cherche en local. Résultats mis en cache (la même recherche ne coûte qu'une fois).
// Sources vérifiables : les pages sont lues avec le garde-fou réseau (jamais ton ordinateur ni ton réseau local,
// 300 Ko au plus) et la synthèse ne cite que des liens vérifiés (voir sources.mjs).
import { readdir, stat, readFile } from 'node:fs/promises';
import { join, relative, extname, basename } from 'node:path';
import { espaces } from './espaces.mjs';
import { config } from './store.mjs';
import { qualite } from './reseau.mjs';
import { normaliser } from './comprendre.mjs';
import { CORBEILLES } from './corbeille.mjs';
import { rediger, cerveau as moteurLocal } from './ia.mjs';
import { lirePage, verifierSources, finaliserReponse, ECHEANCE_MS, MAX_CANDIDATS, MAX_SOURCES, AUCUNE_SOURCE } from './sources.mjs';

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

export async function rechercheWeb(question, { pages = 2, lire = lirePage, echeanceMs = ECHEANCE_MS } = {}) {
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
export async function synthese(question, res, { redigerAvec = rediger, verifier = verifierSources, autorises = [] } = {}) {
  if (res.horsLigne) {
    const l = res.local.resultats.slice(0, 5);
    return { texte: `Pas de connexion pour chercher sur le web : je ne peux vérifier aucune source. ${l.length ? `Sur ta machine, j’ai trouvé :\n${l.map(x => `• ${x.fichier}${x.extrait ? ` (${x.extrait})` : ''}`).join('\n')}` : 'Et rien de proche sur ta machine.'}` };
  }
  if (!res.resultats?.length) return { texte: 'Je n’ai rien trouvé de fiable. Essaie avec d’autres mots, ou plus précis.' };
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

export { texteAvecSources } from './sources.mjs';
