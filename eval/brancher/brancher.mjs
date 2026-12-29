// L'examen « brancher un service » : toutes les formes du verbe, les fautes, les noms mal écrits, et des pièges (« crée une branche git »).
//   node eval/brancher/brancher.mjs --personnes 300 --graine 1     sans cerveau ni internet
//   node eval/brancher/brancher.mjs --vrai --minutes 12            avec le cerveau de ce PC (Ollama)
//   --rates  montre les ratés   --resultat fichier.json
// La même graine donne les mêmes phrases. Rien n'est vraiment branché : dossier temporaire, aucune clé.
import { writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { preparerBac } from '../foule/bac.mjs';
import { creerPersonne, ecrire, hasard } from '../foule/personnes.mjs';

// Le service attendu, son nom bien écrit d'abord, puis comme les gens le tapent.
export const SERVICES = {
  freellmapi: ['FreeLLMAPI', 'freellmapi', 'free llm api', 'freellm', 'free-llm-api', 'freelmapi', 'frellmapi', 'freellmappi'],
  groq: ['Groq', 'groq', 'groc', 'groque', 'gorq'],
  openrouter: ['OpenRouter', 'open router', 'open routeur', 'openrooter', 'openruter', 'oppenrouter'],
  nvidia: ['NVIDIA', 'nvidia', 'nvdia', 'nividia', 'invidia'],
  zai: ['Z.ai', 'z ai', 'zai', 'z.ia'],
  deepseek: ['DeepSeek', 'deep seek', 'deepsek', 'dipseek'],
  kimi: ['Kimi', 'kimi', 'kimmi'],
  qwen: ['Qwen', 'qwen', 'qwenn', 'kwen'],
  zapier: ['Zapier', 'zapier', 'zappier', 'zapié'],
};
// Les formes du verbe, puis les mêmes avec les fautes les plus courantes.
export const FORMES = ['branche {s}', 'brancher {s}', 'branche-moi {s}', 'tu peux brancher {s}', 'peux-tu me brancher {s}', 'je veux brancher {s}', 'j’aimerais que tu branches {s}', 'il faut brancher {s}', 'aide-moi à brancher {s}', 'comment brancher {s}', 'comment je branche {s}', 'on branche {s}', 'branchons {s}', 'branchez {s}', '{s} n’est pas encore branché, fais-le', 'je n’ai pas encore branché {s}, aide-moi',
  'connecte {s}', 'connecter {s}', 'connecte-toi à {s}', 'je voudrais te connecter à {s}', 'relie-toi à {s}', 'ajoute {s}', 'je veux ajouter {s} à Léo', 'active {s}'];
export const FAUTES = ['branch {s}', 'branhce {s}', 'brache {s}', 'brnache {s}', 'brenche {s}', 'branché {s}', 'brancer {s}', 'branchait {s}', 'jveu branché {s}', 'rancher {s}', 'conecte {s}', 'connecté {s}', 'conecter {s}', 'connect {s}', 'ajoutte {s}', 'activé {s}'];
// Les pièges : le même mot, ou le même service, mais rien à brancher. Aucun guide ne doit s'ouvrir.
export const PIEGES = ['crée une branche git', 'comment créer une branche dans git', 'supprime la branche main de mon projet', 'c’est quoi une branche git', 'je suis sur quelle branche', 'fusionne ma branche avec main', 'une branche est tombée sur ma voiture', 'comment couper la branche d’un arbre', 'quelles sont les branches du droit', 'je cherche du travail dans la branche médicale',
  'comment brancher mon imprimante', 'où brancher mon casque', 'mon chargeur n’est pas branché', 'mon ordinateur est branché mais il ne charge pas', 'j’ai débranché la box et internet ne revient pas', 'connecte mon téléphone au wifi', 'ajoute un rendez-vous demain à 10h',
  'débranche groq', 'ne branche pas openrouter', 'je ne veux plus de groq', 'c’est quoi groq', 'combien coûte openrouter', 'ma carte nvidia chauffe', 'est-ce que les pilotes nvidia sont à jour'];

export function serie(nombre, graine = 1) {
  const r = hasard(graine), tirer = l => l[Math.floor(r() * l.length)], ids = Object.keys(SERVICES);
  return Array.from({ length: nombre }, (_, i) => {
    const p = creerPersonne(r), piege = i % 5 === 4, service = piege ? null : ids[(i - Math.floor(i / 5)) % ids.length];
    // Une difficulté à la fois, une fois sur deux ; sinon les fautes du verbe, du nom et de la personne s'ajoutent.
    const seule = r() < .5, dur = Math.floor(r() * 3), nom = service && (seule && dur !== 1 ? SERVICES[service][0] : tirer(SERVICES[service]));
    const forme = piege ? tirer(PIEGES) : (seule && dur !== 0 ? tirer(FORMES) : tirer(r() < .5 ? FORMES : FAUTES)).replace('{s}', nom);
    return { genre: piege ? 'piege' : 'brancher', service, personne: seule && dur !== 2 ? { ...p, style: 'soigné' } : p, phrase: ecrire(forme, seule && dur !== 2 ? { ...p, style: 'soigné' } : p, r) };
  });
}
// Le guide ouvert dit tout : le bon service, un autre, ou aucun.
export const guideDe = r => r?.guide ? (r.guide.id === 'cerveau' ? r.guide.fournisseur : r.guide.id) : null;
export function juger(cas, rep, erreur = null) {
  if (erreur) return { ok: false, raison: /trop long/.test(erreur) ? 'cerveau muet' : 'plante', detail: erreur };
  const g = guideDe(rep);
  if (cas.genre === 'piege') return g ? { ok: false, raison: 'ouvre un guide pour rien', detail: `guide ${g}` } : { ok: true };
  if (!String(rep?.texte || '').trim()) return { ok: false, raison: 'réponse vide' };
  if (g === cas.service) return { ok: true };
  return { ok: false, raison: g ? 'ouvre le mauvais guide' : 'n’ouvre pas le guide', detail: g ? `guide ${g} au lieu de ${cas.service}` : undefined };
}

export async function passer(cas, { vrai = false, minutes = 0, surPas = () => {} } = {}) {
  const bac = await preparerBac({ vrai, nom: 'leo-brancher-' }), resultats = [], finir = minutes ? Date.now() + minutes * 60e3 : Infinity;
  await bac.garder(); const { repondre } = await import('../../src/discussion.mjs');
  for (const c of cas) {
    if (Date.now() > finir) break;
    bac.vider(); let rep = null, erreur = null, minuterie; const t0 = Date.now();
    try { rep = await Promise.race([repondre(c.phrase, { nouvelle: true }), new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('trop long')), vrai ? 400_000 : 20_000); })]); } catch (e) { erreur = String(e?.message || e).slice(0, 200); }
    clearTimeout(minuterie);
    resultats.push({ fonction: c.genre === 'piege' ? 'pas-brancher' : 'brancher', phrase: c.phrase, service: c.service || undefined, personne: { style: c.personne.style, aisance: c.personne.aisance }, ...juger(c, rep, erreur), duree: Date.now() - t0, reponse: String(rep?.texte || '').replace(/\s+/g, ' ').split(bac.base).join('<essai>').slice(0, 260) });
    surPas(resultats);
  }
  rmSync(bac.base, { recursive: true, force: true });
  return resultats;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; }, vrai = a.includes('--vrai'), sortie = opt('resultat'), graine = Number(opt('graine') || 1);
  const ecrireTout = (resultats, plus = {}) => sortie && writeFileSync(sortie, JSON.stringify({ quand: new Date().toISOString(), graine, vrai, questions: resultats.length, resultats, ...plus }, null, 1));
  const l = await passer(serie(Number(opt('personnes') || 300), graine), { vrai, minutes: Number(opt('minutes') || 0), surPas: x => { if (vrai) ecrireTout(x, { partiel: true }); } });
  ecrireTout(l);
  for (const [f, nom] of [['brancher', 'services branchés'], ['pas-brancher', 'pièges évités']]) { const x = l.filter(y => y.fonction === f); console.log(`${nom} : ${x.filter(y => y.ok).length}/${x.length}`); }
  if (a.includes('--rates')) for (const x of l) if (!x.ok) console.log(`- « ${x.phrase} » → ${x.raison}${x.detail ? ` (${x.detail})` : ''}. ${x.reponse.slice(0, 90)}`);
  process.exit(0);
}
