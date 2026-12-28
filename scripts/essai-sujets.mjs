// TEMPORAIRE : des sujets sans mécanisme écrit d'avance, avec le vrai web et le vrai Ollama. On lit ce que Léo raconterait.
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const etat = mkdtempSync(join(tmpdir(), 'leo-sujets-')); Object.assign(process.env, { DISLEO_DIR: etat, MANDAT_DIR: etat, MANDAT_RESEAU: 'bonne' }); writeFileSync(join(etat, 'config.json'), JSON.stringify({ ia: { fournisseur: 'auto' } }));
const F = await import('../src/animation/faits.mjs'), Sc = await import('../src/animation/scenario.mjs');
const L = [['Comment les abeilles fabriquent le miel ?', 'Miel'], ['Comment vole un avion ?', 'Avion'], ['Comment fonctionne un aimant ?', 'Aimant'], ['Comment est fait le chocolat ?', 'Chocolat'], ['Pourquoi le ciel est bleu ?', 'Ciel'], ['Comment se forme un arc-en-ciel ?', 'Arc-en-ciel'], ['Comment fonctionne la climatisation ?', 'Climatisation'], ['Comment les pyramides ont été construites ?', 'Pyramide'], ['Comment dort le cerveau ?', 'Sommeil'], ['Comment fonctionne la blockchain ?', 'Blockchain'], ['Comment naît un papillon ?', 'Papillon'], ['Comment fonctionne un réfrigérateur ?', 'Réfrigérateur']];
mkdirSync('sujets', { recursive: true });
for (const [k, [question, page]] of L.entries()) {
  const t0 = Date.now(), url = 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(page), f = t => ({ n: 1, texte: t, source: { n: 1, url, titre: page, site: 'fr.wikipedia.org' } }), refus = [], noter = (r, p) => refus.push(`${r} : ${p}`); let pool = [], ordre = null;
  const art = await F.lireArticle(F.SITES[1], page).catch(() => null), l = art ? F.phrasesDe(art).filter(x => !x.section).slice(0, 2) : []; console.log(`\n##### ${question}  (${art?.titre})`); if (l.length < 2) { console.log('pas deux phrases d’introduction'); continue; }
  const faits = await F.enrichir({ question, sujet: '', faits: l.map(x => f(x.texte)), noter, trier: async p => { pool = p; ordre = await Sc.trierPhrases({ question, phrases: p, noter }); return ordre; } }), t1 = Date.now();
  pool.forEach((x, i) => console.log(`   ${i + 1}. ${x}`)); console.log('   ORDRE', ordre?.map(x => x + 1).join(' '), `${((t1 - t0) / 1000).toFixed(0)} s`);
  const s = await Sc.ecrireScenario({ question, faits, noter }); for (const c of s.scenes) console.log(c.dit ? 'D' : ' ', c.court, '|', c.texte, c.fait && c.fait.texte !== c.texte ? `<< ${c.fait.texte}` : '', c.simple ? `?? ${c.simple}` : '', '||', (c.tableau?.gestes || []).map(g => [g.verbe, g.a, g.b].filter(Boolean).join(' ')).join(';'));
  console.log('   refus', refus.join(' / ').slice(0, 900), `${((Date.now() - t1) / 1000).toFixed(0)} s`); writeFileSync(`sujets/${String(k).padStart(2, '0')}.json`, JSON.stringify(s));
}
