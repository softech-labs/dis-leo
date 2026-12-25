// Mesure n° 2 : et si Ollama ne relisait que ce qui est nouveau ? La même conversation, avec la consigne d'aujourd'hui (le début change à
// chaque message, tout est relu) puis avec la partie fixe d'abord. Et la justesse : le cerveau choisit-il encore la bonne action ?
// Usage : node scripts/mesure-ordre.mjs <modele>
import { cpus, tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
process.env.DISLEO_DIR = mkdtempSync(join(tmpdir(), 'leo-ordre-'));
const { consigne } = await import('../src/reflexion.mjs'), { ACTIONS_CERVEAU } = await import('../src/routeur.mjs'), { REGLE_SYSTEME } = await import('../src/ia.mjs');
const modele = process.argv[2] || 'qwen3:4b', OLLAMA = 'http://127.0.0.1:11434', CTX = 8192;
const s = ms => (ms / 1000).toFixed(1).padStart(6) + ' s', ns = n => s((n || 0) / 1e6);
console.log(`Machine : ${process.platform}, ${cpus().length} cœurs (${cpus()[0].model.trim()}). Modèle : ${modele}`);
const brut = modele === 'qwen3:4b';
async function parler(messages, { max = 90, options = {} } = {}) {
  const t0 = performance.now(); let premier = 0, texte = '', fin = {}, reste = '';
  const opt = { temperature: 0, seed: 7, num_predict: max, num_ctx: CTX, ...options }, forme = { type: 'object', properties: { reponse: { type: 'string' } }, required: ['reponse'] };
  const corps = brut ? { model: modele, raw: true, stream: true, keep_alive: '30m', format: forme, options: opt, prompt: messages.map(m => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n' }
    : { model: modele, stream: true, think: false, keep_alive: '30m', options: opt, messages };
  let r = await fetch(OLLAMA + (brut ? '/api/generate' : '/api/chat'), { method: 'POST', body: JSON.stringify(corps) });
  if (r.status === 400 && !brut) { delete corps.think; r = await fetch(OLLAMA + '/api/chat', { method: 'POST', body: JSON.stringify(corps) }); }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  const dec = new TextDecoder();
  for await (const b of r.body) { reste += dec.decode(b, { stream: true }); let i; while ((i = reste.indexOf('\n')) >= 0) { const l = reste.slice(0, i); reste = reste.slice(i + 1); if (!l.trim()) continue; const j = JSON.parse(l), t = j.response ?? j.message?.content ?? ''; if (t && !premier) premier = performance.now() - t0; texte += t; if (j.done) fin = j; } }
  if (brut) texte = texte.replace(/^\s*\{\s*"reponse"\s*:\s*"/, '').replace(/"\s*\}\s*$/, '').replace(/\\n/g, '\n');
  return { premier: premier || performance.now() - t0, total: performance.now() - t0, texte: texte.trim(), fin };
}
const dire = (nom, r) => console.log(`  ${nom.padEnd(22)} 1er mot ${s(r.premier)} | total ${s(r.total)} | lecture ${ns(r.fin.prompt_eval_duration)} (${r.fin.prompt_eval_count} jetons) | écriture ${r.fin.eval_count} à ${(r.fin.eval_count / (r.fin.eval_duration / 1e9)).toFixed(1)}/s | ${JSON.stringify(r.texte.replace(/\s+/g, ' ').slice(0, 170))}`);
// Les deux consignes portent exactement le même texte, sauf l'échange, écrit deux fois aujourd'hui.
const actions = ACTIONS_CERVEAU.map(a => ({ id: a.id, quand: a.quand }));
const corpsDe = (message, echanges) => consigne({ message, echanges, moi: 'Profil vide : Léo ne connaît pas encore l’utilisateur.', actions, peutValable: true });
const aujourdhui = (m, e) => [{ role: 'system', content: REGLE_SYSTEME }, { role: 'user', content: (e ? `Derniers échanges :\n${e.replace(/^/gm, '- ')}\n\n---\n` : '') + corpsDe(m, e) }];
const FIN_ACTIONS = 'écris sa ligne ACTION.\n';
const fixeDabord = (m, e) => {
  const c = corpsDe(m, e), k = c.indexOf('Ce que tu sais de lui :'), a = c.indexOf('Actions de Léo ('), z = c.indexOf(FIN_ACTIONS, a) + FIN_ACTIONS.length;
  if (k < 0 || a < k || z < a) throw new Error('consigne changée');
  return [{ role: 'system', content: `${REGLE_SYSTEME}\n\n${c.slice(0, k)}${c.slice(a, z)}` }, { role: 'user', content: c.slice(k, a) + c.slice(z).trimStart() }];
};
const CONV = ['j’ai trois choses à faire demain et je suis fatigué, aide-moi à m’organiser', 'je préfère commencer par la plus dure', 'propose-moi un petit programme pour la matinée', 'et l’après-midi ?', 'merci, et si je suis encore fatigué ?'];
async function conversation(nom, faire, tours) {
  console.log(`\n--- ${nom}`); let e = ''; const lectures = [];
  for (const [i, m] of CONV.slice(0, tours).entries()) { const r = await parler(faire(m, e)); dire(`message ${i + 1}`, r); lectures.push(r.premier); e += `${e ? '\n' : ''}Lui : ${m}\nLéo : ${r.texte.replace(/\s+/g, ' ').slice(0, 300)}`; }
  const suite = lectures.slice(1); console.log(`  → 1er mot, messages 2 et suivants : ${s(suite.reduce((a, b) => a + b, 0) / suite.length)} en moyenne`);
}
try {
  const chaud = await parler([fixeDabord('x', '')[0], { role: 'user', content: 'Bonjour' }], { max: 1 }); console.log(`\nPréparer le cerveau à l’ouverture de Léo (chargement + partie fixe) : ${s(chaud.total)}, ${chaud.fin.prompt_eval_count} jetons`);
  await conversation('partie fixe d’abord', fixeDabord, 5);
  const JUSTE = [['trie mes mails stp', 'mails'], ['mon pc rame depuis hier', 'sante'], ['trouve-moi un stage en informatique', 'emploi'], ['range mes téléchargements c’est le bazar', 'rangement'], ['j’ai plus de place sur mon disque', 'pc'], ['écris un post linkedin sur mon nouveau projet', 'linkedin'], ['annule ce que tu viens de faire', 'annuler'], ['qu’est-ce que tu sais de moi', 'profil'], ['résume-moi le contrat pdf dans mes documents', 'document'],
    ['c’est quoi un contre-la-montre', null], ['je suis triste ce soir', null], ['donne-moi une idée de repas simple', null], ['pourquoi le ciel est bleu', null], ['explique la différence entre un prêt et un don', null]];
  const noter = async (nom, faire) => { let ok = 0; const rates = []; const t0 = performance.now(); for (const [m, id] of JUSTE) { const r = await parler(faire(m, ''), { max: 40 }), vu = /ACTION\s*:\s*([a-z-]+)/i.exec(r.texte)?.[1]?.toLowerCase() || null; if (vu === id) ok++; else rates.push(`${m} → ${vu || 'répond'} (attendu ${id || 'répond'})`); } console.log(`\n--- justesse, ${nom} : ${ok}/${JUSTE.length} en ${s(performance.now() - t0)}, soit ${s((performance.now() - t0) / JUSTE.length)} par demande`); for (const x of rates) console.log('   ✗', x); };
  await noter('partie fixe d’abord', fixeDabord);
  await conversation('comme aujourd’hui', aujourdhui, 3);
  if (/^qwen3:4b/.test(modele)) await noter('comme aujourd’hui', aujourdhui);
  if (brut) { console.log('\n--- nombre de cœurs donnés à Ollama'); for (const n of [2, 3, 4]) { const r = await parler([{ role: 'user', content: `Essai ${n}. ${corpsDe('bonjour', '').slice(0, 2500)}` }], { max: 40, options: { num_thread: n } }); dire(`${n} cœurs`, r); } }
} catch (e) { console.log('ERREUR', e.message); }
