// Séance 15 : embauche par tâche. Tu décris un travail, Léo propose 2 ou 3 candidats, tu choisis ;
// une fiche de poste s'ouvre pour la mission et se ferme à la fin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const TMP = mkdtempSync(join(tmpdir(), 'leo-embauche-'));
process.env.HOME = process.env.USERPROFILE = join(TMP, 'maison');
process.env.MANDAT_DIR = join(TMP, 'etat'); process.env.MANDAT_RESEAU = 'hors-ligne';
mkdirSync(process.env.MANDAT_DIR, { recursive: true });
const CONFIG = join(process.env.MANDAT_DIR, 'config.json'), AGENTS = join(process.env.MANDAT_DIR, 'agents.json');
writeFileSync(CONFIG, JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] } }));
const Ag = await import('../src/agents.mjs');
const B = await import('../src/bureau.mjs');
const lireEtat = () => JSON.parse(readFileSync(AGENTS, 'utf8'));
const attendre = ms => new Promise(r => setTimeout(r, ms));
async function ficheFermee(id, max = 6000) {
  for (let t = 0; t < max; t += 20) { const f = Ag.fiches().find(x => x.id === id); if (f && f.statut !== 'ouverte') return f; await attendre(20); }
  return Ag.fiches().find(x => x.id === id);
}
// Une fiche ouverte posée à la main (sans mission), pour tester la fermeture sans course.
function poserFiche(agent, nom, temporaire = true, plus = {}) {
  const e = lireEtat(), id = 'f' + Math.random().toString(16).slice(2, 9);
  e.fiches = [...(e.fiches || []), { id, texte: 'travail de test', competence: 'prospection', agent: { id: agent, nom }, temporaire, ouverte: new Date().toISOString(), statut: 'ouverte', mission: null, fermee: null, resultat: null, ...plus }];
  if (temporaire) e.equipe = [...new Set([...(e.equipe || []), agent])];
  writeFileSync(AGENTS, JSON.stringify(e)); return id;
}

test('la compétence est devinée sans IA', () => {
  assert.equal(Ag.competenceDe('teste mon appli'), 'tests');
  assert.equal(Ag.competenceDe('écris un post'), 'redaction');
  assert.equal(Ag.competenceDe('trouve des clients au Cameroun'), 'prospection');
  assert.equal(Ag.competenceDe('rédige un contrat de prestation'), 'juridique');
  assert.equal(Ag.competenceDe('monte ma vidéo TikTok'), 'video');
  assert.equal(Ag.competenceDe('corrige le bug de mon site'), 'code');
  assert.equal(Ag.competenceDe('range mes téléchargements'), 'fichiers');
  assert.equal(Ag.competenceDe('fais le devis du client'), 'comptabilite');
  assert.equal(Ag.competenceDe('vérifie la sécurité de mes mots de passe'), 'securite');
  assert.equal(Ag.competenceDe('bonjour'), 'redaction', 'repli');
  // « site » : rédaction quand on écrit pour le site, code sinon.
  assert.equal(Ag.competenceDe('écris un article pour mon site'), 'redaction');
  assert.equal(Ag.competenceDe('rédige la page d’accueil de mon site web'), 'redaction');
  assert.equal(Ag.competenceDe('crée mon site'), 'code');
});

test('candidats : 2 ou 3 au plus, avec ce qu’ils savent faire et leur coût ; jamais Léo lui-même', async () => {
  for (const t of ['teste mon appli', 'écris un post', 'trouve des clients au Cameroun']) {
    const r = await Ag.candidats(t);
    assert.ok(r.candidats.length >= 2 && r.candidats.length <= 3, `${t} : ${r.candidats.length} candidats`);
    assert.equal(r.competenceNom, Ag.COMPETENCES[r.competence]);
    for (const c of r.candidats) {
      assert.ok(['gratuit', 'partiel', 'payant'].includes(c.cout.niveau), c.id);
      assert.ok(c.cout.texte.length > 3);
      assert.ok(Array.isArray(c.competences) && c.competences.includes(r.competenceNom));
      assert.equal(typeof c.dansEquipe, 'boolean'); assert.equal(typeof c.pret, 'boolean');
      assert.notEqual(c.id, 'leo-chef');
    }
    const ids = r.candidats.map(c => c.id); assert.equal(new Set(ids).size, ids.length, 'sans doublon');
  }
  assert.equal((await Ag.candidats('teste mon appli')).competence, 'tests');
  const p = await Ag.candidats('trouve des clients au Cameroun');
  assert.ok(p.candidats.every(c => c.pret), 'au moins 2 utilisables : seulement des utilisables');
});

