// « Lis, comprends et explique-moi les points clés » : pour chaque sorte de document, avec un faux Ollama (aucun réseau).
// L'attestation, les bulletins et l'article de test/documents sont inventés (fabriquer.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const DOCS = join(dirname(fileURLToPath(import.meta.url)), 'documents'), ETAT = mkdtempSync(join(tmpdir(), 'leo-explique-'));
process.env.DISLEO_DIR = ETAT; process.env.MANDAT_DIR = ETAT; process.env.MANDAT_RESEAU = 'bonne'; delete process.env.OLLAMA_HOST;
const regler = ia => writeFileSync(join(ETAT, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto', ...ia } })); regler({});
const L = await import('../src/documents/lecture.mjs'), F = await import('../src/documents/fiche.mjs'), E = await import('../src/documents/ecrire.mjs'), R = await import('../src/documents/repondre.mjs'), { avecFlux } = await import('../src/flux.mjs'), J = await import('../src/journal.mjs');
const { passages } = await import('../src/documents/passages.mjs');
const doc = async n => { const d = await L.lireDocument(join(DOCS, n)); return d.attente.length ? L.lireLesImages(d) : d; };
const fiche = async n => F.ficheDe(passages(await doc(n)).filter(p => !p.calculs)), champ = (f, n) => f.champs.find(c => c.nom === n)?.valeur;

// Le faux Ollama : il écrit ses cases petit bout par petit bout, comme le vrai. « ecrit » : la réponse ; « casse » : il meurt après n bouts.
const LOCAL = { url: 'http://127.0.0.1:11434/v1', modele: 'qwen3:4b', nom: 'Ollama (sur ton PC)', enLigne: false };
let appels = [], ollama = () => ({}); const vrai = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  u = String(u); if (!/^http:\/\/127\.0\.0\.1:11434\/api\/(?:generate|chat)$/.test(u)) throw new TypeError('fetch failed');
  const corps = JSON.parse(o.body); appels.push({ u, corps, dit: corps.prompt || corps.messages.map(m => m.content).join('\n') });
  const r = ollama(appels.at(-1), appels.length); if (r.lent) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_HEADERS_TIMEOUT' } }); if (r.statut) return new Response('{"error":"non"}', { status: r.statut });
  const t = typeof r.ecrit === 'string' ? r.ecrit : JSON.stringify(r.ecrit), bouts = t.match(/[\s\S]{1,7}/g) || [], enc = new TextEncoder(); let i = 0;
  return new Response(new ReadableStream({ pull(c) { if (r.casse !== undefined && i >= r.casse) return c.error(new Error('coupé')); if (i < bouts.length) return c.enqueue(enc.encode(JSON.stringify(corps.prompt ? { response: bouts[i++] } : { message: { content: bouts[i++] } }) + '\n')); c.enqueue(enc.encode(JSON.stringify({ done: true, done_reason: r.fin || 'stop' }) + '\n')); c.close(); } }));
};
test.after(() => { globalThis.fetch = vrai; });
const CLES = 'lis le document, comprends-le et explique-moi les points clés par ordre d’importance';
async function demander(nom, question = CLES, { modele = 'qwen3:4b', services = [] } = {}) {
  appels = []; const vu = []; const r = await avecFlux({ surMorceau: t => vu.push(t), surEfface: () => vu.push('<EFFACE>') }, () => R.repondreDocuments({ refs: [{ chemin: join(DOCS, nom), nom }], question, cerveauDuPc: async () => ({ local: { ...LOCAL, modele }, souci: null, ouvert: false }), destinations: async () => services }));
  return { ...r, vu };
}
const POINTS = { document: 'Une attestation de travail de la Pépinière Les Trois Calaos.', points: [{ aspect: 'Le poste', explication: 'Ibrahim Fouda Nkolo était responsable des serres. Il s’occupait aussi de l’arrosage.', passage: 1 }, { aspect: 'Les dates', explication: 'Il a travaillé du 4 mars 2024 au 30 septembre 2026.', passage: 1 }, { aspect: 'Son sérieux', explication: 'La directrice dit qu’il est ponctuel. Il est sérieux. La directrice dit qu’il est ponctuel. Il est sérieux. (45 mots)', passage: 2 }], verifier: 'Rien.' };

test('Toutes les sortes de fichiers se lisent : vieux Word et PowerPoint, LibreOffice, RTF, EPUB, page web', async () => {
  for (const [n, sorte] of [['jardin.doc', 'Word'], ['jardin.odt', 'LibreOffice'], ['jardin.rtf', 'RTF'], ['jardin.epub', 'livre EPUB'], ['jardin.html', 'page web']]) {
    const d = await doc(n), t = d.unites.flatMap(u => u.paragraphes.map(p => p.texte)).join('\n');
    assert.equal(d.formatNom, sorte, n); assert.match(t, /L’adhésion coûte 12 000 FCFA par an/, n); assert.match(t, /Motoculteur \| 6 000 FCFA/, n); assert.match(t, /20 m²/, n);
    assert.deepEqual(d.unites.map(u => u.lieu), ['début du document', '« Article 1 – Adhésion »', '« Article 2 – Parcelles »', '« Article 3 – Eau »'], n); assert.doesNotMatch(t, /[<>{}\\]|\x07/, n);
  }
  for (const n of ['fete.ppt', 'fete.odp']) { const d = await doc(n); assert.equal(d.total, 3, n); assert.deepEqual(d.unites.map(u => u.titre), ['Fête du quartier', 'Budget', 'Équipe'], n); assert.match(d.unites[1].paragraphes.map(p => p.texte).join(' '), /850 000 FCFA/); }
  assert.match((await doc('ancien.doc')).unites[0].paragraphes[0].texte, /12 avril 2027 à 9 h 30/);
});

test('Fichiers piégés ou coupés dans ces formats : une raison claire, jamais un plantage', async () => {
  for (const [n, k] of [['jardin.doc', 9000], ['fete.ppt', 20000], ['jardin.odt', 9000], ['jardin.epub', 2000]]) { const f = join(ETAT, n); writeFileSync(f, readFileSync(join(DOCS, n)).subarray(0, k)); await assert.rejects(L.lireDocument(f), e => e.name === 'ErreurDocument', n); }
  const { lignesHtml, lireRtf } = await import('../src/documents/autres.mjs');
  assert.deepEqual(lignesHtml('<p>Bonjour<script>alert("<p>non</p>")</script> &eacute;t&eacute; <b>vert</b></p><!-- caché --><li>un</li>').map(x => x.texte), ['Bonjour été vert', '- un']);
  assert.match(lireRtf(Buffer.from('{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\uc1 Pr\\u233\\\'e9nom : L\\\'e9a\\par{\\*\\secret non} fin}', 'latin1')).unites[0].paragraphes.map(p => p.texte).join('|'), /^Prénom : Léa\|fin$/);
});

test('La fiche : qui, poste, dates, missions, mot pour mot, avec la page ; les fautes de lecture sûres sont nettoyées', async () => {
  const f = await fiche('attestation-scan.pdf');
  assert.equal(f.sorte, 'une attestation de travail'); assert.match(champ(f, 'Personne'), /Fouda Nkolo$/); assert.match(champ(f, 'Poste'), /^Responsable des serres et de l’arrosage$/);
  assert.equal(champ(f, 'Période'), 'du 4 mars 2024 au 30 septembre 2026'); assert.equal(champ(f, 'Missions').length, 7); assert.ok(champ(f, 'Missions').every(x => /^\p{Ll}/u.test(x)));
  assert.match(F.texteFiche(f), /\*\*Poste\*\* : Responsable des serres et de l’arrosage \(page 1\)/);
  assert.equal((await fiche('bulletin-paie.pdf')).sorte, 'un bulletin de paie'); assert.equal((await fiche('bulletin-scolaire.pdf')).sorte, 'un bulletin scolaire'); assert.equal((await fiche('analyses.pdf')).sorte, 'un bulletin d’analyses de santé');
  assert.equal((await fiche('meteo.txt')).sorte, 'un bulletin météo'); assert.equal((await fiche('contrat.pdf')).sorte, 'un contrat de location'); assert.equal((await fiche('article.docx')).sorte, null);
  assert.equal(F.nettoyerLu('—*{0)5>]\n|| nous quitte, il à assuré un rendez-vous à 9 h.\n“l\'aire sur 40 m? ;\n1\nM. Ili Atangana'), 'Il nous quitte, il a assuré un rendez-vous à 9 h.\n- l’aire sur 40 m² ;\n1\nM. Ili Atangana');
});

test('Nettoyage et fiche : aucun montant perdu, aucune fausse correction, aucun champ inventé', () => {
  for (const l of ['Total à payer 125 000 F', '-5 %', '- 8 %', '-3 €', 'O+', 'A', '1', 'Consommation d’eau : 45 m? ;', 'Le bâtiment I1 est fermé', '+ frais de port 5 €', 'Il a droit à suivi médical']) assert.equal(F.nettoyerLu(l), l);
  assert.equal(F.nettoyerLu('Loyer mensuel ........................ 450 €'), 'Loyer mensuel … 450 €'); assert.equal(F.nettoyerLu('~ | ° =\n»;:'), '');
  const f = t => F.ficheDe([{ texte: t, lieu: 'page 1' }]), v = (t, n) => champ(f(t), n);
  assert.equal(f('Madame,\nJ’ai bien reçu votre lettre du 3 mai. Veuillez trouver ci-joint le contrat.\nCordialement').sorte, 'une lettre'); assert.equal(v('Madame,\nVeuillez trouver ci-joint le contrat de Paul.', 'À faire'), undefined);
  assert.equal(f('Compétences\nCertificat Scrum Master 2021\nExpérience professionnelle\nVendeur').sorte, 'un CV');
  assert.equal(v('Elle travaille en qualité de Directrice du marketing du 1er mai 2024 au 2 juin 2025.', 'Poste'), 'Directrice du marketing'); assert.equal(v('En tant que locataire vous devez payer.', 'Poste'), undefined); assert.equal(v('Nom :\nPrénom : Jean', 'Personne'), undefined);
  assert.match(F.verifierComptes('Salaire brut | 165 000 FCFA\nTotal des retenues | 11 000 FCFA\nNet à payer : 144 000 FCFA', 'un bulletin de paie'), /fait 154 000, mais le net à payer écrit est 144 000/);
  assert.equal(F.verifierComptes('Total HT 100,00\nTVA 20 % 20,00\nTotal TTC 120,00', 'une facture'), null); assert.equal(F.verifierComptes('Net à payer : 5', 'un bulletin de paie'), null);
});

test('Points clés : la fiche tout de suite, puis la réponse en direct avec la page, sans « [1] » à l’écran', async () => {
  ollama = () => ({ ecrit: POINTS }); const r = await demander('attestation-scan.pdf');
  assert.match(r.texte, /^- \*\*Type de document\*\* : attestation de travail\n- \*\*Personne\*\*/); assert.match(r.texte, /\n1\. \*\*Le poste\*\* : Ibrahim Fouda Nkolo était responsable des serres\. Il s’occupait aussi de l’arrosage \(page 1\)/); assert.match(r.texte, /\n3\. \*\*Son sérieux\*\*/); assert.equal(r.texte.split('qu’il est ponctuel').length, 2, 'une phrase répétée en boucle n’est écrite qu’une fois');
  assert.doesNotMatch(r.texte, /À vérifier|\[\d|mots\)/); assert.equal(r.lecture.ou, 'pc'); assert.ok(r.extraits.length);
  const direct = r.vu.join(''); assert.match(r.vu[0], /Type de document/); assert.match(direct, /\*\*Les dates\*\* : Il a travaillé[^\n]*\(page 1\)/); assert.doesNotMatch(direct, /\[\d|EFFACE/); assert.ok(r.vu.length > 3);
  assert.equal(appels.length, 1); assert.ok(appels[0].u.endsWith('/api/generate') && appels[0].corps.raw && appels[0].corps.format.properties.points);
  // Le même travail avec un autre modèle d'Ollama, et même en réflexion « approfondie » (qwen3:4b y perdait plusieurs minutes).
  await demander('contrat.pdf', CLES, { modele: 'gemma3:4b' }); assert.ok(appels[0].u.endsWith('/api/chat') && appels[0].corps.think === false);
  await demander('contrat.pdf', CLES, { modele: 'qwen3:4b-instruct' }); assert.ok(appels[0].corps.raw && !/<think>/.test(appels[0].corps.prompt));
  regler({ reflexion: 'approfondie' }); await demander('contrat.pdf'); assert.ok(appels[0].corps.raw); regler({});
});

test('« en détail », « en 2 points », une question précise à plusieurs parties', async () => {
  ollama = a => ({ ecrit: a.corps.format.properties.points ? POINTS : { direct: 'Ibrahim Fouda Nkolo a travaillé à la pépinière.', passage: 1, suite: [{ aspect: 'poste', info: '- Responsable des serres - et de l’arrosage.', passage: 1 }, { aspect: 'Dates', info: 'Du 4 mars 2024 au 30 septembre 2026.', passage: 1 }] } });
  await demander('contrat.pdf', 'explique-moi ce document en détail'); assert.equal(appels[0].corps.format.properties.points.minItems, 5);
  await demander('contrat.pdf', 'résume ce document en 2 points'); assert.equal(appels[0].corps.format.properties.points.maxItems, 2);
  const r = await demander('attestation-scan.pdf', 'qui, quel poste, quelles dates, quelles missions ?');
  assert.match(r.texte, /^Ibrahim Fouda Nkolo a travaillé à la pépinière \(page 1\)[\s\S]*\n- \*\*Poste\*\* : Responsable des serres, et de l’arrosage[\s\S]*\n- \*\*Dates\*\* : Du 4 mars 2024/); assert.doesNotMatch(r.texte, /Type de document/);
});

test('Le cerveau s’arrête au milieu : ce qui est écrit reste, et Léo le dit', async () => {
  ollama = () => ({ ecrit: POINTS, casse: 38 }); const r = await demander('attestation-scan.pdf');
  assert.match(r.texte, /1\. \*\*Le poste\*\*/); assert.match(r.texte, /Ollama s’est arrêté au milieu|Ollama s’est arrêté sur une erreur/); assert.match(r.texte, /J’ai gardé tout ce qui était déjà écrit/); assert.ok(r.choix.includes('Réessaie avec mon PC')); assert.equal(appels.length, 1);
  assert.doesNotMatch(r.vu.join(''), /EFFACE/);
});

test('PC très lent : Node abandonne après 5 minutes, Léo redemande ; Ollama en erreur : la fiche', async () => {
  ollama = (a, n) => (n === 1 ? { lent: true } : { ecrit: POINTS }); assert.match((await demander('attestation-scan.pdf')).texte, /1\. \*\*Le poste\*\*/); assert.equal(appels.length, 2);
  ollama = () => ({ lent: true }); assert.match((await demander('attestation-scan.pdf')).texte, /Voici la fiche[^\n]*sans écrire un mot/); assert.equal(appels.length, 2);
  ollama = () => ({ statut: 500 }); assert.match((await demander('attestation-scan.pdf')).texte, /Voici la fiche[^\n]*Ollama s’est arrêté sur une erreur/);
});

test('Il raconte ce qu’il va faire, ou n’écrit rien : Léo recommence en plus simple, puis montre la fiche, et note la cause', async () => {
  J.viderErreurs(); let bon = false; const bavard = { ...POINTS, document: 'Je dois répondre en français avec des phrases courtes.' };
  ollama = (a, n) => ({ ecrit: n === 1 ? bavard : bon ? POINTS : '{}' });
  bon = true; let r = await demander('attestation-scan.pdf'); assert.equal(appels.length, 2); assert.match(r.texte, /1\. \*\*Le poste\*\*/); assert.deepEqual([appels[0], appels[1]].map(a => a.corps.format.properties.points.minItems), [4, 2]);
  bon = false; r = await demander('attestation-scan.pdf', CLES, { services: ['OpenRouter'] });
  assert.equal(r.fiche, true); assert.match(r.texte, /^Voici la fiche de ton document/); assert.match(r.texte, /\*\*Missions\*\* \(page 1\) :\n {2}- le suivi quotidien de six serres/); assert.doesNotMatch(r.texte, /passages qui parlent|Je dois répondre/);
  assert.deepEqual(r.formulaire.choix.map(c => c.label), ['Réessaie avec mon PC', 'Oui, envoie à OpenRouter', 'Non, garde-le sur mon PC']);
  const e = J.erreurs(); assert.equal(e.length, 1); assert.match(JSON.stringify(e[0]), /Ollama/); assert.doesNotMatch(JSON.stringify(e), /Fouda|Calaos|serres/, 'rien du document dans le journal');
});

test('« Je ne le trouve pas » trop vite : il relit une fois avant de le dire', async () => {
  const non = { direct: 'Je ne le trouve pas dans ce que j’ai lu.', passage: 1, suite: [] }; ollama = (a, n) => ({ ecrit: n === 1 ? non : { direct: 'Le bail dure de 1er mars 2027 à 28 février 2029.', passage: 3, suite: [] } });
  let r = await demander('contrat.pdf', 'jusqu’à quand ?'); assert.equal(r.texte, 'Le bail dure du 1er mars 2027 au 28 février 2029 (page 3).'); assert.match(appels[1].dit, /avec d’autres mots/);
  ollama = () => ({ ecrit: { ...non, direct: 'Rien trouvé.' } }); r = await demander('contrat.pdf', 'quel est le nom du chien ?'); assert.equal(r.texte, 'Je ne le trouve pas dans ce que j’ai lu.'); assert.equal(appels.length, 2);
});

test('Une vraie réponse n’est jamais remplacée ; sa mise en page à lui passe avant la nôtre ; pas Ollama : le chemin habituel', async () => {
  ollama = () => ({ ecrit: { direct: 'Non, le locataire n’est pas dans l’obligation de payer la taxe.', passage: 2, suite: [] } }); assert.match((await demander('contrat.pdf', 'dois-je payer la taxe ?')).texte, /^Non, le locataire/); assert.equal(appels.length, 1);
  await demander('contrat.pdf', 'résume ce document en une phrase'); assert.ok(appels[0].corps.format.properties.direct);
  ollama = () => ({ ecrit: { ...POINTS, verifier: 'Aucune signature n’apparaît dans le passage 2.' } }); assert.match((await demander('attestation-scan.pdf')).texte, /À vérifier\*\* : Aucune signature n’apparaît\./);
  ollama = () => ({ ecrit: '        '.repeat(80) }); assert.equal((await demander('attestation-scan.pdf')).fiche, true, 'il n’écrit que des espaces : arrêté tout de suite');
});

test('Une facture collée dans un règlement ne fait pas du règlement une facture', async () => {
  ollama = () => ({ ecrit: POINTS }); const r = await demander('reglement.docx'); assert.doesNotMatch(r.texte, /: facture|Garage du Centre/); assert.match(appels[0].dit, /Garage du Centre/);
});

test('Un papier de santé : Léo explique, et rappelle qu’il n’est pas soignant ; « à vérifier » reste s’il y a un doute', async () => {
  ollama = () => ({ ecrit: { document: 'Un bilan de sang.', points: [{ aspect: 'Hémoglobine', explication: 'Elle est à 10,4 g/dL, sous les valeurs de référence (12 à 16).', passage: 1 }], verifier: 'Le cholestérol est au-dessus de 2,00.' } });
  const r = await demander('analyses.pdf'); assert.match(r.texte, /seul un soignant peut dire/); assert.match(r.texte, /\*\*À vérifier\*\* : Le cholestérol/); assert.match(appels[0].dit, /Ne dis jamais quelle maladie/);
  assert.match(appels[0].dit, /Calculs exacts faits par Léo :\n- Hémoglobine : 10,4 g\/dL, en dessous des valeurs normales \(12 à 16\)/); assert.match(r.texte, /\*\*Hors des valeurs normales\*\* \(page 1\) :\n {2}- Hémoglobine[^\n]*\n {2}- Cholestérol total : 2,35 g\/L, au-dessus des valeurs normales \(moins de 2,00\)\n/);
  assert.deepEqual(F.valeursDe('Glycémie : 0,92 g/L (0,70 à 1,10)\nGlobules blancs | 6 200 /mm3 | 4 000 à 10 000\nLe 3 mars 2024 à 7 h').map(x => x.etat), ['normale', 'normale']);
  ollama = () => ({ ecrit: POINTS }); assert.match((await demander('bulletin-paie.pdf')).texte, /Le compte n’y est pas : le salaire brut \(165 000\) moins les retenues \(11 000\) fait 154 000/);
});

test('Long document : une seule lecture, du début à la fin, dans la limite du petit cerveau', async () => {
  ollama = () => ({ ecrit: POINTS }); const r = await demander('guide-long.pdf'); assert.equal(appels.length, 1); assert.ok(appels[0].dit.length < 12_000);
  assert.match(appels[0].dit, /Des titres du document :\nChapitre 1 /); assert.match(appels[0].dit, /Chapitre 120 /); assert.match(r.texte, /j’ai lu les pages 1, [^\n]*1[01]\d/);
});

test('Quelles demandes parlent de tout le document', () => {
  for (const q of [CLES, 'explique-moi en détail', 'explique en détail ce document', 'lis ce document et explique moi tout', 'analyse ce document', 'explique ce bulletin', 'explique cet article simplement', 'quels sont les points les plus importants ?', 'dis moi tout ce qu’il y a dedans']) assert.ok(R.estGlobale(q), q);
  for (const q of ['quel est le loyer ?', 'explique la clause de résiliation', 'qui a signé ?', 'qui, quel poste, quelles dates ?', 'explique-moi l’article 3', 'lis la page 3', 'et moi ?', 'que dit ce document sur la caution ?']) assert.ok(!R.estGlobale(q), q);
});

test('Le lecteur de cases accepte tout découpage, les guillemets et les accents échappés', () => {
  const j = '{"document":"Un \\"mot\\" \\u00e9crit","points":[{"aspect":"A: [1]","explication":"b, {c}","passage":12.0}]}';
  for (const pas of [1, 2, 5, 500]) { let t = ''; const lire = E.lecteurForme((c, e, x) => { t += e === 'debut' ? `<${c}>` : x; }); for (let i = 0; i < j.length; i += pas) lire(j.slice(i, i + pas)); assert.equal(t, '<document>Un "mot" écrit<aspect>A: [1]<explication>b, {c}<passage>12.0'); }
});
test('la fiche met devant ce qui compte le plus : la moyenne d’un bulletin, la décision d’une réunion', async () => {
  const { ficheDe } = await import('../src/documents/fiche.mjs'), noms = t => ficheDe([{ texte: t, lieu: 'page 1' }]).champs.map(c => c.nom);
  const b = ficheDe([{ texte: 'BULLETIN SCOLAIRE, 2e trimestre\nÉlève : Irène Diallo, classe de 3e B.\nFrançais : 12/20.\nMoyenne générale : 11,25/20. Moyenne de la classe : 12,1/20.', lieu: 'page 1' }]).champs[0];
  assert.equal(b.nom, 'Moyenne générale'); assert.equal(b.valeur, '11,25/20 (classe : 12,1/20)');
  assert.equal(noms('COMPTE RENDU DE RÉUNION\nDécision : la fête aura lieu le 19 janvier 2027.\nLe budget voté est de 3 600 €.')[0], 'Décision');
  assert.ok(!noms('FACTURE n° 12\nTotal à payer : 40 €\nDécision : aucune').includes('Décision'));
});
test('« explique-moi les ponts cles par odre d’importance » : tout le document, malgré les fautes', async () => {
  const { estGlobale } = await import('../src/documents/repondre.mjs');
  for (const q of ['lis le document et explique-moi les ponts cles par odre d importance', 'explique-moi les pints clés']) assert.equal(estGlobale(q), true, q);
  for (const q of ['quel est le point faible de cet élève', 'dans quel ordre je dois payer', 'qui a construit le pont']) assert.equal(estGlobale(q), false, q);
});
test('Bulletin de paie : le net à payer est écrit avant le premier mot du cerveau, qui doit commencer par lui', async () => {
  ollama = () => ({ ecrit: POINTS }); const r = await demander('bulletin-paie.pdf', 'explique-moi les ponts cles par odre d importance');
  assert.match(r.texte, /^- \*\*Type de document\*\* : bulletin de paie\n- \*\*Net à payer\*\* : 144 000 FCFA/); assert.match(appels[0].dit, /le premier point en parle : Net à payer : 144 000 FCFA/);
  await demander('attestation-scan.pdf'); assert.doesNotMatch(appels[0].dit, /le premier point en parle/);
});
test('Il recopie la question au lieu d’y répondre : Léo lui fait relire le papier', async () => {
  const q = 'quel est le montant du loyer ?'; let n = 0;
  ollama = () => ({ ecrit: { direct: n++ ? 'Le loyer est de 185 000 FCFA par mois.' : 'Quel est le montant du loyer ?', suite: [] } });
  const r = await demander('contrat.pdf', q); assert.equal(n, 2); assert.match(r.texte, /185 000 FCFA/); assert.doesNotMatch(r.texte, /Quel est le montant/);
});
