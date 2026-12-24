// Léo ne garde jamais un mot de passe, un code, une carte ni un IBAN sur le disque.
// Faux secrets uniquement : aucun n'est réel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dansLeTemps } from './aide-vitesse.mjs';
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
  ['ma carte 4970 1012 3456 7893', ['4970 1012 3456 7893', '4970101234567893']],
  ['mon IBAN FR76 3000 6000 0112 3456 7890 189', ['FR76 3000', '3000 6000 0112', 'FR7630006000']],
  ['mon code pin est 1234', ['pin est 1234']],
  ['mon mot de passe est : Soleil2026', ['Soleil2026']],
  ['mot de passe « Kiri Kou »', ['Kiri Kou']],
  ['mon mdp kirikou', ['kirikou']],
  ['mon RIB CM20 10005 00001 01234567890 12', ['01234567890', 'CM20']],
];
// Fausse clé d'IA au format Zhipu, avec 13 chiffres d'affilée (Luhn valide) : elle doit rester entière jusqu'à enregistrerCle.
const CLE_ZHIPU = '0123456789abcdef4970101234567893.AbCdEfGh12';

test('Un secret dit à Léo n’est écrit nulle part dans son dossier de données', async () => {
  await repondre(`ma clé zai ${CLE_ZHIPU}`);
  for (const [phrase] of CAS) {
    const r = await repondre(phrase);
    assert.match(r.texte, /Je ne garde pas les mots de passe ni les numéros de carte : je l’ai effacé\./, `pas d'avertissement pour « ${phrase} »`);
  }
  const disque = toutLire(TMP);
  assert.ok(!disque.includes('0123456789abcdef4970'), 'la clé d’IA retrouvée en clair sur le disque');
  assert.ok(disque.includes('[masqué]') || disque.includes('[carte masquée]'), 'les messages ont bien été écrits (masqués)');
  for (const [phrase, secrets] of CAS) for (const s of secrets) assert.ok(!disque.includes(s), `« ${s} » (de « ${phrase} ») retrouvé en clair sur le disque`);
});

test('Une phrase sans secret n’est pas touchée, et Léo ne prévient pas pour rien', async () => {
  for (const t of ['le mot passe', 'j’ai oublié mon mot de passe', "j'ai oublié mon mot de passe", 'le code est prêt',
    'appelle le +237 6 99 12 34 56', '+237 699 12 34 56', '00237 699 12 34 56', 'mon numéro : 06 12 34 56 78', '+33 6 12 34 56 78',
    'rendez-vous le 15/12/2026', 'la facture fait 12 500 FCFA', 'il te faut un « mot de passe d’application » (16 lettres)',
    // Phrases d'aide : rien à cacher.
    'le mot de passe est perdu', 'le pin est bloqué', 'mon mdp: oublié', 'mot de passe oublié, comment faire ?', 'mdp oublié',
    'mon mot de passe est trop faible', "mot de passe : je l'ai oublié", 'mot de passe est 12 caractères minimum', 'code pin 2 fois faux',
    'Mon mot de passe Gmail ne marche plus', 'le mot de passe de 2023', 'pin up',
    // Références, factures, deux téléphones collés, fausse carte qui ne passe pas Luhn, faux IBAN : on n'abîme rien.
    'facture 1234567890123', 'référence 12345678901234567', 'commande 2026121500001234', '677123456 699987654',
    'tél 677 12 34 56 / 699 98 76 54', 'carte 4970 1012 3456 7890', 'SN12345678901234'])
    assert.equal(masquer(t), t, `faux positif : « ${t} » → « ${masquer(t)} »`);
  const r = await repondre('bonjour Léo');
  assert.doesNotMatch(r.texte, /je l’ai effacé/);
});

test('masquer cache tout le secret, pas seulement le mot qui suit', () => {
  assert.equal(masquer("mon mot de passe gmail c'est Soleil2026!"), "mon mot de passe gmail c'est [masqué]");
  assert.equal(masquer('mon code pin est 1234'), 'mon code pin est [masqué]');
  assert.equal(masquer('ma carte 4970 1012 3456 7893'), 'ma carte [carte masquée]');
  assert.equal(masquer('4970-1012-3456-7893 exp 12/28'), '[carte masquée] exp 12/28');
  assert.equal(masquer('mon IBAN FR76 3000 6000 0112 3456 7890 189'), 'mon IBAN [IBAN masqué]');
  assert.equal(masquer('le cvv 123'), 'le cvv [masqué]');
  assert.equal(masquer('mon mot de passe est : Soleil2026'), 'mon mot de passe est : [masqué]');
  assert.equal(masquer("c'est: Kiri77, mot de passe, c'est Soleil"), "c'est: Kiri77, mot de passe, c'est [masqué]");
  assert.equal(masquer('mdp kirikou'), 'mdp [masqué]');
  assert.equal(masquer('mot de passe « Kiri Kou » ok'), 'mot de passe « [masqué] » ok');
  assert.equal(masquer('le mot de passe de mon compte gmail est soleil'), 'le mot de passe de mon compte gmail est [masqué]');
  assert.equal(masquer('my password is hunter2'), 'my password is [masqué]');
  assert.equal(masquer('mot de passe = soleil'), 'mot de passe = [masqué]');
  assert.equal(masquer('IBAN CM20 10005 00001 01234567890 12 merci'), 'IBAN [IBAN masqué] merci');
  assert.equal(masquer('fr76 3000 6000 0112 3456 7890 189'), '[IBAN masqué]');
});

test('masquer reste rapide sur un texte piégé (pas de blocage)', () => {
  for (const piege of ['mdp:' + ' '.repeat(100000), 'mdp '.repeat(25000), 'mot de passe "' + ' '.repeat(100000), '1 '.repeat(50000), 'pin «'.repeat(20000), 'FR76' + ' AAAA'.repeat(25000)]) {
    dansLeTemps(() => { masquer(piege); }, 500, `texte de ${piege.length} caractères (« ${piege.slice(0, 12)}… »)`);
  }
});
