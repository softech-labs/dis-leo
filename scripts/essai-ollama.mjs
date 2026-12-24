#!/usr/bin/env node
// Essai avec le VRAI Ollama et un vrai modèle (à la main : GitHub → Actions → Tests → Run workflow → « ollama »).
// Ollama est installé mais FERMÉ. On vérifie que Léo l'allume tout seul, puis répond sur un document, sans rien envoyer en ligne.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..'), etat = mkdtempSync(join(tmpdir(), 'leo-essai-ollama-'));
process.env.DISLEO_DIR = etat; process.env.MANDAT_DIR = etat; process.env.MANDAT_RESEAU = 'bonne';
writeFileSync(join(etat, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto' } }));
// Un cerveau en ligne « branché » avec une fausse clé : c'est la situation où Léo proposait d'envoyer le document.
writeFileSync(join(etat, 'cles.json'), JSON.stringify({ openrouter: { cle: 'sk-or-v1-essai', modele: 'google/gemma-4-31b-it:free', priorite: 0 } }));
const dehors = [], vrai = globalThis.fetch;
globalThis.fetch = (u, x) => { if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(String(u))) { dehors.push(String(u)); return Promise.reject(new TypeError('fetch failed')); } return vrai(u, x); };

const I = await import('../src/ia.mjs'), P = await import('../src/cerveau-pc.mjs'), { repondreDocuments } = await import('../src/documents/repondre.mjs'), { avecFlux } = await import('../src/flux.mjs');
let rate = 0; const verifier = (ok, quoi) => { console.log(`${ok ? 'OK ' : 'RATÉ'}  ${quoi}`); if (!ok) rate++; };
const chrono = async f => { const t = Date.now(), r = await f(); return [r, ((Date.now() - t) / 1000).toFixed(1)]; };
const demander = (nom, question) => avecFlux({}, () => repondreDocuments({ refs: [{ chemin: join(racine, 'test', 'documents', nom), nom }], question }));

console.log('Ollama :', P.cheminOllama());
const debut = await P.etatDuPc(); verifier(debut.etat === 'ferme', `avant : le voyant dit « ${debut.etat} »`);
if (process.argv.includes('--page')) {
  const o = await P.etatDuPc({ ouvrir: 'auto' }); verifier(o.etat === 'ouverture', `la page de Léo s’ouvre : « ${o.etat} »`);
  let e, s = 0; for (; s < 40; s++) { await new Promise(r => setTimeout(r, 1000)); e = await P.etatDuPc(); if (e.etat === 'allume') break; }
  verifier(e.etat === 'allume', `le voyant dit « ${e.etat} » (${e.modele || '?'}) après ${s + 1} s`);
}
const [r, s1] = await chrono(() => demander('contrat.pdf', 'Quel est le loyer ?'));
console.log(`\n--- réponse en ${s1} s ---\n${r.texte}\n---`);
verifier(r.lecture?.ou === 'pc' && !r.formulaire, 'Léo répond avec le PC, sans proposer d’envoyer en ligne');
verifier(/185[\s\u00a0\u202f.]?000/.test(r.texte) && !/n’a pas fini/.test(r.texte), 'la réponse contient le vrai loyer');
if (!process.argv.includes('--page')) verifier(/je l’ai ouvert sur ton PC/.test(r.texte), 'Léo dit qu’il a ouvert Ollama');
// Ollama occupé : deux questions en même temps.
const [[a, b], s2] = await chrono(() => Promise.all([demander('reglement.docx', 'Combien coûte le yoga ?'), new Promise(x => setTimeout(x, 1500)).then(async () => { await I.moteurLocal({ force: true }); return demander('contrat.pdf', 'Quel est le préavis ?'); })]));
console.log(`\n--- occupé, deux réponses en ${s2} s ---\n${a.texte}\n·\n${b.texte}\n---`);
verifier([a, b].every(x => x.lecture?.ou === 'pc' && !x.formulaire && !/n’a pas fini/.test(x.texte)), 'Ollama occupé : les deux réponses viennent du PC');
verifier(!dehors.length, `rien n’est parti en ligne${dehors.length ? ` (${dehors.join(', ')})` : ''}`);
process.exit(rate ? 1 : 0);
