// Les travaux en cours (installations…) : progression et journal visibles en direct sur le tableau.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lancerSansShell } from './lancer.mjs';

const travaux = new Map();

export function liste() { return [...travaux.values()].slice(-20); }
export function lire(id) { return travaux.get(id); }

export function creer(titre, meta = {}) {
  const t = { id: randomUUID(), titre, statut: 'en-cours', pourcent: null, etape: 'Préparation…', journal: [], debut: Date.now(), ...meta };
  travaux.set(t.id, t);
  return t;
}

export function etape(t, texte, pourcent = null) {
  t.etape = texte;
  if (pourcent !== null) t.pourcent = pourcent;
  noter(t, '→ ' + texte);
}

function noter(t, ligne) {
  ligne = ligne.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '').trim();
  if (!ligne || /^[-\\|/\s█▒░]+$/.test(ligne)) return;
  t.journal.push(ligne);
  if (t.journal.length > 200) t.journal.shift();
}

// Lance une commande et lit sa progression ("45%", "Receiving objects: 45%"…) en direct.
export function commande(t, cmd, args, { lirePourcent, ...options } = {}) {
  return new Promise((ok, ko) => {
    // shell: true seulement pour une ligne de commande entière que tu as lue et acceptée (leo_executer).
    // Sinon, jamais de shell : les arguments ne peuvent pas lancer d'autres commandes.
    const p = options.shell === true ? spawn(cmd, args, { windowsHide: true, ...options }) : lancerSansShell(cmd, args, { windowsHide: true, ...options });
    const lire = flux => flux.on('data', d => {
      for (const l of String(d).split(/[\r\n]+/)) {
        const v2 = lirePourcent?.(l); if (v2 != null) { t.pourcent = v2; noter(t, l); continue; }
        const m = /(\d{1,3}(?:[.,]\d)?)\s?%/.exec(l);
        if (m) { const v = Math.min(100, parseFloat(m[1].replace(',', '.'))); if (v >= (t.pourcent ?? 0) || v < 5) t.pourcent = v; }
        noter(t, l);
      }
    });
    lire(p.stdout); lire(p.stderr);
    p.on('error', e => ko(new Error(e.code === 'ENOENT' ? `${cmd} est introuvable sur cette machine.` : e.message)));
    p.on('close', code => code === 0 ? ok() : ko(new Error(`${cmd} s’est arrêté (code ${code}).`)));
  });
}

export function finir(t, reussi, message) {
  t.statut = reussi ? 'fait' : 'echec';
  t.pourcent = reussi ? 100 : t.pourcent;
  t.etape = message;
  t.fin = Date.now();
  noter(t, (reussi ? '✓ ' : '✗ ') + message);
}