test('coûts lus dans tarifs.mjs, sans réseau', async () => {
  const def = id => Ag.CATALOGUE.find(a => a.id === id);
  assert.deepEqual(Ag.coutDe(def('claude-code')), { niveau: 'payant', texte: 'Payant : Claude Pro, 20 $ par mois' });
  assert.deepEqual(Ag.coutDe(def('apollo')), { niveau: 'partiel', texte: 'Gratuit avec des limites' });
  assert.deepEqual(Ag.coutDe(def('sellbird')), { niveau: 'gratuit', texte: 'Gratuit' });
  // Un sous-agent : gratuit en mode gratuit ; sinon il peut passer par Claude Code ou Codex (payants).
  assert.deepEqual(Ag.coutDe({ type: 'sousagent', gratuit: true }, 'gratuit'), { niveau: 'gratuit', texte: 'Gratuit (tes cerveaux branchés)' });
  assert.equal(Ag.coutDe({ type: 'sousagent', gratuit: true }, 'auto').texte, 'Gratuit, ou payant via Claude Code / Codex s’ils sont connectés');
  const p = await Ag.candidats('trouve des clients au Cameroun');
  assert.ok(p.candidats.some(c => c.cout.texte === 'Gratuit'), 'Sellbird est gratuit');
  const t = await Ag.candidats('teste mon appli');
  assert.ok(t.candidats.filter(c => c.type === 'sousagent').every(c => c.cout.niveau === 'partiel'), 'sous-agent en mode auto');
});

test('mode gratuit : aucun candidat payant (pas de Claude Code)', async () => {
  writeFileSync(CONFIG, JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] }, agents: { moteur: 'gratuit' } }));
  try {
    for (const t of ['écris un post', 'programme une petite appli', 'rédige un contrat']) {
      const r = await Ag.candidats(t);
      assert.ok(!r.candidats.some(c => c.id === 'claude-code'), t);
      assert.ok(r.candidats.every(c => c.cout.niveau !== 'payant'), t);
    }
    // Choisir un agent payant hors des 3 montrés est refusé aussi (vérification sur tout le vivier).
    await assert.rejects(Ag.embaucherPourTache({ texte: 'programme une petite appli', agent: 'claude-code' }), /Choisis un des candidats proposés\./);
    await assert.rejects(Ag.embaucherPourTache({ texte: 'programme une petite appli', agent: 'codex' }), /Choisis un des candidats proposés\./);
    const t = await Ag.candidats('teste mon appli');
    assert.ok(t.candidats.filter(c => c.type === 'sousagent').every(c => c.cout.texte === 'Gratuit (tes cerveaux branchés)'));
    const geminiPret = (await Ag.vue()).equipe.some(a => a.id === 'gemini-cli' && a.pret);
    if (!geminiPret) assert.ok(!t.candidats.some(c => c.id === 'sa-avis-exterieur'), 'avis extérieur sans moteur gratuit : pas proposé');
  } finally { writeFileSync(CONFIG, JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] } })); }
});

test('demandes refusées : texte vide, agent hors liste, agent pas une chaîne', async () => {
  await assert.rejects(Ag.candidats(''), /Décris le travail\./);
  await assert.rejects(Ag.candidats('   '), /Décris le travail\./);
  await assert.rejects(Ag.candidats(42), /Décris le travail\./);
  await assert.rejects(Ag.embaucherPourTache({ texte: '', agent: 'apollo' }), /Décris le travail\./);
  await assert.rejects(Ag.embaucherPourTache({ texte: 'trouve des clients', agent: 'harvey' }), /Choisis un des candidats proposés\./);
  await assert.rejects(Ag.embaucherPourTache({ texte: 'trouve des clients', agent: { id: 'apollo' } }), /Choisis un des candidats proposés\./);
  await assert.rejects(Ag.embaucherPourTache({ texte: 'trouve des clients' }), /Choisis un des candidats proposés\./);
  assert.equal((await Ag.candidats('x'.repeat(900))).competence, 'redaction', 'texte long tronqué sans erreur');
});

