// La page « Mon entreprise » pour une mission de code (séance 31) : la carte du oui, la vraie réponse des tests, le clic qui met le code en place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const bloc = html.slice(html.indexOf('const lignesDiff='), html.indexOf('function vueMission('));
const el = (nom, a = {}, ...enfants) => ({ nom, a, enfants: enfants.flat().filter(x => x !== '') });
const tout = x => typeof x === 'string' ? x : x.enfants.map(tout).join(' '), boutons = x => typeof x === 'string' ? [] : [...(x.nom === 'button' ? [x] : []), ...x.enfants.flatMap(boutons)];
const appels = [], dits = []; let reponse = {};
const { essaisMission, codeMission } = new Function('el', 'api', 'dire', 'suivreMission', 'vueMission', 'etListe', `${bloc}; return { essaisMission, codeMission };`)(el, async (c, b) => { appels.push([c, b]); return reponse; }, (...x) => dits.push(x), () => {}, () => {}, l => l.join(' et '));
const clic = b => b.a.onclick({ currentTarget: { disabled: false, parentNode: { querySelectorAll: () => [] } } });
const M = plus => ({ id: 'm1', statut: 'en-cours', essais: { accord: 'attente', commande: 'npm test', detail: 'node --test', projet: 'Boutique' }, ...plus });

test('la carte montre la commande exacte ; seul ton clic lance ou refuse les tests', async () => {
  const c = essaisMission(M(), {}, []); assert.match(tout(c), /Je peux lancer les tests \?.*copie de « Boutique ».*npm test\nnode --test/s);
  const [oui, non] = boutons(c); await clic(oui); await clic(non); assert.deepEqual(appels.splice(0), [['agents/mission/m1/essayer', { oui: true }], ['agents/mission/m1/essayer', { oui: false }]]);
  assert.equal(essaisMission(M({ statut: 'fait' }), {}, []), ''); assert.equal(essaisMission({ id: 'vieille', statut: 'fait' }, {}, []), '', 'une ancienne mission s’affiche toujours');
});
test('un code qui veut sortir de la copie : la raison, le code, et les droits qu’il aurait', () => {
  const m = M(); m.essais.alerte = ['va sur internet']; m.essais.code = '+ fetch(x)'; const t = tout(essaisMission(m, {}, [])); assert.match(t, /Le code écrit par l’équipe va sur internet.*mêmes droits que toi/s); assert.match(t, /\+ fetch\(x\)/);
});
test('le bouton « Mettre dans mon projet » n’existe que si les tests n’échouent pas, et « remets comme avant » est rappelé', async () => {
  const code = (etat, pret) => ({ projet: { nom: 'Boutique' }, pret, applique: false, verdict: { etat, phrase: 'Phrase.' }, fichiers: [{ chemin: 'a.js', neuf: false, apercu: '- x\n+ y' }] }), m = (e, p) => ({ id: 'm1', statut: 'fait', code: code(e, p), tours: [{ sortie: '# pass 2' }] });
  const ko = codeMission(m('rate', false), {}, []); assert.match(tout(ko), /Les tests échouent.*# pass 2.*Rien n’a changé/s); assert.equal(boutons(ko).length, 0);
  assert.match(tout(codeMission(m('aucun', true), {}, [])), /Pas vérifié par des tests/);
  const bon = m('reussi', true), v = codeMission(bon, {}, []); assert.match(tout(v), /Les tests passent/); reponse = { message: 'C’est dans « Boutique ».' }; await clic(boutons(v)[0]); assert.deepEqual(appels.splice(0), [['agents/mission/m1/appliquer', {}]]); assert.match(tout(codeMission(bon, {}, [])), /remets comme avant/);
  assert.equal(codeMission({ id: 'vieille' }, {}, []), '');
});
test('le schéma montre tous ceux qui travaillent, et rien ne passe par innerHTML', () => {
  assert.ok(!bloc.includes('innerHTML')); assert.match(html, /sort\(\(a,b\)=>surLaMission\(b\)-surLaMission\(a\)\)\.slice\(0,10\)/); assert.match(html, /AU_TRAVAIL=\['en-cours','revue','correction'\]/); assert.ok(html.includes("projet:surProjet.value"));
});
