// Séance 16 : postes pour agents gratuits (en ligne, sur ton PC, sur le web) et carte de oui
// avant d'envoyer des données personnelles à un service en ligne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const debut = html.indexOf('/* ---- Séance 16'), fin = html.indexOf('async function pageAgents(');
const bloc = html.slice(debut, fin);

test('bureau : le bloc « Postes gratuits » lit v.postes et sa règle', () => {
  assert.ok(debut > 0 && fin > debut, 'bloc séance 16 présent');
  assert.ok(html.includes('postesGratuits(v.postes)'), 'le bureau affiche les postes');
  assert.ok(bloc.includes("if(!p||typeof p!=='object')return ''"), 'sans postes (ancien moteur), rien ne plante');
  for (const t of ['Postes gratuits', 'Poste libre : ', "'branché'", "'essai gratuit'", "'sur ton PC'", 'brief à coller : Léo ne se connecte jamais à ta place', 'p.regle'])
    assert.ok(bloc.includes(t), `manque : ${t}`);
});

test('bureau : « Brancher » ne s’ouvre qu’en https, à part, sans lien vers la page', () => {
  assert.ok(bloc.includes('/^https:\\/\\//i.test(u)'), 'seuls les liens https sont gardés');
  assert.ok(/target:'_blank',rel:'noopener noreferrer'},'Brancher'/.test(bloc));
  assert.ok(bloc.includes('lienHttps(s?.pageCle)'));
});

test('carte de oui : rien ne part sans un clic', () => {
  assert.ok(html.includes("m.statut==='oui-attendu'&&!m.id"), 'mission : oui attendu');
  assert.ok(html.includes("r.statut==='oui-attendu'&&!r.mission?.id"), 'embauche : oui attendu');
  assert.ok(html.includes("api('agents/mission',envoi?{texte:t,envoi}:{texte:t})"), 'la mission repart avec envoi');
  assert.ok(html.includes("api('agents/embaucher',envoi?{texte:t,agent:c.id,envoi}:{texte:t,agent:c.id})"), 'l’embauche repart avec envoi');
  assert.ok(html.includes("const envoi=c[ENVOI]") && html.includes("embaucher({...c,[ENVOI]:e},t)"), 'le choix d’envoi ne vient que du clic');
  assert.ok(bloc.includes("clic('oui')},'Oui, envoyer'"), 'Oui, envoyer → envoi:oui');
  assert.ok(bloc.includes("clic('local')},'Non, garder sur mon PC'"), 'Non → envoi:local');
  assert.ok(html.includes("envoi:'oui'") && html.includes("envoi:'local'"));
  assert.ok(bloc.includes('Ta demande contient : ') && bloc.includes('Ces services en ligne pourraient la recevoir : '));
  assert.ok(bloc.includes("' et '"), 'les noms sont joints par virgules et « et »');
});

test('suivi : l’étape « oui-attendu » et la relance avec autorisation', () => {
  assert.ok(html.includes("'oui-attendu':'attend ton oui (données personnelles)'"));
  assert.ok(html.includes('.ag-etapes li.oui-attendu{'), 'classe CSS sobre');
  assert.ok(html.includes("api('agents/mission/'+encodeURIComponent(m.id)+'/relancer',{envoi:'oui'})"), 'la relance passe par le serveur (texte complet, agent de l’embauche)');
  assert.ok(!html.includes("texte:m.texte,envoi"), 'plus de texte coupé renvoyé par la page');
  assert.ok(html.includes('Relancer en autorisant l’envoi'));
  assert.ok(html.includes("m.envoi==='local'") && html.includes('Gardé sur ton PC'));
  assert.ok(html.includes("m.statut==='attente-oui'"), 'une mission qui attend ton oui n’est pas « terminée »');
});

test('postes : « partiel » se dit « gratuit avec des limites »', () => {
  assert.ok(bloc.includes("g==='partiel'?'gratuit avec des limites'"));
});

test('bureau vivant : une bulle quand Léo attend ton oui', () => {
  assert.ok(html.includes("e.statut==='oui-attendu')bulleBureau(id,'J’attends ton oui avant d’envoyer des données personnelles en ligne.'"));
  assert.ok(html.includes("l.statut==='oui-attendu'?'J’attends ton oui"), 'flux Direct aussi');
});

test('sécurité : les données des postes et du oui passent par el(), jamais par innerHTML', () => {
  assert.ok(!bloc.includes('innerHTML'));
  const i = html.indexOf('function vueMission('), j = html.indexOf('async function suivreMission(');
  const vue = html.slice(i, j).replace("d.lastChild.innerHTML=markdown(e.resultat)", '');
  assert.ok(!vue.includes('innerHTML'), 'seul le résultat (déjà passé par markdown) utilise innerHTML');
});

test('couleurs : ni violet ni jaune vif', () => {
  assert.ok(!/#(7c3aed|8b5cf6|a855f7|ffeb3b|ffff00)/i.test(html));
  assert.ok(!/\b(purple|violet|yellow)\b/i.test(html));
});

test('la page reste du JavaScript valide', () => {
  const i = html.indexOf('<script>\nconst JETON'), j = html.indexOf('</script>', i);
  assert.ok(i > 0 && j > i);
  const f = join(mkdtempSync(join(tmpdir(), 'leo-postes-')), 'tableau.js');
  writeFileSync(f, html.slice(i + '<script>'.length, j));
  execFileSync(process.execPath, ['--check', f]);
});
