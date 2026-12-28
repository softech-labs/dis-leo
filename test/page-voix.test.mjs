// Séance 22 : Léo parle avec la voix de l'utilisateur (VoiceStudio, sur son PC).
// La page ne parle qu'au serveur de Léo ; si VoiceStudio ne répond pas, la voix du navigateur reprend.
// On lit public/tableau.html comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const REPERE = '/* ---- Séance 22 : ma voix ---- */';
const FIN = '/* ---- fin Séance 22 voix ---- */';
const CSS_REPERE = '/* Séance 22 : ma voix (blanc, gris clair, vert) */';
const CSS_FIN = '/* fin Séance 22 : ma voix */';
const bloc = html.slice(html.indexOf(REPERE), html.indexOf(FIN) + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);
const fonction = nom => { const i = bloc.indexOf('function ' + nom + '('); assert.ok(i >= 0, `fonction ${nom}`); const j = bloc.indexOf('\nfunction ', i + 10); return bloc.slice(i, j > i ? j : undefined); };

test('voix : repères uniques, bloc dans le script principal après le micro', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN]) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(bloc.length > 500 && css.length > 100);
  const micro = html.indexOf('/* ================= MICRO : parler à Léo');
  assert.ok(html.indexOf(REPERE) > micro, 'après le micro');
  assert.ok(html.indexOf(FIN) < html.indexOf('/* ================= LE BUREAU : l'), 'avant le bureau');
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'), 'CSS dans la feuille de style');
});

test('voix : la section « Ma voix » est dans les Réglages', () => {
  const p = html.slice(html.indexOf('async function pageParametres('), html.indexOf('function brancherVoie('));
  assert.ok(p.includes("['voix','Ma voix']"), 'entrée « Ma voix » dans le menu des réglages');
  assert.ok(p.includes('w.append(blocMaVoix());'), 'la section est ajoutée à la page');
  const b = fonction('blocMaVoix');
  for (const t of ["id:'p-voix'", "'Ma voix'", 'Léo peut lire ses messages avec ta propre voix, créée dans VoiceStudio sur ton PC. Rien ne part sur internet.',
    'Activer ma voix', 'VoiceStudio est prêt.', 'Installe VoiceStudio puis ouvre-le.', 'Voix par défaut', 'Essayer', 'Bonjour, c’est Léo avec ta voix.'])
    assert.ok(b.includes(t), `manque : ${t}`);
  assert.ok(b.includes("el('input',{type:'checkbox',disabled:''})"), 'interrupteur désactivé tant que l’état n’est pas chargé');
  assert.ok(b.includes("el('select',{'aria-label':'Choisir ma voix'"), 'liste des voix accessible');
  assert.ok(b.includes("el('option',{value:''})"), 'valeur vide = voix par défaut');
});

test('voix : état chargé par api(\'voix\') seulement quand la section s’affiche', () => {
  const b = fonction('blocMaVoix');
  assert.ok(b.includes("await api('voix').catch(()=>null)"), 'GET /api/voix, rattrapé');
  assert.ok(b.includes('IntersectionObserver') && b.includes('isIntersecting') && b.includes('io.disconnect();charger()'), 'chargement à l’affichage');
  assert.ok(b.includes('if(charge)return;charge=true;'), 'chargé une seule fois');
  assert.ok(b.includes('Array.isArray(v.voix)'), 'la liste des voix est vérifiée');
});

test('voix : la case n’envoie que {active}, le menu que {profil}', () => {
  const b = fonction('blocMaVoix');
  assert.ok(b.includes("api('reglages',{voix:quoi==='profil'?{profil}:{active:voulu}}).catch(()=>null)"), 'un seul réglage par envoi');
  assert.ok(b.includes("coche.onchange=()=>enregistrer('active');choix.onchange=()=>enregistrer('profil');"));
  assert.ok(b.includes('coche.checked=avant') && b.includes('choix.value=profilGarde'), 'en cas d’échec, le réglage revient en arrière');
});

test('voix : « Essayer » gris tant que la case n’est pas cochée ; conseil d’installer seulement si VoiceStudio manque', () => {
  const b = fonction('blocMaVoix');
  assert.ok(b.includes('const majEssai=()=>{essai.disabled=!(dispo&&coche.checked)}'), 'Essayer dépend de la case et de VoiceStudio');
  assert.ok(b.includes('dispo=v.disponible===true;majEssai();'));
  assert.ok(b.includes("montrerEtat(r.message||'Je n’ai pas pu lire avec ta voix.',false,!dispo)"), 'le conseil suit la disponibilité, pas le message');
  assert.ok(!b.includes("'Je n’ai pas pu lire avec ta voix.',false,true"));
});

