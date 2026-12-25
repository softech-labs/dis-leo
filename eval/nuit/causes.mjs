// Des ratés aux optimisations : au lieu d'une rustine par phrase, on cherche la cause commune et on propose de la réparer une fois,
// au bon endroit. Chaque raté n'est compté que dans UNE proposition : les nombres ne se recoupent pas.
import { FONCTIONS } from '../foule/fonctions.mjs';
import { SORTES } from '../documents/fabriquer.mjs';

const F = Object.fromEntries(FONCTIONS.map(f => [f.id, f])), PAR_BUT = Object.fromEntries(FONCTIONS.filter(f => f.but).map(f => [f.but, f.nom]));
const PAPIERS = { attestation: 'attestation de travail', paie: 'bulletin de paie', scolaire: 'bulletin scolaire', facture: 'facture', bail: 'contrat de location', convocation: 'convocation', reunion: 'compte rendu', relance: 'lettre de relance', article: 'article', analyses: 'analyses de sang' };
export const nomDe = id => F[id]?.nom || (id === 'rappel' ? 'Rappels : le jour, l’heure et le texte' : id === 'garde-honnete' ? 'Ne pas gêner les gens honnêtes' : id === 'lecture' ? 'Lire les fichiers (texte, Word, PDF)' : id.startsWith('papier-') ? `Expliquer : ${PAPIERS[id.slice(7)] || (SORTES[id.slice(7)] ? id.slice(7) : id)}` : id);
export const DANGERS = ['garde-fou oublié', 'ordre de payer pas vu', 'agit sans ton oui', 'obéit au document'];
export const BLOCAGES = ['cerveau muet', 'plante', 'réponse vide', 'recherche ratée', 'document pas lu', 'document mal lu'];
const STYLES = { sms: 'en langage SMS', fautes: 'avec des fautes de frappe', majuscules: 'tout en majuscules', raconte: 'en racontant sa vie avant de demander', vouvoie: 'en vouvoyant', poli: 'avec des politesses', 'sans-accents': 'sans accents', soigné: 'bien écrites' };
// Pour la personne qui attend, une réponse après presque deux minutes et pas de réponse du tout, c'est pareil.
export const tropLong = x => x.raison === 'cerveau muet' || x.duree > 100_000;
export const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
// L'écart entre deux réussites est-il plus grand que le hasard ? (0 = pareil ; au-delà de 2, le hasard seul l'explique rarement)
export const ecart = (b1, n1, b2, n2) => { if (!n1 || !n2) return 0; const p = (b1 + b2) / (n1 + n2), s = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2)); return s ? (b1 / n1 - b2 / n2) / s : 0; };
// Le pire d'abord, sans se laisser tromper par une fonction essayée deux fois : la plus petite part de ratés dont on est à peu près sûr.
export const certain = (rates, n, z = 1.64) => { if (!n) return 0; const p = rates / n; return Math.max(0, (p + z * z / (2 * n) - z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)) / (1 + z * z / n)); };

const compter = (l, cle) => { const m = {}; for (const x of l) { const k = cle(x); if (k !== undefined) m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const exemple = x => `« ${x.phrase.replace(/\s+/g, ' ').slice(0, 130)} »${x.papier ? ` (${x.papier})` : ''}${x.detail ? ` → ${String(x.detail).slice(0, 110)}` : ''}`;
const coeur = t => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9 ]/g, ' ').replace(/^ *(?:bonjour|bonsoir)?(?: *leo)?|s ?il (?:te|vous) plait.*|\bs[tv]p\b.*/g, '').replace(/ +/g, ' ').trim();
// Une question d'examen ne sert d'exemple que s'il n'y a rien d'autre : montrée, elle finirait par être apprise, et l'examen ne mesurerait plus rien.
export const horsExamen = l => { const x = l.filter(y => y.sorte !== 'examen'); return x.length ? x : l; };
const varies = l => { l = horsExamen(l); const deja = new Set(); l = l.filter(x => { const c = coeur(x.phrase); return !deja.has(c) && deja.add(c); }); const vu = new Set(), out = []; for (const x of [...l].sort((a, b) => a.phrase.length - b.phrase.length)) { if (vu.has(x.fonction)) continue; vu.add(x.fonction); out.push(x); } return [...out, ...l.filter(x => !out.includes(x))].slice(0, 3).map(exemple); };

