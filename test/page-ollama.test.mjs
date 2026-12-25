// Le voyant « Ollama est allumé » du menu : on exécute le vrai bloc de public/tableau.html avec un petit faux bouton.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../public/tableau.html', import.meta.url), 'utf8');
const i = html.indexOf('/* ---- Ollama : allumé ou éteint'), bloc = html.slice(i, html.indexOf('/* ---- fin Ollama ---- */', i)); assert.ok(i > 0 && bloc.length > 200);

function page(reponses) {
  const nom = { textContent: '' }, b = { hidden: true, dataset: {}, title: '', onclick: null, querySelector: () => nom }, appels = [], minuteurs = [];
  const document = { hidden: false, addEventListener: (_, f) => { document.voir = f; } };
  const ctx = vm.createContext({ $: s => (assert.equal(s, '#bOllama'), b), document, setTimeout: (f, ms) => { minuteurs.push({ f, ms }); return minuteurs.length; }, clearTimeout: () => {},
    api: async (c, corps) => { appels.push(corps?.action || 'regarde'); const r = reponses.shift(); if (!r) throw new Error('hors ligne'); return r; } });
  vm.runInContext(bloc, ctx); return { b, nom, appels, minuteurs, document, attendre: () => new Promise(ok => setImmediate(ok)) };
}

test('À l’ouverture : la page salue, Ollama s’allume, puis le voyant dit « allumé » avec le modèle', async () => {
  const p = page([{ etat: 'ouverture', nom: 'Ollama' }, { etat: 'allume', nom: 'Ollama', modele: 'qwen3:4b' }]); await p.attendre();
  assert.deepEqual(p.appels, ['bonjour']); assert.equal(p.b.hidden, false); assert.equal(p.nom.textContent, 'Ollama s’allume…'); assert.equal(p.minuteurs.at(-1).ms, 2000);
  p.minuteurs.at(-1).f(); await p.attendre(); assert.deepEqual(p.appels, ['bonjour', 'regarde']); assert.equal(p.nom.textContent, 'Ollama est allumé'); assert.match(p.b.title, /qwen3:4b/); assert.equal(p.b.dataset.etat, 'allume'); assert.equal(p.minuteurs.at(-1).ms, 60000); assert.equal(p.b.onclick, null);
});
test('Éteint : un clic l’allume ; pas installé : pas de voyant ; page cachée : on ne regarde plus', async () => {
  const p = page([{ etat: 'ferme', nom: 'Ollama' }, { etat: 'ouverture', nom: 'Ollama' }]); await p.attendre(); assert.match(p.nom.textContent, /éteint : allumer/); p.b.onclick(); await p.attendre(); assert.deepEqual(p.appels, ['bonjour', 'ouvrir']);
  const q = page([{ etat: 'absent' }, { etat: 'absent' }]); await q.attendre(); assert.equal(q.b.hidden, true);
  q.document.hidden = true; q.minuteurs.at(-1).f(); await q.attendre(); assert.equal(q.appels.length, 1); q.document.hidden = false; q.document.voir(); await q.attendre(); assert.equal(q.appels.length, 2);
});
test('Le réglage est dans Paramètres, et le bouton dans le menu', () => { assert.match(html, /Allumer Ollama quand j’ouvre Léo :','ouvrirOllama'/); assert.match(html, /id="bOllama" type="button" hidden/); });
