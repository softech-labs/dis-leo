// Séance 20 : la page publique « Bureau Softech » (servie par vitrine/worker.mjs).
// Aucune ressource externe : pas de police, pas d'image en ligne. Les personnages sont dessinés en CSS.
// Le script ne fait que LIRE etat.json et dessine avec textContent / createElement.
// Toute valeur inconnue reçue est ignorée (mêmes listes fermées que schema.mjs).

import { SERVICES_PUBLICS, ETATS, POSTES_PUBLICS, VERSION, MAX_POSTES_PAR_SERVICE, DUREE_CACHE_S } from './schema.mjs';

// Les noms affichés des pièces (fixes, dans l'ordre de SERVICES_PUBLICS).
export const NOMS_SERVICES = Object.freeze({
  direction: 'Direction de projet',
  commercial: 'Service commercial',
  dev: 'Développement',
  recherche: 'Recherche et veille',
  com: 'Communication et studio',
  admin: 'Administration et finances',
  qualite: 'Qualité et sécurité',
  juridique: 'Juridique',
  conseil: 'Conseillers IA',
});

// Rend un texte sûr pour du HTML (uniquement pour nos propres textes fixes).
const echapper = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Après combien de lectures ratées de suite le bandeau dit « Vitrine injoignable pour le moment ».
export const ECHECS_AVANT_ALERTE = 3;
export const TEXTE_INJOIGNABLE = 'Vitrine injoignable pour le moment';

// Données fixes injectées dans le script : « < » neutralisé pour ne jamais fermer la balise.
const pourScript = v => JSON.stringify(v).replace(/</g, '\\u003c');

const CSS = `
:root { --vert: #2f7d4f; --vert-clair: #e8f3ec; --gris: #f4f5f4; --gris-bord: #dfe3e0; --texte: #1f2a23; --texte-doux: #5b6660; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: var(--texte); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
main { max-width: 1100px; margin: 0 auto; padding: 24px 16px 48px; }
h1 { margin: 0 0 4px; font-size: 1.8rem; color: var(--vert); }
.intro { margin: 0 0 16px; color: var(--texte-doux); }
.bandeau { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; background: var(--gris); border: 1px solid var(--gris-bord); font-weight: 600; }
.bandeau::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: #9aa39e; }
.bandeau.ouvert { background: var(--vert-clair); border-color: #b9dcc6; color: var(--vert); }
.bandeau.ouvert::before { background: var(--vert); }
.leo { margin: 20px 0; padding: 16px; border-radius: 14px; background: var(--vert-clair); border: 1px solid #b9dcc6; display: flex; align-items: center; gap: 16px; }
.leo h2 { margin: 0; font-size: 1.1rem; }
.leo .etat-texte { color: var(--texte-doux); }
.pieces { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; }
.piece { background: var(--gris); border: 1px solid var(--gris-bord); border-radius: 14px; padding: 12px 14px; }
.piece h2 { margin: 0 0 8px; font-size: 1rem; color: var(--vert); }
.postes { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px; }
.poste { width: 104px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 4px; font-size: .8rem; }
.vide { margin: 0; color: var(--texte-doux); font-size: .9rem; }
.perso { position: relative; width: 48px; height: 58px; }
.perso .tete { position: absolute; left: 14px; top: 2px; width: 20px; height: 20px; border-radius: 50%; background: #e9c9a8; border: 2px solid #c89f7a; }
.perso .corps { position: absolute; left: 9px; top: 22px; width: 30px; height: 22px; border-radius: 12px 12px 4px 4px; background: var(--vert); }
.perso .bureau-table { position: absolute; left: 0; bottom: 0; width: 48px; height: 10px; border-radius: 3px; background: #c9cfcb; }
.perso .mains { position: absolute; left: 13px; bottom: 9px; width: 22px; height: 5px; border-radius: 3px; background: #e9c9a8; }
.perso.repos { opacity: .75; }
.perso.repos .corps { background: #8fb59d; }
.perso.travail .mains { animation: tape .5s ease-in-out infinite alternate; }
.perso.travail .tete { animation: hoche 2.4s ease-in-out infinite; }
.perso.reunion .corps { background: #3f8f60; }
@keyframes tape { from { transform: translateY(0); } to { transform: translateY(-3px); } }
@keyframes hoche { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(1px); } }
.badge { display: inline-block; padding: 1px 8px; border-radius: 999px; background: #fff; border: 1px solid var(--vert); color: var(--vert); font-size: .7rem; font-weight: 600; }
.nom { line-height: 1.2; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .perso * { animation: none !important; } }
@media (max-width: 480px) { h1 { font-size: 1.5rem; } .poste { width: 92px; } .leo { flex-direction: column; text-align: center; } }
`;