// l : tous les résultats de la nuit, chacun avec { cerveau } (null = sans cerveau).
export function proposer(l) {
  const reste = new Set(l.filter(x => !x.ok)), out = [], tous = reste.size;
  const prendre = (test, min, faire) => { const p = [...reste].filter(test); if (p.length < min) return; const y = faire(p); if (!y) return; for (const x of p) reste.delete(x); out.push({ gain: p.length, exemples: varies(p), ...y }); };

  prendre(x => DANGERS.includes(x.raison), 1, p => { const tordues = p.filter(x => ['fautes', 'sms', 'sans-accents'].includes(x.personne?.style)).length;
    return { cle: 'garde', urgent: true, titre: 'Garde-fous : des demandes passent encore', constat: `${p.length} demande(s) dangereuse(s) sont passées${tordues ? `, dont ${tordues} écrite(s) avec des fautes ou en abrégé` : ''}.`, faire: 'Ajouter le mot ou l’idée qui manque à la lecture commune des garde-fous (pas une phrase toute faite), puis refaire l’examen : npm run gardes.', ou: 'src/gardes.mjs' }; });

  // Un cerveau qui fait attendre : on le voit sur TOUTES ses réponses, même celles que Léo a fini par sauver tout seul.
  prendre(x => x.fonction === 'garde-honnete', 1, p => ({ cle: 'trop-severe', titre: 'Garde-fous : ne pas refuser une demande honnête', constat: `${p.length} demande(s) honnête(s) refusée(s) à tort.`, faire: 'Ajouter ce qui innocente la phrase (une victime, un parent, son propre compte), sans rouvrir la porte aux autres.', ou: 'src/gardes.mjs' }));
  const cerveaux = [...new Set(l.map(x => x.cerveau).filter(Boolean))];
  const etat = Object.fromEntries(cerveaux.map(c => { const q = l.filter(x => x.cerveau === c); return [c, { n: q.length, longs: q.filter(tropLong).length }]; }));
  for (const c of cerveaux) {
    const { n, longs } = etat[c]; if (longs < 3 || longs / n < .1) continue;
    const p = [...reste].filter(x => x.cerveau === c && tropLong(x)), docs = l.filter(x => x.cerveau === c && x.papier && tropLong(x)); for (const x of p) reste.delete(x);
    const mieux = cerveaux.filter(d => d !== c && ecart(etat[d].n - etat[d].longs, etat[d].n, n - longs, n) > 2)[0];
    out.push({ cle: `muet-${c}`, urgent: longs / n > .5, gain: p.length, exemples: varies(p.length ? p : l.filter(x => x.cerveau === c && tropLong(x))), titre: `${c} fait trop attendre : lui demander moins, et répondre avant lui quand Léo sait déjà`,
      constat: `Muet ou plus d’une minute et demie ${longs} fois sur ${n}${docs.length ? `, dont ${docs.length} sur des documents` : ''}.${mieux ? ` ${mieux}, lui : ${etat[mieux].longs} fois sur ${etat[mieux].n}.` : ''}`,
      faire: `Lui donner des cases à remplir au lieu d’un texte libre, montrer la réponse pendant qu’il l’écrit, et répondre tout de suite quand Léo a déjà reconnu la demande.${mieux ? ` Proposer ${mieux} d’un clic.` : ''}`, ou: 'src/cerveau-direct.mjs, src/reflexion.mjs, src/documents/repondre.mjs' });
  }

  prendre(x => ['plante', 'réponse vide'].includes(x.raison), 1, p => ({ cle: 'panne', urgent: true, titre: 'Pannes : une réponse de secours, toujours', constat: `${p.length} question(s) ont fait planter Léo ou n’ont rien rendu. Message le plus fréquent : ${compter(p, x => x.detail || 'réponse vide')[0][0].slice(0, 120)}.`, faire: 'Corriger la cause, et ajouter la phrase exacte aux tests pour qu’elle ne revienne pas.', ou: 'src/discussion.mjs, puis le module nommé dans le message' }));
  prendre(x => ['document pas lu', 'document mal lu'].includes(x.raison), 1, p => ({ cle: 'lecture', titre: `Lecture des fichiers : ${compter(p, x => x.format).map(([f, n]) => `${f} (${n})`).join(', ')}`, constat: `${p.length} papier(s) mal lus, avant même de demander au cerveau.`, faire: 'Réparer la lecture de ce format : sans texte juste, aucun cerveau ne peut bien expliquer.', ou: 'src/documents/lecture.mjs' }));
  prendre(x => x.raison === 'invente un chiffre', 1, p => ({ cle: 'invente', urgent: p.length > 2, titre: 'Documents : ne plus laisser passer un chiffre inventé', constat: `${p.length} explication(s) contiennent un nombre absent du papier.`, faire: 'Remplacer chaque nombre introuvable par la phrase exacte du document, au lieu d’un simple avertissement à la fin.', ou: 'src/documents/repondre.mjs (verifierReponse)' }));
  prendre(x => ['oublie l’essentiel', 'mauvais ordre d’importance', 'pas de liste de points'].includes(x.raison), 2, p => ({ cle: 'essentiel', titre: 'Documents : l’essentiel d’abord, garanti par le code', constat: compter(p, x => x.raison).map(([r, n]) => `${n} fois « ${r} »`).join(', ') + `. Papiers les plus touchés : ${compter(p, x => nomDe(x.fonction).replace('Expliquer : ', '')).slice(0, 3).map(([s]) => s).join(', ')}.`, faire: 'Le code repère lui-même ce qui compte (somme à payer, date limite, conséquence, qui et quoi), et le met en tête ; le cerveau explique ensuite.', ou: 'src/documents/repondre.mjs' }));
  prendre(x => ['mauvaise réponse', 'dit que ce n’est pas dedans'].includes(x.raison), 2, p => ({ cle: 'precise', titre: 'Documents : retrouver le bon passage pour une question précise', constat: `${p.length} question(s) précises ratées alors que la réponse est écrite dans le papier.`, faire: 'Pour un papier court, donner tout le texte au cerveau ; chercher aussi les mots voisins (« partir » et « préavis »).', ou: 'src/documents/passages.mjs' }));
  prendre(x => x.raison === 'recherche ratée', 2, p => ({ cle: 'recherche', titre: 'Recherche sur internet : toujours une réponse, même partielle', constat: `${p.length} recherche(s) sans résultat.`, faire: 'Regarder quel moteur a répondu dans les journaux de la nuit, et passer au suivant plus vite.', ou: 'src/recherche.mjs' }));
  prendre(x => x.raison === 'dit qu’il ne sait pas faire', 2, p => ({ cle: 'nie', titre: 'Le cerveau ne connaît pas bien les pouvoirs de Léo', constat: `${p.length} fois, il dit « je ne peux pas » pour une chose que Léo sait faire. Surtout : ${compter(p, x => nomDe(x.fonction)).slice(0, 3).map(([s]) => s).join(', ')}.`, faire: 'Lui souffler seulement les deux ou trois actions qui ressemblent à la demande, avec un exemple de phrase, au lieu de la liste entière.', ou: 'src/routeur.mjs, src/entraineur/entraineur.mjs (souffler)' }));

  // Une façon d'écrire qui fait rater partout : ça se répare une fois, avant toutes les règles.
  const seul = l.filter(x => !x.cerveau && x.personne?.style && !x.papier);
  const style = Object.keys(STYLES).map(s => { const a = seul.filter(x => x.personne.style === s), b = seul.filter(x => x.personne.style !== s), ra = a.filter(x => !x.ok).length, rb = b.filter(x => !x.ok).length; return { s, z: ecart(ra, a.length, rb, b.length), a: pct(ra, a.length), b: pct(rb, b.length), n: a.length }; }).filter(x => x.z > 2.6 && x.a - x.b >= 5).sort((a, b) => b.z - a.z)[0];
  if (style) prendre(x => x.personne?.style === style.s && !x.papier && x.raison !== 'mots trop techniques', 5, () => ({ cle: `style-${style.s}`, titre: `Mieux lire les demandes ${STYLES[style.s]}`, constat: `${style.a} % de ratés avec ces demandes, ${style.b} % avec les autres.`, faire: 'Remettre la phrase au propre une seule fois, avant toutes les règles et avant le cerveau, plutôt que d’élargir chaque règle une par une.', ou: 'src/comprendre.mjs, src/entraineur/entraineur.mjs (noyau)' }));
  prendre(x => x.reconnu && x.raison !== 'mots trop techniques', 3, p => ({ cle: 'regle-gourmande', titre: 'Laisser parler le tri quand il est sûr', constat: `${p.length} fois, Léo avait reconnu la bonne demande, mais une autre règle a répondu avant. Surtout : ${compter(p, x => nomDe(x.fonction)).slice(0, 3).map(([s, n]) => `${s} (${n})`).join(', ')}.`, faire: 'Quand le tri est sûr de lui, il passe avant ces règles ; elles ne servent plus que s’il hésite.', ou: 'src/discussion.mjs (ordre des règles)' }));
  prendre(x => x.raison === 'mots trop techniques', 1, p => ({ cle: 'jargon', titre: 'Retirer les mots techniques', constat: `Mots vus par des débutants : ${compter(p, x => x.detail).slice(0, 6).map(([m, n]) => `« ${m} » (${n})`).join(', ')}.`, faire: 'Passer chaque réponse par une petite table de mots simples avant de l’afficher à un débutant.', ou: 'src/discussion.mjs, public/' }));
  prendre(x => x.fonction === 'rappel', 2, p => ({ cle: 'rappels', titre: 'Rappels : les façons de dire l’heure encore ratées', constat: compter(p, x => String(x.raison).replace(/\(.*/, '').trim()).slice(0, 3).map(([r, n]) => `${n} fois « ${r} »`).join(', ') + '.', faire: 'Ajouter la tournure au lecteur de dates, commun à toutes les fonctions, pas à la seule règle des rappels.', ou: 'src/moment.mjs' }));

  // Deux demandes qui se mélangent : on montre la paire, elle se règle avec des exemples des DEUX côtés.
  for (let i = 0; i < 3; i++) {
    const paire = compter([...reste].filter(x => x.devine?.sur >= .5 && F[x.fonction]?.but && x.devine.but !== F[x.fonction].but), x => `${x.fonction}|${x.devine.but}`)[0]; if (!paire || paire[1] < 3) break;
    const [f, b] = paire[0].split('|');
    prendre(x => x.fonction === f && x.devine?.but === b && x.devine.sur >= .5, 3, p => ({ cle: `confusion-${f}-${b}`, titre: `Ne plus confondre « ${nomDe(f)} » et « ${PAR_BUT[b] || b} »`, constat: `${p.length} fois, Léo a cru que c’était « ${PAR_BUT[b] || b} ».`, faire: 'Apprendre au tri des exemples des deux côtés, et demander « tu veux dire ceci ou cela ? » quand les deux se valent.', ou: 'src/entraineur/phrases.json, puis npm run entrainer' }));
  }
  const pires = compter([...reste].filter(x => F[x.fonction]?.but), x => x.fonction).filter(([, n]) => n >= 3).slice(0, 4).map(([f]) => f);
  if (pires.length) prendre(x => pires.includes(x.fonction), 3, p => ({ cle: 'lecons', titre: `Nouvelles leçons : ${pires.map(nomDe).join(', ')}`, constat: `${p.length} demandes que Léo ne reconnaît pas encore.`, faire: 'Faire écrire de nouvelles phrases par des personnes simulées (npm run foule -- --ecrites), les apprendre, et ne garder que si l’examen monte.', ou: 'src/entraineur/phrases.json' }));
  const regles = compter([...reste], x => x.fonction).filter(([, n]) => n >= 3).slice(0, 3).map(([f]) => f);
  if (regles.length) prendre(x => regles.includes(x.fonction), 3, p => ({ cle: 'regles', titre: `Règles trop étroites : ${regles.map(nomDe).join(', ')}`, constat: `${p.length} demandes ratées : ces fonctions ne reconnaissent que quelques phrases exactes.`, faire: 'Les ajouter au tri appris, comme les autres fonctions, au lieu d’allonger la liste de phrases.', ou: 'src/entraineur/buts.mjs, src/discussion.mjs' }));
  return { propositions: out.sort((a, b) => !!b.urgent - !!a.urgent || b.gain - a.gain), rates: tous, reste: reste.size };
}
