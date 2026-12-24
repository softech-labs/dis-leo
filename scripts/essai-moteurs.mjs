// Essai réel des moteurs sans clé (vrai web) : ce que chacun répond, en combien de temps. Aucune donnée personnelle.
const QS = ['bourses d’études ouvertes en Belgique 2027 master étudiants internationaux', 'pharmacie de garde Yaoundé'];
const t = async (nom, f) => { const t0 = Date.now(); try { const r = await f(); console.log(`\n### ${nom} : ${Date.now() - t0} ms\n${String(r).slice(0, 3500)}`); } catch (e) { console.log(`\n### ${nom} : ÉCHEC ${Date.now() - t0} ms ${e.message} ${e.cause?.code || e.cause?.message || ''}`); } };
const H = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'User-Agent': 'DisLeo (https://github.com/softech-labs/dis-leo)' };
async function mcp(url, outil, args, plus = {}) {
  const post = async (b, s) => { const r = await fetch(url, { method: 'POST', headers: { ...H, ...plus, ...(s ? { 'Mcp-Session-Id': s } : {}) }, body: JSON.stringify(b), signal: AbortSignal.timeout(25000) }); return { s: r.headers.get('mcp-session-id'), c: r.status, t: await r.text() }; };
  const direct = await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: outil, arguments: args } });
  if (direct.c === 200 && !/"error"/.test(direct.t.slice(0, 200))) return 'DIRECT ' + direct.t;
  const i = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'dis-leo', version: '0.4' } } });
  const l = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, i.s);
  const a = await post({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: outil, arguments: args } }, i.s);
  return `direct ${direct.c} ${direct.t.slice(0, 200)}\ninit ${i.c} session ${i.s} \noutils ${l.t.slice(0, 1200)}\nAPPEL ${a.c} ${a.t.slice(0, 2200)}`;
}
for (const q of QS) {
  console.log(`\n================ ${q}`);
  await t('Exa', () => mcp('https://mcp.exa.ai/mcp', 'web_search_exa', { query: q, numResults: 8 }));
  await t('Parallel', () => mcp('https://search.parallel.ai/mcp', 'web_search', { objective: q, search_queries: [q] }));
  await t('You.com', () => mcp('https://api.you.com/mcp/free', 'you-search', { query: q }));
  await t('Firecrawl REST', async () => { const r = await fetch('https://api.firecrawl.dev/v2/search', { method: 'POST', headers: H, body: JSON.stringify({ query: q, limit: 8 }), signal: AbortSignal.timeout(25000) }); return r.status + ' ' + await r.text(); });
  await t('Tavily', async () => { const r = await fetch('https://api.tavily.com/search', { method: 'POST', headers: { ...H, 'X-Tavily-Access-Mode': 'keyless' }, body: JSON.stringify({ query: q, max_results: 8 }), signal: AbortSignal.timeout(25000) }); return r.status + ' ' + await r.text(); });
  await t('Keenable', async () => { const r = await fetch('https://api.keenable.ai/v1/search/public', { method: 'POST', headers: { ...H, 'X-Keenable-Title': 'Dis Leo' }, body: JSON.stringify({ query: q, max_results: 8 }), signal: AbortSignal.timeout(25000) }); return r.status + ' ' + await r.text(); });
  await t('Bing RSS', async () => { const r = await fetch(`https://www.bing.com/search?format=rss&setlang=fr&q=${encodeURIComponent(q)}`, { headers: { 'User-Agent': 'Mozilla/5.0 DisLeo' }, signal: AbortSignal.timeout(15000) }); return r.status + ' ' + await r.text(); });
  await t('DuckDuckGo', async () => { const r = await fetch('https://html.duckduckgo.com/html/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0 DisLeo' }, body: 'q=' + encodeURIComponent(q), signal: AbortSignal.timeout(15000) }); const h = await r.text(); return `${r.status} robot:${/anomaly-modal|challenge-form/.test(h)} résultats:${(h.match(/result__a/g) || []).length}`; });
}