test('embaucher : la fiche s’ouvre (temporaire hors équipe), la mission part, puis la fiche se ferme', async () => {
  const avant = B.lire({ n: 1 })[0]?.n || 0;
  const r = await Ag.candidats('trouve des clients au Cameroun');
  const choix = r.candidats.find(c => !c.dansEquipe && c.pret);
  assert.ok(choix, 'un candidat hors équipe');
  const { fiche, mission } = await Ag.embaucherPourTache({ texte: 'trouve des clients au Cameroun', agent: choix.id });
  assert.equal(fiche.temporaire, true);
  assert.equal(fiche.agent.id, choix.id);
  assert.equal(fiche.competence, 'prospection');
  assert.equal(fiche.mission, mission.id, 'fiche rattachée à la mission');
  assert.match(fiche.ouverte, /^\d{4}-\d\d-\d\dT/);
  assert.equal(mission.fiche, fiche.id);
  const l = B.lire({ depuis: avant, n: 200 });
  assert.ok(l.some(x => x.quoi === 'fiche-ouverte' && x.qui === choix.id), 'fiche-ouverte notée');
  // Hors ligne, la mission se termine vite : la fiche se ferme toute seule et l'agent repart.
  const f = await ficheFermee(fiche.id);
  assert.notEqual(f.statut, 'ouverte', 'la fiche se ferme à la fin de la mission');
  assert.ok(['faite', 'echec'].includes(f.statut));
  assert.ok(f.fermee);
  const m = Ag.lireMission(mission.id);
  assert.ok(m.etapes.some(e => e.agent?.id === choix.id), 'l’agent choisi a travaillé sur la mission');
  const e = lireEtat();
  assert.ok(!e.equipe.includes(choix.id), 'l’agent temporaire quitte l’équipe');
  assert.ok(!(e.sortis || []).includes(choix.id), 'pas noté comme « sorti »');
  assert.ok(B.lire({ depuis: avant, n: 200 }).some(x => x.quoi === 'fiche-fermee' && x.qui === choix.id), 'fiche-fermee notée');
  assert.ok(Ag.fiches().length >= 1 && (await Ag.vue()).fiches.some(x => x.id === fiche.id), 'vue() montre les fiches');
});

test('fermerFiche : retire l’agent temporaire, sans « sortis » ; une 2e fermeture ne change rien', () => {
  const id = poserFiche('clay', 'Clay');
  assert.ok(lireEtat().equipe.includes('clay'));
  const f = Ag.fermerFiche(id);
  assert.equal(f.statut, 'fermee');
  const e = lireEtat();
  assert.ok(!e.equipe.includes('clay')); assert.ok(!(e.sortis || []).includes('clay'));
  const encore = Ag.fermerFiche(id, 'faite');
  assert.equal(encore.statut, 'fermee', 'idempotent'); assert.equal(encore.fermee, f.fermee);
  assert.throws(() => Ag.fermerFiche('inconnue'), /Fiche introuvable\./);
});

test('embauché pour de bon pendant la fiche : il reste après la fermeture', () => {
  const id = poserFiche('lindy', 'Lindy');
  Ag.ajouter('lindy');
  assert.equal(lireEtat().fiches.find(x => x.id === id).temporaire, false);
  Ag.fermerFiche(id, 'faite');
  assert.ok(lireEtat().equipe.includes('lindy'));
  Ag.retirer('lindy');
});

test('encore sur une autre fiche ouverte : il reste jusqu’à la dernière', () => {
  const a = poserFiche('relevance', 'Relevance AI'), b = poserFiche('relevance', 'Relevance AI');
  Ag.fermerFiche(a);
  assert.ok(lireEtat().equipe.includes('relevance'));
  Ag.fermerFiche(b);
  assert.ok(!lireEtat().equipe.includes('relevance'));
});

test('le journal du bureau accepte les deux nouveaux événements', () => {
  assert.ok(B.QUOI.includes('fiche-ouverte') && B.QUOI.includes('fiche-fermee'));
});

test('routes : réponses et erreurs lisibles (appel direct du routeur)', async () => {
  const { router } = await import('../src/api-parametres.mjs');
  const appel = async (method, chemin, corpsJson) => {
    let sortie = null;
    const r = await router({ method }, new URL('http://x/api/' + chemin), (code, data) => { sortie = { code, data }; return true; }, async () => corpsJson);
    assert.equal(r, true, chemin); return sortie;
  };
  const c = await appel('POST', 'agents/candidats', { texte: 'teste mon appli' });
  assert.equal(c.code, 200); assert.equal(c.data.competence, 'tests');
  assert.deepEqual(await appel('POST', 'agents/candidats', null), { code: 400, data: { erreur: 'Décris le travail.' } });
  assert.deepEqual(await appel('POST', 'agents/embaucher', { texte: 'trouve des clients', agent: 'harvey' }), { code: 400, data: { erreur: 'Choisis un des candidats proposés.' } });
  assert.deepEqual(await appel('POST', 'agents/fiche/inconnue/fermer', null), { code: 400, data: { erreur: 'Fiche introuvable.' } });
  const l = await appel('GET', 'agents/fiches');
  assert.equal(l.code, 200); assert.ok(Array.isArray(l.data));
  const id = poserFiche('clay', 'Clay');
  const f = await appel('POST', `agents/fiche/${id}/fermer`, null);
  assert.equal(f.code, 200); assert.equal(f.data.statut, 'fermee');
  // Corps illisible : message en français, pas l'erreur technique.
  const illisible = async (method, chemin) => { let sortie = null; await router({ method }, new URL('http://x/api/' + chemin), (code, data) => { sortie = { code, data }; return true; }, async () => { throw new SyntaxError('Unexpected token'); }); return sortie; };
  assert.deepEqual(await illisible('POST', 'agents/candidats'), { code: 400, data: { erreur: 'Demande illisible.' } });
  assert.deepEqual(await illisible('POST', 'agents/embaucher'), { code: 400, data: { erreur: 'Demande illisible.' } });
});

