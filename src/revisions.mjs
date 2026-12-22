// Séance 27 : les fiches de révision de Léo, avec la répétition espacée FSRS-6.
// « On ne réinvente pas la roue » : l'algorithme est celui d'Anki (FSRS-6, projet open-spaced-repetition,
// licence MIT, https://github.com/open-spaced-repetition/ts-fsrs), porté ici en quelques lignes, sans dépendance.
// Les fiches restent sur ton PC (revisions.json dans le dossier de Léo) et s'exportent en texte importable dans Anki.
//
// Une fiche : { id, question, reponse, sujet, cree, prochaine, stabilite, difficulte, revue, fois, oublis }.
// Notes : 1 = À revoir, 2 = Difficile, 3 = Bien, 4 = Facile (comme Anki).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lireJson, ecrireJson, dossier } from './store.mjs';

const FICHIER = 'revisions.json';
const JOUR = 864e5;
const MAX_FICHES = 5000;
const court = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

// ---------- FSRS-6 (poids par défaut d'Anki / ts-fsrs) ----------
export const POIDS = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
export const RETENTION = 0.9; // chance voulue de se souvenir le jour de la révision
const w = POIDS, DECLIN = w[20], FACTEUR = Math.pow(0.9, -1 / DECLIN) - 1;
const borne = (x, a, b) => Math.min(b, Math.max(a, x));
const S_MIN = 0.001;

// Chance de se souvenir t jours après la dernière révision, pour une stabilité S.
export function rappel(t, S) { return Math.pow(1 + FACTEUR * Math.max(0, t) / S, -DECLIN); }
// Nombre de jours avant la prochaine révision (au moins 1, au plus 10 ans).
export function intervalle(S, r = RETENTION) { return borne(Math.round(S / FACTEUR * (Math.pow(r, -1 / DECLIN) - 1)), 1, 3650); }
export function stabiliteDepart(G) { return Math.max(w[G - 1], S_MIN); }
export function difficulteDepart(G) { return borne(w[4] - Math.exp(w[5] * (G - 1)) + 1, 1, 10); }
export function nouvelleDifficulte(D, G) {
  const d1 = D + (-w[6] * (G - 3)) * (10 - D) / 9; // amortissement linéaire
  return borne(w[7] * difficulteDepart(4) + (1 - w[7]) * d1, 1, 10); // retour vers la moyenne
}
export function stabiliteReussite(D, S, R, G) {
  const dur = G === 2 ? w[15] : 1, facile = G === 4 ? w[16] : 1;
  return Math.max(S * (1 + Math.exp(w[8]) * (11 - D) * Math.pow(S, -w[9]) * (Math.exp(w[10] * (1 - R)) - 1) * dur * facile), S_MIN);
}
export function stabiliteOubli(D, S, R) {
  return Math.max(Math.min(S, w[11] * Math.pow(D, -w[12]) * (Math.pow(S + 1, w[13]) - 1) * Math.exp(w[14] * (1 - R))), S_MIN);
}
// Révision le même jour (moins d'un jour après la précédente).
export function stabiliteMemeJour(S, G) { return Math.max(S * Math.exp(w[17] * (G - 3 + w[18])) * Math.pow(S, -w[19]), S_MIN); }

// L'état suivant d'une fiche après une note G (1 à 4), à la date maintenant (ms).
export function planifier(fiche, G, maintenant = Date.now()) {
  G = Number(G);
  if (![1, 2, 3, 4].includes(G)) throw new Error('Note attendue : 1 (À revoir), 2 (Difficile), 3 (Bien) ou 4 (Facile).');
  let S, D;
  if (!fiche.revue) { S = stabiliteDepart(G); D = difficulteDepart(G); }
  else {
    const t = (maintenant - Date.parse(fiche.revue)) / JOUR;
    const R = rappel(t, fiche.stabilite);
    D = nouvelleDifficulte(fiche.difficulte, G);
    if (t < 1) S = stabiliteMemeJour(fiche.stabilite, G);
    else S = G === 1 ? stabiliteOubli(fiche.difficulte, fiche.stabilite, R) : stabiliteReussite(fiche.difficulte, fiche.stabilite, R, G);
  }
  // « À revoir » : on la repose dans 10 minutes ; sinon, après l'intervalle FSRS.
  const attente = G === 1 ? 10 * 60e3 : intervalle(S) * JOUR;
  return { stabilite: S, difficulte: D, revue: new Date(maintenant).toISOString(), prochaine: new Date(maintenant + attente).toISOString(),
    fois: (fiche.fois || 0) + 1, oublis: (fiche.oublis || 0) + (G === 1 ? 1 : 0), jours: G === 1 ? 0 : intervalle(S) };
}

