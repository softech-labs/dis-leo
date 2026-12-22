#!/usr/bin/env node
// Vérification avant d'ouvrir (ou de mettre à jour) une PR : `npm run verifier`.
// Elle attrape les erreurs qui ont déjà cassé des PR de Dis Léo :
//   1. une branche en retard sur main (la CI teste alors autre chose que ce qu'on croit) ;
//   2. des tests en échec ;
//   3. un conflit avec une autre PR ouverte, ou des fichiers en commun (deux séances en parallèle) ;
//   4. des chemins écrits « à la Linux » dans les tests (ils cassent sous Windows).
// Zéro dépendance. Aucune commande passée par un shell. Rien n'est envoyé ; ton code n'est pas modifié
// (seul « git fetch » met à jour la copie locale de main et des autres PR).
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';

// Lignes non vides d'une sortie de commande.
export function lignes(texte) {
  return String(texte ?? '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}

// « propriétaire/dépôt » depuis l'adresse du remote (https ou ssh), sinon null.
export function lireDepot(url) {
  const m = String(url ?? '').trim().match(/github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i);
  return m ? `${m[1]}/${m[2]}` : null;
}

// Chemins écrits « à la Linux » dans les lignes AJOUTÉES aux tests (diff -U0).
// Ces chemins n'existent pas sous Windows : la PR n° 5 a cassé comme ça.
const CHEMIN_LINUX = /['"`]\/(?:home|tmp|Users|var|etc|root|mnt)\//;
export function cheminsRisques(diff) {
  const trouves = [];
  let fichier = null;
  for (const ligne of String(diff ?? '').split(/\r?\n/)) {
    if (ligne.startsWith('+++ ')) { fichier = ligne.replace(/^\+\+\+ (?:b\/)?/, ''); continue; }
    if (!fichier || !/^test\//.test(fichier)) continue;
    if (ligne.startsWith('+') && CHEMIN_LINUX.test(ligne)) trouves.push({ fichier, ligne: ligne.slice(1).trim().slice(0, 120) });
  }
  return trouves;
}

// Fichiers touchés à la fois par cette branche et par une autre PR.
export function enCommun(miens, autres) {
  const a = new Set(miens);
  return [...new Set(autres)].filter(f => a.has(f));
}

// Le verdict : ce qui bloque (à corriger avant la PR) et ce qui est à surveiller.
export function verdict({ retard = 0, testsOk = true, conflits = [], communs = [], chemins = [], notes = [] } = {}) {
  const bloquants = [];
  const avertissements = [...notes];
  if (retard > 0) bloquants.push(`Ta branche a ${retard} commit(s) de retard sur main : lance « git merge origin/main », puis relance « npm run verifier ».`);
  if (!testsOk) bloquants.push('Des tests échouent : corrige-les avant d’ouvrir la PR (100 % des tests doivent passer).');
  for (const n of conflits) bloquants.push(`Conflit avec la PR n° ${n} : il faut qu’une des deux soit fusionnée d’abord, puis mettre l’autre à jour avec main.`);
  for (const { numero, fichiers } of communs) {
    avertissements.push(`Fichiers en commun avec la PR n° ${numero} (${fichiers.slice(0, 5).join(', ')}${fichiers.length > 5 ? '…' : ''}) : pas de conflit aujourd’hui, mais celle qui est fusionnée en second doit être remise à jour avec main et retestée.`);
  }
  for (const { fichier, ligne } of chemins) {
    avertissements.push(`${fichier} : chemin écrit à la Linux (« ${ligne} ») — sous Windows il n’existe pas. Utilise path.join, os.tmpdir() ou mkdtemp.`);
  }
  return { ok: bloquants.length === 0, bloquants, avertissements };
}

function git(args, options = {}) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options });
}

function essayer(fn, repli) {
  try { return fn(); } catch { return repli; }
}

// Les PR ouvertes, via l'outil « gh » s'il est installé et connecté ; sinon null.
function prOuvertes(depot) {
  if (!depot) return null;
  const sortie = essayer(() => execFileSync('gh', ['api', `repos/${depot}/pulls?state=open&per_page=100`, '--jq', '.[] | "\\(.number) \\(.head.ref)"'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }), null);
  if (sortie === null) return null;
  return lignes(sortie).map(l => { const [numero, branche] = l.split(' '); return { numero: Number(numero), branche }; });
}

function principal() {
  const base = process.env.DISLEO_BASE || 'origin/main';
  const notes = [];

  const branche = essayer(() => git(['rev-parse', '--abbrev-ref', 'HEAD']).trim(), '');
  if (branche === 'main') {
    console.log('✗ Tu es sur main : travaille sur une branche (voir AGENTS.md, section 1).');
    process.exit(1);
  }

  // 1. À jour avec main ?
  if (essayer(() => { git(['fetch', '-q', 'origin', 'main']); return true; }, false) === false) {
    notes.push('Je n’ai pas pu récupérer main (hors ligne ?) : le retard sur main n’est pas vérifié.');
  }
  const retard = Number(essayer(() => git(['rev-list', '--count', `HEAD..${base}`]).trim(), '0')) || 0;
  const miens = lignes(essayer(() => git(['diff', '--name-only', `${base}...HEAD`]), ''));

  // 2. Les tests, tous (comme « npm test », sans passer par un shell).
  console.log('… Je lance tous les tests (npm test).');
  const tests = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'test/*.test.mjs'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const testsOk = tests.status === 0;
  // On ne montre que les tests en échec (pas les centaines de tests qui passent).
  if (!testsOk) for (const l of lignes(tests.stdout).filter(l => /^not ok\b/.test(l))) console.log(`  ✗ ${l.replace(/^not ok \d+ - /, '')}`);
  if (tests.error) notes.push(`Les tests n’ont pas pu être lancés : ${tests.error.message}`);

  // 3. Les autres PR ouvertes : conflit ? fichiers en commun ?
  const conflits = [];
  const communs = [];
  const depot = lireDepot(essayer(() => git(['remote', 'get-url', 'origin']), ''));
  const prs = prOuvertes(depot);
  if (prs === null) {
    notes.push('Je n’ai pas pu lister les PR ouvertes (outil « gh » absent ou non connecté) : regarde à la main si une autre PR touche les mêmes fichiers.');
  } else {
    for (const { numero, branche: sa } of prs) {
      if (sa === branche) continue;
      const tete = essayer(() => { git(['fetch', '-q', 'origin', `pull/${numero}/head`]); return git(['rev-parse', 'FETCH_HEAD']).trim(); }, null);
      if (!tete) { notes.push(`PR n° ${numero} : impossible de la récupérer, non vérifiée.`); continue; }
      const communsIci = enCommun(miens, lignes(essayer(() => git(['diff', '--name-only', `${base}...${tete}`]), '')));
      if (communsIci.length === 0) continue;
      const essai = spawnSync('git', ['merge-tree', '--write-tree', '--name-only', 'HEAD', tete], { encoding: 'utf8' });
      if (essai.status === 1) conflits.push(numero);
      else {
        if (essai.status !== 0) notes.push(`PR n° ${numero} : je n’ai pas pu tester le conflit (git trop ancien ?).`);
        communs.push({ numero, fichiers: communsIci });
      }
    }
  }

  // 4. Chemins « à la Linux » ajoutés dans les tests.
  const chemins = cheminsRisques(essayer(() => git(['diff', '-U0', `${base}...HEAD`, '--', 'test/'], { maxBuffer: 64 * 1024 * 1024 }), ''));

  const v = verdict({ retard, testsOk, conflits, communs, chemins, notes });
  console.log('');
  for (const b of v.bloquants) console.log(`✗ ${b}`);
  for (const a of v.avertissements) console.log(`! ${a}`);
  console.log(v.ok ? '✓ Prêt pour la PR.' : '✗ Pas encore prêt : corrige les points marqués ✗.');
  process.exit(v.ok ? 0 : 1);
}

// Lancé directement (pas importé par un test). realpathSync : le dépôt peut être dans un dossier lié.
if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) principal();