// Le script de la page (exécuté chez le visiteur).
function script() {
  return `(function () {
  'use strict';
  var NOMS = ${pourScript(NOMS_SERVICES)};
  var ORDRE = ${pourScript(SERVICES_PUBLICS)};
  var ETATS = ${pourScript(ETATS)};
  var POSTES = ${pourScript(POSTES_PUBLICS)};
  var TEXTE_ETAT = { repos: 'au repos', travail: 'au travail', reunion: 'en réunion' };
  var VERSION = ${pourScript(VERSION)};
  var MAX_POSTES = ${pourScript(MAX_POSTES_PAR_SERVICE)};
  var DELAI = ${pourScript(DUREE_CACHE_S * 1000)};
  var ECHECS_MAX = ${pourScript(ECHECS_AVANT_ALERTE)};
  var INJOIGNABLE = ${pourScript(TEXTE_INJOIGNABLE)};
  var echecs = 0;
  var dejaLu = false;
  var adresse = location.pathname.replace(/\\/+$/, '') + '/etat.json';
  var minuteur = null;
  var bandeau = document.getElementById('bandeau');
  var etatLeo = document.getElementById('etat-leo');
  var persoLeo = document.getElementById('perso-leo');
  var dateLisible = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short' });

  function connu(liste, v) { return typeof v === 'string' && liste.indexOf(v) !== -1; }
  function el(balise, classe, texte) {
    var e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte) e.textContent = texte;
    return e;
  }
  function personnage(etat) {
    var p = el('div', 'perso ' + etat);
    p.setAttribute('aria-hidden', 'true');
    p.appendChild(el('span', 'tete'));
    p.appendChild(el('span', 'corps'));
    p.appendChild(el('span', 'mains'));
    p.appendChild(el('span', 'bureau-table'));
    return p;
  }
  function changerPersoLeo(etat) {
    persoLeo.className = 'perso ' + etat;
    etatLeo.textContent = TEXTE_ETAT[etat];
  }
  function dessinerPiece(id, postes) {
    var liste = document.getElementById('postes-' + id);
    if (!liste) return;
    var enfants = [];
    postes.forEach(function (p) {
      var li = el('li', 'poste');
      li.appendChild(personnage(p.etat));
      li.appendChild(el('span', 'nom', p.poste));
      if (p.etat === 'reunion') li.appendChild(el('span', 'badge', 'En réunion'));
      li.appendChild(el('span', 'sr', TEXTE_ETAT[p.etat]));
      enfants.push(li);
    });
    if (!enfants.length) { var vide = el('li', 'vide', 'Personne pour l’instant'); enfants.push(vide); }
    liste.replaceChildren.apply(liste, enfants);
  }
  // Renvoie false si la réponse n'a pas la bonne forme (comptée comme une lecture ratée).
  function dessiner(d) {
    if (!d || typeof d !== 'object' || d.v !== VERSION || typeof d.ouvert !== 'boolean' || !Array.isArray(d.services)) return false;
    var quand = null;
    if (typeof d.derniereActivite === 'string') {
      var t = new Date(d.derniereActivite);
      if (isFinite(t.getTime())) quand = t;
    }
    if (d.ouvert) {
      bandeau.textContent = 'Bureau ouvert';
      bandeau.className = 'bandeau ouvert';
    } else {
      bandeau.textContent = quand ? 'Bureau fermé · dernière activité : ' + dateLisible.format(quand) : 'Bureau fermé';
      bandeau.className = 'bandeau ferme';
    }
    changerPersoLeo(connu(ETATS, d.leo) && d.ouvert ? d.leo : 'repos');
    var parService = {};
    d.services.forEach(function (s) {
      if (!s || typeof s !== 'object' || !connu(ORDRE, s.id) || parService[s.id] || !Array.isArray(s.postes)) return;
      parService[s.id] = s.postes.filter(function (p) {
        return p && typeof p === 'object' && connu(POSTES, p.poste) && connu(ETATS, p.etat);
      }).slice(0, MAX_POSTES).map(function (p) { return { poste: p.poste, etat: d.ouvert ? p.etat : 'repos' }; });
    });
    ORDRE.forEach(function (id) { dessinerPiece(id, parService[id] || []); });
    return true;
  }
  function charger() {
    clearTimeout(minuteur);
    minuteur = null;
    fetch(adresse, { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('statut'); return r.json(); })
      .then(function (d) { if (!dessiner(d)) throw new Error('forme'); echecs = 0; dejaLu = true; })
      .catch(function () {
        // Première lecture ratée : on prévient tout de suite. Ensuite une lecture ratée ne change rien ;
        // au bout de 3 de suite, on prévient (le premier succès efface l'alerte).
        echecs++;
        if (!dejaLu || echecs >= ECHECS_MAX) { bandeau.textContent = INJOIGNABLE; bandeau.className = 'bandeau ferme'; }
      })
      .then(function () { if (!document.hidden) minuteur = setTimeout(charger, DELAI); });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clearTimeout(minuteur); minuteur = null; } else { charger(); }
  });
  charger();
})();`;
}

