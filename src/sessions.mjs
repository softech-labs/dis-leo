// Les discussions de Léo, rangées par session comme dans ChatGPT ou Claude, mais avec une vraie continuité :
//  - chaque session garde ses messages (sans clé ni mot de passe) et un résumé tenu à jour ;
//  - avant de répondre, Léo relit la session en cours ET les résumés des anciennes sessions qui parlent du même sujet.
//    Tu n'as donc jamais à lui réexpliquer un travail.
// Tout reste sur ta machine, dans ~/.disleo/sessions.
import { mkdirSync, readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync, rmSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { dossier, remplacer } from './store.mjs';
import { masquer } from './memoire.mjs';
import { surUneLigne } from './lignes.mjs';
import { normaliser } from './comprendre.mjs';
import { dossierSain, toutesFiches } from './dossier.mjs';
import { MAX_SOURCES_ACTU, imageSure, noterImage } from './sources.mjs';

const rep = () => { const d = join(dossier(), 'sessions'); mkdirSync(d, { recursive: true }); return d; };
const lire = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } };
const ecrire = (f, v) => { const t = `${f}.${process.pid}.tmp`; writeFileSync(t, JSON.stringify(v, null, 1)); remplacer(t, f); };
const INDEX = () => join(rep(), 'index.json');
const fichier = id => { if (!/^[\w-]{6,40}$/.test(String(id))) throw new Error('Session inconnue.'); return join(rep(), id + '.json'); };
const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const VIDES = new Set('le la les un une des de du et ou au aux en je tu il on me te se ce ca que qui pour pas ne plus mon ma mes ton ta tes est sont avec dans sur par fait faire veux peux moi toi leo oui non bien tout tous cette ces son sa ses'.split(' '));
let projets = null; import('./projets.mjs').then(m => { projets = m; }).catch(() => {});
export const projetDe = id => { try { return lireSession(id).projet || null; } catch { return null; } };
const mots = t => [...new Set(normaliser(String(t || '')).filter(m => m.length > 2 && !VIDES.has(m)))];

function index() { return lire(INDEX(), { courante: null, liste: [] }); }
function sauverIndex(i) { ecrire(INDEX(), i); }