test('voix : la demande en cours s’arrête vraiment (AbortController)', () => {
  assert.ok(html.includes("const api=(c,b,o)=>fetch('/api/'+c,") && html.includes('signal:o?.signal}'), 'api() accepte un signal');
  assert.ok(fonction('lireAvecMaVoix').includes("api('voix/lire',{texte},arret?{signal:arret.signal}:undefined)"));
  assert.ok(fonction('arreterMaVoix').includes('c.abort()'), 'arreterMaVoix annule la demande');
});

test('texteAVoix : coupe à la dernière fin de phrase, sinon au dernier espace, jamais au milieu d’un mot', () => {
  const texteAVoix = new Function(fonction('texteAVoix') + '\nreturn texteAVoix;')();
  assert.equal(texteAVoix('**Bonjour** Léo, voir https://x.org ici'), 'Bonjour Léo, voir ici');
  const phrase = 'Ceci est une phrase. ';
  const long = phrase.repeat(120);
  const r = texteAVoix(long);
  assert.ok(r.length <= 2000 && r.endsWith('phrase.'), 'fin de phrase');
  const ligne = 'a'.repeat(1500) + '\n' + 'mot '.repeat(300);
  assert.equal(texteAVoix(ligne), 'a'.repeat(1500), 'coupé au retour à la ligne');
  const mots = 'motlong '.repeat(400);
  const m = texteAVoix(mots);
  assert.ok(m.length <= 2000 && m.split(' ').every(x => x === 'motlong'), 'coupé à un espace');
  assert.equal(texteAVoix('x'.repeat(2500)).length, 2000, 'sans espace : 2000 caractères');
});

test('sécurité : les textes du serveur passent par textContent, jamais de HTML', () => {
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'outerHTML', 'document.write', 'eval(']) assert.ok(!bloc.includes(x), `interdit : ${x}`);
  assert.ok(bloc.includes('etat.textContent=String(texte'), 'messages d’état via textContent');
  assert.ok(bloc.includes('o.textContent=String(x.nom'), 'noms des voix via textContent');
  assert.ok(!/127\.0\.0\.1|localhost|:3900/.test(bloc), 'jamais d’appel direct à VoiceStudio depuis la page');
  assert.ok(!/fetch\(/.test(bloc), 'uniquement api() (en-tête x-mandat) et le lien de fichier existant');
});

test('lecture : POST voix/lire, texte coupé à 2000, un seul <audio> réutilisé', () => {
  const l = fonction('lireAvecMaVoix');
  assert.ok(l.includes("api('voix/lire',{texte},arret?{signal:arret.signal}:undefined).catch(()=>null)"), 'POST /api/voix/lire rattrapé');
  assert.ok(fonction('texteAVoix').includes('s.length>2000'), 'texte coupé à 2000 caractères');
  assert.ok(l.includes("MA_VOIX.audio||(MA_VOIX.audio=document.createElement('audio'))"), 'un seul élément audio réutilisé');
  assert.ok(l.includes('a.src=lienFichier(r.chemin)'), 'le fichier passe par le lien existant (jeton)');
  assert.ok(l.indexOf('arreterMaVoix()') < l.indexOf("api('voix/lire'"), 'la lecture précédente est arrêtée avant');
  assert.ok(l.includes('if(MA_VOIX.enCours===texte)return'), 'pas de deuxième requête pour le même texte en cours');
  assert.ok(l.includes('if(tour!==MA_VOIX.tour)'), 'une réponse dépassée ne joue pas');
  assert.ok(fonction('arreterMaVoix').includes('a.pause()'));
});

