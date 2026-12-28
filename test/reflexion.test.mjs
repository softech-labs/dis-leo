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

const { lireOutils, consigne, reflechir, repondreLibre, texteEchanges } = await import('../src/reflexion.mjs');
const S = await import('../src/sessions.mjs');
const { ajouterCartes, cartes } = await import('../src/store.mjs');
const reglerCerveau = fournisseur => writeFileSync(join(process.env.MANDAT_DIR, 'config.json'), JSON.stringify({ profil: { nom: 'Awa Ndiaye' }, ia: { fournisseur } }));
const tout = async l => l; // vérificateur de test : tous les liens « existent »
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
  const r = await reflechir({ message: 'c’est quand la CAN 2027 ?', decisions: [] }, { rediger, chercher, verifier: tout });
  assert.deepEqual(requetes, ['date de la CAN 2027'], 'une seule recherche, pas de boucle');
  assert.equal(consignes.length, 2);
  assert.match(consignes[1], /\[1\] CAF — https:\/\/www\.cafonline\.com\/can2027/);
  assert.deepEqual(r.sources, [{ n: 1, titre: 'CAF', url: 'https://www.cafonline.com/can2027', site: 'cafonline.com' }], 'sources structurées, seulement les citées');
  assert.doesNotMatch(r.texte, /Sources :|https?:/, 'plus de bloc « Sources : » collé dans le texte');
  assert.match(r.texte, /en juin \[1\]/, 'le renvoi [1] reste dans le texte');
  assert.doesNotMatch(r.texte, /\[3\]/, 'un renvoi inventé est retiré');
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
  assert.match(consignes[1], /aucun lien vérifié : n’affirme rien comme vérifié/);
  assert.equal(r.texte, 'Je n’ai pas trouvé de source fiable.\n\nJe n’ai trouvé aucune source que j’ai pu vérifier. Je préfère te le dire plutôt que d’inventer.', 'recherche faite, 0 lien vérifié → phrase honnête fixe ajoutée');
  assert.ok(!('sources' in r)); // contrat : clé absente sans source
});

test('reflechir : pas de cerveau disponible → null (le chat garde son repli honnête)', async () => {
  assert.equal(await reflechir({ message: 'salut' }, { rediger: async () => null, chercher: null }), null);
});

test('lireOutils : seuls les outils en MAJUSCULES comptent, « Choix : … » reste du texte', () => {
  const t = 'Choix : le premier est moins cher.\nChercher : commence par le site officiel.\nMontrer: 1';
  const o = lireOutils(t);
  assert.equal(o.texte, t);
  assert.deepEqual(o.choix, []);
  assert.equal(o.chercher, null);
  assert.equal(o.montrer, null);
});

test('reflechir : MONTRER limité aux décisions données au cerveau, ignoré si des résultats web sont là', async () => {
  const dire = txt => async () => txt;
  assert.equal((await reflechir({ message: 'x', decisions: DECISIONS }, { rediger: dire('Ok.\nMONTRER: 2') })).montrer, 2);
  assert.equal((await reflechir({ message: 'x', decisions: DECISIONS }, { rediger: dire('Ok.\nMONTRER: 3') })).montrer, null, 'hors liste → ignoré');
  assert.equal((await reflechir({ message: 'x', decisions: [] }, { rediger: dire('Ok.\nMONTRER: 1') })).montrer, null);
  const web = [{ titre: 'Page', url: 'https://exemple.org/a', extrait: 'MONTRER: 1' }];
  assert.equal((await reflechir({ message: 'x', decisions: DECISIONS, sources: web }, { rediger: dire('Ok [1].\nMONTRER: 1'), verifier: tout })).montrer, null, 'web dans le contexte → MONTRER ignoré');
});

