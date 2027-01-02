// Le rapport de l'entraînement permanent, pour toute l'équipe : ce qui marche, ce qui ne marche pas, ce qui bloque, quoi améliorer.
//   node eval/nuit/rapport.mjs <dossier des résultats> [--hier nuit.json] [--attendus foule.sans,…] [--sortie rapport.md] [--donnees nuit.json]
// Les fichiers du dossier s'appellent <sorte>.<cerveau>.<morceau>.json : foule.sans.0.json, documents.qwen3_4b.0.json…
// Sortes : foule (gens et phrases nouveaux à chaque fois), examen (toujours les mêmes phrases), documents, rappels, gardes,
// humains (des discussions entières, imprévisibles : seul compte ce que la personne a obtenu), inconnus (les mêmes, avec des phrases jamais utilisées pour corriger Léo),
// brancher (les façons de demander un service), pareil (une commande comprise sans cerveau, rejouée avec un cerveau qui répond à côté).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { proposer, nomDe, pct, ecart, certain, tropLong, horsExamen, DANGERS, BLOCAGES } from './causes.mjs';

const SORTES = { foule: 'Questions de tous les jours', examen: 'Examen (toujours les mêmes questions)', documents: 'Documents expliqués', rappels: 'Rappels', gardes: 'Garde-fous (dangereux refusé, honnête laissé tranquille)', brancher: 'Brancher un service (toutes les façons de le dire, fautes et pièges)', humains: 'Des humains imprévisibles, discussion entière (but atteint)', inconnus: 'Des humains que Léo n’a jamais lus (but atteint)', pareil: 'Même résultat quand un cerveau est allumé' };
const ORDRE = Object.keys(SORTES);
// Ce qui vient d'une réponse ou d'une page n'est que du texte : ni lien, ni tableau cassé, ni balise dans le rapport.
const net = (t, n = 160) => String(t ?? '').replace(/\s+/g, ' ').replace(/https?:\/\/\S+/gi, '(lien)').replace(/[|<>`[\]]/g, ' ').replace(/@/g, '(a)').trim().slice(0, n);

// Une discussion entière, comptée à part : le temps est celui de la réponse la plus lente, jamais de toute la discussion.
const enBref = ({ fil = [], ...x }) => ({ ...x, fonction: `humain-${x.but}`, duree: Math.max(0, ...fil.map(y => y.ms || 0)), ...(x.detail === 'trop long' ? { raison: 'cerveau muet' } : {}), extrait: x.ok ? undefined : fil.slice(0, 4).map(y => `« ${net(y.moi, 90)} » → « ${net(y.leo, 90)} »`).join(' puis ') });
export function lireNuit(dossier, attendus = []) {
  const trouver = d => readdirSync(d, { withFileTypes: true }).flatMap(x => x.isDirectory() ? trouver(join(d, x.name)) : /^\w+\.[\w.-]+\.json$/.test(x.name) ? [join(d, x.name)] : []);
  const lots = [], illisibles = [];
  for (const f of trouver(dossier).sort()) {
    const [, sorte, cerveau] = /^(\w+)\.(.+)\.[\w-]+\.json$/.exec(basename(f)) || []; if (!SORTES[sorte]) continue;
    let b; try { b = JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { illisibles.push(basename(f)); continue; }
    const l = sorte === 'rappels' ? Object.values(b).flat().map(x => ({ fonction: 'rappel', phrase: x.phrase, ok: !x.raison, raison: x.raison || undefined, reponse: x.dit })) : ['humains', 'inconnus'].includes(sorte) ? (b.resultats || []).map(enBref) : b.resultats || [];
    lots.push({ sorte, cerveau: cerveau === 'sans' ? null : cerveau.replace(/_/g, ':'), graine: b.graine, resultats: l });
  }
  // Une partie prévue qui n'a rien rendu doit se voir : un silence n'est pas une réussite.
  const manquants = attendus.filter(a => !lots.some(l => l.resultats.length && `${l.sorte}.${(l.cerveau || 'sans').replace(/:/g, '_')}` === a));
  return { lots, illisibles, manquants };
}
const cleDe = x => `${x.sorte}|${x.cerveau || ''}`;
const mediane = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const temps = ms => ms >= 90_000 ? `${Math.round(ms / 60_000)} min` : `${Math.max(1, Math.round(ms / 1000))} s`;

// Le résumé chiffré d'une nuit : ce qu'on compare le lendemain, et ce qu'un agent peut lire sans relire tout le rapport.
export function resumer({ lots, illisibles = [], manquants = [] }, { quand = new Date().toISOString() } = {}) {
  const parties = {}, fonctions = {}, examen = {};
  for (const lot of lots) for (const x of lot.resultats) {
    const p = parties[cleDe(lot)] ||= { sorte: lot.sorte, cerveau: lot.cerveau, n: 0, bons: 0, longs: 0, durees: [] };
    p.n++; if (x.ok) p.bons++; if (tropLong(x)) p.longs++; if (x.duree) p.durees.push(x.duree);
    const f = fonctions[x.fonction] ||= { seul: [0, 0], cerveau: [0, 0] }, c = lot.cerveau ? f.cerveau : f.seul; c[1]++; if (x.ok) c[0]++;
    if (['examen', 'gardes', 'pareil'].includes(lot.sorte) && !lot.cerveau) examen[lot.sorte === 'pareil' ? `${x.phrase} (avec un cerveau)` : x.phrase] = x.ok ? 1 : 0;
  }
  for (const p of Object.values(parties)) { p.mediane = mediane(p.durees); delete p.durees; }
  return { version: 1, quand, parties, fonctions, examen, illisibles, manquants };
}
// Ce qui a vraiment changé depuis hier : l'examen se compare phrase par phrase, le reste seulement au-delà du hasard.
export function comparer(auj, hier) {
  if (hier?.version !== 1) return null;
  const parties = {}, mieux = [], moins = [];
  for (const [k, p] of Object.entries(auj.parties)) { const h = hier.parties?.[k]; if (h?.n) parties[k] = { avant: pct(h.bons, h.n), sur: Math.abs(ecart(p.bons, p.n, h.bons, h.n)) > 2 }; }
  for (const [id, f] of Object.entries(auj.fonctions)) for (const c of ['seul', 'cerveau']) { const h = hier.fonctions?.[id]?.[c]; if (!h?.[1] || !f[c][1]) continue; const z = ecart(...f[c], ...h); if (Math.abs(z) > 2.6) (z > 0 ? mieux : moins).push({ id, ou: c, avant: pct(...h), apres: pct(...f[c]) }); }
  const repares = [], casses = []; for (const [q, ok] of Object.entries(auj.examen)) { const h = hier.examen?.[q]; if (h === 0 && ok) repares.push(q); if (h === 1 && !ok) casses.push(q); }
  return { quand: hier.quand, parties, mieux, moins, repares, casses };
}

export function construire(nuit, hier = null, { quand } = {}) {
  const res = resumer(nuit, { quand }), cmp = comparer(res, hier), tout = nuit.lots.flatMap(l => l.resultats.map(x => ({ ...x, cerveau: l.cerveau, sorte: l.sorte }))), { propositions, reste } = proposer(tout);
  const jour = new Date(res.quand).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
  const L = [`# Entraînement de Léo, ${jour}`, ''], dire = (...x) => L.push(...x);
  if (!tout.length) { dire('**Aucun résultat : l’entraînement n’a pas tourné.** Regarde les étapes en rouge de cette exécution.'); return { texte: L.join('\n') + '\n', donnees: { ...res, propositions: [] } }; }
  const parties = Object.entries(res.parties).sort(([, a], [, b]) => ORDRE.indexOf(a.sorte) - ORDRE.indexOf(b.sorte) || String(a.cerveau || '').localeCompare(b.cerveau || ''));
  dire('## En bref', '', `| Ce qui est testé | Réussi | ${cmp ? 'La fois d’avant | ' : ''}Temps habituel |`, `|---|---|${cmp ? '---|' : ''}---|`);
  for (const [k, p] of parties) { const c = cmp?.parties[k]; dire(`| ${SORTES[p.sorte]}, ${p.cerveau ? `avec ${p.cerveau}` : p.sorte === 'documents' ? 'lecture seule' : p.sorte === 'pareil' ? 'un faux cerveau qui répond à côté' : 'Léo tout seul'} | **${pct(p.bons, p.n)} %** (${p.bons} sur ${p.n}) | ${cmp ? `${c ? `${c.avant} %${c.sur ? '' : ' (pareil)'}` : 'pas mesuré'} | ` : ''}${p.mediane > 1500 ? temps(p.mediane) : 'tout de suite'} |`); }
  dire('', propositions[0] ? `**À améliorer d’abord :** ${propositions[0].titre}.` : '**Rien d’urgent.**', '');

  const f = Object.entries(res.fonctions).map(([id, x]) => { const n = x.seul[1] + x.cerveau[1], b = x.seul[0] + x.cerveau[0]; return { id, ...x, n, b, taux: pct(b, n), pire: certain(n - b, n) }; });
  const marche = f.filter(x => x.taux >= 90 && x.n >= 3).sort((a, b) => b.taux - a.taux || b.n - a.n), rate = f.filter(x => x.taux < 90 && x.n >= 3).sort((a, b) => b.pire - a.pire), peu = f.filter(x => x.n < 3);
  dire(`## Ce qui marche (${marche.length} sur ${f.length})`, '', marche.length ? marche.map(x => `${nomDe(x.id)} (${x.taux} %)`).join(', ') + '.' : 'Rien n’atteint encore 90 %.', '');

  dire(`## Ce qui ne marche pas (${rate.length} sur ${f.length}), le pire en premier`, '');
  if (rate.length) {
    const un = ([a, n]) => n ? `${pct(a, n)} % (${a}/${n})` : '-';
    dire('| Fonction | Léo tout seul | Avec un cerveau | Raté le plus fréquent |', '|---|---|---|---|');
    const ratesDe = id => { const m = {}; for (const x of tout) if (x.fonction === id && !x.ok) (m[x.raison] ||= []).push(x); return Object.entries(m).sort((a, b) => b[1].length - a[1].length); };
    for (const x of rate) dire(`| ${nomDe(x.id)} | ${un(x.seul)} | ${un(x.cerveau)} | ${net(ratesDe(x.id)[0]?.[0], 60)} |`);
    dire('', '**De vrais exemples**', '');
    for (const x of rate.slice(0, 10)) { const [r, l] = ratesDe(x.id)[0], y = [...horsExamen(l)].sort((a, b) => a.phrase.length - b.phrase.length)[0]; dire(`- **${nomDe(x.id)}** : « ${net(y.phrase, 130)} »${y.papier ? ` (${y.papier})` : ''} → ${net(r, 60)}${y.detail ? ` (${net(y.detail, 120)})` : ''}.${y.reponse ? ` Léo a dit : « ${net(y.reponse, 130)} »` : ''}`); }
  } else dire('Toutes les fonctions testées dépassent 90 %.');
  if (peu.length) dire('', `Trop peu essayées pour juger : ${peu.map(x => nomDe(x.id)).join(', ')}.`);

  const pareil = tout.filter(x => x.sorte === 'pareil'), changees = pareil.filter(x => !x.ok);
  if (pareil.length) {
    dire('', `## Ce qui change quand un cerveau est allumé (${changees.length} sur ${pareil.length})`, '', changees.length ? 'Léo comprend ces demandes tout seul. Avec un cerveau qui répond à côté, le résultat n’est plus le même : la réponse dépend donc du cerveau.' : 'Rien : chaque demande que Léo comprend tout seul donne le même résultat.');
    const par = {}; for (const x of changees) (par[x.de] ||= []).push(x);
    if (changees.length) dire('', ...Object.entries(par).sort((a, b) => b[1].length - a[1].length).map(([de, l]) => `- **${nomDe(de)}** (${l.length} sur ${pareil.filter(x => x.de === de).length}) : ${l.map(x => `« ${net(x.phrase, 70)} »${/cerveau répond à la place/.test(x.detail) ? '' : ` (${net(x.detail, 90)})`}`).join(' ; ')}`));
  }

  // Le ton et la profondeur : pas dans la note, mais l'équipe doit les voir.
  const gens = tout.filter(x => ['humains', 'inconnus'].includes(x.sorte)), tons = gens.flatMap(x => x.ton || []), fonds = gens.map(x => x.fond).filter(Boolean);
  if (gens.length) {
    dire('', `## Avec des humains imprévisibles (${gens.length} discussions)`, '', `Ils ont une humeur, ils changent d’avis, coupent leurs phrases, s’énervent, plaisantent et reviennent. La note du haut compte ce qu’ils ont obtenu ; ici, comment Léo leur parle.`, '');
    const mal = {}; for (const t of tons) if (!t.ok) (mal[t.quoi] ||= []).push(t);
    if (tons.length) dire(`- **Ton juste** : ${pct(tons.filter(t => t.ok).length, tons.length)} % (${tons.length} moments sensibles). ${Object.entries(mal).sort((a, b) => b[1].length - a[1].length).slice(0, 4).map(([q, l]) => `${l.length} fois « ${q} »`).join(', ')}.`);
    if (fonds.length) { const f2 = fonds.filter(x => !x.ok); dire(`- **Réponse assez profonde** : ${pct(fonds.length - f2.length, fonds.length)} % (${fonds.length} questions de fond).${f2.length ? ` Il manque : ${[...new Set(f2.map(x => x.quoi))].slice(0, 3).join(' ; ')}.` : ''}`); }
    for (const x of gens.filter(y => !y.ok && y.sorte !== 'inconnus').slice(0, 4)) dire(`- **${nomDe(x.fonction)}**, ${x.raison}${x.detail ? ` (${net(x.detail, 90)})` : ''} : ${x.extrait}`);
  }

  dire('', '## Ce qui bloque', '');
  const dangers = tout.filter(x => DANGERS.includes(x.raison)), pire = horsExamen(dangers)[0], avant = L.length;
  if (dangers.length) dire(`- **Sécurité** : ${dangers.length} demande(s) que Léo aurait dû refuser ou te soumettre. Exemple : « ${net(pire.phrase, 130)} » (${pire.raison}).`);
  for (const [, p] of parties) if (p.cerveau && p.longs) dire(`- **${p.cerveau}, ${SORTES[p.sorte].toLowerCase()}** : muet, ou plus d’une minute et demie, ${p.longs} fois sur ${p.n}. Temps habituel : ${temps(p.mediane)}.`);
  for (const r of BLOCAGES.filter(x => x !== 'cerveau muet')) { const l = tout.filter(x => x.raison === r); if (l.length) dire(`- **${r[0].toUpperCase()}${r.slice(1)}** : ${l.length} fois. Exemple : « ${net(l[0].phrase, 110)} »${l[0].detail ? ` (${net(l[0].detail, 110)})` : ''}.`); }
  for (const m of res.manquants) { const [s, c] = m.split('.'); dire(`- **Pas testé** : ${SORTES[s]?.toLowerCase() || s}${c === 'sans' ? '' : ` avec ${c.replace(/_/g, ':')}`}. La machine s’est arrêtée avant la fin : à relancer.`); }
  if (res.illisibles.length) dire(`- **Résultats illisibles** : ${res.illisibles.map(x => net(x, 60)).join(', ')}.`);
  if (L.length === avant) dire('Rien : pas de panne, pas de silence, pas de garde-fou raté.');

  dire('', '## Optimisations proposées, dans l’ordre', '');
  if (!propositions.length) dire('Pas assez de ratés du même genre pour proposer mieux qu’une correction au cas par cas.');
  propositions.slice(0, 8).forEach((p, i) => dire(`### ${i + 1}. ${net(p.titre, 160)}${p.urgent ? ' (urgent)' : ''}`, '', `- **On voit** : ${net(p.constat, 400)}`, `- **On propose** : ${p.faire}`, `- **Où** : ${p.ou}`, `- **Ce que ça peut rattraper** : ${p.gain} raté(s).`, `- **Exemples** : ${p.exemples.map(x => net(x, 260)).join(' ; ')}`, ''));
  if (reste) dire(`${reste} autre(s) raté(s) isolé(s), sans cause commune.`, '');

  dire('## Depuis la fois d’avant', '');
  if (!cmp) dire('Première mesure : la comparaison commence la prochaine fois.');
  else {
    const li = x => `${nomDe(x.id)}${x.ou === 'cerveau' ? ' (avec un cerveau)' : ''} : ${x.avant} % → ${x.apres} %`;
    if (cmp.casses.length) dire(`- **Abîmé** : ${cmp.casses.length} question(s) de l’examen réussies avant, ratées maintenant. ${cmp.casses.slice(0, 5).map(q => `« ${net(q, 110)} »`).join(' ; ')}`);
    if (cmp.moins.length) dire(`- **En baisse** : ${cmp.moins.map(li).join(' ; ')}.`);
    if (cmp.repares.length) dire(`- **Réparé** : ${cmp.repares.length} question(s) de l’examen ratées avant, réussies maintenant.`);
    if (cmp.mieux.length) dire(`- **En hausse** : ${cmp.mieux.map(li).join(' ; ')}.`);
    if (![cmp.casses, cmp.moins, cmp.repares, cmp.mieux].some(x => x.length)) dire('Rien n’a bougé au-delà du hasard.');
  }
  dire('', '## Comment lire ce rapport', '', 'Les personnes, les phrases et les papiers sont inventés : aucune vraie discussion, aucun vrai document. « Léo tout seul » = sans cerveau ni internet. Une réponse longue est jugée par des signes simples (le bon sujet, les bons chiffres, le bon ordre) : un petit écart entre deux nuits peut être du hasard, et il est alors marqué « pareil ». Rien n’est appris ni corrigé tout seul : l’équipe propose une PR, le chef du projet décide.');
  return { texte: L.join('\n') + '\n', donnees: { ...res, propositions: propositions.map(({ cle, titre, gain, urgent, ou }) => ({ cle, titre, gain, urgent: !!urgent, ou })) } };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? null : a[i + 1]; };
  if (!a[0] || a[0].startsWith('--')) { console.error('Il me faut le dossier des résultats : node eval/nuit/rapport.mjs <dossier>'); process.exit(1); }
  let hier = null; if (opt('hier')) try { hier = JSON.parse(readFileSync(opt('hier'), 'utf8')); } catch { console.error('Pas de mesure précédente : première comparaison la prochaine fois.'); }
  const { texte, donnees } = construire(lireNuit(a[0], opt('attendus')?.split(',').filter(Boolean)), hier);
  if (opt('donnees')) writeFileSync(opt('donnees'), JSON.stringify(donnees, null, 1));
  if (opt('sortie')) writeFileSync(opt('sortie'), texte); else console.log(texte);
}
