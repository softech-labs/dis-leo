// Les rappels dits en français de tous les jours : moment.mjs (le jour, l'heure) et modules/rappels.mjs (la demande, le texte).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
process.env.DISLEO_DIR = mkdtempSync(join(tmpdir(), 'leo-rappels-'));
process.env.MANDAT_RESEAU = 'hors-ligne';
writeFileSync(join(process.env.DISLEO_DIR, 'config.json'), JSON.stringify({ ia: { fournisseur: 'aucune' } }));
const R = await import('../src/modules/rappels.mjs'), { lireMoment, redresser } = await import('../src/moment.mjs');
const D = await import('../src/discussion.mjs'), store = await import('../src/store.mjs');
const ici = new Date(2026, 8, 17, 14, 20); // jeudi 17 septembre 2026, 14h20
const quand = (d, x = new Date(d)) => `${x.getDate()}/${x.getMonth() + 1} ${x.getHours()}:${String(x.getMinutes()).padStart(2, '0')}`;

test('moment : les façons de dire le jour et l’heure', () => {
  for (const [t, attendu, reste = ''] of [['demain à 7h du mat', '18/9 7:00'], ['dans une demi-heure le four', '17/9 14:50', 'le four'], ['dans 1h30', '17/9 15:50'], ['dans un quart d’heure', '17/9 14:35'], ['lundi en huit à 9h', '28/9 9:00'],
    ['le 25 septembre à 10h', '25/9 10:00'], ['15 mars a 9h', '15/3 9:00'], ['sept heures du soir', '17/9 19:00'], ['à midi et demi demain', '18/9 12:30'], ['à minuit', '18/9 0:00'], ['ce jeudi à 17h30', '17/9 17:30'], ['jeudi à 17h30', '24/9 17:30'],
    ['en fin de journée', '17/9 18:00'], ['vendredi matin', '18/9 9:00'], ['ce soir à 8h', '17/9 20:00'], ['à 17h la réunion de 18h', '17/9 17:00', 'la réunion de 18h'], ['le train de 13h40 demain', '18/9 13:40', 'le train de 13h40'],
    ['15 minutes avant la réunion de 16h', '17/9 15:45', 'la réunion de 16h'], ['dmeain a 18h', '18/9 18:00'], ['sortir le chien demain vers 7h30', '18/9 7:30', 'sortir le chien'], ['la viande demain à midi', '18/9 12:00', 'la viande']]) {
    const m = lireMoment(redresser(t), ici); assert.equal(quand(m.date), attendu, t); assert.equal(m.heureDite, true, t); assert.equal(m.reste, reste, t);
  }
  for (const t of ['demain', 'le 5', 'la semaine prochaine', 'faire 1h de sport demain', 'acheter 2 hamburgers']) assert.equal(lireMoment(t, ici).heureDite, false, `${t} : Léo demande l’heure`);
  assert.deepEqual(lireMoment('tous les mardis et jeudis à 14h', ici).jours, [2, 4]); assert.deepEqual(lireMoment('tous les matins sauf le dimanche à 6h', ici).jours, [1, 2, 3, 4, 5, 6]);
  assert.equal(redresser('ce marin mange un gratin avec du beurre et appelle sa main'), 'ce marin mange un gratin avec du beurre et appelle sa main', 'les vrais mots ne bougent pas');
});

test('rappels : l’examen écrit par un autre modèle (le jour, l’heure, le texte), et les phrases pièges', () => {
  const Q = JSON.parse(readFileSync(new URL('../eval/rappels/questions.json', import.meta.url), 'utf8')), rates = []; let n = 0;
  for (const { maintenant, cas } of Object.values(Q)) for (const c of cas) {
    const r = R.lirePhrase(c.phrase, new Date(maintenant)), h = r?.heureDite ? `${new Date(r.quand).getHours()}:${new Date(r.quand).getMinutes()}` : '?'; n++;
    const veut = c.genre === 'autre' ? null : [c.quand, c.ou].filter(Boolean).map(q => (q === '?' ? '?' : /^repete/.test(q) ? q.slice(7).split(':').map(Number).join(':') : `${new Date(q).getHours()}:${new Date(q).getMinutes()}`));
    if (veut ? !r || !veut.includes(h) : r) rates.push(c.phrase);
  }
  assert.ok(n > 350); assert.ok(rates.length <= 7, `${rates.length} ratés : ${rates.join(' | ')}`);
});

test('rappels : ce qui n’en est pas un reste ce que c’était', async () => {
  R.horloge.maintenant = () => ici;
  for (const t of ['préviens-moi si le prix baisse', 'dis-moi quand tu as fini', 'dis-moi de quoi tu es capable', 'fais-moi un rappel de l’histoire de France', 'demande à Paul de me rappeler demain à 9h', 'écris un sms à Paul : rappelle-moi demain à 9h', 'il doit me rappeler demain à 9h',
    'n’oublie pas que je suis allergique aux arachides', 'n’oublie pas de trier mes mails tous les soirs à 20h', 'j’ai un examen lundi à 8h, aide-moi à réviser', 'je dois finir mon exposé pour demain 10h', 'chaque matin à 7h trie mes mails', 'je dois écrire à l’école de mon fils']) assert.equal(R.estRappel(t), false, t);
  const l = await D.repondre('n’oublie pas que je suis allergique aux arachides', { nouvelle: true }); assert.match(l.texte, /carnet de leçons/);
  const r = await D.repondre('n’oublie pas mon rdv avec l’avocat demain à 16h', { nouvelle: true }); assert.match(r.texte, /propose un rappel demain à 16h : « Mon rdv avec l’avocat »/);
  assert.equal(store.cartes().find(c => c.id === r.carte).statut, 'attente', 'rien n’est programmé sans ton oui');
});

test('rappels : deux heures dans la phrase, chaque mois, et le sujet dit avant', async () => {
  R.horloge.maintenant = () => ici;
  const d = await D.repondre('rappelle-moi de prendre mes médicaments à 8h et à 20h', { nouvelle: true }); assert.deepEqual(d.choix, ['Rappelle-moi de prendre mes médicaments demain à 20h']); assert.match(d.texte, /demain à 8h : « Prendre mes médicaments »/);
  assert.equal(quand(R.lirePhrase(d.choix[0], ici).quand), '18/9 20:00', 'le bouton marche');
  assert.match((await D.repondre('rappelle-moi de prendre le cachet à 8h et le sirop à 20h', { nouvelle: true })).texte, /pour 20h, demande-moi un deuxième rappel/);
  assert.equal(R.lirePhrase('rappelle-moi à 17h la réunion de 18h', ici).aussi, undefined);
  for (const t of ['fais-moi signe si le train arrive à 18h', 'préviens-moi à 18h si le train est en retard']) assert.equal(R.estRappel(t), false, t);
  assert.match((await D.repondre('rappelle-moi tous les mois de payer le loyer à 9h', { nouvelle: true })).texte, /pas encore répéter un rappel chaque mois/);
  const s = R.lirePhrase('J’ai rdv chez le dentiste demain à 9h, rappelle-moi une heure avant', ici); assert.equal(s.objet, 'Rdv chez le dentiste'); assert.equal(quand(s.quand), '18/9 8:00');
  assert.equal(R.lirePhrase('rappelle-moi ce soir à 20h de préparer la réunion de demain', ici).objet, 'Préparer la réunion de demain');
});
