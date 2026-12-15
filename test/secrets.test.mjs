// Léo ne garde jamais un mot de passe, un code, une carte ni un IBAN sur le disque.
// Faux secrets uniquement : aucun n'est réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-secrets-'));
Object.assign(process.env, { MANDAT_DIR: TMP, DISLEO_DIR: TMP, MANDAT_RESEAU: 'hors-ligne' });
mkdirSync(TMP, { recursive: true });
writeFileSync(join(TMP, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const { repondre } = await import('../src/discussion.mjs');
const { masquer } = await import('../src/memoire.mjs');

// Tout le texte de tous les fichiers du dossier de données, sous-dossiers compris.
function toutLire(dossier) {
  let t = '';
  for (const n of readdirSync(dossier)) {
    const p = join(dossier, n);
    if (statSync(p).isDirectory()) t += toutLire(p); else t += '\n' + readFileSync(p, 'utf8');
  }
  return t;
}

const CAS = [
  ["mon mot de passe gmail c'est Soleil2026! retiens-le", ['Soleil2026']],
  ['mdp: azerty123', ['azerty123']],
  ['retiens que mon mot de passe wifi est Kirikou#77', ['Kirikou']],
  ['ma carte 4970 1012 3456 7890', ['4970 1012 3456 7890', '4970101234567890']],
  ['mon IBAN FR76 3000 6000 0112 3456 7890 189', ['FR76 3000', '3000 6000 0112', 'FR7630006000']],
  ['mon code pin est 1234', ['pin est 1234']],
];

test('Un secret dit à Léo n’est écrit nulle part dans son dossier de données', async () => {
  for (const [phrase] of CAS) {
    const r = await repondre(phrase);
    assert.match(r.texte, /Je ne garde pas les mots de passe ni les numéros de carte : je l’ai effacé\./, `pas d'avertissement pour « ${phrase} »`);
  }
  const disque = toutLire(TMP);
  assert.ok(disque.includes('[masqué]') || disque.includes('[carte masquée]'), 'les messages ont bien été écrits (masqués)');
  for (const [phrase, secrets] of CAS) for (const s of secrets) assert.ok(!disque.includes(s), `« ${s} » (de « ${phrase} ») retrouvé en clair sur le disque`);
});

test('Une phrase sans secret n’est pas touchée, et Léo ne prévient pas pour rien', async () => {
  for (const t of ['le mot passe', 'j’ai oublié mon mot de passe', "j'ai oublié mon mot de passe", 'le code est prêt',
    'appelle le +237 6 99 12 34 56', '+237 699 12 34 56', '00237 699 12 34 56', 'mon numéro : 06 12 34 56 78', '+33 6 12 34 56 78',
    'rendez-vous le 15/12/2026', 'la facture fait 12 500 FCFA', 'il te faut un « mot de passe d’application » (16 lettres)'])
    assert.equal(masquer(t), t, `faux positif : « ${t} » → « ${masquer(t)} »`);
  const r = await repondre('bonjour Léo');
  assert.doesNotMatch(r.texte, /je l’ai effacé/);
});

test('masquer cache tout le secret, pas seulement le mot qui suit', () => {
  assert.equal(masquer("mon mot de passe gmail c'est Soleil2026!"), "mon mot de passe gmail c'est [masqué]");
  assert.equal(masquer('mon code pin est 1234'), 'mon code pin est [masqué]');
  assert.equal(masquer('ma carte 4970 1012 3456 7890'), 'ma carte [carte masquée]');
  assert.equal(masquer('mon IBAN FR76 3000 6000 0112 3456 7890 189'), 'mon IBAN [IBAN masqué]');
  assert.equal(masquer('le cvv 123'), 'le cvv [masqué]');
});