test('lecture : repli sur la voix du navigateur, comportement inchangé sans « Ma voix »', () => {
  const p = fonction('parlerLeo');
  assert.ok(p.startsWith('function parlerLeo(t){if(!voixLeo||!MA_VOIX.active){lireAvecLeo(t);return}'), 'sans Ma voix : la voix de Léo, ou celle du navigateur');
  assert.ok(p.includes('if(!r.ok)lireAvecLeo(t)') && p.includes('()=>lireAvecLeo(t)'), 'repli si ok:false ou erreur réseau');
  assert.ok(!/dire\(/.test(p), 'pas de message bloquant');
  const dire = html.slice(html.indexOf('async function dire('), html.indexOf('async function envoyer('));
  assert.ok(dire.includes("parlerLeo(texte||'')") && !dire.includes('lireAVoixHaute('), 'dire() passe par parlerLeo');
  assert.ok(html.includes("if(!voixLeo){speechSynthesis?.cancel();arreterMaVoix();arreterVoixLeo()}"), 'couper la voix coupe aussi ma voix');
  assert.ok(html.includes("localStorage.getItem('leo-ma-voix')==='oui'"), 'désactivé par défaut');
  assert.ok(html.includes("function lireAVoixHaute(t){if(!voixLeo||!('speechSynthesis'in window))return;"), 'voix du navigateur inchangée');
  assert.ok(html.includes("reco.lang='fr-FR'"), 'micro inchangé');
});

// La vraie fonction, avec un faux serveur et un faux lecteur de son.
function chat({ reponses, joue = () => true }) {
  const code = html.slice(html.indexOf('/* ---- La voix de Léo ---- */'), html.indexOf('/* ---- fin La voix de Léo ---- */')), vus = { demandes: [], joues: [], navigateur: [], bulles: [], pauses: 0 };
  const audio = { src: '', pause() { vus.pauses++; }, async play() { vus.joues.push(this.src); const r = joue(vus.joues.length); if (r === null) return; if (!r) throw new Error('refusé'); setTimeout(() => this.onended(), 1); } };
  const f = new Function('voixLeo', 'texteAVoix', 'lireAVoixHaute', 'fetch', 'document', 'window', 'JETON', 'URL', 'speechSynthesis', 'bulle', 'setTimeout', code + '\nreturn { lireAvecLeo, arreterVoixLeo };')(
    true, (t, lignes) => (assert.equal(lignes, true), t), t => vus.navigateur.push(t),
    async (u, o) => { const b = JSON.parse(o.body); vus.demandes.push([u, o.headers['x-mandat'], b.n]); const r = Array.isArray(reponses[b.n]) ? reponses[b.n].shift() : reponses[b.n]; return { ok: !!r, headers: { get: () => String(reponses.length) }, blob: async () => r }; },
    { createElement: () => audio }, { speechSynthesis: 1 }, 'jeton', { createObjectURL: b => b, revokeObjectURL() {} }, { cancel() {} }, (qui, t) => vus.bulles.push(t), (f, ms) => setTimeout(f, Math.min(ms, 2)));
  return { ...f, vus };
}
test('la voix de Léo : phrase par phrase, dans l’ordre, avec le jeton', async () => {
  const { lireAvecLeo, vus } = chat({ reponses: ['a', 'b', 'c'] }); await lireAvecLeo('Un. Deux. Trois.');
  assert.deepEqual(vus.joues, ['a', 'b', 'c']); assert.deepEqual(vus.demandes, [0, 1, 2].map(n => ['/api/animations/voix/lire', 'jeton', n])); assert.deepEqual(vus.navigateur, []);
});
test('la voix de Léo absente, ou un son que le navigateur refuse : la voix du navigateur prend tout', async () => {
  const a = chat({ reponses: [] }); await a.lireAvecLeo('Bonjour.'); assert.deepEqual(a.vus.navigateur, ['Bonjour.']);
  const b = chat({ reponses: ['a', 'b'], joue: () => false }); await b.lireAvecLeo('Bonjour. Toi.'); assert.deepEqual(b.vus.navigateur, ['Bonjour. Toi.']); assert.equal(b.vus.joues.length, 1);
  const c = chat({ reponses: ['a', [null, 'b'], 'c'] }); await c.lireAvecLeo('x'); assert.deepEqual(c.vus.joues, ['a', 'b', 'c'], 'une phrase ratée est redemandée'); assert.deepEqual([c.vus.navigateur, c.vus.bulles], [[], []]);
  const d = chat({ reponses: ['a', null, 'c'] }); await d.lireAvecLeo('x'); assert.deepEqual(d.vus.joues, ['a']); assert.equal(d.vus.demandes.filter(x => x[2] === 1).length, 3); assert.match(d.vus.bulles.join(), /pas pu lire la fin/, 'jamais sautée en silence');
});
test('la voix de Léo : couper arrête tout de suite, sans repli', async () => {
  const { lireAvecLeo, arreterVoixLeo, vus } = chat({ reponses: ['a', 'b'], joue: () => null }), p = lireAvecLeo('x'); await new Promise(ok => setTimeout(ok, 10)); arreterVoixLeo(); await p;
  assert.deepEqual(vus.joues, ['a']); assert.deepEqual(vus.navigateur, []); assert.ok(vus.pauses);
});

test('style : vert et gris seulement, pas de violet ni de jaune vif', () => {
  const tout = bloc + css;
  assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i.test(tout), 'pas de couleur en dur : les variables du thème seulement');
  assert.ok(!/violet|purple|magenta|yellow|jaune|gold/i.test(tout));
  assert.ok(css.includes('var(--vert)'));
});
