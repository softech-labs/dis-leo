// L'entraîneur de Léo : il regarde chaque échange, note ce qui a raté, en tire une leçon, la vérifie, et montre les progrès.
//  - avant()  : la phrase est débarrassée des politesses, précisée avec ce que tu as déjà appris à Léo, ou comprise comme une correction ;
//  - apres()  : la réponse est jugée par des signes fixes ; un raté devient une question à rejouer ;
//  - une leçon n'est gardée que si l'examen (les mêmes questions, avant et après) n'est pas moins bon.
// Tout est dans entraineur.json, dans le dossier de Léo, sur ton PC. Rien ne part en ligne.
// Sécurité : une leçon ne sort que de TES mots tapés. Les réponses tirées d'une page web ou d'un document ne sont ni
// recopiées ni apprises. Mots de passe, clés et cartes sont masqués avant d'écrire.
import { randomUUID } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { lireJson, ecrireJson, config } from '../store.mjs';
import { masquer } from '../memoire.mjs';
import { normaliser, comprendre } from '../comprendre.mjs';
import { regarder, plainteSeule, estCorrection, lireReponse, memeQuestion, NIE } from './observer.mjs';
import { tirerLecon, preciser } from './lecons.mjs';
import { ressemblance, lireTri } from './tri.mjs';
import { BUTS } from './buts.mjs';
import { famille } from './familles.mjs';