test('route embaucher : un agent pas installé donne « Installe d’abord … »', async t => {
  const { router } = await import('../src/api-parametres.mjs');
  const pasInstalle = (await Ag.vue()).aEnvisager.concat((await Ag.vue()).pasUtiles, (await Ag.vue()).prioritaires).find(a => a.type === 'cli' && !a.pret && a.gratuit === true && a.competences.includes('code'));
  if (!pasInstalle) { t.skip('tous les agents de code sont installés sur ce PC'); return; }
  let sortie = null;
  await router({ method: 'POST' }, new URL('http://x/api/agents/embaucher'), (code, data) => { sortie = { code, data }; return true; }, async () => ({ texte: 'programme une petite appli', agent: pasInstalle.id }));
  assert.equal(sortie.code, 400); assert.equal(sortie.data.erreur, `Installe d’abord ${pasInstalle.nom}.`);
});

test('l’agent choisi travaille vraiment, même si le plan ne parle pas de sa compétence', async () => {
  const r = await Ag.candidats('teste mon appli');
  assert.equal(r.competence, 'tests');
  const choix = r.candidats.find(c => c.pret);
  assert.ok(choix, 'un candidat pour les tests');
  const { fiche, mission } = await Ag.embaucherPourTache({ texte: 'teste mon appli', agent: choix.id });
  assert.equal(fiche.enCours, true, 'mission en cours : la page cache « Fermer »');
  await ficheFermee(fiche.id);
  const m = Ag.lireMission(mission.id);
  assert.ok(m.etapes.some(e => e.competence === 'tests'), 'le plan contient la compétence demandée');
  assert.ok(m.etapes.some(e => e.agent?.id === choix.id), 'une étape est faite (ou tentée) par l’agent choisi');
  assert.equal(Ag.fiches().find(x => x.id === fiche.id).enCours, false);
});

test('la mission plante au départ : la fiche se ferme en « pas abouti » et l’agent temporaire repart', async () => {
  const r = await Ag.candidats('trouve des clients au Cameroun');
  const choix = r.candidats.find(c => !c.dansEquipe && c.pret);
  await assert.rejects(Ag.embaucherPourTache({ texte: 'trouve des clients au Cameroun', agent: choix.id }, { lancer: async () => { throw new Error('panne'); } }), /panne/);
  const f = Ag.fiches().find(x => x.agent?.id === choix.id && x.resultat === 'panne');
  assert.ok(f, 'la fiche existe'); assert.equal(f.statut, 'echec');
  assert.ok(!Ag.fiches().some(x => x.statut === 'ouverte' && x.agent?.id === choix.id), 'aucune fiche laissée ouverte');
  assert.ok(!lireEtat().equipe.includes(choix.id));
});

test('responsable temporaire : il perd son poste quand sa fiche se ferme', () => {
  const id = poserFiche('clay', 'Clay');
  const e = lireEtat(); e.responsables = { ...(e.responsables || {}), commercial: 'clay' }; writeFileSync(AGENTS, JSON.stringify(e));
  Ag.fermerFiche(id);
  const apres = lireEtat();
  assert.ok(!apres.equipe.includes('clay'));
  assert.ok(!Object.values(apres.responsables || {}).includes('clay'), 'plus responsable');
});

