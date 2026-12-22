// Séance 25 : Léo comprend mieux quatre demandes ratées par l'évaluation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comprendre } from '../src/comprendre.mjs';
import { lirePhrase } from '../src/modules/routines.mjs';

const id = t => comprendre(t).meilleure.id;

test('Emploi : « trouve-moi un taf de dev react » cherche un poste, les mots techniques décrivent le poste', () => {
  for (const p of ['trouv moi un taf de dev react en remote', 'je cherche un poste de développeur react', 'cherche moi un stage en python',
    'des offres de dev java', 'trouve moi un boulot de developpeur spring']) assert.equal(id(p), 'emploi', p);
  const r = comprendre('trouv moi un taf de dev react en remote');
  assert.equal(r.certitude, 'sur');
  // Sans recherche d'emploi, les mots techniques restent du « dev ».
  for (const p of ['Équipe mon poste de développeur', 'extensions vs code', 'mes projets react']) assert.equal(id(p), 'dev', p);
});

test('Aide : « tu sais faire quoi ? » = ce que Léo sait faire ; « que sais-tu de moi ? » = profil', () => {
  for (const p of ['tu sais faire quoi exactement ?', 'qu’est-ce que tu sais faire', 'tu peux faire quoi pour moi', 'tu fais quoi ?', 'qu est ce que tu peux faire']) {
    const r = comprendre(p);
    assert.equal(r.meilleure.id, 'aide', p);
    assert.ok(!r.autres.some(a => a.id === 'profil' && a.score >= r.meilleure.score), `${p} : aide gagne au score`);
  }
  for (const p of ['que sais-tu de moi', 'tu sais quoi sur moi', 'qu’est-ce que tu sais de moi ?', 'tu me connais ?']) assert.equal(id(p), 'profil', p);
});

test('Rappel : « rappelle-moi d’appeler maman demain » n’est jamais « annuler »', () => {
  for (const p of ['rappelle moi d\'appeler maman demain a 18h', 'rappelle-moi d’appeler papa demain', 'rappelle moi demain', 'mets un rappel pour demain 9h']) {
    const r = comprendre(p);
    assert.notEqual(r.meilleure.id, 'annuler', p);
    assert.equal(r.meilleure.id, 'routine', p);
  }
  // Les vrais mots courants ne sont pas pris pour des fautes de frappe.
  const r = comprendre('appeler demain');
  assert.ok(!r.autres.concat(r.meilleure).some(x => x.id === 'annuler' && x.score > 0), 'appeler ≠ annuler, demain ≠ défaire');
  for (const p of ['annule stp', 'annul', 'defais ça', 'oups remets comme avant']) assert.equal(id(p), 'annuler', p);
});

test('Routine : « chaque matin » = tous les jours, sauf « en semaine » ou « du lundi au vendredi »', () => {
  const tous = [1, 2, 3, 4, 5, 6, 7], semaine = [1, 2, 3, 4, 5];
  const p = lirePhrase('chaque matin a 7h fais moi le point sur mes mails');
  assert.deepEqual(p, { heure: '07:00', jours: tous, etapes: ['mails'] });
  assert.deepEqual(lirePhrase('tous les soirs à 21h santé du pc').jours, tous);
  assert.deepEqual(lirePhrase('chaque nuit à 2h range mes téléchargements').jours, tous);
  assert.deepEqual(lirePhrase('en semaine chaque matin à 8h').jours, semaine);
  assert.deepEqual(lirePhrase('chaque matin à 8h du lundi au vendredi').jours, semaine);
  assert.deepEqual(lirePhrase('chaque matin le lundi et le jeudi à 9h').jours, [1, 4]);
  assert.deepEqual(lirePhrase('à 8h mes mails').jours, semaine, 'sans précision : jours de semaine, comme avant');
});
