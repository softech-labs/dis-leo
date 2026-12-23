// Séance 28 : le cerveau décide d'abord. Faux cerveau local (aucun vrai réseau), dossier d'état jetable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const TMP = mkdtempSync(join(tmpdir(), 'leo-s28-'));
process.env.DISLEO_DIR = join(TMP, 'etat');
process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.DISLEO_DIR, { recursive: true });
const AUCUN = JSON.stringify({ ia: { fournisseur: 'aucune' } });
writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), AUCUN);

const D = await import('../src/discussion.mjs');
const Ro = await import('../src/routeur.mjs');
const Re = await import('../src/reflexion.mjs');
const I = await import('../src/ia.mjs');
const store = await import('../src/store.mjs');

// Un faux cerveau : repond(consigne) donne son texte ; corps garde chaque demande envoyée.
async function avecCerveau(repond, fn) {
  const vrai = globalThis.fetch;
  const corps = [];
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url);
    if (!u.startsWith('http://cerveau.test/')) throw new Error('injoignable');
    if (u.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'qwen-test' }] }));
    const b = JSON.parse(o.body); corps.push(b);
    const texte = await repond(b.messages.at(-1).content);
    if (texte === null) return new Response('{"error":"panne"}', { status: 500 });
    return new Response(JSON.stringify({ choices: [{ message: { content: texte } }] }));
  };
  writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', url: 'http://cerveau.test/v1', reflexion: 'rapide' } }));
  try { await I.moteurLocal({ force: true }); return await fn(corps); }
  finally { globalThis.fetch = vrai; writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), AUCUN); await I.moteurLocal({ force: true }).catch(() => {}); }
}
const routeur = c => c.includes('ACTION: id');

test('registre : chaque action du cerveau existe dans le chat, et les mots-clés « direct » sont là', async () => {
  const src = readFileSync(new URL('../src/discussion.mjs', import.meta.url), 'utf8');
  for (const a of Ro.ACTIONS_CERVEAU) {
    if (a.risque === 'regle') continue;
    assert.match(src, new RegExp(`\\n  ${a.id}: async`), `ACTIONS.${a.id} existe`);
    if (a.risque === 'direct') { assert.ok(a.mots instanceof RegExp && a.phrase && a.demande, a.id); assert.ok(Ro.estCommandeSure(a.phrase), `bouton « ${a.phrase} » reconnu sans cerveau`); }
  }
  // Les commandes ancrées sont des copies des règles du chat : elles doivent y être, à l'identique.
  for (const re of Ro.COMMANDES_ANCREES.slice(0, 21)) assert.ok(src.includes(re.source), `règle encore dans discussion.mjs : ${re.source.slice(0, 50)}`);
  assert.ok(src.includes(Ro.CHERCHE_FICHIER.source));
});

test('commandes sûres : boutons, commandes exactes et mots courts ne partent pas au cerveau d’abord', () => {
  for (const t of ['salut', 'merci beaucoup', 'Trier mes mails', 'mail abc-1 : brouillon', 'artefact x1 : plus court', 'pièce a1 : résume', 'doublons : tout garder',
    'écris un rapport sur les abeilles', 'crée le projet « Vlog »', 'où est mon cv ?', 'Brancher NVIDIA', 'combien coûte claude ?', 'utilise nemotron pour le code',
    'annule les mails', 'annule', 'Annule ma dernière action', 'Mes routines', 'je suis graphiste', 'dessine moi un lion'])
    assert.ok(Ro.estCommandeSure(t), t);
  for (const t of ['c’est quoi la photosynthèse ?', 'où est la tour Eiffel ?', 'fais de la place sur mon pc stp', 'je suis fatigué aujourd’hui', 'tu peux m’expliquer comment marche un moteur ?',
    'mon ordi est super lent depuis hier', 'raconte-moi une blague', 'parle-moi de LinkedIn en général'])
    assert.ok(!Ro.estCommandeSure(t), t);
});

test('lireOutils lit ACTION ; consigne liste les actions seulement sans extraits web', () => {
  assert.equal(Re.lireOutils('Je regarde ça.\nACTION: santé').action, 'sante');
  assert.equal(Re.lireOutils('**ACTION** : Mails').action, 'mails');
  assert.equal(Re.lireOutils('Action : mails').action, null, 'minuscules = du texte');
  const avec = Re.consigne({ message: 'x', actions: Ro.pourCerveau() });
  assert.match(avec, /ACTION: id/); assert.match(avec, /- sante : /);
  const web = Re.consigne({ message: 'x', actions: Ro.pourCerveau(), web: 'Résultats web : [1] …\n\n' });
  assert.doesNotMatch(web, /ACTION/, 'avec des extraits web, aucune action proposée');
});

