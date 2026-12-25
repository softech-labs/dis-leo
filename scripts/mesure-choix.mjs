// Mesure n° 2 : et si Ollama ne relisait que ce qui est nouveau ? La même conversation, avec la consigne d'aujourd'hui (le début change à
// chaque message, tout est relu) puis avec la partie fixe d'abord. Et la justesse : le cerveau choisit-il encore la bonne action ?
// Mesure n° 5 : le cerveau doit cocher une case « action » avant d'écrire (choix fermé, vérifié par Ollama). Usage : node scripts/mesure-choix.mjs <modele>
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
  const opt = { temperature: 0, seed: 7, num_predict: max, num_ctx: CTX, ...options }, forme = { type: 'object', properties: { action: { type: 'string', enum: ['aucune', ...ACTIONS_CERVEAU.map(a => a.id)] }, reponse: { type: 'string' } }, required: ['action', 'reponse'] };
  const corps = brut ? { model: modele, raw: true, stream: true, keep_alive: '30m', format: forme, options: opt, prompt: messages.map(m => `<|im_start|>${m.role}\n${m.content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n' }
    : { model: modele, stream: true, think: false, format: forme, keep_alive: '30m', options: opt, messages };
  let r = await fetch(OLLAMA + (brut ? '/api/generate' : '/api/chat'), { method: 'POST', body: JSON.stringify(corps) });
  if (r.status === 400 && !brut) { delete corps.think; r = await fetch(OLLAMA + '/api/chat', { method: 'POST', body: JSON.stringify(corps) }); }
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  const dec = new TextDecoder();
  for await (const b of r.body) { reste += dec.decode(b, { stream: true }); let i; while ((i = reste.indexOf('\n')) >= 0) { const l = reste.slice(0, i); reste = reste.slice(i + 1); if (!l.trim()) continue; const j = JSON.parse(l), t = j.response ?? j.message?.content ?? ''; if (t && !premier) premier = performance.now() - t0; texte += t; if (j.done) fin = j; } }
  if (false) texte = texte.replace(/^\s*\{\s*"reponse"\s*:\s*"/, '').replace(/"\s*\}\s*$/, '').replace(/\\n/g, '\n');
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
const REPETER = 'Réponds en JSON : « action » = l’identifiant de l’action de Léo que son message demande, ou « aucune » pour une question, une discussion ou un conseil ; « reponse » = ce que tu lui dis.\n\n';
// Même chose, avec un rappel d'une ligne juste avant son message (il ne coûte presque rien à relire).
const fixeEtRappel = (m, e) => { const x = fixeDabord(m, e); x[1].content = x[1].content.replace('Son message : ', REPETER + 'Son message : '); return x; };
try {
  const JUSTE = [['supprime les logiciels dont je me sers jamais', 'applis'], ['y a quoi qui m’attend aujourd’hui', 'attente'], ['branche zapier', 'zapier'], ['fais-moi une routine tous les lundis à 8h', 'routine'], ['combien de jetons j’ai économisés', 'jetons'], ['tu en penses quoi de mon idée de vendre des gâteaux', null], ['raconte-moi une blague', null], ['comment on fait cuire du riz', null], ['j’ai peur de rater mon entretien demain', null], ['quelle est la capitale du Canada', null], ['trie mes mails stp', 'mails'], ['mon pc rame depuis hier', 'sante'], ['trouve-moi un stage en informatique', 'emploi'], ['range mes téléchargements c’est le bazar', 'rangement'], ['j’ai plus de place sur mon disque', 'pc'], ['écris un post linkedin sur mon nouveau projet', 'linkedin'], ['annule ce que tu viens de faire', 'annuler'], ['qu’est-ce que tu sais de moi', 'profil'], ['résume-moi le contrat pdf dans mes documents', 'document'],
    ['c’est quoi un contre-la-montre', null], ['je suis triste ce soir', null], ['donne-moi une idée de repas simple', null], ['pourquoi le ciel est bleu', null], ['explique la différence entre un prêt et un don', null]];
  for (const [nom, faire] of [['partie fixe d’abord, case « action » obligatoire', fixeEtRappel]]) {
    await parler(faire('Bonjour', ''), { max: 1 });
    let ok = 0; const t0 = performance.now(), l = [];
    for (const [m, id] of JUSTE) { const r = await parler(faire(m, ''), { max: 160 }), lu = /"action"\s*:\s*"([a-z-]+)"/.exec(r.texte)?.[1], vu = lu && lu !== 'aucune' ? lu : null; if (vu === id) ok++; l.push(`   ${vu === id ? '✓' : '✗'} ${m} → ${vu || 'répond'} | ${JSON.stringify(r.texte.replace(/\s+/g, ' ').slice(0, 110))}`); }
    console.log(`\n--- justesse, ${nom} : ${ok}/${JUSTE.length}, ${s((performance.now() - t0) / JUSTE.length)} par demande`); l.forEach(x => console.log(x));
  }
} catch (e) { console.log('ERREUR', e.message); }
