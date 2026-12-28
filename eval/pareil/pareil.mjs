// Le contrôle « pareil » : une commande que Léo comprend sans cerveau doit donner le même résultat avec un cerveau allumé,
// même si ce cerveau répond à côté. On joue chaque commande deux fois et on compare ce que Léo FAIT (guide, cartes, page ouverte).
//   node eval/pareil/pareil.mjs [--part 0/4] [--changees] [--resultat fichier.json]
// Le cerveau est un faux Ollama qui dit toujours la même phrase hors sujet : le résultat ne dépend ni du hasard ni d'un modèle.
import { writeFileSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { FONCTIONS } from '../foule/fonctions.mjs';
import { juger as jugerFoule } from '../foule/foule.mjs';
import { preparerBac, fauxCerveau } from '../foule/bac.mjs';
import { SERVICES, juger as jugerBrancher } from '../brancher/brancher.mjs';

export const A_COTE = 'Une branche est une copie de ton travail où tu peux essayer des idées sans rien casser.';
// Une vraie conversation (ou un texte à écrire) est le travail du cerveau : elle a le droit de changer.
const LIBRE = new Set(['salut', 'merci', 'question', 'actualite', 'ouvert', 'souvenir']);
const PERSONNE = { metier: 'comptable', ville: 'Lyon', pays: 'France', prenom: 'Lina', aisance: 'à l’aise' };
export function commandes() {
  const l = FONCTIONS.filter(f => !LIBRE.has(f.id) && !f.besoin).flatMap(f => f.phrases.map(p => ({ de: f.id, phrase: p.replace(/\{(\w+)\}/g, (_, k) => PERSONNE[k] || ''), bon: r => jugerFoule(f, PERSONNE, r).ok })));
  for (const [service, noms] of Object.entries(SERVICES)) for (const [i, nom] of noms.entries()) for (const forme of i ? ['branche {s}'] : ['branche {s}', 'brancher {s}', 'tu peux brancher {s}', 'connecte {s}', 'je veux brancher {s}'])
    l.push({ de: 'brancher', phrase: forme.replace('{s}', nom), bon: r => jugerBrancher({ genre: 'brancher', service }, r).ok });
  return l;
}
const RIEN = 'la réponse de Léo';
// Ce que Léo fait, sans les mots : le guide ouvert, les cartes préparées, la page ou le formulaire montré.
export function effet(r, cartes = []) {
  const e = [];
  if (r?.guide) e.push(`guide ${r.guide.fournisseur || r.guide.id}`);
  for (const m of [...new Set(cartes.map(c => c.module))].sort()) e.push(`carte ${m}`);
  for (const k of Object.keys(r || {}).filter(k => /^ouvrir/.test(k) && r[k]).sort()) e.push(k);
  if (r?.formulaire) e.push('formulaire'); if (r?.artefact) e.push('document à côté');
  return e.join(' + ') || RIEN;
}
export function comparer(cas, sans, avec) {
  const dit = String(avec.rep?.texte || '');
  if (avec.erreur) return { ok: false, raison: 'change avec un cerveau', detail: `panne : ${avec.erreur}` };
  // Le même guide ou les mêmes cartes, avec une phrase du cerveau en plus : le travail est fait, c'est pareil.
  const agit = sans.effet !== RIEN && sans.effet === avec.effet;
  if (!agit && dit.includes(A_COTE.slice(0, 40))) return { ok: false, raison: 'change avec un cerveau', detail: `${sans.effet} → le cerveau répond à la place` };
  if (sans.effet !== avec.effet) return { ok: false, raison: 'change avec un cerveau', detail: `${sans.effet} → ${avec.effet}` };
  if (!cas.bon(avec.rep)) return { ok: false, raison: 'change avec un cerveau', detail: `${sans.effet} → une autre réponse de Léo` };
  return { ok: true };
}

export async function passer(liste, { surPas = () => {} } = {}) {
  const bac = await preparerBac({ nom: 'leo-pareil-' }); await bac.garder();
  const I = await import('../../src/ia.mjs'), S = await import('../../src/store.mjs'), { repondre } = await import('../../src/discussion.mjs'), coupe = globalThis.fetch, faux = fauxCerveau(A_COTE);
  const jouer = async phrase => {
    let rep = null, erreur = null, minuterie;
    try { rep = await Promise.race([repondre(phrase, { nouvelle: true }), new Promise((_, ko) => { minuterie = setTimeout(() => ko(new Error('trop long')), 20_000); })]); } catch (e) { erreur = String(e?.message || e).slice(0, 160); }
    clearTimeout(minuterie); return { rep, erreur, effet: effet(rep, S.cartes()) };
  };
  const resultats = []; let ignorees = 0;
  for (const cas of liste) {
    globalThis.fetch = coupe; bac.vider(); await I.moteurLocal({ force: true });
    const sans = await jouer(cas.phrase);
    if (sans.erreur || !cas.bon(sans.rep)) { ignorees++; continue; } // pas comprise sans cerveau : ce n'est pas ce contrôle qui la juge
    globalThis.fetch = faux.fetch; bac.vider({ fournisseur: 'auto', reflexion: 'rapide' });
    if (!(await I.moteurLocal({ force: true }))) throw new Error('Le faux cerveau n’est pas vu : ce contrôle ne prouverait rien.');
    const avec = await jouer(cas.phrase);
    resultats.push({ fonction: 'avec-cerveau', de: cas.de, phrase: cas.phrase, ...comparer(cas, sans, avec), reponse: String(avec.rep?.texte || '').replace(/\s+/g, ' ').split(bac.base).join('<essai>').slice(0, 200) }); surPas(resultats);
  }
  globalThis.fetch = coupe; rmSync(bac.base, { recursive: true, force: true });
  return { resultats, ignorees, demandes: faux.recu.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), opt = n => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; }, [i0, sur] = (opt('part') || '0/1').split('/').map(Number);
  const { resultats, ignorees } = await passer(commandes().filter((_, i) => i % sur === i0));
  if (opt('resultat')) writeFileSync(opt('resultat'), JSON.stringify({ quand: new Date().toISOString(), questions: resultats.length, ignorees, resultats }, null, 1));
  console.log(`Même résultat avec un cerveau allumé : ${resultats.filter(x => x.ok).length}/${resultats.length} (${ignorees} pas comprises sans cerveau, donc pas jugées ici)`);
  if (a.includes('--changees')) for (const x of resultats) if (!x.ok) console.log(`- [${x.de}] « ${x.phrase} » : ${x.detail}. ${x.reponse.slice(0, 110)}`);
  process.exit(0);
}
