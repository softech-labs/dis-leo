// Séance 16 : postes pour agents gratuits (en ligne, sur le PC, web) et garde-fou des données personnelles :
// rien de personnel ne part vers un service en ligne sans le oui de l'utilisateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const TMP = mkdtempSync(join(tmpdir(), 'leo-postes-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const ici = f => join(process.env.MANDAT_DIR, f);
writeFileSync(ici('config.json'), JSON.stringify({ ia: { fournisseur: 'auto' }, profil: { nom: 'Paul Mbarga', metiers: [] } }));
// Deux cerveaux branchés, sans réseau : Groq (gratuit) puis Qwen (essai). Fausses clés de test.
writeFileSync(ici('cles.json'), JSON.stringify({ groq: { cle: 'gsk_test12345678', modele: 'llama-3.3-70b', priorite: 0 }, qwen: { cle: 'sk-qwentest12345678', modele: 'qwen-plus', priorite: 1 } }));
// Une leçon en mémoire : elle ne doit jamais partir en ligne quand la mémoire est « locale ».
writeFileSync(ici('lecons.json'), JSON.stringify([{ id: 'l1', texte: 'Toujours signer avec LECONSECRETE', source: 'toi', sujet: '', quand: new Date().toISOString(), fois: 3, relue: 0 }]));

const D = await import('../src/donnees-perso.mjs');
const ia = await import('../src/ia.mjs');
const Ag = await import('../src/agents.mjs');
const B = await import('../src/bureau.mjs');
const attendre = ms => new Promise(r => setTimeout(r, ms));

// Bouchon réseau : le moteur local (127.0.0.1) est absent ; les cerveaux en ligne répondent et sont notés.
const vrai = globalThis.fetch;
let enLigne = [];
globalThis.fetch = async (url, o = {}) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1')) throw new Error('pas de moteur local');
  enLigne.push({ url: u, corps: String(o.body || '') });
  return new Response(JSON.stringify({ choices: [{ message: { content: 'Voici le travail demandé.' } }] }));
};
process.on('exit', () => { globalThis.fetch = vrai; });

async function finDe(id, max = 15000) {
  for (let t = 0; t < max; t += 25) { const m = Ag.lireMission(id); if (m && m.statut !== 'en-cours') return m; await attendre(25); }
  return Ag.lireMission(id);
}
const ids = t => D.detecter(t).map(x => x.id);
// Les agents CLI installés sur la machine de test changent d'un PC à l'autre : on les met de côté dans les comparaisons.
const NOMS_CLI = new Set(Ag.CATALOGUE.filter(a => a.type === 'cli').map(a => a.nom));
const sansCli = l => l.filter(x => !NOMS_CLI.has(x));

test('détection sans IA : chaque type de donnée personnelle est repéré', () => {
  assert.deepEqual(ids('écris à jean.dupont@gmail.com'), ['email']);
  assert.deepEqual(ids('appelle le +237 677 12 34 56'), ['telephone']);
  assert.deepEqual(ids('mon numéro : 06 12 34 56 78'), ['telephone']);
  assert.deepEqual(ids('677123456'), ['telephone']);
  assert.deepEqual(ids('livre au 12 rue de la Paix'), ['adresse']);
  assert.deepEqual(ids('écris à BP 1234 Yaoundé'), ['adresse']);
  assert.deepEqual(ids('envoie à ma boîte postale'), ['adresse']);
  assert.deepEqual(ids('ouvre C:\\Users\\leo\\Documents\\cv.pdf'), ['chemin']);
  assert.deepEqual(ids('lis /home/leo/notes.txt'), ['chemin']);
  assert.deepEqual(ids('range ~/Bureau'), ['chemin']);
  assert.deepEqual(ids('scanne mon passeport'), ['identite']);
  assert.deepEqual(ids('je suis né le 2 novembre'), ['identite']);
  assert.deepEqual(ids('ma date de naissance'), ['identite']);
  assert.deepEqual(ids('mon numéro de sécurité sociale'), ['identite']);
  assert.deepEqual(ids('rappelle-moi mon médicament'), ['sante']);
  assert.deepEqual(ids('elle est enceinte'), ['sante']);
  assert.deepEqual(ids('un diagnostic médical'), ['sante']);
  assert.deepEqual(ids('mon salaire de décembre'), ['argent']);
  assert.deepEqual(ids('le solde de mon compte'), ['argent']);
  assert.deepEqual(ids('vérifie mon IBAN FR7630006000011234567890189'), ['argent'], 'IBAN masqué = argent');
  assert.deepEqual(ids('paye avec la carte 4111 1111 1111 1111'), ['argent'], 'carte masquée = argent');
  assert.deepEqual(ids('[IBAN masqué]'), ['argent']);
  assert.deepEqual(ids('ce document est confidentiel'), ['confidentiel']);
  assert.deepEqual(ids('à ne pas diffuser'), ['confidentiel']);
});

