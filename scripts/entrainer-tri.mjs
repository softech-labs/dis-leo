// Fabrique src/entraineur/tri-appris.json à partir de src/entraineur/phrases.json et de la foule (npm run entrainer).
// Les questions d'examen (src/entraineur/examen.json, phrases d'examen de eval/foule) ne servent jamais ici.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ecrireTri, lireTri } from '../src/entraineur/tri.mjs';
import { ecrire, hasard } from '../eval/foule/personnes.mjs';
import { FONCTIONS } from '../eval/foule/fonctions.mjs';
const lire = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const but = Object.fromEntries(FONCTIONS.map(f => [f.id, f.but]));
const base = Object.entries(lire('src/entraineur/phrases.json')).flatMap(([b, l]) => l.map(phrase => ({ phrase, but: b })));
const ecrites = existsSync(new URL('../eval/foule/questions-apprises.json', import.meta.url)) ? lire('eval/foule/questions-apprises.json').questions.filter(x => but[x.fonction]).map(x => ({ phrase: x.phrase, but: but[x.fonction] })) : [];
const r = hasard(99), tout = [...base, ...ecrites], ex = tout.flatMap(e => [e, { ...e, phrase: ecrire(e.phrase, { style: 'sms' }, r), poids: .6 }, { ...e, phrase: ecrire(e.phrase, { style: 'fautes' }, r), poids: .6 }]);
const f = ecrireTri(ex, { tours: Number(process.env.TOURS || 10) }); lireTri(f);
writeFileSync(new URL('../src/entraineur/tri-appris.json', import.meta.url), JSON.stringify(f) + '\n');
console.log(`Tri appris : ${tout.length} phrases (${base.length} écrites à la main, ${ecrites.length} de personnes simulées), ${f.buts.length} buts, ${(JSON.stringify(f).length / 1024).toFixed(0)} Ko.`);
