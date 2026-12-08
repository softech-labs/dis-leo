// Léo se branche lui-même aux outils MCP installés : il découvre ce qu'ils savent faire,
// l'ajoute à ses capacités, et peut s'en servir (pour toi ou pour une autre IA).
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { lireJson, ecrireJson } from './store.mjs';

// Serveurs de Claude Desktop + ceux branchés directement à Léo (atelier).
export function serveursConnus(cheminConfig) {
  let claude = {};
  try { claude = JSON.parse(readFileSync(cheminConfig, 'utf8')).mcpServers || {}; } catch {}
  return { ...claude, ...lireJson('serveurs-leo.json', {}) };
}

// Une conversation MCP courte avec un serveur (stdio) : initialisation puis une demande.
export function parler(serveur, demandes, { delai = 20000 } = {}) {
  return new Promise((ok, ko) => {
    const p = spawn(serveur.command, serveur.args || [], { cwd: serveur.cwd,
      env: { ...process.env, ...(serveur.env || {}) }, windowsHide: true,
      shell: process.platform === 'win32' && !/\.exe$/i.test(serveur.command),
    });
    let tampon = '', fini = false;
    const reponses = new Map();
    const attendues = demandes.length + 1;
    const stop = (e, v) => { if (fini) return; fini = true; clearTimeout(minuteur); try { p.kill(); } catch {} e ? ko(e) : ok(v); };
    const minuteur = setTimeout(() => stop(new Error('Le serveur ne répond pas (délai dépassé).')), delai);
    p.on('error', e => stop(new Error(e.code === 'ENOENT' ? `« ${serveur.command} » introuvable.` : e.message)));
    p.stdout.on('data', d => {
      tampon += d;
      let i;
      while ((i = tampon.indexOf('\n')) >= 0) {
        const l = tampon.slice(0, i).trim(); tampon = tampon.slice(i + 1);
        if (!l.startsWith('{')) continue;
        let m; try { m = JSON.parse(l); } catch { continue; }
        if (m.id === undefined) continue;
        reponses.set(m.id, m);
        if (m.id === 0) {
          p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
          demandes.forEach((d, k) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k + 1, ...d }) + '\n'));
        }
        if (reponses.size >= attendues) stop(null, demandes.map((_, k) => reponses.get(k + 1)));
      }
    });
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Dis Léo', version: '0.5.0' } } }) + '\n');
  });
}

// Découvre les outils d'un serveur et les mémorise comme capacités de Léo.
export async function decouvrir(nom, serveur) {
  const [rep] = await parler(serveur, [{ method: 'tools/list', params: {} }]);
  if (rep?.error) throw new Error(rep.error.message);
  const outils = (rep?.result?.tools || []).map(t => ({
    nom: t.name,
    description: String(t.description || '').split(/(?<=[.!?])\s/)[0].slice(0, 160),
    lecture: !!t.annotations?.readOnlyHint,
    schema: t.inputSchema || { type: 'object' },
  }));
  const cap = lireJson('capacites.json', {});
  cap[nom] = { outils, maj: new Date().toISOString() };
  ecrireJson('capacites.json', cap);
  return outils;
}

export function capacites() { return lireJson('capacites.json', {}); }

export async function utiliser(serveur, outil, args) {
  const [rep] = await parler(serveur, [{ method: 'tools/call', params: { name: outil, arguments: args || {} } }], { delai: 120000 });
  if (rep?.error) throw new Error(rep.error.message);
  const texte = (rep?.result?.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
  return { texte: texte.slice(0, 8000), erreur: !!rep?.result?.isError };
}

// Résumé lisible : « avec Office MCP, je sais maintenant… »
export function resumeCapacites(nom, outils, max = 6) {
  if (!outils.length) return `${nom} ne m’a présenté aucun outil.`;
  const l = outils.slice(0, max).map(o => `• ${o.description || o.nom}`);
  return `Avec ${nom}, je sais maintenant faire ${outils.length} chose(s), par exemple :\n${l.join('\n')}${outils.length > max ? `\n… et ${outils.length - max} autre(s).` : ''}`;
}
