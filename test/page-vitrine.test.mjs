// Séance 20 : le panneau « Vitrine en ligne » du bureau. Il montre ce qui part sur internet,
// s'allume avec une adresse et un jeton, et ne garde jamais le jeton. On lit public/tableau.html comme les autres tests de page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const html = readFileSync(fileURLToPath(new URL('../public/tableau.html', import.meta.url)), 'utf8');
const REPERE = '/* ---- Séance 20 : vitrine ---- */';
const FIN = '/* ---- fin Séance 20 ---- */';
const CSS_REPERE = '/* Séance 20 : vitrine (blanc, gris clair, vert) */';
const CSS_FIN = '/* fin Séance 20 : vitrine */';
const debut = html.indexOf(REPERE), fin = html.indexOf(FIN);
const bloc = html.slice(debut, fin + FIN.length);
const css = html.slice(html.indexOf(CSS_REPERE), html.indexOf(CSS_FIN) + CSS_FIN.length);

test('vitrine : repères uniques et ordre des blocs', () => {
  for (const r of [REPERE, FIN, CSS_REPERE, CSS_FIN]) assert.equal(html.split(r).length, 2, `repère unique : ${r}`);
  assert.ok(debut > 0 && fin > debut && css.length > 100);
  const f19 = html.indexOf('/* ---- fin Séance 19 ---- */');
  assert.ok(debut > f19 && html.slice(f19, debut).trim() === '/* ---- fin Séance 19 ---- */', 'juste après le bloc de la séance 19');
  assert.ok(fin < html.indexOf('/* ================= LE BUREAU EN DIRECT (séance 13)'), 'avant le bureau en direct');
  const c19 = html.indexOf('/* fin Séance 19 : outils proposés */');
  assert.ok(html.indexOf(CSS_REPERE) > c19 && html.slice(c19, html.indexOf(CSS_REPERE)).trim() === '/* fin Séance 19 : outils proposés */', 'CSS juste après celui de la séance 19');
  assert.ok(html.indexOf(CSS_FIN) < html.indexOf('</style>'), 'CSS dans la feuille de style');
});

test('vitrine : le bureau affiche le panneau, le tableau relit son état', () => {
  const i = html.indexOf('function bureau(v){'), b = html.slice(i, html.indexOf('\nfunction ', i + 10));
  assert.ok(b.includes('panneauOutils(),panneauVitrine(),fiche'), 'juste après les outils proposés, avant la fiche');
  const r = html.slice(html.indexOf('async function rafraichir(){'), html.indexOf('async function choisir('));
  assert.ok(r.includes('try{suivreVitrine()}catch{}'), 'le rafraîchissement relit la vitrine (au plus toutes les 30 s)');
  assert.ok(bloc.includes('Date.now()-vitrineLu<30000'), 'pas une requête toutes les 3 secondes');
});

