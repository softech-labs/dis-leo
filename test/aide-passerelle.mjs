// Un faux FreeLLMAPI pour les essais : mêmes adresses, mêmes formes de réponse que le vrai (lues dans son code, v0.16.89). Rien ne sort du PC.
// Il sait aussi jouer « Claude à sa limite » (role: 'claude'). Il note tout ce qu'il reçoit dans « recus ».
import { createServer } from 'node:http';

export const CLE = 'freellmapi-' + 'a1b2c3d4'.repeat(6);
export const IAS = [
  { id: 'qwen3-coder-480b', supports_tools: true }, { id: 'deepseek-v4.1', supports_tools: true }, { id: 'gemini-3-flash', supports_tools: true },
  { id: 'llama-3.1-8b-instant', supports_tools: true }, { id: 'gemma-4-31b', supports_tools: false },
];
export async function fausse({ port = 0, ias = IAS, role = 'passerelle', limite = () => false, message = 'You\'ve hit your session limit · resets 3:45pm', repondre = () => 'ok' } = {}) {
  const recus = [], etat = { ias, epuisee: false };
  const srv = createServer(async (req, res) => {
    let corps = ''; for await (const b of req) corps += b;
    let j = {}; try { j = JSON.parse(corps); } catch { /* pas de JSON */ }
    const chemin = req.url.split('?')[0], cle = String(req.headers.authorization || req.headers['x-api-key'] || '').replace(/^Bearer /, '');
    const json = (n, x, h = {}) => { res.writeHead(n, { 'Content-Type': 'application/json', ...h }); res.end(JSON.stringify(x)); };
    if (role === 'passerelle' && chemin === '/v1/openapi.json') return json(200, { openapi: '3.0.0', info: { title: 'FreeLLMAPI', version: '0.16.89' } });
    recus.push({ methode: req.method, chemin, cle, corps, modele: j.model, outils: (j.tools || []).map(t => t.name), entetes: req.headers });
    if (role === 'passerelle' && cle !== CLE) return json(401, { error: { message: 'Invalid API key', type: 'authentication_error' } });
    if (chemin === '/v1/models') return json(200, { object: 'list', data: [{ id: 'auto', owned_by: 'freellmapi', context_window: 131072, available: true }, { id: 'fusion', owned_by: 'freellmapi', available: true }, ...(etat.ias.length ? [{ id: 'claude-sonnet-4-5', owned_by: 'freellmapi', available: true }] : []), ...etat.ias.map(m => ({ owned_by: 'x', available: true, context_window: 131072, ...m }))] });
    if (chemin === '/v1/messages/count_tokens') return json(200, { input_tokens: 10 });
    const texte = await repondre(j, corps), via = { 'X-Routed-Via': 'groq/llama-3.3-70b' };
    if (chemin === '/v1/chat/completions') {
      if (etat.epuisee) return json(429, { error: { message: 'All providers exhausted', type: 'rate_limit_error' } });
      if (!j.stream) return json(200, { choices: [{ message: { role: 'assistant', content: texte } }] }, via);
      res.writeHead(200, { 'Content-Type': 'text/event-stream', ...via }); res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: texte } }] })}\n\n`); return res.end('data: [DONE]\n\n');
    }
    if (chemin === '/v1/messages') {
      if (etat.epuisee || limite(j)) return json(429, { type: 'error', error: { type: 'rate_limit_error', message } }, { 'x-should-retry': 'false', 'anthropic-ratelimit-unified-status': 'rejected', 'anthropic-ratelimit-unified-reset': String(Math.floor(Date.now() / 1000) + 3600), 'anthropic-ratelimit-unified-representative-claim': 'five_hour' });
      const m = { id: 'msg_1', type: 'message', role: 'assistant', model: j.model, stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } };
      if (!j.stream) return json(200, { ...m, content: [{ type: 'text', text: texte }] }, via);
      res.writeHead(200, { 'Content-Type': 'text/event-stream', ...via });
      const ev = (type, x) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...x })}\n\n`);
      ev('message_start', { message: { ...m, content: [], stop_reason: null } }); ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
      ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: texte } }); ev('content_block_stop', { index: 0 });
      ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } }); ev('message_stop', {}); return res.end();
    }
    if (chemin === '/v1/responses') {
      const item = { id: 'm1', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: texte, annotations: [] }] };
      res.writeHead(200, { 'Content-Type': 'text/event-stream', ...via });
      const ev = (type, x) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...x })}\n\n`);
      ev('response.created', { response: { id: 'r1' } }); ev('response.output_item.done', { output_index: 0, item }); ev('response.completed', { response: { id: 'r1', output: [item], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } }); return res.end();
    }
    json(404, { error: { message: 'inconnu' } });
  });
  await new Promise((ok, ko) => { srv.once('error', ko); srv.listen(port, '127.0.0.1', ok); });
  const adresse = `http://127.0.0.1:${srv.address().port}`;
  return { adresse, url: `${adresse}/v1`, recus, etat, fermer: () => new Promise(ok => { srv.closeAllConnections(); srv.close(ok); }) };
}
