// Éteindre Léo proprement : ce qu'il est en train de faire (pour prévenir avant de couper), puis l'arrêt.
// Utilisé par la route POST /api/arreter (protégée par le jeton de la page, comme toutes les autres).

// Le nom, en français simple, d'une demande reçue par le serveur. null = elle ne compte pas comme un travail.
export function nomDemande(methode, chemin) {
  if (methode !== 'POST' || chemin === '/api/arreter') return null;
  if (chemin.startsWith('/api/discuter') || chemin === '/api/ext/discuter') return 'Léo écrit une réponse';
  if (chemin === '/mcp' || chemin.startsWith('/mcp/')) return 'une autre IA se sert de Léo';
  if (chemin === '/api/piece') return 'un fichier est en train d’arriver';
  return 'Léo exécute une action';
}

const court = t => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > 80 ? s.slice(0, 79) + '…' : s; };

// La liste de ce qui serait coupé. demandes : les noms des demandes en cours sur ce serveur.
export async function occupations(demandes = []) {
  const liste = [...demandes];
  const lire = async f => { try { liste.push(...await f()); } catch { /* module absent ou en panne : on ne bloque pas l'arrêt pour ça */ } };
  await lire(async () => (await import('./travaux.mjs')).liste().filter(t => t.statut === 'en-cours').map(t => court(t.titre)));
  await lire(async () => (await import('./agents.mjs')).missionsEnCours().map(m => `mission de l’équipe : ${court(m.texte)}`));
  await lire(async () => (await import('./claude-equipe.mjs')).enCours().map(m => `mission de Claude Code : ${court(m.texte)}`));
  await lire(async () => (await import('./modules/routines.mjs')).planificateurOccupe() ? ['une routine prépare tes cartes'] : []);
  return [...new Set(liste)].slice(0, 10);
}

// Juste avant l'arrêt demandé malgré un travail en cours : Claude Code ne doit pas continuer tout seul, sans Léo.
export async function couperClaude() {
  try { const C = await import('./claude-equipe.mjs'); for (const m of C.enCours()) C.arreter(m.id); } catch { /* rien à couper */ }
}
