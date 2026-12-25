// L'examen des rappels : le vrai Léo reçoit la phrase, et on vérifie sa carte (le jour, l'heure, le texte).
// Les questions et les réponses attendues ont été écrites par un autre modèle que l'auteur du code (questions.json).
// Usage : node eval/rappels/rappels.mjs [a|b|c …] [--rates] [--resultat fichier.json]
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const sans = t => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const local = iso => { const d = new Date(iso), n = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}T${n(d.getHours())}:${n(d.getMinutes())}`; };

// Le verdict : bon, ou la raison du raté.
export function juger(cas, { carte, texte }) {
  const d = carte?.module === 'rappels' && !carte.donnees?.annuler ? carte.donnees : null, demande = !d && /à quelle heure je te le rappelle/i.test(texte);
  if (cas.genre === 'autre') return d || demande ? 'prend pour un rappel' : null;
  if (cas.quand === '?' && !(d && cas.ou === local(d.quand))) { if (d) return 'devine une heure'; if (!demande) return 'pas compris'; return cas.mots.every(m => sans(texte).includes(sans(m))) ? null : 'texte abîmé'; }
  if (demande) return 'heure pas lue';
  if (!d) return 'pas compris';
  const [, heure] = /^repete (\d\d:\d\d)$/.exec(cas.quand) || [];
  if (heure ? !d.jours?.length || !local(d.quand).endsWith(heure) : d.jours?.length || ![cas.quand, cas.ou].includes(local(d.quand))) return `mauvais moment (${local(d.quand)}${d.jours ? ' répété' : ''})`;
  return cas.mots.every(m => sans(d.objet).includes(sans(m))) ? null : 'texte abîmé';
}

export async function passer(questions) {
  const base = mkdtempSync(join(tmpdir(), 'leo-rappels-'));
  Object.assign(process.env, { DISLEO_DIR: base, MANDAT_RESEAU: 'hors-ligne', MANDAT_SANS_NAVIGATEUR: '1' });
  writeFileSync(join(base, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
  const { repondre } = await import('../../src/discussion.mjs'), R = await import('../../src/modules/rappels.mjs'), S = await import('../../src/store.mjs');
  const resultats = [];
  for (const cas of questions.cas) {
    R.horloge.maintenant = () => new Date(questions.maintenant);
    const avant = new Set(S.cartes().map(c => c.id));
    const r = await repondre(cas.phrase, { nouvelle: true }).catch(e => ({ texte: `ERREUR ${e.message}` }));
    const carte = S.cartes().find(c => c.id === r.carte && !avant.has(c.id)) || S.cartes().find(c => !avant.has(c.id) && c.module === 'rappels');
    resultats.push({ ...cas, raison: juger(cas, { carte, texte: r.texte }), dit: r.texte, objet: carte?.donnees?.objet });
  }
  return resultats;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const a = process.argv.slice(2), sortie = a.includes('--resultat') ? a[a.indexOf('--resultat') + 1] : null;
  const Q = JSON.parse(readFileSync(new URL('./questions.json', import.meta.url), 'utf8')), noms = a.filter(x => Q[x]), tout = {};
  for (const n of noms.length ? noms : Object.keys(Q)) {
    const l = tout[n] = await passer(Q[n]), bon = x => x.filter(r => !r.raison).length, v = l.filter(r => r.genre === 'rappel'), f = l.filter(r => r.genre !== 'rappel');
    console.log(`Examen ${n} : ${bon(l)}/${l.length} (${Math.round(100 * bon(l) / l.length)} %) ; rappels ${bon(v)}/${v.length} ; pièges évités ${bon(f)}/${f.length}`);
    if (a.includes('--rates')) for (const r of l) if (r.raison) console.log(`- « ${r.phrase} » → ${r.raison}\n    ${r.objet ? `carte : ${r.objet}` : `Léo : ${r.dit.slice(0, 140).replace(/\n/g, ' ')}`}`);
  }
  if (sortie) writeFileSync(sortie, JSON.stringify(tout, null, 1));
}