test('vitrine : route du contrat, chaque appel rattrapé', () => {
  assert.ok(bloc.includes("api('vitrine').catch(()=>null)"), 'lecture tolérante (ancien Léo sans route)');
  assert.ok(bloc.includes("api('vitrine',corps).catch("));
  const appels = bloc.match(/await api\(/g) || [], rattrapes = bloc.match(/await api\([^;]*?\.catch\(/g) || [];
  assert.equal(appels.length, 2);
  assert.equal(rattrapes.length, appels.length);
  for (const a of ["{action:'activer',url,jeton:j}", "{action:'envoyer'}", "{action:'couper'}"]) assert.ok(bloc.includes(a), `action : ${a}`);
});

test('vitrine : textes et accessibilité', () => {
  for (const t of ['Vitrine en ligne', 'Ton bureau visible sur ton site, en lecture seule. Éteinte tant que tu ne l’allumes pas.', 'Éteinte',
    'Allumée · dernier envoi à ', 'Allumée · problème : ', 'Ce qui part sur internet', 'Voir le texte exact',
    'Jamais de nom, de texte de mission, de fichier ni de clé.', 'Allumer la vitrine', 'Le jeton se crée avec la commande : leo vitrine jeton',
    'Envoyer maintenant', 'Éteindre la vitrine', 'Ouvrir la vitrine', 'Vitrine indisponible',
    'Attention : tout le monde verra quand ton PC est allumé et quand tes agents travaillent.', 'https://ton-domaine.example/bureau'])
    assert.ok(bloc.includes(t), `manque : ${t}`);
  assert.ok(bloc.includes("role:'region','aria-label':'Vitrine en ligne'"));
  assert.ok(bloc.includes("{role:'status'}") && bloc.includes("{role:'alert'}"));
  assert.ok(bloc.includes("target:'_blank',rel:'noopener noreferrer'"));
});

test('sécurité : textContent seulement, jamais de HTML ; jeton jamais gardé', () => {
  for (const x of ['innerHTML', 'insertAdjacentHTML', 'outerHTML', 'document.write', 'localStorage', 'sessionStorage', 'console.']) assert.ok(!bloc.includes(x), `interdit : ${x}`);
  assert.ok(bloc.includes('n.textContent=String(valeur'), 'les textes passent par textContent');
  assert.ok(bloc.includes("type:'password',name:'jeton',autocomplete:'new-password'"), 'le navigateur ne propose pas un ancien mot de passe');
  assert.ok(bloc.includes("u.startsWith('https://')"), 'lien seulement en https');
  assert.ok(!bloc.includes('r.erreur&&corps.action'), 'plus de code mort : un état valide ne porte jamais d’erreur');
});

test('couleurs : blanc, gris clair, vert ; mouvement réduit ; thème sombre par les variables', () => {
  for (const x of [css, bloc]) {
    assert.ok(!/#(7c3aed|8b5cf6|a855f7|9333ea|6d28d9|ffeb3b|ffff00|facc15|fde047|ffd54a|f3c969)/i.test(x));
    assert.ok(!/\b(purple|violet|yellow|magenta|fuchsia|gold)\b/i.test(x));
  }
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), 'aucune couleur en dur : tout passe par les variables (thème sombre compris)');
  for (const l of css.split('\n').filter(x => x.trim() && !x.startsWith('/*') && !x.startsWith('@')))
    assert.ok(l.startsWith('.vitrine'), 'règles préfixées : ' + l.slice(0, 50));
  assert.ok(/@media \(prefers-reduced-motion:reduce\)\{\.vitrine [^}]*\{animation:none!important\}\}/.test(css));
  for (const v of ['var(--surface)', 'var(--vert)', 'var(--vert-pale)', 'var(--ligne)', 'var(--doux)']) assert.ok(css.includes(v), `variable : ${v}`);
  assert.equal(html.split('@keyframes b20-pouls{').length, 2);
});

test('le JavaScript du bloc se lit sans erreur', () => {
  assert.doesNotThrow(() => new Function(bloc));
});

// ---- Exécution du bloc avec un faux DOM et une fausse api() ----
class N {
  constructor(t) { this.tag = t; this.attrs = {}; this.kids = []; this.isConnected = true; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  append(...k) { this.kids.push(...k.map(x => typeof x === 'string' ? { texte: x } : x)); }
  replaceChildren(...k) { this.kids = []; this.append(...k); }
  get textContent() { return this.kids.map(k => k.texte ?? k.textContent).join(''); }
  set textContent(v) { this.kids = [{ texte: String(v) }]; }
}
const trouver = (n, f, out = []) => { if (n?.kids) { if (f(n)) out.push(n); n.kids.forEach(k => trouver(k, f, out)); } return out; };
const tag = (p, t) => trouver(p, n => n.tag === t);
const parTexte = (p, t) => trouver(p, n => n.tag === 'button' && n.textContent === t)[0];
const attendre = () => new Promise(r => setImmediate(r));

function monter(reponses) {
  const document = { createElement: t => new N(t) };
  const el = (t, a = {}, ...e) => { const n = document.createElement(t); for (const [k, v] of Object.entries(a)) k.startsWith('on') ? n[k] = v : n.setAttribute(k, v); n.append(...e.filter(x => x !== '' && x != null)); return n; };
  const appels = [];
  const api = (c, b) => { appels.push([c, b === undefined ? undefined : JSON.parse(JSON.stringify(b))]); const r = reponses(c, b); return r instanceof Error ? Promise.reject(r) : Promise.resolve(r); };
  const f = new Function('el', 'api', 'document', bloc + '\nreturn {panneauVitrine,chargerVitrine,suivreVitrine,lignesVitrine};');
  return { ...f(el, api, document), appels };
}

const APERCU = { v: 1, leo: 'travail', services: [
  { id: 'dev', postes: [{ poste: 'Développeuse senior', etat: 'travail' }, { poste: 'Développeur', etat: 'repos' }, { poste: 'Relecteur de code', etat: 'reunion' }] },
  { id: 'recherche', postes: [{ poste: 'Documentaliste', etat: 'repos' }] }] };
const eteinte = { active: false, url: null, jetonPresent: false, apercu: APERCU, dernierEnvoi: null, dernierEtat: 'jamais', erreur: null };
const allumee = (extra = {}) => ({ active: true, url: 'https://ton-domaine.example/bureau', jetonPresent: true, apercu: APERCU,
  dernierEnvoi: new Date(2026, 11, 21, 9, 5).toISOString(), dernierEtat: 'ok', erreur: null, ...extra });

test('panneau : éteinte → formulaire, aperçu lisible, JSON exact', async () => {
  const { panneauVitrine, appels } = monter(() => eteinte);
  const p = panneauVitrine();
  assert.equal(p.attrs['aria-label'], 'Vitrine en ligne');
  await attendre();
  assert.deepEqual(appels[0], ['vitrine', undefined], 'lecture en GET');
  const txt = p.textContent;
  assert.ok(txt.includes('Éteinte'));
  assert.ok(txt.includes('Développement — 1 au travail, 1 au repos, 1 en réunion'), 'une ligne par service');
  assert.ok(txt.includes('Recherche et veille — 0 au travail, 1 au repos, 0 en réunion'));
  assert.ok(txt.includes('Léo : au travail'));
  assert.ok(txt.includes('Jamais de nom, de texte de mission, de fichier ni de clé.'));
  const [pre] = tag(p, 'pre');
  assert.deepEqual(JSON.parse(pre.textContent), APERCU, 'le texte exact est l’aperçu, tel quel');
  assert.equal(tag(p, 'details').length, 1);
  const champs = tag(p, 'input');
  assert.equal(champs.length, 2);
  const jeton = champs.find(c => c.attrs.name === 'jeton');
  assert.equal(jeton.attrs.type, 'password');
  assert.equal(jeton.attrs.autocomplete, 'new-password');
  // L'avertissement est juste au-dessus du bouton « Allumer la vitrine ».
  const [form] = tag(p, 'form');
  const iAttention = form.kids.findIndex(n => n.textContent === 'Attention : tout le monde verra quand ton PC est allumé et quand tes agents travaillent.');
  const iBouton = form.kids.findIndex(n => n.textContent === 'Allumer la vitrine');
  assert.ok(iAttention >= 0, 'phrase d’avertissement présente dans le formulaire');
  assert.equal(iBouton, iAttention + 1, 'l’avertissement est juste avant le bouton');
  assert.ok(parTexte(p, 'Allumer la vitrine'));
  assert.ok(!parTexte(p, 'Envoyer maintenant') && !parTexte(p, 'Éteindre la vitrine'), 'pas de bouton d’envoi quand elle est éteinte');
  assert.equal(tag(p, 'a').length, 0);
});

test('panneau : allumer envoie activer, vide le jeton, puis montre les boutons', async () => {
  let etat = eteinte;
  const { panneauVitrine, appels } = monter((c, b) => { if (b?.action === 'activer') etat = allumee(); return etat; });
  const p = panneauVitrine(); await attendre();
  const [form] = tag(p, 'form');
  // Champs vides : rien ne part.
  let evite = false;
  await form.onsubmit({ preventDefault: () => { evite = true; } });
  assert.ok(evite, 'la page ne se recharge pas');
  assert.equal(appels.length, 1, 'rien ne part sans adresse ni jeton');
  assert.ok(p.textContent.includes('Il faut l’adresse de la vitrine et le jeton.'));
  // Le formulaire a été redessiné : on reprend les nouveaux champs.
  const [f2] = tag(p, 'form');
  const [a2, j2] = ['adresse', 'jeton'].map(n => tag(p, 'input').find(c => c.attrs.name === n));
  a2.value = '  https://ton-domaine.example/bureau '; j2.value = 'secret-123';
  const envoi = f2.onsubmit({ preventDefault() {} });
  assert.equal(j2.value, '', 'jeton vidé dès l’envoi');
  await envoi;
  assert.deepEqual(appels.at(-1), ['vitrine', { action: 'activer', url: 'https://ton-domaine.example/bureau', jeton: 'secret-123' }]);
  assert.ok(!JSON.stringify(p, (k, v) => typeof v === 'function' ? undefined : v).includes('secret-123'), 'le jeton ne reste nulle part dans le panneau');
  assert.ok(p.textContent.includes('Allumée · dernier envoi à 09:05'));
  assert.ok(parTexte(p, 'Envoyer maintenant') && parTexte(p, 'Éteindre la vitrine'));
  assert.equal(tag(p, 'form').length, 0, 'plus de formulaire une fois allumée');
  const [a] = tag(p, 'a');
  assert.equal(a.attrs.href, 'https://ton-domaine.example/bureau');
  assert.equal(a.attrs.target, '_blank');
  assert.equal(a.attrs.rel, 'noopener noreferrer');
  assert.equal(a.textContent, 'Ouvrir la vitrine');
});

test('panneau : envoyer et éteindre envoient les bonnes actions', async () => {
  let etat = allumee(), liberer;
  const { panneauVitrine, appels } = monter((c, b) => {
    if (b?.action === 'couper') etat = eteinte;
    if (b?.action === 'envoyer') return new Promise(ok => { liberer = () => ok(allumee({ dernierEtat: 'erreur', erreur: 'service injoignable' })); });
    return etat;
  });
  const p = panneauVitrine(); await attendre();
  const envoyer = parTexte(p, 'Envoyer maintenant'), couper = parTexte(p, 'Éteindre la vitrine');
  const enCours = envoyer.onclick();
  assert.equal(envoyer.disabled, true); assert.equal(couper.disabled, true, 'une demande à la fois');
  assert.equal(await couper.onclick(), null, 'deuxième clic ignoré pendant la première demande');
  assert.equal(appels.filter(a => a[1]?.action === 'couper').length, 0, 'pas de deuxième demande pendant la première');
  liberer(); await enCours;
  assert.deepEqual(appels.find(a => a[1]?.action === 'envoyer'), ['vitrine', { action: 'envoyer' }]);
  assert.ok(p.textContent.includes('Allumée · problème : service injoignable'));
  await parTexte(p, 'Éteindre la vitrine').onclick();
  assert.deepEqual(appels.at(-1), ['vitrine', { action: 'couper' }]);
  assert.ok(p.textContent.includes('Éteinte'));
  assert.ok(parTexte(p, 'Allumer la vitrine'));
});

test('panneau : erreur du serveur ou réseau affichée, sans casser le panneau', async () => {
  let mode = 'refus';
  const { panneauVitrine } = monter((c, b) => {
    if (!b) return eteinte;
    return mode === 'refus' ? { erreur: 'Adresse refusée : https seulement.' } : new Error('Failed to fetch');
  });
  const p = panneauVitrine(); await attendre();
  const remplir = () => { tag(p, 'input').find(c => c.attrs.name === 'adresse').value = 'https://ton-domaine.example/bureau'; tag(p, 'input').find(c => c.attrs.name === 'jeton').value = 'j'; };
  remplir(); await tag(p, 'form')[0].onsubmit({ preventDefault() {} });
  assert.ok(p.textContent.includes('Adresse refusée : https seulement.'));
  assert.ok(p.textContent.includes('Éteinte'), 'l’état reste celui d’avant');
  mode = 'reseau'; remplir(); await tag(p, 'form')[0].onsubmit({ preventDefault() {} });
  assert.ok(p.textContent.includes('La demande n’est pas partie. Réessaie.'));
  assert.ok(!p.textContent.includes('Failed to fetch'), 'pas de message technique en anglais');
  assert.equal(tag(p, 'button').find(b => b.textContent === 'Allumer la vitrine').disabled, false, 'bouton rendu');
});

test('panneau : lien « Ouvrir la vitrine » seulement en https', async () => {
  for (const url of ['http://ton-domaine.example/bureau', 'javascript:alert(1)', 'https://a b', null, 42]) {
    const { panneauVitrine } = monter(() => allumee({ url }));
    const p = panneauVitrine(); await attendre();
    assert.equal(tag(p, 'a').length, 0, `pas de lien pour ${url}`);
    assert.ok(parTexte(p, 'Envoyer maintenant'), 'les boutons restent');
  }
  const { panneauVitrine } = monter(() => allumee({ dernierEnvoi: null }));
  const p = panneauVitrine(); await attendre();
  assert.ok(p.textContent.includes('Allumée · pas encore d’envoi'));
});

test('panneau : null toléré (ancien Léo), textes du serveur jamais interprétés', async () => {
  const { panneauVitrine } = monter(() => new Error('404'));
  const p = panneauVitrine();
  assert.ok(p.textContent.includes('Je regarde l’état de la vitrine…'));
  await attendre();
  assert.ok(p.textContent.includes('Vitrine indisponible'));
  assert.equal(p.attrs.class, 'vitrine discret');
  assert.equal(tag(p, 'button').length, 0);
  const m2 = monter(() => ({ erreur: 'route inconnue' }));
  const p2 = m2.panneauVitrine(); await attendre();
  assert.ok(p2.textContent.includes('Vitrine indisponible'), 'une réponse sans « active » compte comme indisponible');
  const m3 = monter(() => allumee({ dernierEtat: 'erreur', erreur: '<img src=x onerror=alert(1)>' }));
  const p3 = m3.panneauVitrine(); await attendre();
  const etat = trouver(p3, n => n.attrs?.role === 'status')[0];
  assert.equal(etat.textContent, 'Allumée · problème : <img src=x onerror=alert(1)>', 'affiché comme du texte');
  assert.equal(tag(p3, 'img').length, 0);
});

test('suivi : relecture au plus toutes les 30 secondes', async () => {
  const { panneauVitrine, suivreVitrine, appels } = monter(() => eteinte);
  panneauVitrine(); await attendre();
  assert.equal(suivreVitrine(), null, 'trop tôt : pas de nouvelle requête');
  assert.equal(appels.length, 1);
});
