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
function poserFiche(agent, nom, temporaire = true) {
  const e = lireEtat(), id = 'f' + Math.random().toString(16).slice(2, 9);
  e.fiches = [...(e.fiches || []), { id, texte: 'travail de test', competence: 'prospection', agent: { id: agent, nom }, temporaire, ouverte: new Date().toISOString(), statut: 'ouverte', mission: null, fermee: null, resultat: null }];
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
  const r = await Ag.candidats('écris un long article');
  const cc = r.candidats.find(c => c.id === 'claude-code');
  if (cc) assert.equal(cc.cout.texte, 'Payant : Claude Pro, 20 $ par mois');
  const p = await Ag.candidats('trouve des clients au Cameroun');
  const apollo = p.candidats.find(c => c.id === 'apollo');
  if (apollo) assert.deepEqual(apollo.cout, { niveau: 'partiel', texte: 'Gratuit avec des limites' });
  assert.ok(p.candidats.some(c => c.cout.texte === 'Gratuit'), 'Sellbird est gratuit');
});

test('mode gratuit : aucun candidat payant (pas de Claude Code)', async () => {
  writeFileSync(CONFIG, JSON.stringify({ ia: { fournisseur: 'aucune' }, profil: { metiers: [] }, agents: { moteur: 'gratuit' } }));
  try {
    for (const t of ['écris un post', 'programme une petite appli', 'rédige un contrat']) {
      const r = await Ag.candidats(t);
      assert.ok(!r.candidats.some(c => c.id === 'claude-code'), t);
      assert.ok(r.candidats.every(c => c.cout.niveau !== 'payant'), t);
    }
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

test('routes branchées dans api-parametres.mjs, avant les routes génériques', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/api-parametres.mjs', import.meta.url)), 'utf8');
  assert.ok(/id === 'candidats' && !action && m === 'POST'/.test(src));
  assert.ok(/id === 'embaucher' && !action && m === 'POST'/.test(src));
  assert.ok(/id === 'fiches' && !action && m === 'GET'/.test(src));
  assert.ok(/id === 'fiche' && action && morceaux\[3\] === 'fermer' && m === 'POST'/.test(src));
  assert.ok(src.indexOf("id === 'candidats'") < src.indexOf("action === 'ajouter'"));
  for (const msg of ['Décris le travail.', 'Choisis un des candidats proposés.', 'Fiche introuvable.', 'Installe d’abord ', 'Demande illisible.']) assert.ok(src.includes(msg), msg);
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
});
