// Fabrique src/orthographe/mots.br : les mots français que Léo connaît (à refaire seulement si on change de liste).
//   python3 -c "from wordfreq import iter_wordlist; print('\n'.join(iter_wordlist('fr','large')))" > liste.txt     (pip install wordfreq, liste CC BY-SA 4.0)
//   node scripts/fabriquer-mots.mjs liste.txt vrais.txt noms.txt anglais.txt
// vrais.txt : ceux de la liste qu'un correcteur libre accepte (Hunspell français, dictionnaire Dicollecte) ; noms.txt : les mots courants qu'il refuse
// en minuscules (prénoms, villes, marques) ; anglais.txt : les 12 000 premiers mots anglais de wordfreq. Un mot par ligne.
// Trois parties : les mots courants avec leurs accents, du plus au moins fréquent (vers eux, on corrige ; * devant un nom propre) ;
// tous les autres vrais mots et noms, sans accent (eux, on n'y touche jamais ; chacun ne garde que ce qui change du précédent) ;
// les mots justes avec ou sans accent (« connecte » et « connecté ») : on ne choisit pas à ta place.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { nu } from '../src/orthographe/orthographe.mjs';

const lignes = f => readFileSync(f, 'utf8').split('\n').map(x => x.trim()).filter(x => /^[a-zàâäéèêëîïôöùûüÿçœæ]{2,}$/.test(x));
const [liste, vrais, listeNoms, anglais] = process.argv.slice(2), mots = lignes(liste), sur = new Set(lignes(vrais)), noms = new Set(lignes(listeNoms));
const courants = mots.slice(0, 16000), autres = new Set();
mots.forEach((m, i) => { if (i >= 16000 && (i < 100000 || sur.has(m))) autres.add(nu(m)); });
// Les noms d'outils que Léo écrit lui-même (Ollama, OpenRouter, winget…) : ce ne sont pas des fautes.
const src = new URL('../src/', import.meta.url), sauf = /orthographe|comprendre|gardes|\.json$/;
for (const f of readdirSync(src, { recursive: true })) if (/\.(?:mjs|js|html)$/.test(f) && !sauf.test(f)) for (const m of readFileSync(new URL(String(f).replace(/\\/g, '/'), src), 'utf8').matchAll(/(?<![\p{L}\\])\p{L}{4,22}(?![\p{L}])/gu)) { const n = nu(m[0]); if (/^[a-z]+$/.test(n)) autres.add(n); }
for (const m of lignes(anglais)) autres.add(nu(m));
for (const m of courants) autres.delete(nu(m));
const plis = new Set(courants.filter(m => nu(m) !== m).map(nu)), sansAccent = mots.slice(16000).filter(m => plis.has(m) && sur.has(m));
let avant = '';
const serre = [...autres].sort().map(m => { let k = 0; while (k < 9 && k < avant.length && avant[k] === m[k]) k++; avant = m; return k + m.slice(k); });
const br = brotliCompressSync([courants.map(m => (noms.has(m) ? '*' : '') + m), serre, sansAccent].map(l => l.join('\n')).join('\n\n'), { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24 } });
writeFileSync(new URL('../src/orthographe/mots.br', import.meta.url), br);
console.log(`${courants.length} mots courants, ${serre.length} autres, ${Math.round(br.length / 1024)} Ko`);
