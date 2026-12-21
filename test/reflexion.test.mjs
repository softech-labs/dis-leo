// Léo réfléchit avec l'IA : outils CHOIX / MONTRER / CHERCHER, boucle courte, sources jamais inventées.
// Le cerveau est simulé : aucun réseau, aucun jeton.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-reflexion-'));
process.env.MANDAT_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: { nom: 'Awa Ndiaye' } }));

const { lireOutils, consigne, reflechir } = await import('../src/reflexion.mjs');
const DECISIONS = [{ titre: 'VS Code : ajouter Ruff', module: 'dev' }, { titre: 'Redémarrer le PC', module: 'sante' }];

test('lireOutils : retire les lignes d’outils et garde le texte', () => {
  const o = lireOutils('Bonne idée.\nTu veux que je te la montre ?\nCHOIX: Oui | Non | Plus tard\nMONTRER: 2');
  assert.equal(o.texte, 'Bonne idée.\nTu veux que je te la montre ?');
  assert.deepEqual(o.choix, ['Oui', 'Non', 'Plus tard']);
  assert.equal(o.montrer, 2);
  assert.equal(o.chercher, null);
  assert.equal(lireOutils('**CHERCHER**: prix du forfait Orange Cameroun').chercher, 'prix du forfait Orange Cameroun');
  assert.equal(lireOutils('CHOIX: a | b | c | d | e | f').choix.length, 4, '4 boutons au plus');
  assert.equal(lireOutils('MONTRER: zéro').montrer, null);
});

test('consigne : l’échange, la liste numérotée et la décision montrée sont donnés au cerveau', () => {
  const c = consigne({ message: 'je dis oui pour la première', decisions: DECISIONS, carteEnCours: 1 });
  assert.match(c, /1\. VS Code : ajouter Ruff \(dev\)\s+← celle que tu viens de lui montrer/);
  assert.match(c, /2\. Redémarrer le PC \(sante\)/);
  assert.match(c, /Son message : je dis oui pour la première/);
  assert.match(c, /ne valides JAMAIS une décision/);
  assert.match(c, /CHERCHER:/);
  assert.doesNotMatch(consigne({ message: 'x', web: 'Résultats web…' }), /CHERCHER:/, 'pas de nouvelle recherche quand le web est déjà là');
});

test('reflechir : une seule recherche, puis une réponse qui cite seulement les vraies sources', async () => {
  const consignes = [], requetes = [];
  const rediger = async c => { consignes.push(c); return consignes.length === 1 ? 'CHERCHER: date de la CAN 2027' : 'La CAN 2027 a lieu en juin [1]. Selon un autre site [3]…\nCHERCHER: encore\nCHOIX: Merci'; };
  const chercher = async q => { requetes.push(q); return [{ titre: 'CAF', url: 'https://www.cafonline.com/can2027', extrait: 'Juin 2027' }, { titre: 'Wiki', url: 'https://fr.wikipedia.org/wiki/CAN_2027', extrait: '…' }]; };
  const r = await reflechir({ message: 'c’est quand la CAN 2027 ?', decisions: [] }, { rediger, chercher });
  assert.deepEqual(requetes, ['date de la CAN 2027'], 'une seule recherche, pas de boucle');
  assert.equal(consignes.length, 2);
  assert.match(consignes[1], /\[1\] CAF — https:\/\/www\.cafonline\.com\/can2027/);
  assert.match(r.texte, /Sources :\n\[1\] CAF — https:\/\/www\.cafonline\.com\/can2027/);
  assert.doesNotMatch(r.texte, /wikipedia/, 'une source non citée n’est pas ajoutée');
  assert.doesNotMatch(r.texte, /\[3\] /, 'une source inventée n’est jamais listée');
  assert.doesNotMatch(r.texte, /CHERCHER/);
  assert.deepEqual(r.choix, ['Merci']);
});

test('reflechir : recherche ratée → le cerveau est prévenu qu’il n’a pas de source', async () => {
  const consignes = [];
  const r = await reflechir({ message: 'prix du riz ?', decisions: [] }, {
    rediger: async c => { consignes.push(c); return consignes.length === 1 ? 'CHERCHER: prix du riz Yaoundé' : 'Je n’ai pas trouvé de source fiable.'; },
    chercher: async () => { throw new Error('hors ligne'); },
  });
  assert.match(consignes[1], /aucun résultat utilisable/);
  assert.equal(r.texte, 'Je n’ai pas trouvé de source fiable.');
});

test('reflechir : pas de cerveau disponible → null (le chat garde son repli honnête)', async () => {
  assert.equal(await reflechir({ message: 'salut' }, { rediger: async () => null, chercher: null }), null);
});

test('repli sans IA : Léo dit honnêtement qu’il ne comprend que les demandes simples', async () => {
  const { repondre } = await import('../src/discussion.mjs');
  const r = await repondre('zorglub flibustier quantique', { nouvelle: true });
  assert.match(r.texte, /Sans cerveau branché/);
  assert.ok(r.choix.includes('Brancher un cerveau en ligne'));
});