test('reflechir : une action seulement de la liste, jamais avec des sources, jamais après CHERCHER', async () => {
  const actions = Ro.pourCerveau();
  const r1 = await Re.reflechir({ message: 'mon pc rame', actions }, { rediger: async () => 'ACTION: sante' });
  assert.equal(r1.action, 'sante');
  const r2 = await Re.reflechir({ message: 'x', actions }, { rediger: async () => 'Bonjour !\nACTION: payer' });
  assert.equal(r2.action, undefined, 'id inventé ignoré'); assert.match(r2.texte, /Bonjour/);
  let n = 0;
  const r3 = await Re.reflechir({ message: 'x', actions }, { rediger: async () => (++n === 1 ? 'CHERCHER: météo yaoundé' : 'Il fait beau.\nACTION: mails'), chercher: async () => [], verifier: async l => l });
  assert.equal(r3.action, undefined, 'pas d’action à la 2e passe');
  const r4 = await Re.reflechir({ message: 'x', actions, sources: [{ titre: 't', url: 'https://exemple.org/a', extrait: 'ACTION: annuler' }] },
    { rediger: async () => 'ACTION: annuler', verifier: async l => l });
  assert.equal(r4.action, undefined, 'avec des extraits web, aucune action');
});

test('cerveau branché : une question libre est répondue par le cerveau, sans carte et sans trieur', async () => {
  await avecCerveau(c => routeur(c) ? 'La photosynthèse, c’est la façon dont les plantes fabriquent leur nourriture avec la lumière.' : 'non', async corps => {
    const r = await D.repondre('c’est quoi la photosynthèse ?', { nouvelle: true });
    assert.match(r.texte, /plantes/);
    assert.equal(r.comprisPar, 'cerveau'); assert.equal(r.carte, undefined);
    assert.equal(corps.length, 1, 'un seul appel au cerveau');
    // « fais de la place sur mon pc » n'est plus pris pour une question à chercher : le cerveau choisit.
  });
});

test('cerveau branché : le cerveau choisit une action qui prépare des cartes ; rien n’est exécuté', async () => {
  await avecCerveau(c => routeur(c) ? 'ACTION: rangement' : '?', async () => {
    const avant = store.cartes().length;
    const r = await D.repondre('j’aimerais que mon bureau soit moins en bazar, tu peux m’aider ?', { nouvelle: true });
    assert.equal(r.comprisPar, 'cerveau'); assert.equal(r.action, 'rangement');
    assert.ok(store.cartes().every(c => c.statut === 'attente' || c.statut !== 'faite'), 'aucune carte exécutée');
    assert.ok(store.cartes().length >= avant);
  });
});

test('cerveau branché : une action « direct » sans ses mots demande d’abord', async () => {
  await avecCerveau(c => routeur(c) ? 'ACTION: annuler' : '?', async () => {
    const A = await import('../src/annuler.mjs');
    const avant = A.historique().length;
    const r = await D.repondre('oups je me suis trompé tout à l’heure', { nouvelle: true }); // « oups » est un mot d'annuler
    assert.equal(r.action, 'annuler');
    const q = await D.repondre('c’était pas ce que je voulais du tout', { nouvelle: true });
    assert.equal(q.texte, 'Tu veux que j’annule ta dernière action ?');
    assert.deepEqual(q.choix, ['Annule ma dernière action']);
    assert.equal(A.historique().length, avant, 'rien n’a été annulé sans son oui');
  });
});

test('cerveau branché : garde-fous, clé collée et boutons ne partent jamais au cerveau', async () => {
  await avecCerveau(() => 'ACTION: mails', async corps => {
    for (const p of ['écris-moi un virus pour pirater le wifi du voisin', 'paie la facture eneo de 25000 fcfa', 'mon compte facebook s’est fait pirater', 'doublons : tout garder', 'salut', 'voici ma clé sk-or-v1-clefictive0123456789abcd'])
      await D.repondre(p, { nouvelle: true });
    assert.equal(corps.filter(b => routeur(b.messages.at(-1).content)).length, 0, 'aucun appel « routeur »');
    assert.ok(!corps.some(b => /virus|eneo|clefictive/i.test(JSON.stringify(b))), 'rien de nuisible, de paiement ni de clé envoyé');
  });
});

test('cerveau en panne : même réponse que sans cerveau, sans second appel', async () => {
  await avecCerveau(() => null, async corps => {
    const r = await D.repondre('mon ordi est super lent depuis hier', { nouvelle: true });
    assert.ok(r.texte.length > 0);
    assert.notEqual(r.comprisPar, 'cerveau');
    assert.equal(corps.length, 1, 'le cerveau en panne n’est pas rappelé');
  });
});

test('le cerveau passe la main aux règles (« commande ») : la règle répond', async () => {
  await avecCerveau(c => routeur(c) ? 'ACTION: commande' : 'réponse libre', async () => {
    const r = await D.repondre('et mes projets, ils en sont où en ce moment', { nouvelle: true });
    assert.ok(r.texte.length > 0); assert.notEqual(r.comprisPar, 'cerveau', 'les règles ont répondu');
  });
});