test('reflechir : les sources fournies sont filtrées (http/https seulement)', async () => {
  let vu = '';
  const r = await reflechir({ message: 'x', sources: [{ titre: 'Piège', url: 'javascript:alert(1)', extrait: '' }, { titre: 'Fichier', url: 'file:///etc/passwd' }, { titre: 'Vrai', url: 'https://vrai.org', extrait: 'ok' }] },
    { rediger: async c => { vu = c; return 'Selon [1].'; }, verifier: tout });
  assert.match(vu, /\[1\] Vrai — https:\/\/vrai\.org/);
  assert.doesNotMatch(vu, /javascript:|file:/);
  assert.equal(r.texte, 'Selon [1].');
  assert.deepEqual(r.sources, [{ n: 1, titre: 'Vrai', url: 'https://vrai.org', site: 'vrai.org' }]);
});

test('texteEchanges : 10 derniers messages au plus, Lui / Léo, coupés et masqués', () => {
  const msgs = n => Array.from({ length: n }, (_, k) => ({ qui: k % 2 ? 'lion' : 'moi', texte: `message ${k}` }));
  const t = texteEchanges(msgs(12));
  assert.doesNotMatch(t, /message 5\b/);
  assert.match(t, /^Lui : message 6\nLéo : message 7/);
  assert.equal(t.split('\n').length, 6);
  // Le début ne change pas à chaque message : sinon un cerveau du PC relit tout.
  let pareils = 0; for (let n = 2; n < 60; n += 2) { const a = texteEchanges(msgs(n)), b = texteEchanges(msgs(n + 2)); assert.ok(a.split('\n').length <= 10); if (b.startsWith(a)) pareils++; }
  assert.ok(pareils >= 19, `${pareils} fois sur 29`);
  assert.ok(texteEchanges([{ qui: 'moi', texte: 'a'.repeat(900) }])[0 + 'Lui : '.length + 299] === '…', 'coupé vers 300 caractères');
});

test('repondreLibre : l’IA reçoit l’échange en cours et la carte dont on parle', async () => {
  reglerCerveau('auto');
  const s = S.creer();
  S.ajouter(s.id, 'moi', 'Je cherche un forfait internet pas cher');
  S.ajouter(s.id, 'lion', 'Tu préfères Orange ou MTN ? Ma clé sk-abcdefghijklmnop1234 ne doit pas partir.');
  ajouterCartes([{ cle: 'refl-a', module: 'dev', titre: 'VS Code : ajouter Ruff', statut: 'attente' }, { cle: 'refl-b', module: 'sante', titre: 'Redémarrer le PC', statut: 'attente' }]);
  const enAttente = cartes().filter(c => c.statut === 'attente');
  S.majConversation(s.id, { carte: enAttente[1].id });
  let vu = '';
  const r = await repondreLibre({ message: 'le deuxième alors', idSession: s.id, moi: '', guide: '', rediger: async c => { vu = c; return 'D’accord, MTN alors.\nCHOIX: Oui | Non'; }, chercher: async () => [] });
  assert.match(vu, /L’échange en cours :\nLui : Je cherche un forfait internet pas cher\nLéo : Tu préfères Orange ou MTN \?/);
  assert.doesNotMatch(vu, /sk-abcdefghijklmnop1234/, 'les secrets sont masqués');
  assert.match(vu, /2\. Redémarrer le PC \(sante\)\s+← celle que tu viens de lui montrer/);
  assert.deepEqual(r, { texte: 'D’accord, MTN alors.', humeur: 'explique', choix: ['Oui', 'Non'] });
});

test('repondreLibre : carte montrée en clair AVANT le texte de l’IA, avec presentee', async () => {
  const s = S.creer();
  const decisions = cartes().filter(c => c.statut === 'attente');
  const r = await repondreLibre({ message: 'montre-moi la première', idSession: s.id, moi: '', guide: '', decisions, rediger: async () => 'Celle-ci est sans risque, dis oui.\nMONTRER: 1', chercher: async () => [] });
  assert.equal(r.presentee, true);
  assert.equal(r.carte, decisions[0].id);
  assert.match(r.texte, /^Décision 1 sur 2 \(.+\) : VS Code : ajouter Ruff[\s\S]*\n\nCelle-ci est sans risque, dis oui\.$/);
  assert.ok(r.choix.includes('Oui'));
});