const FICHIER = 'entraineur.json', MAX = { erreurs: 120, lecons: 200, exemples: 400, historique: 40 };
const court = (t, n) => { t = masquer(String(t || '')).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const ici = n => new URL(n, import.meta.url);
const vide = () => ({ pause: false, erreurs: [], lecons: [], exemples: [], historique: [] });
export const lire = () => ({ ...vide(), ...lireJson(FICHIER, {}) });
export const garder = d => { d.erreurs = d.erreurs.slice(0, MAX.erreurs); d.lecons = d.lecons.filter((l, i) => l.etat === 'active' || i < 40).slice(0, MAX.lecons); d.exemples = d.exemples.slice(0, MAX.exemples); d.historique = d.historique.slice(-MAX.historique); ecrireJson(FICHIER, d); return d; };
export const actif = () => process.env.LEO_ENTRAINEUR !== '0' && !lire().pause;
const id = () => randomUUID().slice(0, 8), jour = () => new Date().toISOString();

// ---------- Lire la phrase ----------
const SALUT = String.raw`(?:bonjour|bonsoir|salut|coucou|hello|bjr|bsr|slt|hey)`;
const DEBUT = new RegExp(String.raw`^\s*(?:${SALUT}\s*)?(?:(?:cher|dis)\s+)?(?:l[ée]o)?(?:\s*(?:madame|monsieur|à toi|a toi))?\s*[,.!:]*\s+`, 'iu');
const FIN = /[\s,.!;]*(?:(?:s['’ ]?il (?:te|vous) pla[iî]t|stp|svp|merci(?: (?:d['’ ]avance|beaucoup|bien|[àa] toi|l[ée]o))?|bonne journ[ée]e|cordialement)[\s,.!]*)+$/iu;
// « Bonjour Léo, trie mes mails, s'il te plaît. Merci d'avance » → « trie mes mails ». Une salutation seule reste une salutation.
export function epurer(texte) {
  const t = String(texte || '').trim(); let s = t;
  if (new RegExp(`^\\s*${SALUT}(?![\\p{L}])`, 'iu').test(s)) s = s.replace(DEBUT, '');
  s = s.replace(FIN, x => (/\?/.test(x) ? ' ?' : ''));
  return normaliser(s).length >= 2 && s.length >= 6 ? s.trim() : t;
}
// « J'ai 70 ans, je débute. Range mes fichiers » → « Range mes fichiers » : la phrase qui demande (la dernière, si le début raconte).
const SEUL = /^\s*(?:coucou|salut|bonjour|bonsoir|merci|super|parfait|annule)[\s!.]*$/iu;
export function noyau(texte) {
  const s = epurer(texte), p = s.split(/(?<=[.!?…])\s+/).filter(x => x.trim());
  if (p.length < 2) return s;
  const raconte = /^\s*(?:je suis|j['’]ai \d+ ans|j['’]ai un (?:petit )?(?:probl[èe]me|souci)|je d[ée]bute|je ne (?:m['’]y |suis )|voil[àa]|mon probl[èe]me|je m['’]appelle|moi c['’]est|bon)(?![\p{L}])/iu;
  const reste = p.filter((x, i) => i === p.length - 1 || !raconte.test(x)).join(' ');
  return normaliser(reste).length >= 2 || SEUL.test(reste) ? reste : s;
}

// ---------- Le tri appris ----------
let tri = null;
export function deviner(texte) {
  try { tri ??= lireTri(JSON.parse(readFileSync(ici('./tri-appris.json'), 'utf8'))); } catch { return null; }
  // Une longue phrase raconte souvent autre chose autour de la demande : chaque phrase est lue seule aussi, la plus claire gagne.
  let d = tri(noyau(texte));
  const phrases = epurer(texte).split(/(?<=[.!?…])\s+/).filter(x => x.length >= 12);
  if (phrases.length > 1) for (const x of phrases.slice(0, 8)) { const e = tri(x); if (e && e.but !== 'question' && e.sur > (d?.sur ?? 0)) d = e; }
  // Les tâches ménagères, « j'ai plein de tâches », « lesquelles me conseilles-tu » : ce ne sont pas celles de Léo.
  return d?.but === 'taches' && /(?<![\p{L}])(?:m[ée]nag[èe]res?|conseill\p{L}*|j['’]ai (?:une|plein|beaucoup|trop|tellement|encore)(?![\p{L}]))/iu.test(texte) ? null : d;
}
// Avec un cerveau : ce que le tri a reconnu lui est soufflé, comme un indice. C'est lui qui décide.
export function souffler(texte, actions = []) { if (!actif()) return null; const d = deviner(texte); return d && d.sur >= 0.6 && actions.some(a => a.id === d.but) ? d.but : null; }
export { NIE };
// Le cerveau du PC vient de rester muet (trop lent) : pendant dix minutes, une demande courte et très claire n'attend plus
// deux minutes de plus. Le cerveau garde la première place dès qu'il répond, et pour tout le reste.
let muetDepuis = 0;
export const cerveauMuet = oui => { muetDepuis = oui ? Date.now() : 0; };
export function sansAttendre(texte) {
  if (!actif() || Date.now() - muetDepuis > 600_000) return null;
  const n = noyau(texte), mots = n.split(/\s+/).length; if (mots < 2 || mots > 16 || /(?<![\p{L}])(?:et|puis|ensuite|sauf|mais|sinon|si)(?![\p{L}])/iu.test(n)) return null;
  const d = deviner(texte), b = d && BUTS[d.but]; return d?.sur >= 0.85 && b?.action === 1 ? d : null;
}
// Une demande simple que Léo reconnaît presque à coup sûr : elle passe avant le cerveau et avant les règles qui réagissent à un seul mot
// (un métier, « comment », un nom d'outil). Sur 594 phrases jamais apprises, ce tri s'est trompé 4 fois sur 255 à ce niveau de confiance.
// Une négation, une condition ou deux demandes à la fois : ce n'est plus simple, les autres décident.
export const CERTAIN = 0.85;
const COMPLIQUE = /(?<![\p{L}])(?:et|puis|ensuite|sauf|mais|sinon|si|quand|pas|jamais|sans)(?![\p{L}])/iu;
export function certain(texte, { debut = false } = {}) {
  if (!actif()) return null;
  const fam = famille(noyau(texte), { debut }) || famille(texte, { debut }); if (fam) return { but: fam, famille: true, sur: 0.97, tete: [{ but: fam, sur: 0.97 }] };
  const n = noyau(texte), mots = n.split(/\s+/).length; if (mots < 2 || mots > 16) return null;
  const d = deviner(n); if (questionDuMonde(n, d)) return { ...d, but: 'question' };
  return d?.sur >= CERTAIN && !COMPLIQUE.test(n) && !PRUDENCE[d.but] && d.but !== 'victime' ? d : null;
}
// « Pourquoi le ciel est bleu en plein jour ? » : ni toi, ni Léo, ni ton ordinateur. « plein » ne parle pas de ton disque.
const INTERROGE = /^\s*(?:pourquoi|comment|quel(?:le)?s?|qui|combien|c.?est quoi|qu.?est.ce qu|quand|depuis quand)(?![\p{L}])/iu;
const PAS_LE_MONDE = /(?<![\p{L}])(?:m(?:on|a|es|oi)|t(?:on|a|es|oi|u)|nos?|notre|vos?|votre|vous|je|j['’]|me|te|l[ée]o|ici|discussion|ordi\p{L}*|pc|windows|applis?|applications?|logiciels?|programmes?|fichiers?|dossiers?|documents?|disque|mails?|agents?|[ée]quipe|routines?|rappels?|t[âa]ches?|projets?|ia|cerveaux?|mcp|skills?|navigateur|extension|zapier|linkedin|outils?|jetons?|place|espace|stockage|photos?|vid[ée]os?|factures?|contrats?|emplois?|stages?|boulot|taf|offres?|cv|lettres?|profil|wifi)(?![\p{L}])/iu;
function questionDuMonde(n, d) { return INTERROGE.test(n) && !PAS_LE_MONDE.test(n) && (!d || d.but === 'question' || d.sur < 0.5); }
// Quand il hésite sur une longue phrase : les demandes les plus probables, en boutons (« Tu penses plutôt à… »).
export function hesiter(texte, regle = null) {
  if (!actif() || normaliser(noyau(texte)).length < 12) return null;
  const d = deviner(texte); if (!d || d.but === 'question' || d.sur >= SEUIL || regle?.meilleure?.id === d.but) return null;
  return d.tete.filter(x => x.but !== 'question' && x.sur > 0.04).slice(0, 3).map(x => x.but);
}
export const SEUIL = 0.55; // réglé sur les questions écrites par des personnes simulées (eval/foule)
// Ce que veut la phrase, seulement si c'est assez sûr. regle : ce que le trieur d'avant a compris (comprendre.mjs).
// Une règle sûre d'elle garde la main, sauf si le tri appris l'est nettement plus. Les mots passe-partout (« aide-moi »,
// « merci », « point », « moi ») ne suffisent pas à la rendre sûre.
const VAGUES = new Set(['aide', 'capacites', 'merci', 'salut', 'attente', 'profil', 'boutique', 'atelier']);
// Refuser ou écrire dans le carnet demande d'en être plus sûr.
const PRUDENCE = { payer: 0.7, nuire: 0.75, retenir: 0.7 };
const cedeALaRegle = (c, d) => c?.certitude === 'sur' && c.meilleure.id !== d.but && d.sur < (VAGUES.has(c.meilleure.id) ? SEUIL : 0.8);
export function butAppris(texte, regle = null) {
  if (!actif()) return null;
  const d = deviner(texte); if (!d || d.sur < (PRUDENCE[d.but] || SEUIL)) return null;
  return cedeALaRegle(regle, d) ? null : d;
}

// « supprime mes vieux mails » et « ne supprime pas mes vieux mails » se ressemblent, et veulent dire le contraire.
const nie = t => /(?<![\p{L}])(?:pas|jamais|surtout pas|ne|n['’])(?![\p{L}])/iu.test(t);

// ---------- Avant la réponse ----------
// Renvoie { message, but?, lecon?, reponse? }. message : la phrase que Léo doit traiter.
export function avant(message, { dernier = [], attend = null } = {}) {
  const brut = String(message || ''), d = lire();
  if (!actif() || !brut.trim()) return { message: brut };
  if (!d.debut) { d.debut = jour(); garder(d); } // dès maintenant il regarde en direct : le rattrapage s'arrête ici
  const moi = dernier.filter(m => m.qui === 'moi' && m.texte && !plainteSeule(m.texte)), avantMoi = moi.at(-1)?.texte;
  // « c'est pas bon » tout seul : Léo reconnaît l'erreur et demande ce que tu voulais, sans jargon.
  if (plainteSeule(brut) && avantMoi) {
    const e = noterErreur({ type: 'plainte', question: avantMoi, dit: 'Tu m’as dit que ce n’était pas bon.' });
    return { message: brut, erreur: e.id, reponse: { texte: `D’accord, je me suis trompé et je le note. Tu m’avais demandé : « ${court(avantMoi, 140)} ». Dis-moi avec d’autres mots ce que tu voulais, et je recommence.`, humeur: 'desole', attendCorrection: e.id } };
  }
  const corrige = estCorrection(brut) && avantMoi ? avantMoi : null;
  const enAttente = attend && d.erreurs.find(e => e.id === attend && e.etat === 'a-apprendre');
  if (corrige || enAttente) {
    const question = enAttente?.question || corrige, l = tirerLecon(question, brut);
    // Après « dis-moi ce que tu voulais », tu peux aussi être passé à autre chose : on n'apprend une action que si c'est une vraie correction.
    if (l && (corrige || l.type === 'sens' || ressemblance(question, brut) > 0.12)) {
      const e = enAttente || noterErreur({ type: 'correction', question, dit: 'Tu m’as corrigé.' }), g = apprendre(l, { erreur: e.id });
      if (g.etat === 'active') {
        if (l.type === 'sens') return { message: preciser(question, [g]).texte, lecon: g, corrige: true };
        if (l.type === 'phrase') return { message: question, but: l.but, lecon: g, corrige: true };
        return { message: brut, lecon: g, corrige: true };
      }
    }
    if (enAttente) return { message: epurer(brut) };
  }
  const actives = d.lecons.filter(l => l.etat === 'active');
  const dite = actives.filter(l => l.type === 'phrase' && nie(l.phrase) === nie(brut)).map(l => ({ l, s: memeQuestion(l.phrase, brut) ? 1 : ressemblance(l.phrase, brut) })).sort((a, b) => b.s - a.s)[0];
  if (dite?.s >= 0.85) return { message: epurer(brut), but: dite.l.but, lecon: dite.l };
  const p = preciser(epurer(brut), actives);
  return { message: p.texte, ...(p.faits.length ? { lecon: p.faits[0] } : {}) };
}

// ---------- Après la réponse ----------
export function apres({ message, r, lu = {}, dernier = [] }) {
  if (!actif() || !r) return r;
  const prive = !!(r.prive || r.extraits || r.lecture);
  if (lu.reponse) return r;
  // Une correction déjà apprise est rejouée : c'est la question précisée qui compte, pas la correction elle-même.
  const appris = !!lu.lecon && !lu.lecon.dite && !!lu.message && lu.corrige;
  const v = regarder({ message: appris ? lu.message : message, reponse: r, avant: dernier }), { rate } = v, precedent = appris ? null : v.precedent;
  // Une question restée sans réponse à cause d'une panne, redemandée et enfin réussie : réparée, pas ratée.
  const etaitPanne = precedent?.type === 'repetee' && lire().erreurs.some(e => e.etat === 'a-rejouer' && memeQuestion(e.question, message));
  if (precedent && precedent.type !== 'correction' && !etaitPanne && !prive) noterErreur(precedent);
  if (rate && !prive) { noterErreur({ ...rate, question: appris ? lu.message : message }); return appris ? direAppris(r, lu.lecon) : r; }
  // Une bonne réponse à une question ratée avant : elle est réparée.
  const d = lire(); let change = false;
  for (const e of d.erreurs) if (['a-apprendre', 'a-rejouer', 'apprise'].includes(e.etat) && memeQuestion(e.question, message) && (!precedent || etaitPanne)) { e.etat = 'reparee'; e.repare = jour(); change = true; }
  // Son cerveau ou internet est revenu : il propose de reprendre la dernière question restée sans réponse, une seule fois.
  const reprise = !r.choix?.length && !r.carte && !r.formulaire && (r.comprisPar === 'cerveau' || r.sources?.length) && d.erreurs.find(e => e.etat === 'a-rejouer' && !e.proposee && Date.now() - Date.parse(e.quand) < 3 * 864e5);
  if (reprise) { reprise.proposee = true; change = true; r = { ...r, texte: `${r.texte}\n\nAu fait, tout à l’heure je n’avais pas pu répondre à « ${court(reprise.question, 120)} ». Je réessaie ?`, choix: [reprise.question] }; }
  if (change) garder(d);
  return appris ? direAppris(r, lu.lecon) : r;
}
const direAppris = (r, l) => ({ ...r, texte: `${r.texte}\n\n(${l.type === 'consigne' ? 'Je retiens ce que tu m’as dit' : `J’ai retenu : ${l.texte.charAt(0).toLowerCase()}${l.texte.slice(1).replace(/\.$/, '')}`}.)` });

export function noterErreur({ type, question, dit, panne = false }) {
  const d = lire(), q = court(question, 300);
  let e = d.erreurs.find(x => memeQuestion(x.question, q) || x.question === q);
  if (e) { e.fois = (e.fois || 1) + 1; e.quand = jour(); if (e.etat === 'reparee' || e.etat === 'apprise') e.etat = panne ? 'a-rejouer' : 'a-apprendre'; if (type === 'plainte' || type === 'correction') { e.type = type; e.dit = dit; if (e.etat === 'a-rejouer') e.etat = 'a-apprendre'; } d.erreurs = [e, ...d.erreurs.filter(x => x !== e)]; }
  else d.erreurs.unshift(e = { id: id(), type, question: q, dit, quand: jour(), etat: panne ? 'a-rejouer' : 'a-apprendre', fois: 1 });
  garder(d); return e;
}

// ---------- L'examen ----------
// Les mêmes questions, avant et après : celles du dépôt (jamais apprises) et tes propres corrections. Instantané, sans cerveau.
let questions = null;
const base = () => { if (!questions) { questions = []; try { if (existsSync(ici('./examen.json'))) questions = JSON.parse(readFileSync(ici('./examen.json'), 'utf8')); } catch { /* sans questions de base */ } } return questions; };
function comprendreAvec(phrase, lecons, avecTri = true) {
  const act = lecons.filter(l => l.etat === 'active'), dite = act.find(l => l.type === 'phrase' && nie(l.phrase) === nie(phrase) && (memeQuestion(l.phrase, phrase) || ressemblance(l.phrase, phrase) >= 0.85));
  if (dite) return { but: dite.but, texte: phrase };
  const t = avecTri ? preciser(epurer(phrase), act).texte : phrase, c = comprendre(t), d = avecTri ? deviner(t) : null;
  const garde = d && d.sur >= (PRUDENCE[d.but] || SEUIL) && !cedeALaRegle(c, d);
  return { but: garde ? d.but : c.certitude === 'faible' ? 'question' : c.meilleure.id === 'aide' ? 'capacites' : c.meilleure.id, texte: t };
}
export function examiner(lecons = lire().lecons, { avecTri = true } = {}) {
  const l = lire().lecons, q = [...base().map(x => ({ ...x })), ...l.filter(x => x.type === 'phrase' && x.etat !== 'retiree').map(x => ({ phrase: x.phrase, but: x.but })), ...l.filter(x => x.type === 'sens' && x.etat !== 'retiree').map(x => ({ phrase: x.question, contient: x.sens }))];
  let ok = 0; const rates = [];
  for (const x of q) { const v = comprendreAvec(x.phrase, lecons, avecTri), bon = x.contient ? normaliser(v.texte).join(' ').includes(normaliser(x.contient).join(' ')) : v.but === x.but; if (bon) ok++; else rates.push(x.phrase); }
  return { ok, total: q.length, rates };
}

// Apprendre : la leçon est essayée, puis gardée seulement si l'examen n'est pas moins bon qu'avant.
export function apprendre(l, { erreur = null } = {}) {
  const d = lire();
  const meme = d.lecons.find(x => x.type === l.type && (l.type === 'sens' ? x.mot === l.mot : memeQuestion(x.question, l.question)));
  const n = { id: meme?.id || id(), etat: 'active', quand: jour(), pourquoi: 'Tu me l’as dit.', ...l, texte: court(l.texte, 300), question: court(l.question, 300) };
  for (const k of ['phrase', 'consigne', 'sens']) if (n[k]) n[k] = court(n[k], 300);
  const autres = d.lecons.filter(x => x !== meme);
  const sansLui = examiner(d.lecons).rates, avecLui = examiner([n, ...autres]).rates;
  const casse = avecLui.filter(p => !sansLui.includes(p));
  if (casse.length) { n.etat = 'retiree'; n.pourquoi = `Avec elle, je comprenais moins bien « ${court(casse[0], 80)} ». Je ne la garde pas.`; }
  // Une leçon refusée ne remplace jamais celle qui marchait.
  if (casse.length && meme?.etat === 'active') { noterExamen('Leçon refusée'); return n; }
  d.lecons = [n, ...autres];
  const e = erreur && d.erreurs.find(x => x.id === erreur); if (e) { e.lecon = n.id; if (n.etat === 'active') e.etat = 'apprise'; }
  garder(d);
  if (n.type === 'consigne' && n.etat === 'active') import('../memoire.mjs').then(M => M.ajouterLecon(n.texte, { source: 'correction' })).catch(() => {}); // relue par le cerveau avant chaque réponse
  noterExamen(n.etat === 'active' ? n.texte : 'Leçon refusée');
  return n;
}
export function noterExamen(note = '') {
  const d = lire(), x = examiner(d.lecons); d.historique.push({ quand: jour(), ok: x.ok, total: x.total, note: court(note, 120) }); garder(d); return x;
}

// ---------- Ton avis (les pouces) ----------
// Jamais un exemple : une réponse privée, tirée d'un document ou du web, ni une simple carte.
export const horsExemple = r => !!(r.prive || r.extraits || r.lecture || r.sources?.length || r.dossier || r.carte);
// Mot pour mot la même question. memeQuestion est trop large ici : elle confond « 17 fois 6 » et « 17 fois 8 ».
const nette = t => t.toLowerCase().replace(/[’`]/g, "'").replace(/[\s.!?…]+$/, ''), identique = (a, b) => nette(a) === nette(b);
// La bonne réponse que tu as écrite devient un exemple à valider. Celui qui attendait pour la même question est remplacé
// (nouveau numéro : un « Oui » donné à l'ancien texte ne vaut pas pour le nouveau). Un exemple déjà accepté ne bouge pas.
function corriger(question, bonne, reponse) {
  if (!reponse || question.length < 2) return 'Je ne retrouve plus ma réponse dans la discussion : je ne garde pas la tienne comme exemple.';
  if (horsExemple(reponse)) return 'Je ne garde pas ta bonne réponse comme exemple : la mienne était privée, ou venait d’un document, du web ou d’une carte.';
  const d = lire(); d.exemples = d.exemples.filter(x => x.etat !== 'a-valider' || !identique(x.question, question));
  d.exemples.unshift({ id: id(), question, reponse: bonne, quand: jour(), etat: 'a-valider', corrige: true });
  garder(d); return 'Ta bonne réponse t’attend dans « Progrès de Léo » : je la garde seulement si tu l’acceptes.';
}
// attendu : ce que tu voulais demander → une leçon. bonneReponse : le texte que j'aurais dû écrire → un exemple. L'un, l'autre, ou les deux.
export function avis({ session, question, note, attendu, erreurId, bonneReponse } = {}, { reponse = null } = {}) {
  question = court(question, 300);
  const bonne = note === 'pas-bien' && typeof bonneReponse === 'string' ? masquer(bonneReponse).trim().slice(0, 4000) : '';
  if (bonne) {
    if ((bonne.replace(/\[[^\]]*masqué[^\]]*\]/g, '').match(/\p{L}/gu) || []).length < 20) throw new Error('Écris une bonne réponse un peu plus longue : au moins 20 lettres.');
    const r = String(attendu || '').trim() ? avis({ question, note, attendu, erreurId }) : erreurId ? { texte: 'C’est noté.', erreur: { id: erreurId } } : avis({ question, note });
    return { ...r, texte: `${r.texte} ${corriger(question, bonne, reponse)}` };
  }
  if (erreurId || (note === 'pas-bien' && attendu)) {
    const d = lire(), e = erreurId ? d.erreurs.find(x => x.id === erreurId) : noterErreur({ type: 'plainte', question, dit: 'Tu m’as dit que ce n’était pas bon.' });
    if (!e) throw new Error('Je ne retrouve plus cette question.');
    if (String(attendu || '').trim().length < 3) throw new Error('Dis-moi en quelques mots ce que tu voulais.');
    const l = tirerLecon(e.question, attendu); if (!l) throw new Error('Dis-le-moi avec une phrase un peu plus longue.');
    const g = apprendre(l, { erreur: e.id });
    return { texte: g.etat === 'active' ? `C’est retenu. ${g.texte} Redemande-le-moi quand tu veux.` : g.pourquoi, lecon: g, erreur: { id: e.id } };
  }
  if (question.length < 2) throw new Error('Je ne sais pas de quelle question tu parles.');
  if (note === 'pas-bien') { const e = noterErreur({ type: 'plainte', question, dit: 'Tu m’as dit que ce n’était pas bon.' }); return { texte: 'C’est noté.', erreur: { id: e.id } }; }
  if (note !== 'bien') throw new Error('Dis-moi si c’était bien ou pas.');
  const d = lire(); for (const e of d.erreurs) if (memeQuestion(e.question, question)) e.etat = 'reparee';
  const bon = reponse && !horsExemple(reponse) && String(reponse.texte || '').length > 20 && !lireReponse(reponse);
  if (bon && !d.exemples.some(x => memeQuestion(x.question, question))) d.exemples.unshift({ id: id(), question, reponse: masquer(String(reponse.texte)).slice(0, 4000), quand: jour(), etat: 'a-valider' });
  garder(d); return { texte: 'Merci, je continue comme ça.', erreur: null };
}
export function decider(quoi, b = {}) {
  const d = lire(), trouver = l => { const x = l.find(y => y.id === b.id); if (!x) throw new Error('Je ne retrouve plus cette ligne.'); return x; };
  if (quoi === 'erreur') trouver(d.erreurs).etat = 'ignoree';
  else if (quoi === 'lecon') { const l = trouver(d.lecons); l.etat = b.action === 'remettre' ? 'active' : 'retiree'; l.pourquoi = b.action === 'remettre' ? 'Tu l’as remise.' : 'Tu l’as retirée.'; }
  else if (quoi === 'exemple') { const x = trouver(d.exemples); if (b.decision === 'oui') { x.etat = 'accepte'; if (typeof b.reponse === 'string' && b.reponse.trim()) x.reponse = masquer(b.reponse).slice(0, 4000);
      if (x.corrige) d.exemples = d.exemples.filter(y => y === x || y.etat !== 'accepte' || !identique(y.question, x.question)); } // ton oui remplace l'ancien : jamais deux réponses pour une question
    else d.exemples = d.exemples.filter(y => y !== x); }
  else if (quoi === 'pause') d.pause = b.pause === true;
  garder(d); if (quoi === 'lecon') noterExamen(b.action === 'remettre' ? 'Leçon remise' : 'Leçon retirée');
  return etat();
}

// ---------- Rattrapage : les ratés des derniers jours ----------
// La première fois, il relit tes discussions récentes (sur ton PC) et note ce qui avait raté.
export async function rattraper({ jours = 14 } = {}) {
  const d = lire(); if (d.rattrape) return 0;
  d.rattrape = jour(); garder(d); let n = 0;
  try {
    const S = await import('../sessions.mjs'), depuis = Date.now() - jours * 864e5;
    for (const s of S.liste().liste.filter(x => Date.parse(x.maj) >= depuis).slice(0, 40).reverse()) {
      const m = S.lireSession(s.id).messages.slice(-60);
      for (let i = 0; i + 1 < m.length; i++) {
        if (d.debut && m[i].quand >= d.debut) break; // déjà vu en direct
        if (m[i].qui !== 'moi' || m[i + 1].qui !== 'lion' || m[i].pieces?.length || m[i + 1].prive) continue;
        const v = regarder({ message: m[i].texte, reponse: m[i + 1], avant: m.slice(0, i), maintenant: Date.parse(m[i].quand) });
        if (v.rate && !plainteSeule(m[i].texte)) { noterErreur({ ...v.rate, question: m[i].texte }); n++; }
        if (v.precedent) { noterErreur(v.precedent); n++; }
      }
    }
  } catch { /* discussions illisibles : il commence à zéro */ }
  return n;
}

// ---------- Ce que montre la page « Progrès de Léo » ----------
export const EXEMPLES_VISES = 50;
export function etat() {
  const d = lire(), x = examiner(d.lecons), sans = examiner([], { avecTri: false });
  const vivantes = d.erreurs.filter(e => e.etat !== 'ignoree'), reparees = vivantes.filter(e => e.etat === 'reparee' || e.etat === 'apprise').length, actives = d.lecons.filter(l => l.etat === 'active');
  const reste = vivantes.length - reparees;
  return { pause: d.pause, enCours: null,
    resume: d.pause ? 'Je suis en pause : je n’apprends rien en ce moment.' : !vivantes.length ? 'Rien de raté pour l’instant. Parle-moi, je progresse en t’écoutant.' : `J’ai noté ${vivantes.length} raté${vivantes.length > 1 ? 's' : ''}, ${reparees ? `${reparees} ${reparees > 1 ? 'sont réglés' : 'est réglé'}` : 'aucun n’est encore réglé'}${reste ? `. Dis-moi ce que tu voulais pour ${reste > 1 ? 'les autres' : 'celui qui reste'}.` : '.'}`,
    compteurs: { erreurs: vivantes.length, reparees, lecons: actives.length, exemples: d.exemples.filter(e => e.etat === 'accepte').length },
    examen: x.total ? { avant: { ok: sans.ok, total: sans.total }, maintenant: { ok: x.ok, total: x.total }, quand: d.historique.at(-1)?.quand || jour(), historique: d.historique.slice(-12) } : null,
    erreurs: d.erreurs.filter(e => e.etat !== 'ignoree').slice(0, 30).map(e => ({ id: e.id, question: e.question, probleme: e.dit + (e.fois > 1 ? ` (${e.fois} fois)` : ''), quand: e.quand, etat: e.etat, lecon: d.lecons.find(l => l.id === e.lecon)?.texte })),
    lecons: d.lecons.map(l => ({ id: l.id, type: l.type, texte: l.texte, etat: l.etat, pourquoi: l.pourquoi, quand: l.quand })),
    aValider: d.exemples.filter(e => e.etat === 'a-valider').slice(0, 20).map(({ id, question, reponse, corrige }) => ({ id, question, reponse, ...(corrige ? { corrige, remplace: d.exemples.some(y => y.etat === 'accepte' && identique(y.question, question)) } : {}) })),
    acceptes: d.exemples.filter(e => e.etat === 'accepte').map(({ id, question, reponse, corrige }) => ({ id, question, reponse: court(reponse, 240), ...(corrige ? { corrige } : {}) })),
    exemples: { acceptes: d.exemples.filter(e => e.etat === 'accepte').length, vises: EXEMPLES_VISES } };
}
export { BUTS };
