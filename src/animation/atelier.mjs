// L'atelier des dessins animés : le scénario proposé, relu et corrigé par toi, puis validé.
// Chaque animation est un fichier de ton PC : ~/.disleo/animations/<id>.json. Rien ne se joue ni ne se range avant ton « valider ».
// - proposer(…)            : à partir d'une réponse sourcée (scenario.mjs), un scénario à relire. null : moins de deux faits sourcés.
// - modifier, refaire      : tes changements ; une autre version écrite par le cerveau.
// - changerHypotheses       : un chiffre d'une simulation bougé au curseur ; le film est récrit avec le nouveau calcul (public/simulation.js).
// - valider                : ton oui. Le dessin animé va dans tes fichiers (artefacts.mjs, une page qui marche seule, sans internet).
// - enregistrerVideo       : la vidéo fabriquée par la page, écrite dans Vidéos › Léo Studio.
// - marqueDe(scenario)     : l'empreinte de ce qui se voit et s'entend ; la page la renvoie avec la vidéo, pour savoir quelle version est filmée.
// - router(…)              : /api/animations/… (le jeton de la page est vérifié avant, dans serveur.mjs).
import { mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync, createWriteStream, statSync } from 'node:fs';
import { join, parse } from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { dossier, remplacer } from '../store.mjs';
import { EN_ANIMATION } from '../actualite.mjs';
import { veutPlusSimple } from '../reflexion.mjs';
import { etape, estArret } from '../flux.mjs';
import * as A from '../artefacts.mjs';
import { projetDe } from '../sessions.mjs';
import { pareil } from './fidele.mjs';
import * as Sc from './scenario.mjs';
import { mettreEnScene, dessinsDe } from './metteur.mjs';
import { enrichir } from './faits.mjs';
import { sujetDe } from './demande.mjs';
import { estDetresse } from '../sens.mjs';
import { resteChezToi } from './prive.mjs';

const rep = () => { const d = join(dossier(), 'animations'); mkdirSync(d, { recursive: true }); return d; };
// Une erreur que la page peut montrer telle quelle ; les autres deviennent un message simple (router).
export class Refus extends Error {}
const INCONNUE = 'Je ne retrouve pas cette animation.';
const fichier = id => { if (!Sc.ID_OK.test(String(id))) throw new Refus(INCONNUE); return join(rep(), `${id}.json`); };
// Écriture sûre : un fichier à moitié écrit ne remplace jamais le bon. La liste blanche passe à chaque fois.
function sauver(a) {
  a.scenario = Sc.nettoyer({ ...a.scenario, id: a.id, maj: new Date().toISOString() });
  const f = fichier(a.id), t = `${f}.${process.pid}.tmp`; writeFileSync(t, JSON.stringify(a, null, 1)); remplacer(t, f); return a;
}
export function lire(id) {
  const f = fichier(id); if (!existsSync(f)) throw new Refus(INCONNUE);
  let a; try { a = JSON.parse(readFileSync(f, 'utf8')); a.scenario = Sc.nettoyer(a.scenario); } catch { throw new Refus('Le fichier de cette animation est abîmé. Redemande-la-moi.'); }
  return a;
}
// Ce que la page reçoit : jamais l'identifiant de la discussion.
const videoDe = v => (v?.chemin && existsSync(v.chemin) ? { chemin: v.chemin, nom: v.nom, taille: v.taille } : null);
// marque ne bouge pas quand on valide ou qu'on range : seulement si le titre, une scène ou la forme change.
const sansSimple = s => ({ ...s, scenes: s.scenes.map(({ simple, hesite, ...x }) => x) }); // la phrase seulement proposée ne se voit ni ne s'entend
export const marqueDe = s => createHash('sha256').update(JSON.stringify([s.titre, sansSimple(s).scenes, s.format])).digest('hex').slice(0, 24);
// Les phrases écrites par Léo, gardées à part : quand tu en remets une, elle redevient la sienne, avec son titre et son chiffre.
const origines = (s, avant = []) => [...s.scenes.map(({ texte, court, chiffre, fait, tableau, dit }) => ({ texte, court, chiffre, ...(dit ? { dit } : {}), fait: fait?.texte || '', ...(tableau ? { tableau } : {}) })), ...(Array.isArray(avant) ? avant : [])].slice(0, 60);
const memePhrase = (x, y) => String(x).replace(/\s+/g, ' ').trim() === String(y).replace(/\s+/g, ' ').trim();
const origineDe = (a, texte, fait) => (Array.isArray(a.origines) ? a.origines : []).find(o => o && o.fait === (fait?.texte || '') && memePhrase(o.texte, texte)) || null;
export const vue = a => ({ scenario: a.scenario, marque: marqueDe(a.scenario), artefact: a.artefact || null, video: videoDe(a.video) });

