#!/usr/bin/env node
// Fabrique src/animation/dessins-fr.json : le nom français de chaque dessin libre (Fluent Emoji), pour src/animation/lexique.mjs.
// Usage : node scripts/generer-dessins-fr.mjs <mots-fr.json>   ({ "airplane": { "fr": "avion", "mots": […] }, … }, libellés d'emojibase, MIT)
// Les mots-clés d'emojibase ne sont pas gardés : « culture = boîte de pétri », « souris = souris d'ordinateur »… donneraient des images fausses.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const lu = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const dessins = Object.fromEntries(Object.keys(lu).sort().map(k => [k, String(lu[k].fr).replace(/\s*\(tous genres\)/, '')]));
const tete = { source: 'Libellés français : emojibase (https://emojibase.dev), © Miles Johnson, licence MIT. Dessins : Fluent Emoji, © Microsoft, licence MIT.' };
writeFileSync(fileURLToPath(new URL('../src/animation/dessins-fr.json', import.meta.url)), `${JSON.stringify({ ...tete, dessins }).replace(/","/g, '",\n"')}\n`);
console.log(`${Object.keys(dessins).length} dessins`);
