// Organiser un projet : Léo montre une carte (ce qui bouge, ce qu'il crée), attend ton oui, puis ne fait QUE ça.
// Le plan est figé au moment où la carte est montrée : un fichier arrivé après n'est pas touché.
// Tout s'annule avec « remets comme avant » (les fichiers créés et pas modifiés depuis sont retirés aussi).
import { existsSync, lstatSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import { join, dirname, basename, resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { deplacer, noter, nomLibre } from '../annuler.mjs';
import { dossierInterdit, phraseInterdit, estDans, contientProtege, raisonSimple } from '../garde-fous.mjs';
import { lire, planOrganiser, contenuCree, toucher, TYPES, FICHIERS_CREABLES } from '../projets.mjs';

export const besoinReseau = false;

const empreinte = texte => createHash('sha256').update(texte).digest('hex');
const memeDossier = (a, b) => estDans(a, b) && estDans(b, a);
// Raccourcis (liens symboliques, jonctions Windows) : un dossier du projet qui mène ailleurs est refusé,
// sinon un fichier « rangé dans 01-Rushes/ » partirait en réalité hors du projet.
const memeTexte = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
const vrai = c => { try { return realpathSync.native(c); } catch { return null; } };
const estLien = c => { try { return lstatSync(c).isSymbolicLink(); } catch { return false; } };
const existeEnVrai = c => { try { lstatSync(c); return true; } catch { return false; } }; // même un lien cassé
// Un chemin qui existe est « fidèle » si son vrai chemin est exactement celui attendu sous le vrai dossier du projet.
const fidele = (racine, vraieRacine, chemin) => {
  const v = vrai(chemin);
  return !!v && memeTexte(v, join(vraieRacine, relative(racine, resolve(chemin)))) && !dossierInterdit(v);
};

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
  const vraieRacine = vrai(racine);
  if (!vraieRacine) throw new Error(`Je ne trouve plus le dossier du projet (${racine}).`);
  const ecartes = new Set(); // dossiers du projet qui sont des raccourcis vers ailleurs : on n'y range rien
  const creer = [];
  for (const nom of plan.manquent) {
    const chemin = join(racine, nom);
    if (existeEnVrai(chemin)) { ecartes.add(nom); continue; } // un lien cassé porte déjà ce nom
    creer.push({ chemin, dossier: !FICHIERS_CREABLES.includes(nom), nom });
  }
  const mouvements = [];
  for (const m of plan.mouvements) {
    const cible = join(racine, m.dossier);
    if (estLien(cible) || (existeEnVrai(cible) && !fidele(racine, vraieRacine, cible))) { ecartes.add(m.dossier); continue; }
    if (!fidele(racine, vraieRacine, dirname(m.de))) continue;
    let s; try { s = lstatSync(m.de); } catch { continue; }
    if (s.isFile()) mouvements.push({ de: m.de, vers: m.vers, nom: m.nom, dossier: m.dossier, taille: s.size, modif: s.mtimeMs });
  }
  const avertir = [...ecartes].map(nom => `⚠ « ${nom} » est un raccourci vers un autre dossier : je n’y touche pas.`);
  if (!mouvements.length && !creer.length) {
    if (avertir.length) throw new Error(`${avertir.join(' ')} Rien d’autre à ranger dans « ${p.nom} ». Remplace ce raccourci par un vrai dossier, puis redis « organise le projet ».`);
    return [];
  }
  const details = [...creer.map(x => `＋ ${x.nom}${x.dossier ? '/' : ''}`), ...mouvements.map(m => `→ ${m.nom}  ⟶  ${m.dossier}/`), ...avertir];
  return [{
    cle: `projets:${p.id}:${Date.now()}`, // une nouvelle demande = une nouvelle carte (l'ancienne est retirée par proposer)
    titre: `Organiser le projet « ${p.nom} »`,
    resume: `${mouvements.length ? `Je range ${mouvements.length} fichier(s) dans la structure du projet` : 'Je ne déplace aucun fichier'}${creer.length ? `${mouvements.length ? ' et ' : ', '}je crée ${creer.length} élément(s) qui manquent` : ''}. ${plan.note ? plan.note + ' ' : ''}${ecartes.size ? `Je laisse de côté ${[...ecartes].map(n => `« ${n} »`).join(', ')} : c’est un raccourci vers un autre dossier. ` : ''}Rien n’est supprimé ni écrasé. Dis « remets comme avant » et tout revient.`,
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
  const vraieRacine = vrai(racine);
  if (!vraieRacine || dossierInterdit(vraieRacine)) throw new Error(phraseInterdit(dossierInterdit(vraieRacine || racine) || 'un dossier introuvable'));
  const fait = [], crees = [], nonDeplaces = [];
  // Crée les dossiers manquants un niveau à la fois (chacun est noté pour « remets comme avant ») ;
  // un niveau qui existe déjà doit être un vrai dossier du projet, pas un raccourci vers ailleurs.
  const preparerDossier = dossier => {
    const niveaux = relative(racine, dossier).split(/[\\/]/).filter(Boolean);
    let ici = racine;
    for (const n of niveaux) {
      ici = join(ici, n);
      if (!existeEnVrai(ici)) { mkdirSync(ici); crees.push({ chemin: ici, dossier: true }); }
      if (estLien(ici) || !lstatSync(ici).isDirectory() || !fidele(racine, vraieRacine, ici)) throw Object.assign(new Error('raccourci'), { raccourci: true });
    }
  };
  try {
    // 1. Ce qui manque (dossiers d'abord, puis README/PLAN/.gitignore) : jamais par-dessus un élément existant.
    for (const x of [...creer].sort((a, b) => Number(!a.dossier) - Number(!b.dossier))) {
      if (!creationPermise(racine, p.type, x) || dossierInterdit(x.chemin)) { nonDeplaces.push({ chemin: x.chemin || '?', raison: 'hors du projet ou non prévu' }); continue; }
      if (existeEnVrai(x.chemin)) continue;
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
      // La source doit être vraiment dans le projet (pas derrière un raccourci, même sur une carte trafiquée).
      if (!fidele(racine, vraieRacine, dirname(de))) { nonDeplaces.push({ chemin: de, raison: 'derrière un raccourci vers un autre dossier' }); continue; }
      if (!s.isFile() || (m.taille !== undefined && s.size !== m.taille) || (m.modif !== undefined && s.mtimeMs !== m.modif)) { nonDeplaces.push({ chemin: de, raison: 'modifié depuis la carte' }); continue; }
      try {
        try { preparerDossier(dirname(vers)); }
        catch (e) { if (e.raccourci) { nonDeplaces.push({ chemin: de, raison: `« ${basename(dirname(vers))} » est un raccourci vers un autre dossier` }); continue; } throw e; }
        // n'écrase jamais : si la place est prise entre-temps, on prend le nom libre suivant
        let dest;
        for (let essai = 0; ; essai++) {
          dest = nomLibre(vers);
          try { await bouger(de, dest); break; } catch (e) { if (e?.code !== 'EEXIST' || essai >= 4) throw e; }
        }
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
