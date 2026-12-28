// Les petits signaux que Claude Code envoie au relais de Léo (src/relais.mjs) pendant une séance. Rien n'est écrit dans les
// réglages de Claude Code : ces crochets n'existent que pour la séance lancée par Léo. Ce fichier reste léger : il tourne à chaque demande.
// node relais-crochet.mjs <signal> <dossier de la séance>
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [signal, dossier] = process.argv.slice(2);
const lire = (f, defaut = {}) => { try { return JSON.parse(readFileSync(join(dossier, f), 'utf8')); } catch { return defaut; } };
const ecrire = (f, x) => { const tmp = join(dossier, `${f}.${process.pid}.tmp`); writeFileSync(tmp, JSON.stringify(x), { mode: 0o600 }); renameSync(tmp, join(dossier, f)); };
// Un sous-agent sans nouvelles depuis une heure est tombé : il ne retient plus le retour de Claude.
const auTravail = () => { try { return readdirSync(join(dossier, 'agents')).some(n => Date.now() - statSync(join(dossier, 'agents', n)).mtimeMs < 3600_000); } catch { return false; } };
const fini = id => rmSync(join(dossier, 'agents', id), { force: true });
let e = {}; try { e = JSON.parse(readFileSync(0, 'utf8')); } catch { /* rien reçu */ }
const agent = String(e.agent_id || '').replace(/[^\w-]/g, '');

try {
  if (signal === 'debut') { // la note de passage, lue par la nouvelle séance
    const n = join(dossier, 'passage.md'); if (existsSync(n)) process.stdout.write(readFileSync(n, 'utf8').slice(0, 9500));
  } else if (signal === 'limite') { // le tour s'est arrêté sur une limite ou un abonnement fini
    // Un serveur d'Anthropic chargé un instant, ou un modèle qui demande un crédit en plus : ce n'est pas ta limite.
    // Un seul sous-agent en panne : son chef continue, on ne ferme pas la séance.
    if (agent) fini(agent);
    else if (!/not your usage limit|1M context/i.test(String(e.last_assistant_message || ''))) ecrire('signal.json', { type: 'limite', erreur: e.error, message: String(e.last_assistant_message || '').slice(0, 300), journal: e.transcript_path, session: e.session_id, quand: Date.now() });
  } else if (signal === 'demande') { // en gratuit : Claude est-il revenu ? On ne change qu'ici, entre deux demandes, jamais au milieu d'une tâche.
    const s = lire('seance.json'), t = String(e.prompt || '');
    if (s.retourA && Date.now() >= s.retourA && !auTravail() && !/^\s*[/!#]/.test(t) && !/^\s*</.test(t) && t.length <= 6000 && !e.attachments?.length) {
      ecrire('signal.json', { type: 'retour', demande: t, journal: e.transcript_path, quand: Date.now() });
      process.stdout.write(JSON.stringify({ decision: 'block', reason: 'Claude est revenu : je lui passe ta demande.' }));
    }
  } else if (signal === 'agent-debut' || signal === 'agent-fin') { // les sous-agents encore au travail : un petit fichier chacun
    if (agent && signal === 'agent-debut') { mkdirSync(join(dossier, 'agents'), { recursive: true }); writeFileSync(join(dossier, 'agents', agent), ''); } else if (agent) fini(agent);
  } else if (signal === 'etat') { // la ligne du bas : l'usage de Claude, et l'heure où il revient
    const r = e.rate_limits; if (r) ecrire('usage.json', r);
    const h = x => new Date(x * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), c = r?.five_hour, w = r?.seven_day;
    process.stdout.write(['Claude', c && `5 h : ${Math.round(c.used_percentage)} % (retour ${h(c.resets_at)})`, w && `semaine : ${Math.round(w.used_percentage)} %`, 'relais gratuit actif'].filter(Boolean).join(' | ')); // sans accent : PowerShell les abîme
  }
} catch { /* un signal raté ne doit jamais bloquer Claude Code */ }
