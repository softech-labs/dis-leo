// Séance 27 : les fiches de révision de Léo, avec la répétition espacée FSRS-6.
// « On ne réinvente pas la roue » : l'algorithme est celui d'Anki (FSRS-6, projet open-spaced-repetition,
// licence MIT, https://github.com/open-spaced-repetition/ts-fsrs), porté ici en quelques lignes, sans dépendance.
// Les fiches restent sur ton PC (revisions.json dans le dossier de Léo) et s'exportent en texte importable dans Anki.
//
// Une fiche : { id, question, reponse, sujet, cree, prochaine, stabilite, difficulte, revue, fois, oublis }.
// Notes : 1 = À revoir, 2 = Difficile, 3 = Bien, 4 = Facile (comme Anki).
import { mkdirSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { lireJson, ecrireJson, dossier } from './store.mjs';
import { masquer } from './memoire.mjs';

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
const difficulteBrute = G => w[4] - Math.exp(w[5] * (G - 1)) + 1;
export function difficulteDepart(G) { return borne(difficulteBrute(G), 1, 10); }
export function nouvelleDifficulte(D, G) {
  const d1 = D + (-w[6] * (G - 3)) * (10 - D) / 9; // amortissement linéaire
  return borne(w[7] * difficulteBrute(4) + (1 - w[7]) * d1, 1, 10); // retour vers la moyenne (D0(4) sans borne, comme FSRS-6)
}
export function stabiliteReussite(D, S, R, G) {
  const dur = G === 2 ? w[15] : 1, facile = G === 4 ? w[16] : 1;
  return Math.max(S * (1 + Math.exp(w[8]) * (11 - D) * Math.pow(S, -w[9]) * (Math.exp(w[10] * (1 - R)) - 1) * dur * facile), S_MIN);
}
// FSRS-5/6 : après un oubli, la stabilité ne dépasse pas S / e^(w17·w18).
export function stabiliteOubli(D, S, R) {
  return Math.max(Math.min(S / Math.exp(w[17] * w[18]), w[11] * Math.pow(D, -w[12]) * (Math.pow(S + 1, w[13]) - 1) * Math.exp(w[14] * (1 - R))), S_MIN);
}
// Révision le même jour (moins d'un jour après la précédente).
// FSRS-6 : sur Bien ou Facile, la stabilité ne baisse jamais (hausse d'au moins ×1).
export function stabiliteMemeJour(S, G) {
  let hausse = Math.exp(w[17] * (G - 3 + w[18])) * Math.pow(S, -w[19]);
  if (G >= 3) hausse = Math.max(hausse, 1);
  return Math.max(S * hausse, S_MIN);
}

// L'état suivant d'une fiche après une note G (1 à 4), à la date maintenant (ms).
export function planifier(fiche, G, maintenant = Date.now()) {
  G = Number(G);
  if (![1, 2, 3, 4].includes(G)) throw new Error('Note attendue : 1 (À revoir), 2 (Difficile), 3 (Bien) ou 4 (Facile).');
  let S, D;
  // Une fiche neuve, ou abîmée à la main (date ou stabilité illisible), repart de zéro au lieu de planter.
  const valide = fiche.revue && Number.isFinite(Date.parse(fiche.revue)) && fiche.stabilite > 0 && fiche.difficulte >= 1 && fiche.difficulte <= 10;
  if (!valide) { S = stabiliteDepart(G); D = difficulteDepart(G); }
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
const estFiche = f => f && typeof f === 'object' && typeof f.id === 'string' && typeof f.question === 'string' && typeof f.reponse === 'string' && Number.isFinite(Date.parse(f.prochaine));
export function fiches() { const l = lireJson(FICHIER, []); return Array.isArray(l) ? l.filter(estFiche) : []; }
// Avant d'écrire : un revisions.json illisible (abîmé à la main, coupé) est gardé à part, jamais écrasé en silence.
function ecrire(l) {
  const f = join(dossier(), FICHIER);
  if (existsSync(f) && !Array.isArray(lireJson(FICHIER, null))) { try { copyFileSync(f, join(dossier(), `revisions-illisible-${Date.now()}.json`)); } catch {} }
  ecrireJson(FICHIER, l.slice(-MAX_FICHES));
}
// Pour les étiquettes et la recherche par sujet : lettres latines et chiffres seulement.
const normal = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Pour les doublons : la question telle quelle (casse, accents, espaces et ponctuation finale mis à part) ; « 2 × 3 » ≠ « 2 + 3 ».
const cleDoublon = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').replace(/[\s?.!]+$/, '').trim();

// Ajoute des fiches ; une question déjà présente n'est pas doublée. Une clé ou un secret collé est masqué
// avant d'être écrit sur le disque (comme les messages). Renvoie les fiches ajoutées.
export function ajouter(liste, { sujet = '', maintenant = Date.now() } = {}) {
  const l = fiches(), faites = [];
  const deja = new Set(l.map(f => cleDoublon(f.question)));
  let n = l.reduce((m, f) => Math.max(m, Number(String(f.id).replace(/\D/g, '')) || 0), 0);
  for (const x of (Array.isArray(liste) ? liste : [liste])) {
    const question = court(masquer(String(x?.question ?? '')), 400), reponse = court(masquer(String(x?.reponse ?? '')), 1200);
    if (question.length < 2 || !reponse || deja.has(cleDoublon(question))) continue;
    deja.add(cleDoublon(question));
    const f = { id: 'f' + (++n), question, reponse, sujet: court(masquer(String(x.sujet || sujet || '')), 60), cree: new Date(maintenant).toISOString(), prochaine: new Date(maintenant).toISOString() };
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
  // « :: » d'abord (une question peut contenir « | », comme « |x| »), puis « | », « ? » et « = ».
  const m = /^(.+?)\s*::\s*(.+)$/s.exec(t) || /^(.+?)\s+\|\s+(.+)$/s.exec(t) || /^(.+?\?)\s*(.+)$/s.exec(t) || /^(.+?)\s+=\s+(.+)$/s.exec(t);
  if (!m) return null;
  const question = m[1].trim(), reponse = m[2].trim(); // une réponse négative (« -5 ») garde son signe
  return question.length >= 2 && reponse ? { question, reponse } : null;
}

// ---------- Export Anki (texte UTF-8, import « Fichier texte ») ----------
// Format documenté par Anki : https://docs.ankiweb.net/importing/text-files.html
// #html:true pour les retours à la ligne (<br>) : tout le reste est échappé, aucun HTML d'une fiche n'est actif dans Anki.
const html = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const champ = t => { const s = html(t).replace(/\r?\n/g, '<br>'); return /[\t"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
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
  // Nom à la seconde, et un numéro en plus si le fichier existe déjà : un export n'en écrase jamais un autre.
  const base = `fiches-anki-${new Date(maintenant).toISOString().slice(0, 19).replace(/[T:]/g, '-')}`;
  let chemin = join(dir, `${base}.txt`);
  for (let k = 2; existsSync(chemin); k++) chemin = join(dir, `${base}-${k}.txt`);
  const texte = texteAnki(l);
  writeFileSync(chemin, texte, 'utf8');
  return { chemin, nombre: l.length, taille: Buffer.byteLength(texte) };
}