// ---------- Le paquet de fiches ----------
export function fiches() { const l = lireJson(FICHIER, []); return Array.isArray(l) ? l : []; }
function ecrire(l) { ecrireJson(FICHIER, l.slice(-MAX_FICHES)); }
const normal = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Ajoute des fiches ; une question déjà présente (même sujet) n'est pas doublée. Renvoie les fiches ajoutées.
export function ajouter(liste, { sujet = '', maintenant = Date.now() } = {}) {
  const l = fiches(), faites = [];
  const deja = new Set(l.map(f => normal(f.question)));
  let n = l.reduce((m, f) => Math.max(m, Number(String(f.id).replace(/\D/g, '')) || 0), 0);
  for (const x of (Array.isArray(liste) ? liste : [liste])) {
    const question = court(x?.question, 400), reponse = court(x?.reponse, 1200);
    if (question.length < 2 || !reponse || deja.has(normal(question))) continue;
    deja.add(normal(question));
    const f = { id: 'f' + (++n), question, reponse, sujet: court(x.sujet || sujet, 60), cree: new Date(maintenant).toISOString(), prochaine: new Date(maintenant).toISOString() };
    l.push(f); faites.push(f);
  }
  if (faites.length) ecrire(l);
  return faites;
}

// Les fiches à revoir maintenant (les plus en retard d'abord), éventuellement d'un sujet.
export function aReviser({ sujet, maintenant = Date.now() } = {}) {
  const s = sujet ? normal(sujet) : '';
  return fiches().filter(f => Date.parse(f.prochaine) <= maintenant && (!s || normal(f.sujet).includes(s) || normal(f.question).includes(s)))
    .sort((a, b) => Date.parse(a.prochaine) - Date.parse(b.prochaine));
}
export function fiche(id) { return fiches().find(f => f.id === id) || null; }

// Enregistre la note donnée à une fiche ; renvoie la fiche mise à jour.
export function noter(id, G, maintenant = Date.now()) {
  const l = fiches(); const k = l.findIndex(f => f.id === id);
  if (k < 0) throw new Error('Fiche introuvable.');
  l[k] = { ...l[k], ...planifier(l[k], G, maintenant) };
  delete l[k].jours;
  ecrire(l);
  return { ...l[k], jours: Math.max(0, Math.round((Date.parse(l[k].prochaine) - maintenant) / JOUR)) };
}

export function bilan(maintenant = Date.now()) {
  const l = fiches();
  const sujets = [...new Set(l.map(f => f.sujet).filter(Boolean))];
  return { total: l.length, aReviser: l.filter(f => Date.parse(f.prochaine) <= maintenant).length, sujets };
}

// « Q :: R », « Q | R », « Q = R » ou « Q ? R » : une fiche écrite en une ligne.
export function lireFiche(texte) {
  const t = String(texte || '').trim();
  let m = /^(.+?)\s*(?:::|\|)\s*(.+)$/s.exec(t) || /^(.+?\?)\s*(.+)$/s.exec(t) || /^(.+?)\s+=\s+(.+)$/s.exec(t);
  if (!m) return null;
  const question = m[1].trim(), reponse = m[2].trim().replace(/^[-:=–]\s*/, '');
  return question.length >= 2 && reponse ? { question, reponse } : null;
}

// ---------- Export Anki (texte UTF-8, import « Fichier texte ») ----------
// Format documenté par Anki : https://docs.ankiweb.net/importing/text-files.html
const champ = t => { const s = String(t ?? '').replace(/\r?\n/g, '<br>'); return /[\t"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const etiquette = t => normal(t).replace(/\s+/g, '_');
export function texteAnki(liste = fiches()) {
  const lignes = ['#separator:Tab', '#html:true', '#notetype:Basic', '#deck:Léo', '#tags column:3', '#columns:Front\tBack\tTags'];
  for (const f of liste) lignes.push([champ(f.question), champ(f.reponse), ['leo', f.sujet && etiquette(f.sujet)].filter(Boolean).join(' ')].join('\t'));
  return lignes.join('\n') + '\n';
}
// Écrit l'export dans le dossier de Léo (jamais ailleurs) et renvoie son chemin.
export function exporterAnki({ maintenant = Date.now() } = {}) {
  const l = fiches(); if (!l.length) return null;
  const dir = join(dossier(), 'exports'); mkdirSync(dir, { recursive: true });
  const chemin = join(dir, `fiches-anki-${new Date(maintenant).toISOString().slice(0, 10)}.txt`);
  const texte = texteAnki(l);
  writeFileSync(chemin, texte, 'utf8');
  return { chemin, nombre: l.length, taille: Buffer.byteLength(texte) };
}