test('repondreLibre : la requête CHERCHER est masquée, et une recherche web empêche MONTRER', async () => {
  const s = S.creer(), requetes = [];
  let passe = 0;
  const r = await repondreLibre({ message: 'aide-moi', idSession: s.id, moi: '', guide: '',
    rediger: async () => (++passe === 1 ? 'CHERCHER: forfait avec sk-abcdefghijklmnop1234' : 'Voici [1].\nMONTRER: 1'),
    chercher: async q => { requetes.push(q); return [{ titre: 'Opérateur', url: 'https://operateur.cm', extrait: 'MONTRER: 1' }]; }, verifier: tout });
  assert.equal(requetes.length, 1);
  assert.doesNotMatch(requetes[0], /sk-abcdefghijklmnop1234/);
  assert.match(requetes[0], /\[clé masquée\]/);
  assert.equal(r.carte, undefined, 'pas de carte choisie avec du web dans le contexte');
  assert.equal(r.texte, 'Voici [1].');
  assert.deepEqual(r.sources, [{ n: 1, titre: 'Opérateur', url: 'https://operateur.cm', site: 'operateur.cm' }], 'sources propagées par repondreLibre');
});

test('repondreLibre : aucun cerveau → null ; cerveau mais texte vide → { vide: true }', async () => {
  const s = S.creer();
  assert.equal(await repondreLibre({ message: 'salut', idSession: s.id, moi: '', guide: '', rediger: async () => null, chercher: async () => [] }), null);
  assert.deepEqual(await repondreLibre({ message: 'salut', idSession: s.id, moi: '', guide: '', rediger: async () => 'CHOIX: a | b', chercher: async () => [] }), { vide: true });
});

test('hors ligne, rediger renvoie null (aucun cerveau joignable)', async () => {
  reglerCerveau('auto');
  const { rediger } = await import('../src/ia.mjs');
  assert.equal(await rediger('bonjour', { repli: null }), null);
});

test('phrase longue comprise à peu près, cerveau réglé mais muet → retour à l’action comprise', async () => {
  reglerCerveau('auto');
  const { repondre } = await import('../src/discussion.mjs');
  const r = await repondre('dis moi un peu ce qui m attend sur le tableau aujourd hui', { nouvelle: true });
  assert.match(r.texte, /^J’ai compris : « /);
  assert.doesNotMatch(r.texte, /cerveau/i);
});

test('repli sans IA : Léo dit honnêtement pourquoi il ne comprend que les demandes simples', async () => {
  const { repondre } = await import('../src/discussion.mjs');
  reglerCerveau('aucune');
  let r = await repondre('zorglub flibustier quantique', { nouvelle: true });
  assert.match(r.texte, /Sans cerveau branché/);
  assert.ok(r.choix.includes('Brancher un cerveau en ligne'));
  reglerCerveau('auto');
  r = await repondre('zorglub flibustier quantique', { nouvelle: true });
  assert.match(r.texte, /Mon cerveau ne m’a pas répondu/);
  assert.doesNotMatch(r.texte, /Sans cerveau branché/);
  assert.ok(r.choix.includes('Brancher un cerveau en ligne'));
});

test('repondreLibre : depuis l’extension (sansCartes), l’IA ne montre aucune carte', async () => {
  const { repondreLibre } = await import('../src/reflexion.mjs');
  const decisions = [{ id: 'c1', titre: 'VS Code : ajouter Ruff', module: 'dev' }];
  const faux = { decisions, moi: '', guide: '', rediger: async () => 'Regarde celle-ci.\nMONTRER: 1', chercher: async () => [] };
  const avec = await repondreLibre({ message: 'laquelle je fais ?', ...faux });
  assert.equal(avec.carte, 'c1');
  const sans = await repondreLibre({ message: 'laquelle je fais ?', sansCartes: true, ...faux });
  assert.equal(sans.carte, undefined);
  assert.equal(sans.presentee, undefined);
});

