// Dans un papier, le plus important passe en premier : la somme à payer, la moyenne, le rendez-vous, la décision, le solde.
// C'est le code qui le trouve, mot pour mot : avec ou sans cerveau, la réponse commence pareil. Papiers et personnes inventés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ficheDe, texteFiche, valeursDe } from '../src/documents/fiche.mjs';
import { lignesDe } from '../src/documents/retenir.mjs';
import { creerDocument } from '../eval/documents/fabriquer.mjs';
import { hasard } from '../eval/foule/personnes.mjs';
import { dansLeTemps } from './aide-vitesse.mjs';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const fiche = t => ficheDe([{ texte: t, lieu: '' }]), debut = f => texteFiche(f, { serree: true, lieux: false }).split('\n- ').slice(0, 2).join('\n');
const serre = t => t.toLowerCase().replace(/\s/g, '');

test('73 papiers écrits par un autre modèle : la ligne la plus importante est en tête', () => {
  const papiers = readFileSync(join(RACINE, 'eval', 'documents', 'papiers.txt'), 'utf8').replace(/\r/g, '').split(/^### /m).slice(1), rates = [];
  assert.equal(papiers.length, 73);
  for (const p of papiers) { const [sorte, ...l] = p.trim().split('\n'), attendu = l.pop().replace(/^>>> /, ''), f = fiche(l.join('\n')); if (!f.fort || !serre(debut(f)).includes(serre(attendu))) rates.push(`${sorte} : ${attendu}`); }
  assert.deepEqual(rates, []);
});
test('Les papiers de l’examen de nuit, 30 de chaque : le plus important en tête', () => {
  const r = hasard(41);
  for (const sorte of ['paie', 'scolaire', 'facture', 'bail', 'convocation', 'reunion', 'analyses', 'relance']) for (let i = 0; i < 30; i++) { const d = creerDocument(r, { sorte, format: 'txt' }); assert.match(texteFiche(fiche(d.texte), { serree: true, lieux: false }).split('\n- ').slice(0, 3).join('\n'), d.essentiels[0].re, sorte); }
});
test('La bonne somme parmi les autres', () => {
  const v = t => { const c = fiche(t).champs[0]; return `${c?.nom} : ${c?.valeur}`; };
  assert.equal(v('BULLETIN DE PAIE\nSalaire brut 2 002,04\nNET À PAYER AVANT IMPÔT SUR LE REVENU 1 561,92\nImpôt 54,67\nNet payé 1 507,25 €'), 'Net à payer : 1 507,25 € (brut : 2 002,04)');
  assert.equal(v('BULLETIN DE PAIE\nNet à payer avant impôt sur le revenu : 1 561,92 €'), 'Net à payer : 1 561,92 € (avant impôt)');
  assert.equal(v('FACTURE n° 2026-114\nTotal HT : 1 200,00 €\nTotal TTC : 1 440,00 €\nAcompte versé : 400,00 €\nReste à payer : 1 040,00 €'), 'À payer : 1 040,00 €');
  assert.equal(v('FACTURE\nNet à payer le 12 janvier 2027 : 300 €'), 'À payer : 300 €');
  assert.equal(v('FACTURE\nTotal TTC : 1440 €\nPayé le 3 mai 2026'), 'Total : 1440 €'); // rien ne dit qu'il reste à payer
  assert.equal(v('RELEVÉ DE COMPTE\nAncien solde au 01/11/2026 : 210,00 €\nNouveau solde au 30/11/2026 : -95,40 €'), 'Solde : -95,40 €');
  assert.equal(v('RELEVÉ DE NOTES\nÉlève : Awa Tessier\nMoyenne générale de la classe : 11,2\nMoyenne générale : 14,1'), 'Moyenne générale : 14,1 (classe : 11,2)');
});
test('Un contrat de travail, une offre d’emploi, une promesse d’embauche : pas un bulletin de paie, et le salaire en tête', () => {
  const v = t => { const f = fiche(t); return `${f.sorte} | ${f.fort}`; };
  assert.equal(v('CONTRAT DE TRAVAIL À DURÉE DÉTERMINÉE\nEntre la société Verger Bleu et Mme Awa Tessier\nSalaire brut mensuel : 1 800 €\nSoit un net à payer d’environ 1 400 €'), 'un contrat de travail | Salaire : 1 800 € par mois (brut)');
  assert.equal(v('Offre d’emploi\nPoste : jardinier\nTaux horaire brut de 12,50 €, soit un salaire mensuel de 1 896 €'), 'une offre d’emploi | Salaire : 1 896 € par mois');
  assert.equal(v('Promesse d’embauche\nSalaire annuel brut de 32 000 €, prime de 500 €'), 'une promesse d’embauche | Salaire : 32 000 € par an (brut)');
  assert.equal(v('BULLETIN DE PAIE\nContrat de travail : CDI\nSalaire brut 1 900 €\nNet à payer 1 500 €'), 'un bulletin de paie | Net à payer : 1 500 € (brut : 1 900 €)');
  assert.equal(v('SARL Verger Bleu\nMatricule 12 | Contrat de travail : CDI\nSalaire brut 1 900 €\nNet à payer 1 500 €'), 'un bulletin de paie | Net à payer : 1 500 € (brut : 1 900 €)');
});
test('Un texte qui parle de tout ça n’est pas un papier : Léo n’invente ni somme, ni rendez-vous, ni décision', () => {
  for (const t of ['Chapitre 3\nLe comité s’était réuni la veille. Marie est convenue avec Paul que rien ne serait dit. Le lundi 3 mai 2027 à 9 h, il partit.', 'Rapport annuel 2026\nLe conseil d’administration se réunit deux fois par an. Le budget est validé en mars.', 'Guide du compte bancaire\nPour connaître votre solde : appelez votre agence. Un relevé est envoyé chaque mois.', 'Madame, Monsieur,\nJe vous écris au sujet de notre rendez-vous du 3 mai 2026 à 10 h, où vous étiez absent.\nVeuillez agréer mes salutations.', 'Réunion de parents\nVenez nombreux le 12 mars 2027 à 18 h à l’école.', 'Cours de mathématiques\nLa moyenne générale d’une série de notes se calcule ainsi : on ajoute, puis on divise par 5.\nLes élèves font l’exercice 12.', 'Règlement intérieur\nArticle 2. Une convocation est envoyée aux parents en cas d’absence.', 'COMPTE RENDU de la réunion du 4 mai 2026\nPrésents : 12\nAucune décision.']) assert.equal(fiche(t).fort, '', t);
});
test('Analyses en tableau : la valeur hors normes, jamais une valeur normale', () => {
  const v = valeursDe('GLYCÉMIE À JEUN | 1,45 | g/L | (NORMALE: 0,70 - 1,10)\nHÉMOGLOBINE | 14,2 | g/dL | 13,0 - 17,5\nCHOLESTÉROL HDL | 0,55 g/L | (NORMALE: > 0,40)\nALAT | 68 | UI/L | (NORMALE: Inférieur à 45)');
  assert.deepEqual(v.map(x => x.etat), ['au-dessus', 'normale', 'normale', 'au-dessus']); assert.equal(v[0].valeur, '1,45 g/L');
});
test('Une seule valeur hors normes : dite sur la même ligne ; aucune : le dit aussi, sans rien pousser en tête', () => {
  const t = g => `RÉSULTATS D’ANALYSES DE SANG\nGlycémie : ${g} g/L (valeurs habituelles : 0,70 à 1,10)\nHémoglobine : 13,0 g/dL (valeurs habituelles : 12,0 à 16,0)`;
  assert.match(debut(fiche(t('1,38'))), /\*\*Hors des valeurs normales\*\* : Glycémie : 1,38 g\/L, au-dessus/);
  const f = fiche(t('0,90')); assert.equal(f.champs[0].valeur, 'aucune'); assert.equal(f.fort, '');
});
test('« Je retiens ? » : un salaire, un solde ou un rendez-vous n’est jamais coché d’avance', () => {
  const coches = t => lignesDe(fiche(t), [{ texte: t }]).filter(x => !x.sensible).map(x => x.nom);
  assert.ok(!coches('BULLETIN DE PAIE\nSalaire brut : 1 900 €\nNet à payer : 1 500 €').includes('Net à payer'));
  assert.ok(!coches('PROMESSE D’EMBAUCHE\nSalaire mensuel net : 150 000').includes('Salaire'));
  assert.ok(!coches('RELEVÉ DE COMPTE\nNouveau solde au 30/11/2026 1 095,40').includes('Solde'));
  assert.ok(!coches('CONVOCATION\nTribunal du Vallon. Date de l’audience : 18/06/2027 à 9 h 00').includes('Rendez-vous'));
  assert.deepEqual(coches('CONVOCATION\nHôpital des Pins, service de cardiologie.\nVous êtes attendue le 18/06/2027 à 9 h 00.\nApportez votre dossier.'), []);
  assert.ok(coches('FACTURE n° 12\nTotal à payer : 40 €').includes('À payer'));
});
test('Un long papier ne fait pas attendre', async () => {
  const t = 'CONVOCATION\n' + 'vous êtes attendue le lundi 3 mai 2027 '.repeat(3000) + '\nnet payé brut loyer solde au '.repeat(3000);
  await dansLeTemps(() => fiche(t), 400);
});