test('détection : le nom du profil (mot entier, sans accents ni casse) ; pas de faux positif sur les phrases neutres', () => {
  assert.deepEqual(ids('présente paul au client'), ['nom']);
  assert.deepEqual(ids('MBARGA'), ['nom']);
  assert.deepEqual(ids('appelle Paulette'), [], 'mot entier seulement');
  for (const t of ['écris un post LinkedIn sur mon appli', 'fais le budget 2026 de l’appli', 'teste mon site', 'ne le fais pas', 'fais un diagnostic de mon site', 'prévois 125 000 000 FCFA', 'paye 2 000 FCFA']) assert.deepEqual(ids(t), [], t);
  assert.deepEqual(D.detecter(''), []);
});

test('le module ne renvoie que des types, jamais le texte trouvé', () => {
  const r = D.detecter('jean.dupont@gmail.com, +237 677 12 34 56, 12 rue de la Paix');
  assert.deepEqual(r.map(x => x.id), ['email', 'telephone', 'adresse']);
  for (const x of r) { assert.deepEqual(Object.keys(x).sort(), ['id', 'nom']); assert.equal(x.nom, D.LIBELLES[x.id]); }
  assert.ok(!JSON.stringify(r).includes('dupont') && !JSON.stringify(r).includes('677'));
});

test('resume : virgules puis « et »', () => {
  assert.equal(D.resume([]), '');
  assert.equal(D.resume([{ id: 'email', nom: 'un e-mail' }]), 'un e-mail');
  assert.equal(D.resume(D.detecter('jean@x.fr 677123456')), 'un e-mail et un numéro de téléphone');
  assert.equal(D.resume(['email', 'telephone', 'nom']), 'un e-mail, un numéro de téléphone et ton nom');
});

test('rediger enLigne:false : aucun cerveau en ligne, même branché', async () => {
  enLigne = [];
  assert.equal(await ia.rediger('dis bonjour', { repli: 'repli', enLigne: false }), 'repli', 'pas d’IA locale : le repli');
  assert.equal(enLigne.length, 0, 'aucune URL en ligne appelée');
  assert.equal(await ia.rediger('dis bonjour', { repli: 'repli', critique: false }), 'Voici le travail demandé.', 'par défaut, rien ne change');
  assert.ok(enLigne.some(x => x.url.startsWith('https://api.groq.com')));
});

test('memoire:"local" : un cerveau en ligne reçoit la consigne sans la mémoire', async () => {
  enLigne = [];
  await ia.rediger('dis bonjour', { repli: null, critique: false, memoire: 'local' });
  assert.ok(enLigne.length > 0);
  assert.ok(enLigne.every(x => !x.corps.includes('LECONSECRETE')), 'la leçon reste sur le PC');
  assert.ok(enLigne.some(x => x.corps.includes('dis bonjour')));
  enLigne = [];
  await ia.rediger('dis bonjour', { repli: null, critique: false });
  assert.ok(enLigne.some(x => x.corps.includes('LECONSECRETE')), 'par défaut (memoire:true), la mémoire part comme avant');
});

test('destinationsEnLigne et etatCerveaux : services branchés et leur tarif', async () => {
  assert.deepEqual(await ia.destinationsEnLigne(), ['Groq', 'Qwen officiel (Alibaba)']);
  const e = await ia.etatCerveaux();
  assert.equal(e.enLigne.find(x => x.id === 'groq').tarif, 'gratuit');
  assert.equal(e.enLigne.find(x => x.id === 'qwen').tarif, 'essai');
  assert.equal(e.enLigne.find(x => x.id === 'deepseek').tarif, 'solde');
});

