// Essai jetable : quelle consigne donne au cerveau du PC le plus de petits programmes justes, et de tests justes ?
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { invite } from '../src/cerveau-direct.mjs';
import { messagesPour } from '../src/ia.mjs';
const P = [
  { f: 'valideNumero(numero)', dit: 'écris une fonction JavaScript valideNumero(numero) qui dit si un numéro de téléphone camerounais est valide : 9 chiffres, il commence par 6 ou par 2, les espaces sont permis, et +237 devant aussi. Avec ses tests.',
    juste: "export function valideNumero(n) { return /^(\\+237)?[62]\\d{8}$/.test(String(n).replace(/\\s/g, '')); }", ex: [['677123456', true], ['+237677123456', true], ['+237 6 77 12 34 56', true], ['222123456', true], ['12345', false], ['877123456', false], ['6771234567', false], ['', false]] },
  { f: 'duree(minutes)', dit: 'écris une fonction duree(minutes) qui dit une durée en heures et minutes : 125 donne « 2 h 05 », 45 donne « 45 min », 120 donne « 2 h »',
    juste: "export function duree(m) { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`) : `${r} min`; }", ex: [[125, '2 h 05'], [45, '45 min'], [120, '2 h'], [61, '1 h 01'], [150, '2 h 30'], [59, '59 min']] },
  { f: 'initiales(nom)', dit: 'fais une fonction initiales(nom) qui rend les initiales d’un nom complet en majuscules, trois au plus ; un tiret compte comme un espace et les espaces en trop sont ignorés',
    juste: "export function initiales(n) { return n.split(/[\\s-]+/).filter(Boolean).map(x => x[0].toUpperCase()).slice(0, 3).join(''); }", ex: [['jean-paul  essomba', 'JPE'], ['Awa Diallo', 'AD'], ['  marie  ', 'M'], ['a b c d', 'ABC']] },
  { f: 'totalPanier(lignes)', dit: 'écris une fonction totalPanier(lignes) qui calcule le total d’un panier, chaque ligne a un prix et une quantite ; 10 % de remise à partir de 50000, puis 1000 de livraison, sauf si le total après remise fait 30000 ou plus',
    juste: "export function totalPanier(l) { let t = l.reduce((s, x) => s + x.prix * x.quantite, 0); if (t >= 50000) t *= .9; return t >= 30000 ? t : t + 1000; }", ex: [[[{ prix: 1000, quantite: 2 }], 3000], [[{ prix: 50000, quantite: 1 }], 45000], [[{ prix: 10000, quantite: 3 }], 30000], [[{ prix: 29999, quantite: 1 }], 30999]] },
];
const E = 'Tu es développeur dans l’équipe de Léo.', PRO = 'Petit programme en JavaScript (modules : import et export)';
const CODE = {
  regles: (p) => [`${E}\n\n${PRO}\n\nDemande : ${p.dit}\n\nÉcris seulement le contenu de x.js, court et complet : d’abord un commentaire qui reprend chaque règle de la demande, une par ligne, puis le code, étape par étape. Pas de test, pas d’exemple.`, '```js\n// Règles :\n// 1. '],
  signature: (p) => [`${E}\n\n${PRO}\n\nDemande : ${p.dit}\n\nÉcris seulement le contenu de x.js, simple et complet. Pas de test, pas d’exemple.`, `\`\`\`js\nexport function ${p.f} {\n  // `],
  etapes: (p) => [`${E}\n\n${PRO}\n\nDemande : ${p.dit}\n\nÉcris seulement le contenu de x.js, simple et complet. Une ligne de commentaire avant chaque étape : la règle de la demande, avec ses mots. Pas de test, pas d’exemple.`, `\`\`\`js\nexport function ${p.f} {\n  // `],
  simple: (p) => [`${E}\n\nRéalise cette tâche : ${p.dit}\n\nRends seulement le code de la fonction.`, '```js\n'],
};
const debutT = p => `\`\`\`js\nimport test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { ${p.f.split('(')[0]} } from './x.js';\n\n`;
const TEST = {
  actuel: p => [`${E} Tu fais ce que la demande exige, rien de plus.\n\n${PRO}\n\nMORCEAU 1 (x.js)\n\`\`\`js\n${p.juste}\n\`\`\`\n\nDemande : ${p.dit}\n\nLe code ci-dessus est déjà corrigé. Écris maintenant le contenu de x.test.js : 2 à 4 cas très courts, avec le résultat attendu, qui rateraient avec l’ancien code. Rien d’autre.`, debutT(p) + "test('"],
  compte: p => [`${E}\n\n${PRO}\n\nDemande : ${p.dit}\n\nÉcris le contenu de x.test.js : 3 cas très courts. Prends d’abord les exemples de la demande. Avant chaque cas, un commentaire suit chaque règle avec cet exemple (compte les chiffres un par un, fais le calcul), puis dit le résultat. Rien d’autre.`, debutT(p) + '// '],
  liste: p => [`${E}\n\n${PRO}\n\nDemande : ${p.dit}\n\nÉcris le contenu de x.test.js : 3 cas très courts, les plus simples possibles, un seul assert par test. Prends d’abord les exemples de la demande. Rien d’autre.`, debutT(p) + "test('"],
};
const demander = async ([c, amorce], t) => { const r = await (await fetch('http://127.0.0.1:11434/api/generate', { method: 'POST', body: JSON.stringify({ model: 'qwen3:4b', raw: true, stream: false, prompt: invite(messagesPour(c)) + amorce, options: { temperature: t, num_predict: 600, stop: ['\n```', '</think>', '<|im_start|>'] } }) })).json(); return { t: (amorce + r.response).replace(/^```js\n/, ''), n: r.eval_count }; };
const lancer = (x, test) => { const d = mkdtempSync(join(tmpdir(), 'b-')); writeFileSync(join(d, 'package.json'), '{"type":"module"}'); writeFileSync(join(d, 'x.js'), x); writeFileSync(join(d, 'x.test.js'), test); const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'x.test.js'], { cwd: d, encoding: 'utf8', timeout: 20e3 }); const k = m => Number(new RegExp(`^# ${m} (\\d+)`, 'm').exec(r.stdout)?.[1] || 0); return `${k('pass')}/${k('tests')}`; };
const bilan = {}, part = process.argv[2];
for (const p of P.filter((_, i) => (part ? i % 2 === Number(part) - 1 : true))) {
  const nom = p.f.split('(')[0], examen = `import test from 'node:test'; import assert from 'node:assert/strict'; import { ${nom} } from './x.js';\n${p.ex.map(([e, a]) => `test('x', () => assert.deepEqual(${nom}(${JSON.stringify(e)}), ${JSON.stringify(a)}));`).join('\n')}`;
  for (const [genre, l] of [['code', CODE], ['test', TEST]]) for (const [v, f] of Object.entries(l)) for (let k = 0; k < 4; k++) {
    const t0 = Date.now(), r = await demander(f(p), k ? 0.5 : 0.2), note = genre === 'code' ? lancer(/export /.test(r.t) ? r.t : r.t + `\nexport { ${nom} };`, examen) : lancer(p.juste, r.t), ok = /^(\d+)\/\1$/.test(note) && !note.startsWith('0');
    (bilan[`${genre} ${v}`] ??= []).push(`${nom}:${note}`); console.log(`\n===== ${nom} · ${genre} ${v} · ${((Date.now() - t0) / 1000).toFixed(1)} s · ${r.n} écrits · ${note} ${ok ? 'JUSTE' : 'FAUX'}\n${ok && k ? '' : r.t}`);
  }
}
console.log('\nBILAN'); for (const [k, l] of Object.entries(bilan)) console.log(`${k.padEnd(16)} ${l.filter(x => /:(\d+)\/\1$/.test(x) && !/:0\//.test(x)).length}/${l.length}  ${l.join(' ')}`);
