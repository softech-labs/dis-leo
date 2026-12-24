// Garde-fous contre les erreurs qui ont déjà cassé des PR (voir AGENTS.md, section 6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lignes, lireDepot, cheminsRisques, enCommun, verdict } from '../scripts/verifier-avant-pr.mjs';

const RACINE = fileURLToPath(new URL('..', import.meta.url));

// Tous les scripts Windows du dépôt, où qu'ils soient (pas seulement installateur/).
function scriptsWindows(dossier = RACINE) {
  const trouves = [];
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const chemin = join(dossier, e.name);
    if (e.isDirectory()) trouves.push(...scriptsWindows(chemin));
    else if (/\.(ps1|cmd|bat)$/i.test(e.name)) trouves.push(chemin);
  }
  return trouves;
}

test('scripts Windows (tout le dépôt) : aucun guillemet ni apostrophe typographique — PowerShell les prend pour des guillemets (PR n° 11)', () => {
  const scripts = scriptsWindows();
  assert.ok(scripts.length >= 5, 'les scripts Windows sont bien trouvés');
  for (const f of scripts) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /[\u2018-\u201F]/, `${relative(RACINE, f)} : guillemet ou apostrophe typographique (’ ‘ “ ”)`);
  }
});

test('scripts .ps1 (tout le dépôt) : avec des accents, ils sont enregistrés avec BOM (sinon Windows PowerShell 5.1 les abîme)', () => {
  for (const f of scriptsWindows().filter(f => f.endsWith('.ps1'))) {
    const octets = readFileSync(f);
    if (octets.every(o => o < 0x80)) continue;
    assert.ok(octets[0] === 0xef && octets[1] === 0xbb && octets[2] === 0xbf, `${relative(RACINE, f)} : accents sans BOM`);
  }
});

test('npm run verifier existe et lance le script de vérification avant PR', () => {
  const pkg = JSON.parse(readFileSync(join(RACINE, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.verifier, 'node scripts/verifier-avant-pr.mjs');
});

test('verifier : jamais de shell (shell: true) ni de commande qui modifie le dépôt', () => {
  const code = readFileSync(join(RACINE, 'scripts', 'verifier-avant-pr.mjs'), 'utf8');
  assert.doesNotMatch(code, /shell\s*:\s*true/);
  for (const interdit of ["'push'", "'commit'", "'reset'", "'checkout'", "'rebase'", "'merge',"]) {
    assert.ok(!code.includes(interdit), `aucun git ${interdit}`);
  }
});

test('lireDepot : adresses https et ssh, sinon null', () => {
  assert.equal(lireDepot('https://github.com/softech-labs/dis-leo.git'), 'softech-labs/dis-leo');
  assert.equal(lireDepot('https://github.com/softech-labs/dis-leo'), 'softech-labs/dis-leo');
  assert.equal(lireDepot('git@github.com:softech-labs/dis-leo.git\n'), 'softech-labs/dis-leo');
  assert.equal(lireDepot('http://127.0.0.1:1234/git/softech-labs/dis-leo'), null);
  assert.equal(lireDepot(''), null);
  assert.equal(lireDepot(undefined), null);
});

test('lignes : retire les vides et les fins de ligne Windows', () => {
  assert.deepEqual(lignes('a\r\n\r\nb\n  c  \n'), ['a', 'b', 'c']);
  assert.deepEqual(lignes(null), []);
});

test('cheminsRisques : repère un chemin à la Linux ajouté dans un test (PR n° 5), pas ailleurs', () => {
  const q = "'"; // les chemins d'exemple sont assemblés ici pour ne pas se signaler eux-mêmes
  const diff = [
    '+++ b/test/exemple.test.mjs',
    `+  const d = ${q}/home/leo/projet${q};`,
    `+  const ok = join(tmpdir(), ${q}x${q});`,
    `-  const ancien = ${q}/tmp/vieux${q};`,
    '+++ b/src/outil.mjs',
    `+  const pasUnTest = ${q}/tmp/ici${q};`,
    '+++ b/test/autre.test.mjs',
    `+  assert.equal(f(${q}/Users/moi/a${q}), 1);`,
  ].join('\n');
  const t = cheminsRisques(diff);
  assert.equal(t.length, 2);
  assert.equal(t[0].fichier, 'test/exemple.test.mjs');
  assert.equal(t[1].fichier, 'test/autre.test.mjs');
  assert.deepEqual(cheminsRisques(''), []);
});

test('enCommun : fichiers touchés par les deux PR, sans doublon', () => {
  assert.deepEqual(enCommun(['src/a.mjs', 'README.md'], ['README.md', 'README.md', 'src/b.mjs']), ['README.md']);
  assert.deepEqual(enCommun([], ['x']), []);
});

test('verdict : tout va bien → prêt', () => {
  assert.deepEqual(verdict({}), { ok: true, bloquants: [], avertissements: [] });
});

test('verdict : retard sur main, tests rouges ou conflit → bloqué, avec la marche à suivre', () => {
  const v = verdict({ retard: 3, testsOk: false, conflits: [19] });
  assert.equal(v.ok, false);
  assert.equal(v.bloquants.length, 3);
  assert.match(v.bloquants[0], /3 commit\(s\) de retard.*git merge origin\/main/);
  assert.match(v.bloquants[2], /PR n° 19/);
});

test('verdict : fichiers en commun ou chemin à la Linux → averti mais pas bloqué (PR n° 18 et 19)', () => {
  const v = verdict({ communs: [{ numero: 18, fichiers: ['src/discussion.mjs', 'README.md'] }], chemins: [{ fichier: 'test/a.test.mjs', ligne: 'chemin' }], notes: ['hors ligne'] });
  assert.equal(v.ok, true);
  assert.equal(v.avertissements.length, 3);
  assert.match(v.avertissements[1], /PR n° 18 .*src\/discussion\.mjs.*retestée/);
  assert.match(v.avertissements[2], /path\.join/);
});

test('tests : pas de limite de temps courte sur un seul essai (PR n° 36 : une machine figée 1,1 s, un calcul de 0,2 ms jugé trop lent)', () => {
  const trouves = [];
  for (const e of readdirSync(join(RACINE, 'test')).filter(n => n.endsWith('.test.mjs'))) {
    const code = readFileSync(join(RACINE, 'test', e), 'utf8');
    for (const m of code.matchAll(/(?:Date|performance)\.now\(\)\s*-\s*[\w.]+\s*<=?\s*([\d_]+)/g)) {
      if (Number(m[1].replace(/_/g, '')) < 1500) trouves.push(`${e} : « ${m[0]} »`);
    }
  }
  assert.deepEqual(trouves, [], 'utilise dansLeTemps (test/aide-vitesse.mjs) : même limite, plusieurs essais');
});
