// Des moteurs de recherche faits pour les assistants, ouverts à tous sans clé ni compte (accès officiel de chaque service).
// Avant : DuckDuckGo seul. Le jour où il refuse Léo, il ne restait que Wikipédia, et « bourses en Belgique » donnait le Palais de la Bourse.
// Maintenant : plusieurs moteurs indépendants. Chaque recherche en interroge deux à la fois ; si l'un refuse, le suivant prend sa place.
// Vie privée : seuls les mots de la recherche partent (déjà passés par « masquer »). Jamais ton profil, un document ou la discussion.
// Politesse : un moteur qui dit « trop de demandes » est laissé tranquille le temps qu'il demande. Aucune protection n'est contournée.
import { signalEnCours } from './flux.mjs';
import { entites } from './sources.mjs';

const AGENT = 'DisLeo (https://github.com/softech-labs/dis-leo)';
const net = s => entites(String(s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const delai = ms => { const s = signalEnCours(); return s ? AbortSignal.any([s, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms); };
const resultat = (titre, url, extrait, date) => ({ titre: net(titre).slice(0, 200), url: String(url || ''), extrait: net(Array.isArray(extrait) ? extrait.filter(Boolean).join(' … ') : extrait).slice(0, 1500), ...(date && !/^n\/?a$/i.test(String(date)) ? { date: String(date) } : {}) });

async function demander(url, corps, { entetes = {}, ms = 12_000 } = {}) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'User-Agent': AGENT, ...entetes }, body: JSON.stringify(corps), signal: delai(ms) });
  const texte = (await r.text()).slice(0, 1_500_000);
  if (!r.ok) throw Object.assign(new Error(`réponse ${r.status}`), { statut: r.status, attente: Number(r.headers.get('retry-after')) || 0 });
  return texte;
}
// MCP : la réponse arrive en JSON, ou en « data: {…} ». L'outil renvoie un texte (souvent du JSON dans du texte).
async function outilMcp(url, nom, args) {
  const t = await demander(url, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nom, arguments: args } });
  const lignes = t.trimStart().startsWith('{') ? [t] : t.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5));
  for (const l of lignes) {
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (j.error || j.result?.isError) { const m = JSON.stringify(j.error || j.result.content || '').slice(0, 300); throw Object.assign(new Error('le moteur a refusé la demande'), /429|rate|limit|quota|too many/i.test(m) ? { statut: 429 } : {}); }
    if (j.result) return (j.result.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
  }
  throw new Error('réponse illisible');
}
const json = t => { try { return JSON.parse(t); } catch { throw new Error('réponse illisible'); } };
export function lireExa(texte) {
  return String(texte).split(/\n---\n+(?=Title:)|(?<=^|\n)(?=Title: )/).map(b => {
    const url = /^URL:\s*(\S+)/m.exec(b)?.[1]; if (!url) return null;
    return resultat(/^Title:\s*(.*)$/m.exec(b)?.[1], url, b.split(/^Highlights:\s*$/m)[1] || b.split(/^Text:\s*/m)[1] || '', /^Published:\s*(.*)$/m.exec(b)?.[1]);
  }).filter(Boolean);
}

export const LIBRES = [
  { id: 'parallel', nom: 'Parallel', chercher: async q => (json(await outilMcp('https://search.parallel.ai/mcp', 'web_search', { objective: q, search_queries: [q] })).results || []).map(r => resultat(r.title, r.url, r.excerpts, r.publish_date)) },
  { id: 'you', nom: 'You.com', chercher: async q => { const j = json(await outilMcp('https://api.you.com/mcp/free', 'you-search', { query: q })); return [...(j.results?.web || []), ...(j.results?.news || [])].map(r => resultat(r.title, r.url, [r.description, ...(r.snippets || [])], r.page_age)); } },
  { id: 'exa', nom: 'Exa', chercher: async q => lireExa(await outilMcp('https://mcp.exa.ai/mcp', 'web_search_exa', { query: q, numResults: 8 })) },
  { id: 'keenable', nom: 'Keenable', chercher: async q => (json(await demander('https://api.keenable.ai/v1/search/public', { query: q, max_results: 8 }, { entetes: { 'X-Keenable-Title': 'Dis Leo' } })).results || []).map(r => resultat(r.title, r.url, r.snippet, r.published_at)) },
  { id: 'firecrawl', nom: 'Firecrawl', chercher: async q => (json(await demander('https://api.firecrawl.dev/v2/search', { query: q, limit: 8 }, { ms: 15_000 })).data?.web || []).map(r => resultat(r.title, r.url, r.description)) },
];

// Repos : après « trop de demandes » (429) le temps demandé, 10 minutes sinon ; après une panne, une minute.
const repos = new Map(); let tour = 0;
export const REPOS_REFUS_MS = 600_000, REPOS_PANNE_MS = 60_000;
export function oublierRepos() { repos.clear(); tour = 0; }
export const moteursReposes = () => LIBRES.filter(m => (repos.get(m.id) || 0) > Date.now()).map(m => m.id);

async function essayer(m, q, noter, muets = []) {
  try {
    const l = (await m.chercher(q)).filter(r => /^https?:\/\//i.test(r.url)).slice(0, 12);
    noter({ moteur: m.nom, etat: l.length ? 'ok' : 'vide', n: l.length });
    return l;
  } catch (e) {
    if (signalEnCours()?.aborted) throw e;
    const refus = [401, 402, 403, 429].includes(e?.statut);
    // Pas de réponse du tout : c'est peut-être TA connexion. Le moteur n'y est pour rien, il pourra resservir dès qu'elle revient.
    if (e?.statut || /illisible|refusé/.test(e?.message)) repos.set(m.id, Date.now() + (refus ? (e.attente ? Math.min(e.attente * 1000, 3_600_000) : REPOS_REFUS_MS) : REPOS_PANNE_MS));
    else muets.push(m.id);
    noter({ moteur: m.nom, etat: refus ? 'bloque' : 'panne', n: 0 });
    return [];
  }
}
// Deux moteurs en même temps, qui changent à chaque recherche (aucun n'est surchargé, aucun ne décide seul) ; un moteur muet est
// remplacé par le suivant. Renvoie les résultats mêlés (le 1er de chacun, puis le 2e…), chacun avec « par » : le nom du moteur.
// Aucun moteur n'a répondu : erreur (ce n'est pas « rien trouvé »).
export async function chercherLibre(q, { noter = () => {}, ensemble = 2, moteurs = LIBRES } = {}) {
  const k = tour++ % moteurs.length, ordre = [...moteurs.slice(k), ...moteurs.slice(0, k)].filter(m => (repos.get(m.id) || 0) <= Date.now());
  const file = [...ordre], lots = [], muets = []; let repondu = 0;
  const n = x => { if (x.etat === 'ok' || x.etat === 'vide') repondu++; noter(x); };
  await Promise.all(Array.from({ length: Math.min(ensemble, file.length) }, async () => { while (file.length) { const m = file.shift(), l = await essayer(m, q, n, muets); if (l.length) { lots.push(l.map(r => ({ ...r, par: m.nom }))); return; } } }));
  if (!repondu) throw new Error('Aucun moteur de recherche n’a répondu.');
  for (const id of muets) repos.set(id, Date.now() + REPOS_PANNE_MS); // les autres ont répondu : ta connexion marche, c'est lui qui se tait. On ne l'attend pas à chaque recherche.
  const out = []; for (let i = 0; i < 12; i++) for (const l of lots) if (l[i]) out.push(l[i]);
  return out;
}
