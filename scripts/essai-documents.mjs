#!/usr/bin/env node
// Essai avec le VRAI Ollama : la même demande sur plusieurs sortes de documents (tous inventés, dans test/documents).
// À la main : GitHub → Actions → Tests → Run workflow → « documents ». Ou chez toi : node scripts/essai-documents.mjs qwen3:4b
//   node scripts/essai-documents.mjs <modèle> [--docs=a.pdf,b.docx] [--reflexion=approfondie] [--demandes=cles,qui] [--retenir]
// --retenir : par la vraie discussion, puis la carte « Je retiens ? » (Tout, et les lignes cochées d'avance).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const option = (n, d) => (process.argv.find(a => a.startsWith(`--${n}=`)) || '').slice(n.length + 3) || d;
const modele = process.argv[2] || 'qwen3:4b', racine = resolve(dirname(fileURLToPath(import.meta.url)), '..'), etat = mkdtempSync(join(tmpdir(), 'leo-essai-doc-'));
process.env.DISLEO_DIR = etat; process.env.MANDAT_DIR = etat; process.env.MANDAT_RESEAU = 'bonne';
writeFileSync(join(etat, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', reflexion: option('reflexion', 'equilibree'), modele, url: 'http://localhost:11434/v1' } }));
const DEMANDES = {
  cles: 'lis le document, comprends-le et explique-moi les points clés par ordre d’importance',
  detail: 'explique-moi ce document en détail',
  resume: 'résume ce document',
  qui: 'qui, quel poste, quelles dates, quelles missions ?',
};
// Ce qui se passe vraiment avec Ollama : le temps, le nombre de mots lus et écrits, la raison de la fin.
const dehors = [], appels = [], vrai = globalThis.fetch, s = t => (t / 1000).toFixed(1);
globalThis.fetch = async (u, x) => {
  if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(String(u))) { dehors.push(String(u)); throw new TypeError('fetch failed'); }
  if (!/\/api\/(?:generate|chat)|\/chat\/completions/.test(String(u))) return vrai(u, x);
  const a = { quoi: String(u).split(':11434')[1], t0: Date.now(), brut: '' }; appels.push(a);
  let r; try { r = await vrai(u, x); } catch (e) { a.fin = Date.now(); a.erreur = `${e.name} ${e.message} ${e.cause?.code || ''}`; throw e; }
  a.statut = r.status; if (!r.body) return r;
  const [pour, moi] = r.body.tee();
  (async () => { const d = new TextDecoder(); try { for await (const b of moi) { a.premier ??= Date.now(); a.brut += d.decode(b, { stream: true }); } } catch (e) { a.erreur = e.message; } a.fin = Date.now(); })();
  return new Response(pour, { status: r.status, headers: r.headers });
};
const dire = a => { const l = a.brut.trim().split('\n').at(-1) || ''; let j = {}; try { j = JSON.parse(l); } catch { /* format « /v1 » */ } return `   ${a.quoi} ${a.statut || ''} 1er mot ${a.premier ? s(a.premier - a.t0) : '-'} s, fin ${a.fin ? s(a.fin - a.t0) : '?'} s, lus ${j.prompt_eval_count ?? '?'} (${s((j.prompt_eval_duration || 0) / 1e6)} s), écrits ${j.eval_count ?? '?'} (${s((j.eval_duration || 0) / 1e6)} s), raison ${j.done_reason || (/"finish_reason":"(\w+)"/.exec(a.brut) || [])[1] || '?'}${a.erreur ? `, ERREUR ${a.erreur}` : ''}`; };

const { repondreDocuments } = await import('../src/documents/repondre.mjs'), { avecFlux } = await import('../src/flux.mjs');
const docs = option('docs', 'attestation-scan.pdf').split(','), demandes = option('demandes', Object.keys(DEMANDES).join(',')).split(','), bilan = [];
for (const nom of docs) for (const k of demandes) {
  appels.length = 0; const t = Date.now(); let premier = null, r;
  try { r = await avecFlux({ surMorceau: () => { premier ??= Date.now(); } }, () => repondreDocuments({ refs: [{ chemin: join(racine, 'test', 'documents', nom), nom }], question: DEMANDES[k] || k })); } catch (e) { r = { texte: `PLANTÉ : ${e.stack}` }; }
  const fin = Date.now() - t, rate = !r.lecture || /n’a pas fini|PLANTÉ|Je dois|Je ne le trouve pas/.test(r.texte) || !!r.fiche;
  bilan.push(`${rate ? 'RATÉ' : 'OK  '} ${nom} · ${k} : ${s(fin)} s (1er mot affiché : ${premier ? s(premier - t) + ' s' : '-'}), ${r.texte.length} lettres`);
  console.log(`\n================ ${modele} · ${nom} · ${DEMANDES[k] || k}\n${r.texte}\n---`); for (const a of appels) console.log(dire(a));
  for (const a of appels) if (process.argv.includes('--brut') || rate) console.log('   brut :', a.brut.slice(0, 300).replace(/\s+/g, ' '), '…', a.brut.slice(-500).replace(/\s+/g, ' '));
}
// La carte « Je retiens ? », comme dans le chat : explication, « Tout », puis « Retenir » sans rien changer aux cases.
if (process.argv.includes('--retenir')) {
  const S = await import('../src/sessions.mjs'), P = await import('../src/documents/parcours.mjs'), { papiers } = await import('../src/documents/retenir.mjs');
  for (const nom of docs) {
    const id = S.creer().id, dit = async (t, jointes = []) => { S.ajouter(id, 'moi', t); const r = await P.traiter(t, { id, S, jointes }); S.ajouter(id, 'lion', r.texte, r); return r; };
    let bon = false, note = 'pas de carte';
    try {
      const avant = papiers().length, r = await dit(DEMANDES.cles, [{ id: 'p1', nom, chemin: join(racine, 'test', 'documents', nom), type: 'autre' }]);
      if (r.souvenir) {
        const l = await dit(r.souvenir.choix[0].valeur), cases = l.souvenir?.cases || [];
        console.log(`\n================ carte « Je retiens ? » · ${nom}\n${cases.map(c => `[${c.coche ? 'x' : ' '}] ${c.nom} : ${c.valeur}${c.note ? ` (${c.note})` : ''}`).join('\n')}`);
        const rienAvant = papiers().length === avant, cochees = cases.filter(c => c.coche), fin = await dit((cochees.length ? l.souvenir.garder : l.souvenir.rien).replace('{}', cochees.map(c => c.n).join(',')));
        console.log(`→ ${fin.texte}`); bon = rienAvant && cases.length > 0 && papiers().length === avant + (cochees.length ? 1 : 0); note = `${cochees.length} ligne(s) gardée(s) sur ${cases.length}`;
      } else bon = /météo|article|ventes|stock|projet/.test(nom.replace('meteo', 'météo'));
    } catch (e) { note = `PLANTÉ : ${e.stack}`; }
    bilan.push(`${bon ? 'OK  ' : 'RATÉ'} ${nom} · je retiens : ${note}`);
  }
}
console.log(`\n######## BILAN ${modele}\n${bilan.join('\n')}\nParti en ligne : ${dehors.length ? dehors.join(', ') : 'rien'}`);
process.exit(dehors.length || bilan.some(x => x.startsWith('RATÉ')) ? 1 : 0);