test('plus de 30 fiches : les ouvertes restent, seules les fermées les plus anciennes partent', async () => {
  const vieille = poserFiche('gamma', 'Gamma');
  const e = lireEtat();
  for (let i = 0; i < 35; i++) e.fiches.push({ id: 'x' + i, texte: 't', competence: 'prospection', agent: { id: 'apollo', nom: 'Apollo.io' }, temporaire: false, statut: 'faite', ouverte: new Date().toISOString() });
  writeFileSync(AGENTS, JSON.stringify(e));
  const { fiche } = await Ag.embaucherPourTache({ texte: 'trouve des clients au Cameroun', agent: (await Ag.candidats('trouve des clients au Cameroun')).candidats.find(c => c.pret).id });
  const s = lireEtat();
  assert.ok(s.fiches.some(f => f.id === vieille && f.statut === 'ouverte'), 'la vieille fiche ouverte est gardée');
  assert.ok(s.fiches.some(f => f.id === fiche.id));
  assert.ok(s.fiches.filter(f => f.statut !== 'ouverte').length <= 30, '30 fermées au plus');
  assert.ok(!s.fiches.some(f => f.id === 'x0'), 'la plus ancienne fermée est partie');
  assert.ok(s.equipe.includes('gamma'), 'gamma reste tant que sa fiche est ouverte');
  Ag.fermerFiche(vieille);
  assert.ok(!lireEtat().equipe.includes('gamma'));
  await ficheFermee(fiche.id);
});

test('ménage au démarrage : une fiche ouverte d’une session fermée se ferme, une récente reste', () => {
  const perdue = poserFiche('lindy', 'Lindy', true, { ouverte: '2026-01-01T00:00:00.000Z', mission: 'perdue' });
  const recente = poserFiche('clay', 'Clay');
  assert.ok(Ag.menageFiches() >= 1);
  const f = Ag.fiches().find(x => x.id === perdue);
  assert.equal(f.statut, 'echec'); assert.match(f.resultat, /interrompue/);
  assert.ok(!lireEtat().equipe.includes('lindy'), 'l’agent temporaire repart');
  assert.equal(Ag.fiches().find(x => x.id === recente).statut, 'ouverte', 'fiche de cette session : pas touchée');
  Ag.fermerFiche(recente);
});

test('course : deux embauches coup sur coup du même agent hors équipe → deux fiches temporaires', async () => {
  const t = 'trouve des clients au Cameroun';
  const choix = (await Ag.candidats(t)).candidats.find(c => !c.dansEquipe && c.pret);
  const [a, b] = await Promise.all([Ag.embaucherPourTache({ texte: t, agent: choix.id }), Ag.embaucherPourTache({ texte: t, agent: choix.id })]);
  assert.equal(a.fiche.temporaire, true); assert.equal(b.fiche.temporaire, true);
  await ficheFermee(a.fiche.id); await ficheFermee(b.fiche.id);
  assert.ok(!lireEtat().equipe.includes(choix.id), 'il repart après la dernière fiche');
});

test('un agent temporaire ne travaille que pour la mission de sa fiche', async () => {
  const id = poserFiche('clay', 'Clay'); // Clay est là pour une autre fiche
  const m = await Ag.lancerMission('trouve des clients au Cameroun');
  for (let t = 0; t < 6000 && Ag.lireMission(m.id).statut === 'en-cours'; t += 20) await attendre(20);
  assert.ok(!Ag.lireMission(m.id).etapes.some(e => e.agent?.id === 'clay'), 'Clay n’est pas pris pour une autre mission');
  Ag.fermerFiche(id);
});

test('les événements fiche-ouverte et fiche-fermee portent la mission', async () => {
  const avant = B.lire({ n: 1 })[0]?.n || 0;
  const t = 'trouve des clients au Cameroun';
  const choix = (await Ag.candidats(t)).candidats.find(c => c.pret);
  const { fiche, mission } = await Ag.embaucherPourTache({ texte: t, agent: choix.id });
  await ficheFermee(fiche.id);
  const l = B.lire({ depuis: avant, n: 200 });
  assert.ok(l.some(x => x.quoi === 'fiche-ouverte' && x.mission === mission.id));
  assert.ok(l.some(x => x.quoi === 'fiche-fermee' && x.mission === mission.id));
});

test('agents.json abîmé : fiches pas en tableau ou fiche sans agent, sans planter', async () => {
  const sauve = readFileSync(AGENTS, 'utf8');
  try {
    writeFileSync(AGENTS, JSON.stringify({ equipe: [], retires: [], missions: [], fiches: 'abc' }));
    assert.deepEqual(Ag.fiches(), []); assert.deepEqual((await Ag.vue()).fiches, []);
    writeFileSync(AGENTS, JSON.stringify({ equipe: [], retires: [], missions: [], fiches: [{ id: 'q', statut: 'ouverte' }] }));
    assert.equal(Ag.fermerFiche('q').statut, 'fermee');
  } finally { writeFileSync(AGENTS, sauve); }
});
