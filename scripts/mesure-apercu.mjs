// Mesure n° 3 : le petit cerveau du PC sait-il remplir la description d'un aperçu (aucun HTML à écrire) et d'un planning ? Exemples inventés.
import { readFileSync } from 'node:fs';
const modele = process.argv[2], brut = modele === 'qwen3:4b', schema = JSON.parse(readFileSync(new URL('./mesure-apercu-schema.json', import.meta.url), 'utf8'));
// Des listes bornées : sinon un petit modèle peut continuer sans fin.
(function borner(o) { if (o && typeof o === 'object') { if (o.type === 'array' && !o.maxItems) o.maxItems = 6; Object.values(o).forEach(borner); } })(schema);
schema.properties.ecrans.maxItems = 3; schema.properties.guide.maxItems = 4;
const planning = { type: 'object', properties: { projet: { type: 'string' }, etapes: { type: 'array', minItems: 4, maxItems: 9, items: { type: 'object', properties: { id: { type: 'string' }, nom: { type: 'string' }, jours: { type: 'integer' }, apres: { type: 'array', items: { type: 'string' }, maxItems: 3 }, qui: { type: 'string' } }, required: ['id', 'nom', 'jours', 'apres', 'qui'] } } }, required: ['projet', 'etapes'] };
async function remplir(nom, consigne, forme, max) {
  const t0 = performance.now(), options = { temperature: 0.3, seed: 7, num_predict: max, num_ctx: 8192 };
  const corps = brut ? { model: modele, raw: true, stream: true, format: forme, options, prompt: `<|im_start|>user\n${consigne}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n` } : { model: modele, stream: true, think: false, format: forme, options, messages: [{ role: 'user', content: consigne }] };
  const r = await fetch('http://127.0.0.1:11434' + (brut ? '/api/generate' : '/api/chat'), { method: 'POST', body: JSON.stringify(corps) });
  if (!r.ok) return console.log(nom, 'ERREUR', r.status, (await r.text()).slice(0, 300));
  let t = '', reste = '', fin = {}; const dec = new TextDecoder();
  for await (const b of r.body) { reste += dec.decode(b, { stream: true }); let i; while ((i = reste.indexOf('\n')) >= 0) { const l = reste.slice(0, i); reste = reste.slice(i + 1); if (!l.trim()) continue; const j = JSON.parse(l); t += j.response ?? j.message?.content ?? ''; if (j.done) fin = j; } }
  let ok = true; try { JSON.parse(t); } catch { ok = false; }
  console.log(`\n===${nom} ${modele} : ${((performance.now() - t0) / 1000).toFixed(0)} s, ${fin.eval_count} jetons écrits, JSON ${ok ? 'entier' : 'coupé'} (${fin.done_reason})\n===JSON ${nom}\n${t}\n===FIN`);
}
await remplir('planning', 'Fais le planning d’un petit projet : créer le site web d’une boulangerie de quartier. Équipe : Awa (design) et Marc (code). Donne 6 à 8 étapes dans l’ordre : id court (a, b, c…), nom en français, durée en jours ouvrés, « apres » = les id des étapes à finir avant, « qui ». Réponds en JSON.', planning, 900);
await remplir('apercu', 'Décris l’aperçu d’une application mobile pour une coopérative de taxis-motos à Yaoundé : le client réserve une moto, suit sa course et voit ses trajets ; l’équipe suit les courses du jour. Tout en français simple, avec des données d’exemple crédibles (noms, quartiers, heures, prix en FCFA). 3 écrans de téléphone avec 2 ou 3 blocs chacun, puis « admin » : 4 chiffres, une courbe de 8 points, un tableau de 4 lignes dont la dernière colonne est un statut. « guide » : 3 phrases courtes, « ecran » reprend un onglet ou admin. « couleur » est un code comme #1d6a5a, « icone » un mot simple (maison, carte, liste, personne, voiture). Réponds en JSON.', schema, 2600);
