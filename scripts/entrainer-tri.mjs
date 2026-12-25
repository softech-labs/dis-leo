// Fabrique src/entraineur/tri-appris.json à partir de src/entraineur/phrases.json et de la foule (npm run entrainer).
// Les questions d'examen (src/entraineur/examen.json, phrases d'examen de eval/foule) ne servent jamais ici.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ecrireTri, lireTri } from '../src/entraineur/tri.mjs';
import { ecrire, hasard } from '../eval/foule/personnes.mjs';
import { FONCTIONS } from '../eval/foule/fonctions.mjs';
const lire = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const but = { ...Object.fromEntries(FONCTIONS.map(f => [f.id, f.but])), rien: 'question' }; // « rien » : la personne bavarde, elle ne demande rien
const base = Object.entries(lire('src/entraineur/phrases.json')).flatMap(([b, l]) => l.map(phrase => ({ phrase, but: b })));
const ecrites = existsSync(new URL('../eval/foule/questions-apprises.json', import.meta.url)) ? lire('eval/foule/questions-apprises.json').questions.filter(x => but[x.fonction]).map(x => ({ phrase: x.phrase, but: but[x.fonction], rien: x.fonction === 'rien', poids: x.fonction === 'rien' ? .4 : 1 })) : [];
// Les gens racontent leur vie autour de leur demande : ces phrases-là servent de décor, pour que Léo apprenne à ne pas s'y perdre.
const decor = ecrites.filter(x => x.rien).flatMap(x => x.phrase.split(/(?<=[.!?])\s+/)).filter(s => s.length > 20 && s.length < 120 && !/\?|^Léo/.test(s));
const r = hasard(99), un = () => decor[Math.floor(r() * decor.length)], tout = [...base, ...ecrites], ex = tout.flatMap(e => { const p = e.poids || 1;
  return [e, { ...e, phrase: ecrire(e.phrase, { style: 'sms' }, r), poids: .6 * p }, { ...e, phrase: ecrire(e.phrase, { style: 'fautes' }, r), poids: .6 * p },
    ...(decor.length && !e.rien ? [{ ...e, phrase: `${un()} ${e.phrase}`, poids: .5 }, { ...e, phrase: `Léo, ${e.phrase}. ${un()}`, poids: .5 }] : [])]; });
const f = ecrireTri(ex, { tours: Number(process.env.TOURS || 10) }); lireTri(f);
writeFileSync(new URL('../src/entraineur/tri-appris.json', import.meta.url), JSON.stringify(f) + '\n');
console.log(`Tri appris : ${tout.length} phrases (${base.length} écrites à la main, ${ecrites.length} de personnes simulées), ${f.buts.length} buts, ${(JSON.stringify(f).length / 1024).toFixed(0)} Ko.`);
