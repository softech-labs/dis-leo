// Léo pilote les outils qu'il a appris : son cerveau local choisit l'outil et ses réglages,
// tu acceptes, il exécute. Sans cerveau local, il dit ce qu'il ferait et ce qui lui manque.
import { capacites } from './client-mcp.mjs';
import { rediger, cerveau as moteurLocal } from './ia.mjs';
import { normaliser, ressemble } from './comprendre.mjs';
import { METIERS } from './metiers.mjs';

// Outils appris qui ont un rapport avec la tâche (mots du métier + mots de la demande).
export function candidats(tache, metier) {
  const mots = [...new Set([...normaliser(tache), ...(METIERS[metier]?.mots || [])])].filter(m => m.length > 3);
  const out = [];
  for (const [serveur, { outils }] of Object.entries(capacites())) {
    for (const o of outils) {
      const texte = normaliser(o.nom.replace(/_/g, ' ') + ' ' + o.description);
      const score = mots.reduce((s, m) => s + (texte.some(t => ressemble(t, m) >= 0.85) ? 1 : 0), 0);
      if (score) out.push({ serveur, ...o, score });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

export async function planifier(tache, liste) {
  if (!liste.length || !(await moteurLocal())) return null;
  const menu = liste.map((o, i) => `${i + 1}. ${o.serveur}/${o.nom} — ${o.description}\n   paramètres : ${JSON.stringify(o.schema?.properties || {}).slice(0, 400)}`).join('\n');
  const rep = await rediger(`Tu es Léo. L’utilisateur demande : « ${tache} ».
Choisis UN outil dans cette liste et remplis ses paramètres. Réponds UNIQUEMENT par du JSON :
{"numero": <n>, "arguments": {...}, "explication": "<une phrase simple en français>"}
Si aucun outil ne convient, réponds {"numero": 0, "explication": "<pourquoi>"}.

${menu}`, { repli: null });
  const json = /\{[\s\S]*\}/.exec(rep || '')?.[0];
  if (!json) return null;
  try {
    const p = JSON.parse(json);
    const o = liste[p.numero - 1];
    return o ? { serveur: o.serveur, outil: o.nom, lecture: o.lecture, arguments: p.arguments || {}, explication: p.explication || '' } : { aucun: true, explication: p.explication || '' };
  } catch { return null; }
}