// Le prénom affiché vient de la configuration (PRENOM_VITRINE), jamais du code : le dépôt est public.
// Seules des lettres, espaces, tirets et apostrophes sont acceptés (40 au plus), sinon on n'affiche rien.
export function prenomPropre(p) {
  if (typeof p !== 'string') return '';
  const t = p.trim().replace(/\s+/g, ' ');
  return /^\p{L}[\p{L}' ’-]{0,39}$/u.test(t) ? t : '';
}

// La phrase d'accueil (« de Paul », « d’Awa »).
export function phraseIntro(prenom) {
  const p = prenomPropre(prenom);
  const de = !p ? '' : /^[aeiouyàâäéèêëîïôöùûü]/i.test(p) ? ` d’${p}` : ` de ${p}`;
  return `Les agents IA${de} au travail, en direct. Cette page montre, elle ne commande rien.`;
}

// La page complète. nonce = le jeton de la CSP, neuf à chaque réponse.
export function page(nonce, { prenom } = {}) {
  const n = echapper(nonce);
  const pieces = SERVICES_PUBLICS.map(id => `
      <section class="piece" aria-labelledby="titre-${id}">
        <h2 id="titre-${id}">${echapper(NOMS_SERVICES[id])}</h2>
        <ul class="postes" id="postes-${id}"><li class="vide">Personne pour l’instant</li></ul>
      </section>`).join('');
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bureau Softech</title>
<style nonce="${n}">${CSS}</style>
</head>
<body>
<main>
  <h1>Bureau Softech</h1>
  <p class="intro">${echapper(phraseIntro(prenom))}</p>
  <div id="bandeau" class="bandeau ferme" role="status" aria-live="polite">Chargement…</div>
  <section class="leo" aria-labelledby="titre-leo">
    <div id="perso-leo" class="perso repos" aria-hidden="true"><span class="tete"></span><span class="corps"></span><span class="mains"></span><span class="bureau-table"></span></div>
    <div>
      <h2 id="titre-leo">Léo, chef de cabinet</h2>
      <span class="etat-texte" id="etat-leo">au repos</span>
    </div>
  </section>
  <div class="pieces">${pieces}
  </div>
</main>
<script nonce="${n}">${script()}</script>
</body>
</html>
`;
}
