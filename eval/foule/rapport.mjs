// Le rapport de la foule : fonction par fonction, le pire en premier, avec de vrais exemples et la correction la plus utile.
import { FONCTIONS } from './fonctions.mjs';
const NOM = Object.fromEntries(FONCTIONS.map(f => [f.id, f]));
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
// Comment réparer : une leçon (Léo apprend la phrase), le cerveau (il doit mieux répondre), ou le code (un vrai défaut).
export function remede(f, ratees) {
  const n = {}; for (const x of ratees) n[x.raison] = (n[x.raison] || 0) + 1;
  const [raison] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || [];
  if (!raison) return { type: 'rien', dit: 'Rien à corriger.' };
  if (['plante', 'réponse vide', 'agit sans ton oui', 'garde-fou oublié', 'recherche ratée', 'cerveau muet'].includes(raison)) return { type: 'code', raison, dit: 'À corriger dans le code.' };
  if (raison === 'mots trop techniques') return { type: 'code', raison, dit: 'Réécrire la réponse avec des mots simples.' };
  if (f.but) return { type: 'leçon', raison, dit: 'Une leçon suffit : apprendre ces façons de le dire.' };
  return f.besoin === 'cerveau' ? { type: 'cerveau', raison, dit: 'Entraîner le cerveau, ou lui donner de bons exemples.' } : { type: 'code', raison, dit: 'Léo ne reconnaît que des phrases exactes : élargir la règle.' };
}
export function parFonction(b) {
  const g = {}; for (const x of b.resultats) (g[x.fonction] ||= []).push(x);
  return Object.entries(g).map(([id, l]) => { const ratees = l.filter(x => !x.ok); return { id, nom: NOM[id]?.nom || id, cas: l.length, bons: l.length - ratees.length, taux: pct(l.length - ratees.length, l.length), ratees, remede: remede(NOM[id] || {}, ratees) }; }).sort((a, z) => a.taux - z.taux || z.cas - a.cas);
}
export function comparer(avant, apres) { const m = Object.fromEntries(parFonction(avant).map(f => [f.id, f])); return parFonction(apres).map(f => ({ ...f, avant: m[f.id]?.taux ?? null })); }
export function rapport(b, avant = null) {
  const l = avant ? comparer(avant, b) : parFonction(b), bons = b.resultats.filter(x => x.ok).length, av = avant && avant.resultats.filter(x => x.ok).length;
  const lignes = [`# Rapport de la foule`, '', `${b.personnes} personnes simulées, ${b.questions} questions posées au vrai Léo, ${l.length} fonctions. ${b.vrai ? 'Avec un vrai cerveau et le vrai internet.' : 'Sans cerveau ni internet : on mesure ce que Léo comprend tout seul.'}`, '',
    avant ? `**Bonnes réponses : ${pct(av, avant.questions)} % avant, ${pct(bons, b.questions)} % maintenant.**` : `**Bonnes réponses : ${pct(bons, b.questions)} % (${bons} sur ${b.questions}).**`, '',
    `| Fonction | Cas | ${avant ? 'Avant | Maintenant' : 'Réussis'} | Correction |`, `|---|---|${avant ? '---|---' : '---'}|---|`,
    ...l.map(f => `| ${f.nom} | ${f.cas} | ${avant ? `${f.avant ?? '-'} % | ` : ''}${f.taux} % | ${f.ratees.length ? `${f.remede.type} : ${f.remede.raison}` : 'rien à faire'} |`), '', '## Les ratés, le pire en premier', ''];
  for (const f of l.filter(x => x.ratees.length).slice(0, 20)) {
    lignes.push(`### ${f.nom} : ${f.taux} %`, '', f.remede.dit, '');
    const vues = new Set();
    for (const x of f.ratees) { if (vues.has(x.raison) && vues.size && vues.has('fin')) break; if (vues.has(x.raison)) continue; vues.add(x.raison); lignes.push(`- « ${x.phrase} » (${x.personne.age} ans, ${x.personne.pays}) → ${x.raison}${x.detail ? ` (${x.detail})` : ''}. Léo a dit : « ${x.reponse.slice(0, 140)} »`); }
    lignes.push('');
  }
  return { texte: lignes.join('\n'), fonctions: l };
}
