// Essai jetable : qwen3:4b écrit-il mieux du code dans du JSON imposé, ou avec le début de sa réponse déjà écrit ?
import { PROJET } from './essai-equipe-projet.mjs';
import { invite, forme, TEXTE } from '../src/cerveau-direct.mjs';
import { messagesPour } from '../src/ia.mjs';
const lignes = PROJET['src/rapports.mjs'].split('\n'), i = lignes.findIndex(l => l.includes('meilleursProduits'));
const M = [
  ['panier', 'le panier accepte une quantité négative ou zéro quand on ajoute un produit : il doit refuser avec une erreur', 'src/panier.mjs', PROJET['src/panier.mjs']],
  ['rapports', 'corrige la liste des meilleurs produits : elle montre les moins vendus en premier au lieu des plus vendus', `src/rapports.mjs, lignes ${i} à ${i + 11}`, lignes.slice(i - 1, i + 11).join('\n')],
];
const consigne = ([, dit, ou, code]) => `Tu es développeur. Voici un morceau du projet.

MORCEAU 1 (${ou})
\`\`\`js
${code}
\`\`\`

Demande : ${dit}

Réponds avec le code seulement, sans explication, dans cette forme :
MORCEAU 1
\`\`\`js
(le morceau 1 entier, corrigé)
\`\`\`
NOUVEAU test/nom.test.mjs
\`\`\`js
(un test court qui prouve que la demande est faite, avec node:test et node:assert/strict)
\`\`\``;
for (const m of M) for (const v of ['json', 'amorce', 'json', 'amorce']) {
  const p = invite(messagesPour(consigne(m))), amorce = 'MORCEAU 1\n```js\n', t0 = Date.now();
  const r = await (await fetch('http://127.0.0.1:11434/api/generate', { method: 'POST', body: JSON.stringify({ model: 'qwen3:4b', raw: true, stream: false, prompt: v === 'json' ? p : p + amorce, ...(v === 'json' ? { format: forme({ reponse: TEXTE }) } : {}), options: { temperature: 0.2, num_predict: 1200 } }) })).json();
  let t = r.response; if (v === 'json') try { t = JSON.parse(t).reponse; } catch { t = 'JSON COUPÉ ' + t; } else t = amorce + t;
  console.log(`\n===== ${m[0]} · ${v} · ${((Date.now() - t0) / 1000).toFixed(1)} s · lus ${r.prompt_eval_count} écrits ${r.eval_count} (${r.done_reason})\n${t}`);
}