export function liste() { const i = index(); return { courante: i.courante, liste: [...i.liste].sort((a, b) => (b.epingle ? 1 : 0) - (a.epingle ? 1 : 0) || b.maj.localeCompare(a.maj)) }; }
// activer : false pour une discussion qui ne doit pas devenir celle du tableau (la popup du navigateur a la sienne).
// origine : 'navigateur' pour la discussion de la popup ; son titre commence alors par « Navigateur · ».
export const PREFIXE_NAVIGATEUR = 'Navigateur · ';
export function creer({ projet = null, activer = true, origine = null } = {}) {
  const i = index(); const t = new Date().toISOString();
  const nav = origine === 'navigateur';
  const s = { id: randomUUID().slice(0, 13), titre: (nav ? PREFIXE_NAVIGATEUR : '') + 'Nouvelle discussion', cree: t, maj: t, n: 0, resume: '', projet, ...(nav ? { origine: 'navigateur' } : {}) };
  ecrire(fichier(s.id), { ...s, messages: [] });
  i.liste.push(s); if (activer) i.courante = s.id; sauverIndex(i); return s;
}
export function lireSession(id) {
  const f = fichier(id); if (!existsSync(f)) throw new Error('Cette discussion n’existe plus.');
  const s = lire(f, null);
  // Les images d'aperçu des sources de cette discussion redeviennent montrables (route /api/apercu, liste blanche).
  for (const m of s?.messages || []) for (const x of [...(m?.sources || []), ...(m?.dossier?.sources || []), ...toutesFiches(m?.dossier)]) if (x?.image) noterImage(x.image);
  return s;
}
export function activer(id) { const s = lireSession(id); const i = index(); i.courante = s.id; sauverIndex(i); return s; }
export function courante() { const i = index(); return i.courante && existsSync(fichier(i.courante)) ? i.courante : null; }
// La discussion « en cours » d'une réponse. Pour la page, c'est la courante du tableau. Pour la popup du navigateur,
// c'est SA discussion : repondre() fait tourner toute la réponse dans avecDiscussion(id, …), et chaque parcours
// (artefact, projet, mission, mémoire relue) prend enCours() au lieu de courante(). La courante du tableau
// n'est alors ni lue ni changée. Hors d'avecDiscussion, enCours() = courante() : rien ne change pour la page.
const EN_COURS = new AsyncLocalStorage();
export function avecDiscussion(id, fn) { return EN_COURS.run({ session: id }, fn); }
export function enCours() { const c = EN_COURS.getStore(); return c ? c.session : courante(); }
// Vrai pendant une réponse de la popup : une nouvelle discussion se crée alors sans devenir celle du tableau.
export const horsTableau = () => !!EN_COURS.getStore();
// La réponse a ouvert une autre discussion (« crée le projet X » depuis la popup) : la suite vise celle-là.
export function changerEnCours(id) { const c = EN_COURS.getStore(); if (c) c.session = id; }
// Options d'une discussion créée par un parcours : jamais activée depuis la popup, et marquée « navigateur ».
export const optionsNouvelle = () => horsTableau() ? { activer: false, origine: 'navigateur' } : {};
export function renommer(id, titre) {
  const t = court(titre, 60); if (!t) throw new Error('Donne un titre.');
  const s = lireSession(id); s.titre = t; s.titreManuel = true; ecrire(fichier(id), s); majIndex(s); return s;
}
export function epingler(id, oui = true) { const s = lireSession(id); s.epingle = !!oui; ecrire(fichier(id), s); majIndex(s); return s; }
// Les dessins animés de cette discussion (animation/atelier.mjs) partent avec elle : le scénario en préparation et les sons fabriqués pour lui.
// Restent, comme pour le reste : le fichier rangé (un artefact, avec sa corbeille à lui) et les vidéos de Vidéos › Léo Studio.
function supprimerAnimations(id) {
  const vrai = d => { try { return lstatSync(d).isDirectory(); } catch { return false; } }, d = join(dossier(), 'animations'), sons = join(dossier(), 'pieces', 'animations'); if (!vrai(d)) return;
  for (const n of readdirSync(d)) {
    const a = /^([\w-]{12})\.json$/.exec(n)?.[1]; if (!a || lire(join(d, n), null)?.session !== id) continue;
    try { if (vrai(join(dossier(), 'pieces')) && vrai(sons)) rmSync(join(sons, a), { recursive: true, force: true }); } catch { /* un son encore en lecture */ }
    try { unlinkSync(join(d, n)); } catch { /* encore ouvert */ }
  }
}
export function supprimer(id) {
  const f = fichier(id); if (existsSync(f)) unlinkSync(f); supprimerAnimations(id);
  const i = index(); i.liste = i.liste.filter(x => x.id !== id); if (i.courante === id) i.courante = null; sauverIndex(i);
}
function majIndex(s) {
  const i = index(); const e = { id: s.id, titre: s.titre, cree: s.cree, maj: s.maj, n: s.messages.length, resume: s.resume || '', epingle: !!s.epingle, projet: s.projet || null, ...(s.origine ? { origine: s.origine } : {}) };
  const k = i.liste.findIndex(x => x.id === s.id); if (k < 0) i.liste.push(e); else i.liste[k] = e; sauverIndex(i);
}
// Un titre lisible à partir de la première demande : « je cherche mon CV » → « Chercher mon CV ».
export function titreDe(texte) {
  let t = court(masquer(texte), 80).replace(/^(salut|bonjour|bonsoir|hello|coucou|hey)[ ,!.]*(l[ée]o)?[ ,!.]*/i, '').replace(/^(l[ée]o|stp|s'il te pla[iî]t)[ ,]*/i, '').replace(/[?!.]+$/, '');
  if (/^\[cl[ée] masqu[ée]e\]$/.test(t)) return 'Branchement d’un cerveau';
  if (t.length < 3) return 'Discussion du ' + new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  return court(t.charAt(0).toUpperCase() + t.slice(1), 48);
}

// Séance 29 : ce qui est tiré d'un document ne repart JAMAIS avec l'historique (un cerveau en ligne pourrait le recevoir).
// À la place, le cerveau lit cette phrase. À utiliser partout où des messages passés sont donnés à un cerveau.
export const motPrive = r => `(réponse tirée ${r?.lecture?.documents?.length ? `du document ${r.lecture.documents.map(d => `« ${court(d.nom, 60)} »`).join(', ')}` : 'd’un document'}, gardée sur le PC)`;
export const texteSortant = m => (m?.prive ? motPrive(m) : m?.texte || '');

export function ajouter(id, qui, texte, extra = {}) {
  const s = lireSession(id);
  const deToi = qui === 'moi' && masquer(String(texte ?? '').trim()), plat = deToi && surUneLigne(deToi);
  const m = { qui, texte: court(deToi === false ? masquer(texte) : plat, 6000), quand: new Date().toISOString() };
  // Ton message sur plusieurs lignes : texte (une ligne) sert à Léo, lignes sert à te le remontrer tel que tu l'as écrit.
  if (deToi && plat !== deToi) m.lignes = deToi.replace(/\r\n?|[\v\f\u0085\u2028\u2029]/g, '\n').slice(0, 6000);
  if (extra.pieces?.length) m.pieces = extra.pieces.map(p => ({ id: p.id, nom: p.nom, type: p.type, taille: p.taille, chemin: p.chemin }));
  if (extra.fichiers?.length) m.fichiers = extra.fichiers.slice(0, 8);
  if (extra.artefact) m.artefact = extra.artefact;
  if (extra.carte) m.carte = extra.carte;
  if (extra.relance) m.relance = court(String(extra.relance), 120); // séance 28 : le bouton unique de « Je refais ? » (un « oui » tapé vaut un clic)
  // Une recherche qu'on peut reprendre (approfondie.mjs, sens.mjs) : ta question, et l'autre sens d'un mot à deux sens.
  if (extra.reprise?.question) m.reprise = { question: court(masquer(String(extra.reprise.question)), 300), ...(extra.reprise.sujet ? { sujet: court(masquer(String(extra.reprise.sujet)), 160) } : {}), ...(extra.reprise.autre ? { autre: court(String(extra.reprise.autre), 120) } : {}), ...(extra.reprise.echec ? { echec: true } : {}) };
  if (extra.carteVue) m.carteVue = extra.carteVue; // carte affichée sans être présentée (voir conversation.mjs)
  // Un petit résumé de la carte présentée, pour revoir la bulle dans l'historique : son titre et son module, rien d'autre.
  if (extra.carteResume) m.carteResume = { titre: court(masquer(String(extra.carteResume.titre || '')), 120), nomModule: court(String(extra.carteResume.nomModule || ''), 40) };
  // Les sources déjà vérifiées par sources.mjs : seulement des liens http(s), 5 au plus (une réponse d'actualité en cite 5), pour les revoir au rechargement.
  if (Array.isArray(extra.sources) && extra.sources.length) m.sources = extra.sources.filter(x => /^https?:\/\//i.test(String(x?.url || ''))).slice(0, MAX_SOURCES_ACTU).map(x => ({ n: x.n, titre: court(String(x.titre || ''), 140), url: String(x.url).slice(0, 2000), site: court(String(x.site || ''), 80), ...(imageSure(x.image) ? { image: imageSure(x.image) } : {}) }));
  // Le dossier d'une recherche approfondie : borné et nettoyé (dossierSain), pour le revoir au rechargement.
  if (extra.dossier) { const d = dossierSain(extra.dossier); if (d?.groupes.length) m.dossier = d; }
  // Séance 29 : une réponse tirée d'un document (prive), les lignes du document montrées dessous, et où il a été lu.
  if (extra.prive) m.prive = true;
  if (Array.isArray(extra.extraits) && extra.extraits.length) m.extraits = extra.extraits.slice(0, 6).map(x => ({ doc: court(String(x.doc || ''), 120), lieu: court(String(x.lieu || ''), 160), texte: court(masquer(String(x.texte || '')), 240), ...(x.chemin ? { chemin: String(x.chemin) } : {}), ...(Number(x.page) ? { page: Number(x.page) } : {}) }));
  if (extra.lecture?.documents) m.lecture = { ou: extra.lecture.ou === 'en-ligne' ? 'en-ligne' : 'pc', ...(extra.lecture.service ? { service: court(String(extra.lecture.service), 120) } : {}), documents: extra.lecture.documents.slice(0, 5).map(x => ({ nom: court(String(x.nom || ''), 120) })) };
  // Le dessin animé proposé sous ce message (animation/atelier.mjs) : son numéro seulement, la page demande le reste.
  if (/^[\w-]{12}$/.test(String(extra.animation?.id || ''))) m.animation = { id: String(extra.animation.id) };
  if (extra.confirmerTout) m.confirmerTout = extra.confirmerTout; // ce message pose la question « Tout accepter »
  s.messages.push(m); s.maj = m.quand;
  if (qui === 'moi' && !s.titreManuel && s.messages.filter(x => x.qui === 'moi').length === 1) {
    const t = titreDe(texte || m.pieces?.[0]?.nom || '');
    s.titre = s.origine === 'navigateur' ? court(PREFIXE_NAVIGATEUR + t, 60) : t;
  }
  s.resume = resumer(s);
  ecrire(fichier(id), s); majIndex(s); return m;
}

// La carte dont Léo parle dans cette discussion (et une confirmation « Tout accepter » en attente).
export function conversation(id) { try { return lireSession(id).conversation || {}; } catch { return {}; } }
export function majConversation(id, patch) {
  try {
    const s = lireSession(id); const c = { ...(s.conversation || {}), ...patch };
    for (const k of Object.keys(c)) if (c[k] == null) delete c[k];
    s.conversation = c; ecrire(fichier(id), s); return c;
  } catch { return {}; }
}

// Résumé gratuit (sans IA) : le sujet, les demandes clés, ce que Léo a fait, ce qui reste ouvert.
// Un cerveau branché peut le réécrire mieux (resumerAvecIA), mais Léo n'en dépend jamais.
export function resumer(s) {
  if (s.resumeIA && s.resumeIA.n >= s.messages.length - 4) return s.resumeIA.texte;
  const moi = s.messages.filter(m => m.qui === 'moi' && m.texte.length > 6);
  if (!moi.length) return '';
  const freq = {}; for (const m of moi) for (const w of mots(m.texte)) freq[w] = (freq[w] || 0) + 1;
  const sujets = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  const cles = [moi[0], ...moi.slice(1).filter(m => m.texte.length > 40).slice(-3)].map(m => court(m.texte, 120));
  const pieces = s.messages.flatMap(m => m.pieces || []).map(p => p.nom).slice(-4);
  const fait = s.messages.filter(m => m.qui === 'lion' && !m.prive && /^(c.?est fait|j.?ai (rang|trouv|mis|branch|cr[ée]|ajout|renomm))/i.test(m.texte)).slice(-3).map(m => court(m.texte, 110));
  return court([`Sujets : ${sujets.join(', ')}.`, `Demandes : ${[...new Set(cles)].join(' / ')}.`, pieces.length ? `Fichiers joints : ${pieces.join(', ')}.` : '', fait.length ? `Déjà fait : ${fait.join(' / ')}.` : ''].filter(Boolean).join(' '), 700);
}
export async function resumerAvecIA(id, rediger) {
  const s = lireSession(id); if (s.messages.length < 6) return null;
  const fil = s.messages.slice(-30).map(m => `${m.qui === 'moi' ? 'Lui' : 'Léo'} : ${court(texteSortant(m), 300)}`).join('\n');
  const t = await rediger(`Résume cette discussion en 4 lignes maximum, en français, pour qu'un assistant puisse reprendre le travail sans rien redemander : le but, les décisions prises, ce qui est fait, ce qui reste à faire. Pas de phrase d'introduction.\n\n${fil}`, { repli: null, memoire: false, critique: false, tache: 'resume' });
  if (!t) return null;
  // Pendant que le cerveau écrivait, tu as pu continuer, renommer ou supprimer cette discussion : on la relit, et on n'y change que le résumé.
  let m; try { m = lireSession(id); } catch { return null; }
  m.resumeIA = { texte: court(masquer(t), 700), n: s.messages.length }; m.resume = m.resumeIA.texte; ecrire(fichier(id), m); majIndex(m); return m.resume;
}

// Recherche dans toutes les discussions (titre, résumé, messages).
export function rechercher(q, max = 8) {
  const k = mots(q); if (!k.length) return [];
  const out = [];
  for (const e of index().liste) {
    const s = lire(fichier(e.id), null); if (!s) continue;
    const texte = e.titre + ' ' + (s.resume || '') + ' ' + s.messages.map(m => m.texte).join(' ');
    const m = new Set(mots(texte)); const score = k.filter(x => m.has(x)).length;
    if (score) out.push({ id: e.id, titre: e.titre, maj: e.maj, resume: s.resume, score: score + (mots(e.titre).some(x => k.includes(x)) ? 2 : 0) });
  }
  return out.sort((a, b) => b.score - a.score || b.maj.localeCompare(a.maj)).slice(0, max);
}

// Ce que Léo relit avant de répondre : la session en cours (résumé + derniers échanges)
// et les anciennes sessions qui parlent du même sujet. Compact pour économiser les jetons.
export function contexteSession(tache = '', id = enCours(), { max = 1400, sansDerniers = false } = {}) {
  let txt = '';
  if (id) {
    try {
      const s = lireSession(id);
      if (s.projet && projets) { const c = projets.contexte(s.projet); if (c) { txt += c; max += c.length; } }
      if (s.resume && s.messages.length > 8) txt += `Résumé de cette discussion : ${s.resume}\n`;
      const derniers = sansDerniers ? [] : s.messages.slice(-8);
      if (derniers.length) txt += 'Derniers échanges :\n' + derniers.map(m => `- ${m.qui === 'moi' ? 'Lui' : 'Léo'} : ${court(texteSortant(m), 200)}${m.pieces?.length ? ` [fichiers : ${m.pieces.map(p => p.nom).join(', ')}]` : ''}`).join('\n') + '\n';
    } catch {}
  }
  const liees = rechercher(tache, 4).filter(x => x.id !== id && x.resume).slice(0, 2);
  if (liees.length) txt += 'Travaux d’avant sur le même sujet :\n' + liees.map(x => `- « ${x.titre} » (${x.maj.slice(0, 10)}) : ${court(x.resume, 260)}`).join('\n') + '\n';
  return txt.slice(0, max);
}
export function dernierEchange(id = enCours()) {
  try { const m = lireSession(id).messages; const moi = [...m].reverse().find(x => x.qui === 'moi'); const leo = [...m].reverse().find(x => x.qui === 'lion'); return { moi, leo }; } catch { return {}; }
}
export function toutes() { return readdirSync(rep()).filter(f => f.endsWith('.json') && f !== 'index.json').length; }