// ---------- Proposer ----------
const POLITESSE = /^\s*(?:merci(?: beaucoup| l[ée]o)?|ok(?:ay)?|super|top|cool|g[ée]nial|parfait|d.accord|bien|oui)\s*[.!]*\s*$/iu;
// La réponse que « Explication animée détaillée » vise : la dernière de Léo. Une réponse simplifiée n'a parfois plus de [n], et on peut avoir
// déjà demandé une animation ou dit merci : on remonte alors à la réponse sourcée d'avant, jamais au-delà d'une autre question.
// → { message, question, faits } ou { message } (la dernière réponse, sans assez de faits) ou null (discussion vide).
export function reponseVisee(messages = []) {
  const l = Array.isArray(messages) ? messages : [], demande = k => l.slice(0, k).findLastIndex(x => x.qui === 'moi');
  let derniere = null;
  for (let k = l.findLastIndex(x => x.qui === 'lion'); k >= 0; k = l.slice(0, k).findLastIndex(x => x.qui === 'lion')) {
    const m = l[k], q = demande(k), t = q >= 0 ? l[q].texte : ''; derniere ??= { message: m, question: t };
    // Une demande d'animation à laquelle Léo a répondu autre chose (« fait une explications montages vidéos » → des pages sur le montage) : ce
    // ne sont pas les faits du sujet (ni les nouvelles d'un dessin animé d'avant), on remonte plus haut.
    const faits = m.prive || Sc.veutAnimation(t) ? [] : Sc.faitsDe(m), relais = veutPlusSimple(t) || Sc.veutAnimation(t) || POLITESSE.test(t);
    if (faits.length >= Sc.FAITS_MIN) {
      // La vraie question est plus haut quand celle-ci est « Explique plus simplement ».
      let d = q; while (d > 0 && (veutPlusSimple(l[d].texte) || Sc.veutAnimation(l[d].texte) || POLITESSE.test(l[d].texte))) { const p = demande(d); if (p < 0) break; d = p; }
      return { message: m, faits, question: m.reprise?.question || (d >= 0 ? l[d].texte : '') };
    }
    if (!relais) return { message: m, question: t };
  }
  return derniere;
}
// Pas de source dans la réponse : ce bouton va d'abord en chercher (discussion.mjs le reconnaît tel quel), et l'animation devient possible.
export const CHERCHER_SOURCES = 'Cherche des sources sur le web : ';
export const boutonSources = q => `${CHERCHER_SOURCES}${q}`.slice(0, 200);
// Cette réponse du cerveau explique-t-elle quelque chose du monde ? Pas un mail écrit pour toi, du code, une action, ta vie ou un moment difficile.
const FAIT_POUR_TOI = /(?<!\p{L})(?:[ée]cri[st]?|[ée]crire|r[ée]dige\p{L}*|tradui\p{L}*|corrige\p{L}*|reformule\p{L}*|r[ée]sume\p{L}*|code|coder|programme[rz]?|mail|e-?mail|lettre|cv|liste|calcul\p{L}*|combien font|blague|po[èe]me|joue|rappelle|ouvre|installe|branche|supprime|ajoute|range|mon|ma|mes|je|j[’']\p{L}+|toi|ton|ta|tes|l[ée]o)(?!\p{L})/iu;
export function explique(question, r) {
  const q = String(question || ''), t = String(r?.texte || ''), s = sujetDe(q);
  if (!r || r.prive || r.carte || r.guide || r.fichiers || r.artefact || r.action || r.bouton || r.animation || r.comprisPar !== 'cerveau' || q.length > 200 || t.length < 200 || /```|\n/.test(q) || /```/.test(t)) return false;
  return !FAIT_POUR_TOI.test(s) && !estDetresse(q) && !resteChezToi(s) && s.replace(/[^\p{L}]/gu, '').length > 4;
}
// Le bouton « Explication animée détaillée » sous une réponse : seulement avec deux faits sourcés ou plus.
// simplifiee : une réponse « Explique plus simplement » sans renvoi [n] garde le bouton, avec les faits de la réponse d'avant.
// expliquee : une réponse sans source qui explique le monde. Le bouton y est aussi : au clic, Léo cherche les sources et continue tout seul.
export function avecBouton(r, messages = [], { simplifiee = false, expliquee = false } = {}) {
  if (expliquee && r && !r.animation && !r.prive && !r.choix?.includes(EN_ANIMATION)) return { ...r, choix: [...(r.choix || []), EN_ANIMATION] };
  if (!r || r.animation || r.prive || !(r.sources?.length || r.dossier) || r.choix?.includes(EN_ANIMATION)) return r;
  let ok = false; try { ok = Sc.faitsDe(r).length >= Sc.FAITS_MIN || simplifiee && (reponseVisee(messages)?.faits?.length || 0) >= Sc.FAITS_MIN; } catch { /* sans bouton */ }
  return ok ? { ...r, choix: [...(r.choix || []), EN_ANIMATION] } : r;
}
// Les phrases du cerveau que la relecture a refusées, et pourquoi : gardées avec l'animation, sur ce PC, pour améliorer Léo.
const carnet = refus => (raison, phrase) => { if (refus.length < 12) refus.push([raison, String(phrase).slice(0, 200)]); };
export async function proposer({ question = '', sujet = '', recents = [], encyclopedie = false, message = null, faits = null, session = null, prive = false, format = 'large', rediger = null, noter } = {}) {
  etape('faits', 'Je choisis les faits vérifiés…');
  faits ||= Sc.faitsDe(message); prive = !!(prive || message?.prive); sujet ||= message?.dossier?.sujet || '';
  if (recents.length) { const n = Math.max(0, ...faits.map(f => f.n)); faits = [...faits, ...recents.map(f => ({ ...f, n: f.n + n, source: { ...f.source, n: f.n + n } }))]; }
  if (!encyclopedie && faits.length < (recents.length ? 1 : Sc.FAITS_MIN)) { etape('faits', 'Pas assez de faits vérifiés', 'fait'); return null; }
  etape('faits', `${faits.length} faits vérifiés`, 'fait');
  // Comment ça marche, étape par étape : des phrases lues dans Vikidia et Wikipédia complètent la réponse. Rien ne sort pour une réponse privée.
  const refus = [], dire = noter || carnet(refus);
  if (!prive) {
    etape('etapes', 'Je cherche les étapes…'); const avant = faits.length;
    try { faits = await enrichir({ question, sujet, faits, prive, noter: dire, vide: encyclopedie, trier: l => Sc.trierPhrases({ question: question || sujet, phrases: l, rediger, noter: dire }) }); } catch (e) { if (estArret(e)) throw e; dire('encyclopedie', String(e?.message || e)); }
    const n = faits.filter(f => !f.reserve).length; etape('etapes', n > avant || faits.some(f => f.etape) ? `${n} étapes trouvées` : 'Je garde les faits de ma réponse', 'fait');
  }
  // Sans faits au départ : l'encyclopédie seule doit raconter toute l'histoire, sinon on ne fait rien (discussion.mjs cherche alors sur le web).
  if (encyclopedie && faits.filter(f => !f.reserve && !f.recent && f.role !== 'retenir').length < 4) return null;
  etape('scenario', 'J’écris le scénario…');
  const scenario = await Sc.ecrireScenario({ question, sujet, faits, prive, format, rediger, noter: dire });
  const id = randomUUID().slice(0, 12), a = sauver({ v: 1, id, session, sujet, faits, refus, essai: 0, artefact: null, video: null, origines: origines(scenario), scenario: { ...scenario, id } });
  etape('scenario', 'Scénario prêt', 'fait');
  return vue(a);
}

// « l'évolution d'une personne qui devient milliardaire… » : une vie inventée, calculée ici (simulation.mjs). Ni page web, ni cerveau, rien ne sort du PC.
export async function proposerSimulation(brut, { session = null, format = 'large' } = {}) {
  const Si = await import('./simulation.mjs'), lue = Si.lireSimulation(brut); if (!lue) return null;
  const scenario = Si.scenarioSimulation(lue, { question: String(brut).replace(/\s+/g, ' ').trim(), format }), id = randomUUID().slice(0, 12);
  return { ...vue(sauver({ v: 1, id, session, sujet: '', faits: [], refus: [], essai: 0, artefact: null, video: null, origines: origines(scenario), scenario: { ...scenario, id } })), lue };
}

// ---------- Tes changements ----------
const LISTES = { action: Sc.ACTIONS, decor: Sc.DECORS, objet: Sc.OBJETS, qui: Sc.QUI }, TEXTES = { texte: Sc.TEXTE_MAX, court: Sc.COURT_MAX, chiffre: 16 };
// Une scène changée. Tes mots restent les tiens ; si la phrase ne dit plus la même chose que le fait, la scène le note (modifie) et la
// page n'affiche plus la source à côté : on ne fait jamais dire à une page ce qu'elle n'a pas dit.
const GRAVES = ['nombre', 'nom', 'mesure', 'sens'], sansRetenir = t => t.replace(/^À retenir\s*[:.]\s*/, '');
const titreDe = (texte, source) => { const c = Sc.courtDe(sansRetenir(texte).replace(/[\s?!.]+$/, ''), source); return /^Ce (?:qu’on sait|que dit )/.test(c) ? '' : c; };
// Le grand titre va-t-il encore avec la phrase ? « À retenir » oui ; sinon tous ses mots importants doivent y être.
const vaAvec = (court, texte) => { const l = t => pareil(t).match(/[a-z0-9]{4,}/g) || [], x = l(texte); return court === 'À retenir' || !!l(court).length && l(court).every(m => x.some(y => y.slice(0, 5) === m.slice(0, 5))) && !/\d/.test(court); };
function changer(a, scene, p) {
  const s = { ...scene };
  for (const k of Object.keys(TEXTES)) if (typeof p[k] === 'string') {
    const t = p[k].replace(/\s+/g, ' ').trim();
    if (k === 'texte' && !t) throw new Refus('Écris une phrase, ou retire la scène.');
    if (t.length > TEXTES[k]) throw new Refus(k === 'texte' ? `Cette phrase est trop longue : ${TEXTES.texte} lettres au plus.` : `Ce texte est trop long : ${TEXTES[k]} lettres au plus.`);
    s[k] = t;
  }
  for (const [k, l] of Object.entries(LISTES)) if (p[k] !== undefined) { if (!l.includes(p[k])) throw new Refus('Ce choix n’existe pas.'); s[k] = p[k]; }
  if (['texte', 'court', 'chiffre'].every(k => s[k] === scene[k])) return s;
  const o = origineDe(a, s.texte, s.fait), source = a.scenario.sources.find(x => x.n === s.fait?.n) || null;
  // La phrase a changé : le titre et le chiffre que tu n'as pas écrits toi-même suivent tes mots (ou reviennent, avec la phrase de Léo).
  if (s.texte !== scene.texte) {
    delete s.simple; delete s.hesite; delete s.dit; if (o?.dit) s.dit = true; delete s.tableau; if (o?.tableau) s.tableau = o.tableau; else if (!s.donnee) s.aDessiner = true; // l'image suit les mots (redessiner)
    if (s.court === scene.court) s.court = o ? o.court : vaAvec(s.court, s.texte) ? s.court : titreDe(s.texte, source);
    if (s.chiffre === scene.chiffre) s.chiffre = o ? o.chiffre : s.fait ? Sc.chiffreDe(s.texte) : '';
  }
  if (s.fait) {
    const texteFaux = !o && Sc.fidele(sansRetenir(s.texte), s.fait.texte), titreFaux = s.court && s.court !== o?.court && s.court !== 'À retenir' && s.court !== titreDe(s.texte, source) && GRAVES.includes(Sc.fidele(s.court, s.fait.texte));
    if (texteFaux || titreFaux || s.chiffre && s.chiffre !== o?.chiffre && !Sc.chiffreJuste(s.chiffre, s.fait.texte)) s.modifie = true; else delete s.modifie;
  } else if (scene.calcul || scene.donnee) { if (o) { delete s.modifie; s.calcul = true; } else { s.modifie = true; delete s.calcul; } } // une phrase de simulation récrite par toi n'est plus « Calcul de Léo »
  return s;
}
// patch, au choix (un ou plusieurs) :
//   { titre }, { format: 'large' | 'haut' }
//   { scene: 2, texte?, court?, chiffre?, action?, decor?, objet?, qui? }  une scène (numérotée à partir de 0)
//   { retirer: 2 }                                                         une scène en moins (3 au moins restent)
//   { ordre: [0, 2, 1, 3] }                                                toutes les scènes, dans le nouvel ordre
//   { scenes: [ … ] }                                                      la liste entière, comme la page la montre (de: numéro d'avant)
// Une phrase changée : son tableau est recalculé par les règles, tout de suite. Les autres scènes gardent le leur.
function redessiner(a) {
  const s = a.scenario, l = s.scenes.flatMap((x, i) => (x.aDessiner ? [i] : [])); if (!l.length) return;
  s.scenes = mettreEnScene(s.scenes.map(({ aDessiner, ...x }) => x), { question: s.question, sujet: typeof a.sujet === 'string' ? a.sujet : '', seulement: l });
}
export function modifier(id, patch = {}) {
  const a = lire(id), s = a.scenario, p = patch && typeof patch === 'object' ? patch : {}, image = () => JSON.stringify([s.titre, s.scenes, s.format]), avant = JSON.stringify([s.titre, s.scenes]), vue0 = image();
  const place = i => { if (!Number.isInteger(i) || i < 0 || i >= s.scenes.length) throw new Refus('Cette scène n’existe pas.'); return i; };
  if (typeof p.titre === 'string') { const t = p.titre.replace(/\s+/g, ' ').trim(); if (!t) throw new Refus('Donne un titre.'); s.titre = t; }
  if (p.format !== undefined) { if (!Sc.FORMATS.includes(p.format)) throw new Refus('Ce format n’existe pas.'); s.format = p.format; }
  if (p.scene !== undefined) { const i = place(p.scene); s.scenes[i] = changer(a, s.scenes[i], p); }
  if (Array.isArray(p.scenes)) {
    if (p.scenes.length < Sc.SCENES_MIN) throw new Refus(`Garde au moins ${Sc.SCENES_MIN} scènes.`);
    // Le fait et sa source viennent toujours du fichier de Léo, jamais de la page.
    const pris = new Set(), vieilles = s.scenes, trouver = (x, k) => { const memes = i => vieilles[i] && !pris.has(i), n = memes(x?.de) ? x.de : vieilles.findIndex((v, i) => !pris.has(i) && x?.fait && v.fait && v.fait.n === Number(x.fait.n) && v.fait.texte === x.fait.texte && (v.texte === x.texte || i === k)); return n >= 0 ? n : vieilles.findIndex((v, i) => !pris.has(i) && (v.texte === x?.texte || i === k)); };
    s.scenes = p.scenes.slice(0, s.simulation ? Sc.SCENES_SIMULATION : Sc.SCENES_MAX).map((x, k) => { const i = trouver(x, k); if (i < 0) throw new Refus('Cette scène n’existe pas.'); pris.add(i); return changer(a, vieilles[i], x || {}); });
  }
  if (Array.isArray(p.ordre)) { if (p.ordre.length !== s.scenes.length || new Set(p.ordre).size !== s.scenes.length) throw new Refus('Il manque une scène dans cet ordre.'); s.scenes = p.ordre.map(i => s.scenes[place(i)]); }
  if (p.retirer !== undefined) { const i = place(p.retirer); if (s.scenes.length <= Sc.SCENES_MIN) throw new Refus(`Garde au moins ${Sc.SCENES_MIN} scènes.`); s.scenes.splice(i, 1); }
  redessiner(a);
  // Un scénario changé après ton oui attend un nouveau oui. Le format seul ne change pas ce qui est dit.
  if (JSON.stringify([s.titre, s.scenes]) !== avant) s.etat = 'a-valider';
  if (image() !== vue0) a.video = null; // la vidéo d'avant ne montre plus ce scénario (son fichier, lui, reste dans Vidéos › Léo Studio)
  sauver(a);
  // La forme a changé après ton oui : le fichier déjà rangé la prend aussi (sauf s'il est à la corbeille).
  if (a.scenario.etat === 'valide' && image() !== vue0) { noterValide(a); let range = null; try { range = a.artefact && A.lire(a.artefact.id); } catch { /* à la corbeille */ } return vue(range ? ranger(a, 'Forme changée') : sauver(a)); }
  return vue(a);
}

// ---------- Les chiffres d'une simulation ----------
const simulateur = async () => { if (!globalThis.LeoSimulation) await import('../../public/simulation.js'); return globalThis.LeoSimulation; };
// Le scénario récrit avec un chiffre changé ({ id, valeur }) ou les chiffres du début ({ remettre: true }). PUR : ne lit et n'écrit aucun fichier.
// Le calcul borne et accorde lui-même (les parts font toujours 100). Un titre que tu as écrit reste le tien.
export function scenarioChange(s, p, L, debut = s?.simulation) {
  const avant = s?.simulation; if (!avant || !L) throw new Refus('Cette animation n’a pas de chiffres à changer.');
  let sim; if (p?.remettre === true) sim = debut || avant; else {
    const v = typeof p?.valeur === 'number' ? p.valeur : NaN; if (typeof p?.id !== 'string' || !avant.hypotheses.some(x => x.id === p.id)) throw new Refus('Ce chiffre n’existe pas.'); if (!Number.isFinite(v)) throw new Refus('Écris un nombre.');
    sim = L.changer(avant, p.id, v); }
  const titre = L.titre && s.titre === L.titre(avant) ? L.titre(sim) : s.titre;
  return { ...s, titre, simulation: sim, sources: L.SOURCES || s.sources, scenes: L.scenes(sim) };
}
export async function changerHypotheses(id, p = {}) {
  const L = await simulateur(), a = lire(id), s = a.scenario, debut = a.simulationDebut || s.simulation, vue0 = JSON.stringify([s.titre, s.scenes]);
  a.scenario = Sc.nettoyer(scenarioChange(s, p, L, debut)); if (!a.scenario.simulation) throw new Refus('Ce chiffre ne marche pas ici.');
  a.simulationDebut = debut; a.origines = origines(a.scenario, a.origines); if (JSON.stringify([a.scenario.titre, a.scenario.scenes]) !== vue0) a.video = null;
  sauver(a); if (a.scenario.etat !== 'valide') return vue(a);
  noterValide(a); let range = null; try { range = a.artefact && A.lire(a.artefact.id); } catch { /* à la corbeille */ } return vue(range ? ranger(a, 'Chiffres changés', { groupe: true }) : sauver(a));
}

// Une autre version, avec les mêmes faits vérifiés. Si tu as changé le scénario pendant que le cerveau écrivait, ta version reste.
export async function refaire(id, { rediger = null } = {}) {
  const a = lire(id), maj = a.scenario.maj, essai = (a.essai || 0) + 1, s = a.scenario;
  const faits = Array.isArray(a.faits) ? a.faits : []; if (faits.length < Sc.FAITS_MIN) throw new Refus('Je n’ai plus les faits de cette animation. Redemande-la-moi.');
  const neuf = await Sc.ecrireScenario({ question: s.question, sujet: typeof a.sujet === 'string' ? a.sujet : '', faits, prive: s.prive, format: s.format, variante: essai, rediger });
  const b = lire(id); if (b.scenario.maj !== maj) throw new Refus('Tu as changé le scénario pendant que j’écrivais : je garde ta version.');
  return vue(sauver({ ...b, essai, video: null, origines: origines(neuf, b.origines), scenario: { ...neuf, titre: s.titre, cree: s.cree, etat: 'a-valider' } }));
}

// ---------- Valider et ranger ----------
export async function valider(id) { const a = lire(id); a.scenario.etat = 'valide'; sauver(a); noterValide(a); return vue(ranger(a)); }
// Les versions que tu as validées : une vidéo filmée juste avant un changement est gardée si elle vient de l'une d'elles.
const noterValide = a => { a.validees = [...new Set([marqueDe(a.scenario), ...(Array.isArray(a.validees) ? a.validees : [])])].slice(0, 20); };
// Dans tes fichiers : UN seul fichier par animation, avec ses versions. Mis à la corbeille entre-temps ? Un nouveau est créé.
export function ranger(a, note = 'Scénario modifié', { groupe = false } = {}) {
  const s = sansSimple(a.scenario), contenu = pageAutonome(s);
  const meta = { genre: 'dessin', scenario: s, scenes: s.scenes.map(x => ({ titre: x.court || x.texte.slice(0, 40) })) };
  let art = null, ancien = null; try { ancien = a.artefact && A.lire(a.artefact.id); } catch { /* à la corbeille : on en refait un */ }
  const memes = x => JSON.stringify({ ...x, maj: '', etat: '' });
  if (ancien) art = memes(ancien.meta?.scenario || {}) === memes(s) ? A.resume(ancien) : A.nouvelleVersion(ancien.id, contenu, note, a.session || null, { titre: s.titre, meta, deLeo: true, groupe });
  else { let projet = null; try { projet = a.session ? projetDe(a.session) : null; } catch { /* hors projet */ } art = A.creer({ contenu, titre: s.titre, session: a.session || null, projet, consigne: s.question, meta, deLeo: true }); }
  a.artefact = art; return sauver(a);
}

// La page qui se joue seule, sans internet : le dessin (public/animation.js), le scénario, et tout le texte avec ses sources en dessous.
const PUBLIC = n => fileURLToPath(new URL(`../../public/${n}`, import.meta.url)), MOTEUR = PUBLIC('animation.js');
// Le moteur des tableaux et ses dessins libres : seulement ceux que ce dessin animé montre. Un fichier absent ou abîmé : l'ancien dessin sert.
const lireOu = (f, sinon) => { try { return readFileSync(f, 'utf8'); } catch { return sinon; } };
let tousDessins = null;
const chargerDessins = () => { if (!tousDessins) { try { const j = JSON.parse(lireOu(PUBLIC('tiers/fluent/dessins.json'), '{}')); tousDessins = j && typeof j === 'object' ? (j.dessins && !Array.isArray(j.dessins) ? j.dessins : j) : {}; } catch { tousDessins = {}; } } return tousDessins; };
/** Les traits d'un dessin libre, ou null (creer/visuel.mjs s'en sert pour les affiches et les logos). */
export const traitsDe = nom => (Object.hasOwn(chargerDessins(), nom) ? tousDessins[nom] : null);
export function dessinsUtiles(scenario) {
  const noms = [...new Set([...dessinsDe(scenario?.scenes), ...(scenario?.scenes || []).flatMap(s => (s?.donnee?.type === 'liste' ? s.donnee.items.map(x => x.dessin).filter(Boolean) : []))])]; if (!noms.length) return {};
  chargerDessins();
  return Object.fromEntries(noms.filter(n => Object.hasOwn(tousDessins, n)).map(n => [n, tousDessins[n]]));
}
const h = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Du code ou des données dans une balise <script> : rien ne doit pouvoir la fermer avant la fin.
const dansScript = t => t.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
export const donneesSures = v => JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
// Dans la page seule, les curseurs refont le calcul et le film sur place, sans réseau ; le texte sous le film suit.
const CURSEURS = `var boite=document.getElementById('chiffres');if(boite)globalThis.LeoChiffres.panneau(boite,s.simulation,{sources:s.sources,change:function(sim){var n=globalThis.LeoChiffres.recrire(s,sim);film.remplacer(n,{montrer:true});var l=document.querySelector("#texte ol");l.textContent='';n.scenes.forEach(function(x){var e=document.createElement('li');e.textContent=x.texte;l.append(e)});document.querySelector('h1').textContent=n.titre}});`;
export function pageAutonome(scenario, { moteur, scenes, chiffres, simulation } = {}) {
  const s = Sc.nettoyer(scenario), avecTableaux = s.scenes.some(x => x.tableau || x.donnee?.type === 'liste'), avecChiffres = s.scenes.some(x => x.donnee || x.acte), fichierJs = (oui, donne, nom) => (oui ? donne ?? (moteur === undefined ? lireOu(PUBLIC(nom), '') : '') : ''), calcul = fichierJs(!!s.simulation, simulation, 'simulation.js'), vie = fichierJs(avecChiffres, chiffres, 'animation-chiffres.js'), decor = avecTableaux ? scenes ?? (moteur === undefined ? lireOu(PUBLIC('animation-scene.js'), '') : '') : '', dessins = decor ? dessinsUtiles(s) : {}; let js = moteur; if (js === undefined) { try { js = readFileSync(MOTEUR, 'utf8'); } catch { js = ''; } }
  const src = new Map(s.sources.map(x => [x.n, x])), lien = (y, t) => `<a href="${h(y.url)}" target="_blank" rel="noopener noreferrer">${h(t)}</a>`;
  // Sous chaque phrase, le fait lu, mot pour mot, avec sa page : on peut toujours comparer.
  const scene = x => { const y = x.fait && src.get(x.fait.n); return `<li><b>${h(Sc.TROUPE[x.qui])}</b> : ${h(x.texte)}${x.modifie ? ' <i>(tes mots)</i>' : x.calcul ? ' <i>(calcul de Léo)</i>' : x.dit ? ' <i>(phrase simple écrite par l’équipe de Léo)</i>' : ''}${y ? `<br><small>Lu sur ${lien(y, y.site)} : « ${h(x.fait.texte)} »</small>` : ''}</li>`; };
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:"><title>${h(s.titre)}</title>
<style>${s.simulation ? ':root{--encre:#1d2620;--doux:#55605a;--ligne:#dfe4de;--ligne-forte:#c3cbc4;--surface:#fff;--surface2:#fff;--vert:#2f7d4f;--vert2:#23683f;--sur-vert:#fff}' : ''}*{box-sizing:border-box}body{margin:0;background:#f6f7f5;color:#1d2620;font:16px/1.5 "Segoe UI",system-ui,sans-serif}main{max-width:${s.format === 'haut' ? '480px' : '1080px'};margin:0 auto;padding:12px}#dessin{min-height:40px}h1{font-size:20px;margin:6px 0 10px}details{margin:14px 0;background:#fff;border:1px solid #dfe4de;border-radius:12px;padding:10px 14px}summary{cursor:pointer;font-weight:600}a{color:#23683f}li{margin:0 0 8px}small{color:#55605a}</style></head>
<body><main><h1>${h(s.titre)}</h1><div id="dessin"></div>${s.simulation && calcul && vie ? '\n<div id="chiffres"></div>' : ''}
<noscript><p>Le dessin ne peut pas bouger ici. Voici tout ce qu’il raconte.</p></noscript>
<details id="texte"${js ? '' : ' open'}><summary>Le texte et les sources</summary><ol>${s.scenes.map(scene).join('')}</ol><p>Sources lues par Léo :</p><ul>${s.sources.map(x => `<li>${lien(x, x.titre)} (${h(x.site)})</li>`).join('')}</ul></details></main>
${decor ? `<script>${dansScript(decor)}</script>
<script>(function(){var d=${donneesSures(dessins)};globalThis.LeoDessins=d;try{globalThis.LeoScene.ajouterDessins(d)}catch(e){}})()</script>
` : ''}${[calcul, vie].filter(Boolean).map(x => `<script>${dansScript(x)}</script>\n`).join('')}<script>${dansScript(js || '')}</script>
<script>(function(){var s=${donneesSures(s)};try{var film=globalThis.LeoAnimation.jouerDans(document.getElementById('dessin'),s);${s.simulation && calcul && vie ? CURSEURS : ''}}catch(e){document.getElementById('texte').open=true}})()</script>
</body></html>`;
}

// ---------- La vidéo ----------
export const VIDEO_MAX = 400 * 1024 ** 2;
const RESERVES = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;
const nomVideo = titre => { const n = String(titre || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/^[. ]+|[. ]+$/g, ''); return !n || RESERVES.test(n) ? 'Animation de Léo' : n; };
const genreVideo = b => (b.length >= 12 && b.toString('latin1', 4, 8) === 'ftyp' ? '.mp4' : b.length >= 4 && b.readUInt32BE(0) === 0x1a45dfa3 ? '.webm' : null);
// Les octets bruts, au fil de l'eau (jamais 400 Mo en mémoire), dans un fichier de passage renommé à la fin.
// L'en-tête x-marque dit quelle version la page a filmée. Le scénario a changé depuis ? La vidéo est rangée quand même, mais ne devient pas
// celle de l'animation : { …, ancien: true }. Il faut toujours qu'une version ait eu ton oui.
export async function enregistrerVideo(id, req, { max = VIDEO_MAX } = {}) {
  const a = lire(id), dite = String(req.headers?.['x-marque'] || '').trim(), filmee = dite || marqueDe(a.scenario);
  if (a.scenario.etat !== 'valide' && !(filmee !== marqueDe(a.scenario) && a.validees?.includes(filmee))) throw new Refus('Valide d’abord le scénario.');
  const trop = 'Cette vidéo est trop grosse (400 Mo au plus).';
  if (Number(req.headers?.['content-length']) > max) { req.resume?.(); throw new Refus(trop); }
  const { dossierStudio } = await import('../studio.mjs'), { nomLibre } = await import('../annuler.mjs'), d = dossierStudio(), passage = join(d, `.leo-${id}-${randomUUID().slice(0, 8)}.partiel`);
  let out = null, panne = null, tete = Buffer.alloc(0), taille = 0, ext = null;
  const ecrire = async b => { if (panne) throw panne; if (!out.write(b)) { const c = new AbortController(); try { await Promise.race([once(out, 'drain', { signal: c.signal }), once(out, 'close', { signal: c.signal })]); } finally { c.abort(); } } if (panne) throw panne; };
  try {
    // destroyOnReturn : sans lui, s'arrêter de lire coupe la connexion, et la page ne verrait jamais pourquoi c'est refusé.
    for await (const c of req.iterator ? req.iterator({ destroyOnReturn: false }) : req) {
      const b = Buffer.isBuffer(c) ? c : Buffer.from(c); taille += b.length; if (taille > max) throw new Refus(trop);
      if (out) { await ecrire(b); continue; }
      tete = Buffer.concat([tete, b]); if (tete.length < 12) continue;
      ext = genreVideo(tete); if (!ext) break;
      out = createWriteStream(passage, { flags: 'wx' }); out.on('error', e => { panne = e; }); await ecrire(tete);
    }
    if (!out) throw new Refus(taille ? 'Ce fichier n’est pas une vidéo que je sais ranger.' : 'La vidéo est vide.');
    if (req.complete === false) throw new Refus('La vidéo n’est pas arrivée en entier. Recommence.');
    await new Promise((ok, ko) => { out.once('error', ko); out.end(ok); }); if (panne) throw panne;
    const chemin = nomLibre(join(d, nomVideo(a.scenario.titre) + ext)); remplacer(passage, chemin);
    const video = { chemin, nom: parse(chemin).base, taille: statSync(chemin).size }, b = lire(id);
    if (marqueDe(b.scenario) !== filmee) return { ...video, ancien: true };
    b.video = video; sauver(b); return video;
  } catch (e) {
    req.resume?.(); out?.destroy(); if (out && !out.closed) await once(out, 'close').catch(() => {}); try { unlinkSync(passage); } catch { /* jamais écrit */ }
    throw e instanceof Refus ? e : new Refus(e?.code === 'ENOSPC' ? 'Il n’y a plus de place sur ton disque pour cette vidéo.' : 'Je n’ai pas réussi à enregistrer la vidéo. Recommence.');
  }
}

// ---------- Les demandes de la page ----------
export async function router(req, u, json, corps, brut = null) {
  const [, , , id, action] = u.pathname.split('/'), m = req.method;
  if (id === 'voix') { let V; try { V = await import('./voix.mjs'); } catch { return json(503, { erreur: 'La voix n’est pas disponible pour l’instant.' }); } return V.route(req, u, json, corps, brut); }
  if (!id) return json(404, { erreur: 'Introuvable' });
  const lireCorps = async () => { try { const b = await corps(req); return b && typeof b === 'object' ? b : {}; } catch { throw new Refus('Demande illisible.'); } };
  try {
    if (!action) return m === 'GET' ? json(200, vue(lire(id))) : json(405, { erreur: 'Méthode refusée' });
    if (!['modifier', 'hypotheses', 'valider', 'refaire', 'video'].includes(action)) return json(404, { erreur: 'Action inconnue' });
    if (m !== 'POST') return json(405, { erreur: 'Méthode refusée' });
    if (action === 'modifier') return json(200, modifier(id, await lireCorps()));
    if (action === 'hypotheses') return json(200, await changerHypotheses(id, await lireCorps()));
    if (action === 'valider') return json(200, await valider(id));
    if (action === 'refaire') return json(200, await refaire(id));
    return json(200, await enregistrerVideo(id, req));
  } catch (e) {
    if (e instanceof Refus) return json(e.message === INCONNUE ? 404 : 400, { erreur: e.message });
    const { noterErreur } = await import('../journal.mjs'); noterErreur('animation', e, { details: { etape: action || 'lire' } });
    return json(500, { erreur: 'Je n’y suis pas arrivé cette fois. Recommence dans un instant.' });
  }
}
