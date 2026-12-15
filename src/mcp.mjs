// Mandat parle le MCP (Model Context Protocol), la langue commune des IA pour utiliser des outils.
// Deux portes : stdio (IA installées sur le PC, 100 % hors ligne) et HTTP (IA distantes comme ChatGPT).
import { OUTILS } from './outils.mjs';
import { VERSION } from './version.mjs';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

export function creerSession({ attente = 90 } = {}) {
  const ctx = { client: 'Une IA', attente };
  return async function traiter(msg) {
    const { id, method, params = {} } = msg;
    const ok = result => ({ jsonrpc: '2.0', id, result });
    const ko = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
    if (id === undefined) { // notification : pas de réponse
      return null;
    }
    switch (method) {
      case 'initialize':
        ctx.client = params.clientInfo?.name || ctx.client;
        return ok({
          protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'dis-leo', title: 'Dis Léo', version: VERSION },
          instructions: 'Léo (outil Dis Léo) agit sur la machine de l’utilisateur. Commence par leo_carte_projet au lieu de lire tous les fichiers. Les actions (créer, écrire) demandent l’accord de l’utilisateur sur son tableau : préviens-le de regarder son tableau Dis Léo.',
        });
      case 'ping': return ok({});
      case 'tools/list':
        return ok({ tools: OUTILS.map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, annotations })) });
      case 'tools/call': {
        const outil = OUTILS.find(o => o.name === params.name);
        if (!outil) return ko(-32602, `Outil inconnu : ${params.name}`);
        const args = params.arguments || {};
        const manque = (outil.inputSchema?.required || []).filter(k => args[k] === undefined || args[k] === null || args[k] === '');
        if (manque.length) return ok({ content: [{ type: 'text', text: `Paramètre(s) obligatoire(s) manquant(s) : ${manque.join(', ')}.` }], isError: true });
        try {
          const texte = await outil.fn(args, ctx);
          return ok({ content: [{ type: 'text', text: String(texte) }] });
        } catch (e) {
          return ok({ content: [{ type: 'text', text: 'Erreur : ' + (e.message || e) }], isError: true });
        }
      }
      default: return ko(-32601, `Méthode non prise en charge : ${method}`);
    }
  };
}

// Porte stdio : une ligne JSON par message. Les journaux vont sur stderr pour ne pas polluer le canal.
export function stdio() {
  const traiter = creerSession();
  let tampon = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', async morceau => {
    tampon += morceau;
    let i;
    while ((i = tampon.indexOf('\n')) >= 0) {
      const ligne = tampon.slice(0, i).trim(); tampon = tampon.slice(i + 1);
      if (!ligne) continue;
      let msg; try { msg = JSON.parse(ligne); } catch { continue; }
      const lot = Array.isArray(msg) ? msg : [msg];
      const reps = (await Promise.all(lot.map(traiter))).filter(Boolean);
      if (reps.length) process.stdout.write(JSON.stringify(Array.isArray(msg) ? reps : reps[0]) + '\n');
    }
  });
  console.error('Dis Léo : porte MCP prête (stdio).');
}
