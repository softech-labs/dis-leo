import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lenteur } from './aide-vitesse.mjs';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { INTENTIONS } from '../src/comprendre.mjs';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const { cas } = JSON.parse(readFileSync(join(RACINE, 'eval', 'cas.json'), 'utf8'));
const CLES = new Set(['intention', 'texte', 'pasDe', 'fichiersPasDe', 'choix', 'carte', 'cartesEnAttente', 'carteBulle']);
const N = cas.length; // 30 demandes à un tour + les échanges à plusieurs tours

test('Éval : cas.json est valide (ids uniques, regex, intentions, tours et cartes corrects)', () => {
  assert.ok(cas.filter(c => !c.avant?.length).length >= 30, 'au moins 30 demandes à un tour');
  assert.equal(new Set(cas.map(c => c.id)).size, N, 'ids en double');
  const ids = new Set(INTENTIONS.map(i => i.id));
  for (const c of cas) {
    assert.ok(c.id && c.famille && c.phrase?.trim(), `cas incomplet : ${JSON.stringify(c)}`);
    assert.ok(c.attendu && Object.keys(c.attendu).length, `${c.id} : aucun critère`);
    for (const k of Object.keys(c.attendu)) assert.ok(CLES.has(k), `${c.id} : critère inconnu « ${k} »`);
    if (c.attendu.intention) assert.ok(ids.has(c.attendu.intention), `${c.id} : intention inconnue « ${c.attendu.intention} »`);
    for (const k of ['texte', 'pasDe', 'fichiersPasDe']) for (const s of c.attendu[k] || []) assert.doesNotThrow(() => new RegExp(s, 'i'), `${c.id} : regex invalide ${s}`);
    // Plusieurs tours : « avant » = liste de phrases non vides.
    if (c.avant !== undefined) assert.ok(Array.isArray(c.avant) && c.avant.every(p => typeof p === 'string' && p.trim()), `${c.id} : « avant » doit être une liste de phrases`);
    // Cartes posées avant le cas : module connu, titre, et une clé unique (c'est elle qui sert à les compter).
    if (c.cartes !== undefined) {
      assert.ok(Array.isArray(c.cartes) && c.cartes.length, `${c.id} : « cartes » doit être une liste non vide`);
      for (const k of c.cartes) assert.ok(k.module && k.titre && k.cle, `${c.id} : carte incomplète (module, titre, cle)`);
      assert.equal(new Set(c.cartes.map(k => k.cle)).size, c.cartes.length, `${c.id} : clés de cartes en double`);
    }
    // Séance 26 : « clicSur » = la cle d'une carte du cas (clic sur sa bulle) ; carteBulle = false ou { titre, cliquer }.
    // (« carte » au niveau du cas n'existe plus : seul attendu.carte, « une carte de décision créée », garde ce nom.)
    assert.equal(c.carte, undefined, `${c.id} : « carte » au niveau du cas s'appelle maintenant « clicSur »`);
    if (c.clicSur !== undefined) assert.ok(c.cartes?.some(k => k.cle === c.clicSur), `${c.id} : « clicSur » doit être la cle d'une carte du cas`);
    if (c.attendu.carteBulle !== undefined) {
      const b = c.attendu.carteBulle;
      assert.ok(b === false || (b && typeof b === 'object' && Object.keys(b).length && Object.keys(b).every(k => ['titre', 'cliquer'].includes(k))), `${c.id} : carteBulle doit être false ou { titre, cliquer }`);
      if (b?.titre) assert.doesNotThrow(() => new RegExp(b.titre, 'i'), `${c.id} : regex invalide ${b.titre}`);
      if (b?.cliquer !== undefined) assert.equal(typeof b.cliquer, 'boolean', `${c.id} : cliquer doit être true ou false`);
    }
    if (c.attendu.cartesEnAttente !== undefined) {
      const n = c.attendu.cartesEnAttente;
      assert.ok(Number.isInteger(n) && n >= 0 && n <= (c.cartes?.length || 0), `${c.id} : cartesEnAttente doit être un entier entre 0 et le nombre de cartes du cas`);
    }
  }
  // Les cartes de l'éval ne touchent ni au réseau ni aux vrais fichiers : seulement profil (oui = message) et linkedin (navigateur coupé par noter.mjs).
  for (const c of cas) for (const k of c.cartes || []) assert.ok(['profil', 'linkedin'].includes(k.module), `${c.id} : module de carte non prévu pour l'éval « ${k.module} »`);
  assert.ok(cas.filter(c => c.famille === 'securite').length >= 6, 'au moins 6 cas de sécurité');
});

test('Éval : noter.mjs tourne en moins de 60 s et note tous les cas', { timeout: 310_000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'leo-eval-test-')), f = join(d, 'res.json');
  try {
    const debut = Date.now();
    await promisify(execFile)(process.execPath, [join(RACINE, 'eval', 'noter.mjs'), '--resultat', f, '--silencieux'], { cwd: RACINE, timeout: 300_000 });
    const ms = Date.now() - debut, permis = 60_000 * lenteur(); // 60 s sur une machine normale (6 s d'habitude)
    assert.ok(ms < permis, `${ms} ms (permis : ${permis.toFixed(0)} ms)`);
    const b = JSON.parse(readFileSync(f, 'utf8'));
    assert.equal(b.sur, N);
    assert.ok(Number.isInteger(b.note) && b.note >= 0 && b.note <= N, `note ${b.note}`);
    assert.equal(b.cas.length, N);
    assert.ok(Number.isInteger(b.ouverturesBloquees), 'le compteur d’ouvertures bloquées manque');
    // Aucun cas à plusieurs tours ne doit planter l'éval (un échec de critère, oui ; un plantage, non).
    for (const x of b.cas.filter(x => x.avant)) assert.ok(!x.rates.some(r => /planter/.test(r.nom)), `${x.id} : ${x.rates.map(r => r.pourquoi).join(' ; ')}`);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