test('postes : sièges gratuits en ligne, IA locales et agents web gratuits', async () => {
  const v = await Ag.vue(), p = v.postes;
  assert.equal(p.regle, 'Ces postes ne reçoivent que des tâches neutres : rien de personnel ne part sans ton oui.');
  assert.deepEqual(p.enLigne.map(x => x.id), ['openrouter', 'nvidia', 'groq', 'qwen', 'freellmapi']);
  const groq = p.enLigne.find(x => x.id === 'groq'), or = p.enLigne.find(x => x.id === 'openrouter'), qwen = p.enLigne.find(x => x.id === 'qwen');
  assert.deepEqual({ gratuit: groq.gratuit, occupe: groq.occupe, agent: groq.agent }, { gratuit: true, occupe: true, agent: 'cerveau-groq' });
  assert.deepEqual({ occupe: or.occupe, agent: or.agent }, { occupe: false, agent: null });
  assert.equal(qwen.gratuit, 'essai');
  for (const x of p.enLigne) { assert.ok(x.quota && x.limites && x.pageCle.startsWith('https://'), x.id); assert.deepEqual(Object.keys(x).sort(), ['agent', 'gratuit', 'id', 'limites', 'nom', 'occupe', 'pageCle', 'quota']); }
  assert.deepEqual(p.local.map(x => x.nom), ['Ollama', 'LM Studio', 'Jan', 'llama.cpp']);
  assert.ok(p.local.every(x => x.occupe === false), 'aucune IA locale détectée');
  assert.ok(p.web.length > 3 && p.web.every(x => x.gratuit === true || x.gratuit === 'partiel'));
  assert.ok(p.web.some(x => x.id === 'perplexity') && !p.web.some(x => x.id === 'harvey') && !p.web.some(x => x.id === 'chatgpt-agent'));
  for (const x of p.web) { assert.equal(typeof x.dansEquipe, 'boolean'); assert.deepEqual(Object.keys(x).sort(), ['dansEquipe', 'gratuit', 'id', 'lien', 'nom']); }
  // Le moteur local détecté occupe son siège.
  assert.deepEqual(Ag.postes([], { nom: 'Ollama' }).local.filter(x => x.occupe).map(x => x.nom), ['Ollama']);
  // Le cerveau en essai n'est pas « gratuit » tout court.
  assert.equal(v.equipe.find(a => a.id === 'cerveau-qwen').gratuit, 'partiel');
  assert.equal(v.equipe.find(a => a.id === 'cerveau-groq').gratuit, true);
});

const PERSO = 'écris un message de bienvenue pour jean.dupont@gmail.com';

test('mission avec un e-mail : rien ne démarre, Léo attend le oui ; le journal ne garde pas l’e-mail', async () => {
  enLigne = [];
  const avant = Ag.vue && (await Ag.vue()).missions.length;
  const r = await Ag.lancerMission(PERSO);
  assert.equal(r.statut, 'oui-attendu');
  assert.equal(r.id, undefined, 'pas d’id : pas de mission');
  assert.deepEqual(r.perso, [{ id: 'email', nom: 'un e-mail' }]);
  assert.deepEqual(sansCli(r.services), ['Groq', 'Qwen officiel (Alibaba)', 'recherche sur internet'], 'la recherche web de l’équipe compte aussi');
  assert.equal(r.texte, undefined, 'la réponse ne renvoie pas la demande');
  assert.equal(enLigne.length, 0, 'rien n’est parti');
  assert.equal((await Ag.vue()).missions.length, avant);
  const lignes = B.lire({ n: 200 });
  assert.ok(lignes.some(l => l.quoi === 'garde-fou'));
  assert.ok(lignes.every(l => !JSON.stringify(l).includes('dupont')), 'aucune donnée de la demande dans le journal');
});

test('mission avec envoi:"local" : aucun appel en ligne, les étapes attendent le oui', async () => {
  enLigne = [];
  const m0 = await Ag.lancerMission(PERSO, { envoi: 'local' });
  assert.ok(m0.id);
  const m = await finDe(m0.id);
  assert.equal(enLigne.length, 0, 'aucune URL en ligne');
  assert.equal(m.envoi, 'local');
  assert.ok(m.etapes.length >= 1 && m.etapes.every(e => e.statut === 'oui-attendu'), JSON.stringify(m.etapes.map(e => e.statut)));
  assert.deepEqual(m.etapes[0].perso, [{ id: 'email', nom: 'un e-mail' }]);
  assert.match(m.etapes[0].resultat, /données personnelles \(un e-mail\)/);
  assert.equal(m.statut, 'attente-oui');
  assert.equal(m.attenteOui, true);
  assert.match(m.phase, /attendent ton oui/);
  assert.ok(B.lire({ n: 200 }).filter(l => l.quoi === 'garde-fou').every(l => !JSON.stringify(l).includes('dupont')));
});

test('mission avec envoi:"oui" : le cerveau en ligne travaille ; la mémoire ne part pas', async () => {
  enLigne = [];
  const m0 = await Ag.lancerMission(PERSO, { envoi: 'oui' });
  const m = await finDe(m0.id);
  assert.equal(m.envoi, 'oui');
  assert.ok(enLigne.some(x => x.url.startsWith('https://api.groq.com')), 'le fetch en ligne a lieu');
  assert.ok(enLigne.every(x => !x.corps.includes('LECONSECRETE')), 'mémoire gardée sur le PC');
  assert.equal(m.statut, 'fait');
});

