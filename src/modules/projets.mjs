// Organiser un projet : Léo montre une carte (ce qui bouge, ce qu'il crée), attend ton oui, puis ne fait QUE ça.
// Le plan est figé au moment où la carte est montrée : un fichier arrivé après n'est pas touché.
// Tout s'annule avec « remets comme avant » (les fichiers créés et pas modifiés depuis sont retirés aussi).
import { existsSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { deplacer, noter, nomLibre } from '../annuler.mjs';
import { dossierInterdit, phraseInterdit, estDans, contientProtege, raisonSimple } from '../garde-fous.mjs';
import { lire, planOrganiser, contenuCree, toucher, TYPES, FICHIERS_CREABLES } from '../projets.mjs';

export const besoinReseau = false;

const empreinte = texte => createHash('sha256').update(texte).digest('hex');
const memeDossier = (a, b) => estDans(a, b) && estDans(b, a);
// Seulement un élément posé directement dans le dossier du projet, avec un nom attendu.
const creationPermise = (racine, type, x) => {
  if (!x?.chemin || !estDans(racine, x.chemin) || estDans(x.chemin, racine) || !memeDossier(dirname(resolve(x.chemin)), racine)) return false;
  return x.dossier ? (TYPES[type]?.dossiers || []).includes(basename(x.chemin)) : FICHIERS_CREABLES.includes(basename(x.chemin));
};

export async function preparer({ id } = {}) {
  const p = lire(id);
  const racine = resolve(p.dossier);
  const interdit = dossierInterdit(racine);
  if (interdit) throw new Error(phraseInterdit(interdit));
  if (!existsSync(racine)) throw new Error(`Je ne trouve plus le dossier du projet (${racine}).`);
  const plan = planOrganiser(id);
  const creer = plan.manquent.map(nom => ({ chemin: join(racine, nom), dossier: !FICHIERS_CREABLES.includes(nom), nom }));
  const mouvements = [];
  for (const m of plan.mouvements) {
    let s; try { s = lstatSync(m.de); } catch { continue; }
    if (s.isFile()) mouvements.push({ de: m.de, vers: m.vers, nom: m.nom, dossier: m.dossier, taille: s.size, modif: s.mtimeMs });
  }
  if (!mouvements.length && !creer.length) return [];
  const details = [...creer.map(x => `＋ ${x.nom}${x.dossier ? '/' : ''}`), ...mouvements.map(m => `→ ${m.nom}  ⟶  ${m.dossier}/`)];
  return [{
    cle: `projets:${p.id}:${Date.now()}`, // une nouvelle demande = une nouvelle carte (l'ancienne est retirée par proposer)
    titre: `Organiser le projet « ${p.nom} »`,
    resume: `${mouvements.length ? `Je range ${mouvements.length} fichier(s) dans la structure du projet` : 'Je ne déplace aucun fichier'}${creer.length ? `${mouvements.length ? ' et ' : ', '}je crée ${creer.length} élément(s) qui manquent` : ''}. ${plan.note ? plan.note + ' ' : ''}Rien n’est supprimé ni écrasé. Dis « remets comme avant » et tout revient.`,
    details,
    donnees: { racine, projetId: p.id, mouvements, creer: creer.map(({ chemin, dossier }) => ({ chemin, dossier })) },
  }];
}

// Retire les anciennes cartes de ce projet, puis en montre une nouvelle (plan à jour). Renvoie la carte, ou null si tout est rangé.
export async function proposer(id) {
  const { cartes, majCarte } = await import('../store.mjs');
  for (const c of cartes().filter(c => c.module === 'projets' && ['attente', 'plus-tard'].includes(c.statut) && c.donnees?.projetId === id)) {
    majCarte(c.id, { statut: 'efface', resultat: { message: 'Remplacée par une carte plus récente.' } });
  }
  const { preparer: preparerModule } = await import('../moteur.mjs');
  const r = await preparerModule('projets', { id });
  return r.ajoutees[0] || null;
}

export function encoreValable(c) {
  const { racine, projetId, mouvements = [], creer = [] } = c.donnees || {};
  let p; try { p = lire(projetId); } catch { return false; }
  if (!memeDossier(p.dossier, racine)) return false;
  return mouvements.some(m => existsSync(m.de)) || creer.some(x => !existsSync(x.chemin));
}

// options : { deplacer } pour les tests (simuler un fichier ouvert…).
export async function agir(carte, { deplacer: bouger = deplacer } = {}) {
  const { racine, projetId, mouvements = [], creer = [] } = carte.donnees || {};
  const interdit = dossierInterdit(racine);
  if (interdit) throw new Error(phraseInterdit(interdit)); // revérifié après le oui
  let p; try { p = lire(projetId); } catch { throw new Error('Ce projet n’existe plus dans Léo : je ne touche à rien.'); }
  if (!memeDossier(p.dossier, racine)) throw new Error('Le projet ne pointe plus sur ce dossier : je ne touche à rien. Redis « organise le projet » pour une carte à jour.');
  if (!existsSync(racine)) throw new Error(`Je ne trouve plus le dossier du projet (${racine}).`);
  const fait = [], crees = [], nonDeplaces = [];
  try {
    // 1. Ce qui manque (dossiers d'abord, puis README/PLAN/.gitignore) : jamais par-dessus un élément existant.
    for (const x of [...creer].sort((a, b) => Number(!a.dossier) - Number(!b.dossier))) {
      if (!creationPermise(racine, p.type, x) || dossierInterdit(x.chemin)) { nonDeplaces.push({ chemin: x.chemin || '?', raison: 'hors du projet ou non prévu' }); continue; }
      if (existsSync(x.chemin)) continue;
      try {
        if (x.dossier) { mkdirSync(x.chemin); crees.push({ chemin: x.chemin, dossier: true }); }
        else { const texte = contenuCree(p, basename(x.chemin)); writeFileSync(x.chemin, texte, { flag: 'wx' }); crees.push({ chemin: x.chemin, empreinte: empreinte(texte) }); }
      } catch (e) { nonDeplaces.push({ chemin: x.chemin, raison: raisonSimple(e) }); }
    }
    // 2. Les déplacements montrés sur la carte, et rien d'autre.
    for (const m of mouvements) {
      const { de, vers } = m;
      const dedans = de && vers && estDans(racine, de) && estDans(racine, vers) && !estDans(de, racine) && !estDans(de, vers);
      if (!dedans || dossierInterdit(de) || dossierInterdit(vers) || contientProtege(de)) { nonDeplaces.push({ chemin: de || '?', raison: 'hors du projet ou protégé' }); continue; }
      let s; try { s = lstatSync(de); } catch { continue; } // disparu depuis la carte : on saute
      if (!s.isFile() || (m.taille !== undefined && s.size !== m.taille) || (m.modif !== undefined && s.mtimeMs !== m.modif)) { nonDeplaces.push({ chemin: de, raison: 'modifié depuis la carte' }); continue; }
      try {
        const parent = dirname(vers);
        if (!existsSync(parent)) { mkdirSync(parent, { recursive: true }); crees.push({ chemin: parent, dossier: true }); }
        const dest = nomLibre(vers); // n'écrase jamais
        await bouger(de, dest);
        fait.push({ de, vers: dest });
      } catch (e) { nonDeplaces.push({ chemin: de, raison: raisonSimple(e) }); }
    }
  } finally { noter(carte.titre, fait, racine, { crees }); } // toujours noté : ce qui a bougé ou a été créé peut être défait
  toucher(projetId);
  const base = `${fait.length} fichier(s) rangé(s)${crees.length ? `, ${crees.length} élément(s) créé(s)` : ''}.${fait.length || crees.length ? ' Dis « remets comme avant » pour tout remettre.' : ''}`;
  if (!nonDeplaces.length) return { message: base };
  const nom = c => String(c).split(/[\\/]/).pop();
  const liste = nonDeplaces.slice(0, 3).map(n => `« ${nom(n.chemin)} » (${n.raison})`).join(', ');
  return { message: `${base} ${nonDeplaces.length} non traité(s) : ${liste}${nonDeplaces.length > 3 ? '…' : ''}.`, nonDeplaces, aVerifier: true };
}