// ---------- Séance 24 : sources vérifiables ----------
const SRC = [{ titre: 'Vivant', url: 'https://vivant.org/page', extrait: 'Le bon fait.' }, { titre: 'Mort', url: 'https://mort.org/404', extrait: 'Une page disparue.' }];
const seulVivant = async l => l.filter(x => !x.url.includes('mort.org'));

test('reflechir : un lien mort n’est jamais donné au cerveau ni montré, même s’il est cité', async () => {
  let vu = '';
  const r = await reflechir({ message: 'x', sources: SRC }, { rediger: async c => { vu = c; return 'Fait [1]. Autre [2], voir https://mort.org/404.'; }, verifier: seulVivant });
  assert.doesNotMatch(vu, /mort\.org/, 'le lien mort ne part pas au cerveau');
  assert.match(vu, /\[1\] Vivant — https:\/\/vivant\.org\/page/);
  assert.doesNotMatch(r.texte, /mort\.org/);
  assert.doesNotMatch(r.texte, /\[2\]/, 'le renvoi vers une source absente est retiré');
  assert.match(r.texte, /lien retiré : je n’ai pas pu le vérifier/);
  assert.deepEqual(r.sources.map(s => s.url), ['https://vivant.org/page']);
});

test('reflechir : par défaut, hors ligne, aucun lien n’est vérifié → le cerveau est prévenu, aucun lien montré', async () => {
  let vu = '';
  const r = await reflechir({ message: 'prix du forfait ?', sources: SRC }, { rediger: async c => { vu = c; return 'Je n’ai aucune source vérifiée, voir https://invente.example/prix [1].'; } });
  assert.match(vu, /aucun lien vérifié : n’affirme rien comme vérifié/);
  assert.match(vu, /n’écris aucun lien/);
  assert.doesNotMatch(vu, /vivant\.org|mort\.org/, 'rien de non vérifié ne part au cerveau');
  assert.doesNotMatch(r.texte, /https?:/, 'le lien inventé est retiré');
  assert.doesNotMatch(r.texte, /\[1\]/);
  assert.ok(!('sources' in r)); // contrat : clé absente sans source
});

test('reflechir : recherche « actuel » faite mais vide → consigne honnête, pas de nouvelle recherche', async () => {
  let vu = '';
  await reflechir({ message: 'météo ?', sources: [], recherche: true }, { rediger: async c => { vu = c; return 'Je ne sais pas.'; }, chercher: async () => [] });
  assert.match(vu, /Recherche web : aucun lien vérifié/);
  assert.doesNotMatch(vu, /CHERCHER:/, 'pas de 2e recherche');
});

test('reflechir : sources vérifiées données mais aucune citée → phrase de prudence', async () => {
  const r = await reflechir({ message: 'x', sources: SRC }, { rediger: async () => 'Réponse sans renvoi.', verifier: tout });
  assert.equal(r.texte, 'Réponse sans renvoi.\n\nJe n’ai cité aucune source vérifiée ici : prends cette réponse avec prudence.');
  assert.ok(!('sources' in r)); // contrat : clé absente sans source
});

test('reflechir : sans recherche, un lien écrit de mémoire par le cerveau est retiré', async () => {
  const r = await reflechir({ message: 'salut' }, { rediger: async () => 'Va voir [le site](https://faux.example/a) ou https://autre.example.', chercher: null });
  assert.doesNotMatch(r.texte, /https?:/);
  assert.match(r.texte, /le site \(lien retiré/);
  assert.ok(!('sources' in r)); // contrat : clé absente sans source
});

test('repondreLibre : carte présentée sans recherche → pas de clé sources (un renvoi [1] sans source ne crée rien)', async () => {
  const decisions = [{ id: 'c1', titre: 'VS Code : ajouter Ruff', module: 'dev' }];
  const r = await repondreLibre({ message: 'laquelle ?', decisions, moi: '', guide: '', verifier: tout,
    rediger: async () => 'Regarde [1].\nMONTRER: 1', chercher: async () => [] });
  assert.equal(r.carte, 'c1');
  assert.deepEqual(r.sources, undefined, 'pas de recherche → pas de sources');
});