test('mission neutre : elle démarre sans question', async () => {
  enLigne = [];
  const m0 = await Ag.lancerMission('écris un post LinkedIn sur mon appli');
  assert.ok(m0.id); assert.equal(m0.statut, 'en-cours'); assert.equal(m0.envoi, 'auto');
  const m = await finDe(m0.id);
  assert.ok(enLigne.length > 0);
  assert.equal(m.statut, 'fait');
});

test('pendant la mission : une donnée personnelle apparue dans le travail ne repart pas en ligne', async () => {
  enLigne = [];
  const avant = globalThis.fetch;
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url), corps = String(o.body || '');
    if (u.startsWith('http://127.0.0.1')) throw new Error('pas de moteur local');
    enLigne.push({ url: u, corps });
    const contenu = corps.includes('Découpe cette mission') ? JSON.stringify([{ titre: 'Trouver le contact', competence: 'redaction', consigne: 'trouve le contact' }, { titre: 'Écrire le message', competence: 'redaction', consigne: 'écris le message' }])
      : 'Le contact est marie@exemple.cm';
    return new Response(JSON.stringify({ choices: [{ message: { content: contenu } }] }));
  };
  try {
    const m = await finDe((await Ag.lancerMission('prépare un message de bienvenue pour un partenaire')).id);
    const corps = enLigne.map(x => x.corps);
    assert.ok(corps.some(c => c.includes('Découpe cette mission')), 'la planification (neutre) est partie');
    assert.ok(corps.every(c => !c.includes('marie@')), 'l’e-mail trouvé reste sur le PC');
    assert.equal(m.etapes[0].statut, 'fait');
    assert.equal(m.etapes[1].statut, 'oui-attendu');
    assert.deepEqual(m.etapes[1].perso, [{ id: 'email', nom: 'un e-mail' }]);
    assert.equal(m.statut, 'fait');
    assert.match(m.phase, /Une étape attend ton oui/);
  } finally { globalThis.fetch = avant; }
});

test('embaucherPourTache : même contrôle avant d’ouvrir la fiche ; envoi transmis à la mission', async () => {
  const lireFiches = () => JSON.parse(readFileSync(ici('agents.json'), 'utf8')).fiches || [];
  const avant = lireFiches().length;
  let lance = 0, vu = null;
  const lancer = async (t, o) => { lance++; vu = o; return { id: 'm-test' }; };
  const texte = 'écris un post pour jean.dupont@gmail.com';
  const r = await Ag.embaucherPourTache({ texte, agent: 'cerveau-groq' }, { lancer });
  assert.equal(r.statut, 'oui-attendu'); assert.equal(r.id, undefined);
  assert.equal(lance, 0, 'pas de mission'); assert.equal(lireFiches().length, avant, 'pas de fiche ouverte');
  const r2 = await Ag.embaucherPourTache({ texte, agent: 'cerveau-groq', envoi: 'local' }, { lancer });
  assert.equal(lance, 1); assert.equal(vu.envoi, 'local'); assert.ok(r2.fiche?.id);
  await Ag.embaucherPourTache({ texte, agent: 'cerveau-groq', envoi: 'n’importe quoi' }, { lancer }).then(x => assert.equal(x.statut, 'oui-attendu'), 'valeur inconnue = absente');
  assert.equal(Ag.envoiValide('oui'), 'oui'); assert.equal(Ag.envoiValide('local'), 'local'); assert.equal(Ag.envoiValide('OUI'), null);
});

test('sans IA (fournisseur aucune) : aucune destination en ligne, donc pas de question', async () => {
  const c = JSON.parse(readFileSync(ici('config.json'), 'utf8'));
  writeFileSync(ici('config.json'), JSON.stringify({ ...c, ia: { fournisseur: 'aucune' } }));
  try {
    assert.deepEqual(await ia.destinationsEnLigne(), []);
    assert.equal(await Ag.controleEnvoi(PERSO, undefined, []), null, 'équipe sans service en ligne : pas de question');
    // La recherche sur internet de l'équipe reste un destinataire en ligne, même sans cerveau : la carte apparaît.
    const r = await Ag.controleEnvoi(PERSO);
    assert.equal(r.statut, 'oui-attendu'); assert.deepEqual(sansCli(r.services), ['recherche sur internet']);
  } finally { writeFileSync(ici('config.json'), JSON.stringify(c)); }
});
