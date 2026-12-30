// Une question mal écrite sur un papier. Le correcteur général ne connaît pas le papier : « dans quelle maiere » devenait « dans quelle mère ».
// Ici, un mot qui n'existe pas est rapproché des mots du papier et des mots qu'on emploie pour en parler. Un vrai mot n'est jamais changé.
import { corriger, vraiMot, motConnu, nu } from '../orthographe/orthographe.mjs';
import { distance, son } from '../comprendre.mjs';

const PARLER = 'matière matières note notes moyenne bulletin classe trimestre aider progresser faible fort professeur absence absences payer paiement montant somme total facture salaire net brut touche toucher poste cotisations congés virement loyer caution garantie dépôt charges contrat locataire propriétaire préavis prévenir partir durée signer signature date délai limite retard frais pénalité rendez-vous apporter venir adresse heure salle réunion décision budget organiser matériel solde compte dépense retrait analyse résultat normal normale élevé médecin document papier article étude conclusion résumer expliquer important'.split(' ');
const MOT = /[\p{L}]+(?:-[\p{L}]+)*/gu;
const ecart = (a, b) => { const x = nu(a), y = nu(b), u = son(x), v = son(y); if (u.length >= 6 && v.length >= 6 && u[0] === v[0] && Math.abs(u.length - v.length) < 2 && distance(u, v) === 1) return x[0] === y[0] && Math.abs(x.length - y.length) <= 2 && distance(x, y) === 1 ? 1 : 2; if (Math.abs(x.length - y.length) > 2) return 9; const d = distance(x, y), max = Math.min(x.length, y.length) >= 7 ? 2 : 1; if (d <= max && x[0] === y[0]) return d; return Math.min(x.length, y.length) >= 4 && u.length >= 2 && u === v ? 1 : 9; };
function proche(mot, listes) { // le seul mot le plus proche, dans la première liste qui en a un ; deux possibles : aucun
  for (const l of listes) { let mieux = 9, qui = []; for (const c of l) { const d = ecart(mot, c); if (d < mieux) { mieux = d; qui = [c]; } else if (d === mieux && d < 9 && !qui.some(x => nu(x) === nu(c))) qui.push(c); } if (mieux < 9) return qui.length === 1 ? { mot: qui[0], ecart: mieux } : null; }
  return null;
}
// question : déjà passée par le correcteur général ; ecrit : la phrase telle que tapée ; textes : ce que dit le papier.
export function pourCePapier(question, ecrit, textes) {
  if (!ecrit || ecrit.length > 600) return question;
  let dedans = null, q = question;
  for (const m of new Set(ecrit.match(MOT) || [])) {
    if (nu(m).length < 4 || vraiMot(m) || /^\p{Lu}\p{Ll}/u.test(m) && ecrit.trim().indexOf(m) > 0) continue; // un nom propre reste
    dedans ??= new Set((textes.join('\n').slice(0, 60_000).match(MOT) || []).filter(x => x.length >= 4 && /^\p{Ll}/u.test(x)));
    if ([...dedans].some(x => nu(x) === nu(m))) continue; // écrit ainsi dans le papier
    const c = proche(m, [PARLER, dedans]); if (!c || motConnu(m) && son(nu(m)) !== son(nu(c.mot)) && !(c.ecart === 1 && PARLER.includes(c.mot))) continue; // un mot rare qui existe : seulement s'il se prononce pareil, ou à une lettre d'un mot de tous les papiers
    const deja = [corriger(m), corriger(m, { apresArticle: true }), m].filter(Boolean).map(x => String(x));
    if (deja.slice(0, -1).some(x => nu(x) !== nu(c.mot) && ecart(m, x) < c.ecart)) continue; // le correcteur général était plus près
    for (const x of deja) { const r = new RegExp(`(?<![\\p{L}-])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}-])`, 'iu'); if (r.test(q)) { q = q.replace(r, c.mot); break; } }
  }
  return q;
}

// Le cerveau coupe parfois un nombre : « 95 0 € », « le 27 novembre 20,26 ». Si les mêmes chiffres, dans le même ordre, ne sont écrits que
// d'une façon dans le papier, on remet l'écriture du papier. Sinon on ne touche à rien : l'avertissement habituel s'affiche.
const NOMBRE = /\d{1,3}(?:[ \u00a0\u202f.]\d{3})+(?:,\d{1,2})?(?!\d)|\d+(?:[.,]\d+)?/g, chiffres = x => x.replace(/\D/g, '');
export function recollerNombres(reponse, textes) {
  const connus = new Map(), papier = textes.join('\n');
  for (const [x] of papier.matchAll(NOMBRE)) { const k = chiffres(x); if (k.length >= 3) connus.set(k, new Set([...(connus.get(k) || []), x.replace(/[\u00a0\u202f]/g, ' ')])); }
  const seuls = new Set((papier.match(/\d+/g) || []));
  return String(reponse).replace(/\[[^\]\n]{0,40}\]|(?<![\d.,/:-])\d+(?:[ \u00a0\u202f.,]\d+)+(?![\d/:]|[.,]\d)/g, x => {
    if (x[0] === '[') return x;
    const facons = connus.get(chiffres(x)), net = x.replace(/[\u00a0\u202f]/g, ' ');
    if (!facons || facons.size !== 1 || facons.has(net) || papier.replace(/[\u00a0\u202f]/g, ' ').includes(net)) return x;
    if (!/[.,]/.test(x) && x.split(/\s/).every(p => seuls.has(p))) return x; // deux vrais nombres côte à côte
    return [...facons][0];
  });
}
