// Des personnes jouées par un cerveau libre (Ollama, sur la machine) écrivent elles-mêmes leurs questions.
// But : un examen que l'auteur du code n'a pas écrit. Rien n'est appris de ces questions : elles servent à mesurer.
//   node eval/foule/ecrire-questions.mjs --nombre 100 --graine 1 --modele qwen3:4b-instruct --nemotron 100 --sortie questions.json
import { writeFileSync } from 'node:fs';
import { FONCTIONS } from './fonctions.mjs';
import { creerPersonne, hasard, chargerNemotron } from './personnes.mjs';
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const nombre = Number(opt('nombre', 50)), graine = Number(opt('graine', 1)), modele = opt('modele', 'qwen3:4b-instruct'), base = opt('ollama', 'http://127.0.0.1:11434'), sortie = opt('sortie', 'questions.json');
const minutes = Number(opt('minutes', 60)), fin = Date.now() + minutes * 60e3, r = hasard(graine * 7919);
let gens = [], source = 'table du dépôt';
if (Number(opt('nemotron', 0))) try { gens = await chargerNemotron(Number(opt('nemotron')), { graine }); source = 'nvidia/Nemotron-Personas-France'; } catch (e) { console.log('Personnes en ligne indisponibles, table du dépôt :', e.message); }
const NIVEAU = { 'débutant': 'Tu ne connais rien à l’informatique et tu n’emploies aucun mot technique.', moyen: 'Tu te débrouilles avec un ordinateur.', 'à l’aise': 'Tu es à l’aise avec l’ordinateur.' };
const FACON = { sms: 'Tu écris vite, comme un SMS, avec des abréviations.', fautes: 'Tu fais des fautes d’orthographe.', 'sans-accents': 'Tu n’écris pas les accents.', majuscules: 'Tu écris simplement, en phrases courtes.', poli: 'Tu es très poli.', vouvoie: 'Tu vouvoies l’assistant.', raconte: 'Tu racontes un peu ta situation avant de demander.', 'soigné': 'Tu écris normalement.' };
const out = [];
const ordre = Array.from({ length: Math.ceil(nombre / FONCTIONS.length) }, () => FONCTIONS.map(f => [r(), f]).sort((x, y) => x[0] - y[0]).map(x => x[1])).flat().slice(0, nombre);
for (const [n, f] of ordre.entries()) {
  if (Date.now() > fin) break;
  const p = creerPersonne(r, gens[n] || {});
  const consigne = `Tu joues une personne réelle. ${p.age} ans, ${p.metier}, ${p.ville} (${p.pays}). ${NIVEAU[p.aisance]} ${FACON[p.style]}\nTu as sur ton ordinateur un assistant qui s’appelle Léo. Tu veux : ${f.veut}.\nInvente un détail concret de ta vie et écris le message que tu tapes à Léo, dans TES mots, en une ou deux phrases courtes. Ne recopie pas la consigne. N’explique rien.`;
  try {
    const rep = await fetch(base + '/api/chat', { method: 'POST', body: JSON.stringify({ model: modele, stream: false, format: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] }, options: { temperature: 0.9, seed: graine * 1000 + n, num_predict: 160 }, messages: [{ role: 'user', content: consigne }] }), signal: AbortSignal.timeout(240_000) });
    if (!rep.ok) throw new Error(rep.status + ' ' + (await rep.text()).slice(0, 200));
    const m = String(JSON.parse((await rep.json()).message.content).message || '').replace(/\s+/g, ' ').trim();
    if (m.length < 4 || m.length > 400) continue;
    out.push({ fonction: f.id, phrase: m, personne: p }); console.log(`${n + 1}. [${f.id}] ${p.age} ans, ${p.metier}, ${p.style} : ${m}`);
  } catch (e) { console.log(`${n + 1}. échec : ${e.message}`); }
}
writeFileSync(sortie, JSON.stringify({ modele, source, graine, questions: out }, null, 1)); console.log(`${out.length} questions écrites → ${sortie}`);
