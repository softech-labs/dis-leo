// ---------- L'entraîneur de Léo, côté page ----------
// 1. Sous chaque réponse de Léo : « Bonne réponse » / « Pas bon », puis « Qu’est-ce que tu voulais ? » et, si tu l'as, la bonne réponse.
// 2. Paramètres → « Progrès de Léo » : ses examens, ce qu'il a raté, ce qu'il a appris, les exemples à valider.
// Même règle que dossier.js : TOUT est construit avec createElement / textContent, jamais avec du HTML collé.
// Les données viennent de /api/entraineur, sur le PC. Utilise api(), SESSION et fil de tableau.html.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const MAX_TEXTE = 4000, MONTRES = 5, PAUSE_MS = 5000;
  const SOUCI = 'Je n’y arrive pas pour le moment. Réessaie dans un instant.';
  const PAS_NOTE = 'Je n’ai pas pu noter ton avis. Réessaie dans un instant.';

  // ================= Petits outils =================
  const objet = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : null);
  const liste = x => (Array.isArray(x) ? x : []);
  const nombre = x => (Number.isFinite(x) && x >= 0 ? Math.round(x) : 0);
  // Caractères invisibles et inverseurs de sens : retirés (les retours à la ligne restent).
  const texte = (x, max = 600) => (typeof x === 'string' ? x.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, ' ').trim().slice(0, max) : '');
  const cleDe = x => (typeof x === 'string' && x ? x.slice(0, 120) : Number.isFinite(x) ? x : null);
  const choisir = (table, cle, repli = '') => (Object.hasOwn(table, cle) ? table[cle] : repli);
  const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
  function h(tag, classe, contenu) {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (contenu != null) n.textContent = contenu;
    return n;
  }
  function bouton(classe, contenu, clic, cle) {
    const b = h('button', 'ent-btn' + (classe ? ' ' + classe : ''), contenu);
    b.setAttribute('type', 'button');
    if (cle) b.dataset.cle = cle;
    b.onclick = clic;
    return b;
  }
  const POUCE = 'M7 10v11M4 10h3l4.2-7.4c1.6 0 2.8 1.3 2.6 2.9L13.3 9H19a2 2 0 0 1 2 2.4l-1.5 7.9a2.1 2.1 0 0 1-2.1 1.7H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z';
  function pouce(bas) {
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', class: 'ent-ico', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    p.setAttribute('d', POUCE);
    if (bas) p.setAttribute('transform', 'rotate(180 12 12)');
    s.append(p);
    return s;
  }
  function quand(d) {
    const j = new Date(d ?? NaN);
    if (isNaN(j)) return '';
    const a = new Date(), hier = new Date(a - 864e5);
    if (j.toDateString() === a.toDateString()) return 'aujourd’hui';
    if (j.toDateString() === hier.toDateString()) return 'hier';
    return j.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  function adresse(u) {
    try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password ? x.href : ''; } catch { return ''; }
  }
  // Un appel ne lève jamais d'erreur : { d } si tout va bien, { erreur } (phrase simple) sinon.
  async function appel(suite, corps, repli = SOUCI) {
    try {
      const d = await api('entraineur' + suite, corps);
      if (!objet(d)) return { erreur: repli };
      return d.erreur && typeof d.erreur === 'string' ? { erreur: texte(d.erreur, 300) || repli } : { d };
    } catch { return { erreur: repli }; }
  }

  // ================= Les deux pouces sous une réponse =================
  // `barre` : la zone de « Copier » ; `bulle` : la réponse. Rien si Léo parle tout seul (accueil, rappel…).
  function questionAvant(fil, bulle) {
    const m = [...fil.querySelectorAll('.msg')], i = m.indexOf(bulle), q = i > 0 ? m[i - 1] : null;
    return q && q.classList.contains('moi') ? texte(q.textContent, MAX_TEXTE) : '';
  }
  function boutonsAvis(barre, bulle) {
    const fil = bulle && bulle.parentNode, question = fil ? questionAvant(fil, bulle) : '';
    if (!barre || !question) return false;
    poserStyle();
    const bien = h('button', 'btn-copier action ent-avis'), pas = h('button', 'btn-copier action ent-avis');
    const dit = h('span', 'ent-merci');
    dit.setAttribute('role', 'status');
    let boite = null, choix = '', tour = 0, envoi = null, corrige = false;
    for (const [b, mot, bas] of [[bien, 'Bonne réponse', false], [pas, 'Pas bon', true]]) {
      b.setAttribute('type', 'button');
      b.setAttribute('aria-pressed', 'false');
      b.append(pouce(bas), h('span', '', mot));
    }
    const montrer = c => { choix = c; bien.setAttribute('aria-pressed', String(c === 'bien')); pas.setAttribute('aria-pressed', String(c === 'pas-bien')); };
    const fermer = () => { boite?.remove(); boite = null; };
    const session = () => (typeof SESSION === 'undefined' ? null : SESSION);

    bien.onclick = async () => {
      if (choix === 'bien') return;
      const avant = envoi, moi = ++tour;
      fermer(); montrer('bien'); dit.textContent = 'Merci !';
      // Il avait d'abord dit « Pas bon », puis change d'avis : on retire l'erreur déjà notée.
      if (avant) { const r = await avant, id = cleDe(objet(r.d?.erreur)?.id); envoi = null; if (id != null) await appel('/erreur', { id, ignorer: true }); }
      const r = await appel('/avis', { session: session(), question, note: 'bien' }, PAS_NOTE);
      if (moi !== tour) return;
      dit.textContent = r.erreur || texte(r.d.texte, 300) || 'Merci, je m’en souviendrai.';
      if (r.erreur) montrer('');
    };
    pas.onclick = async () => {
      if (choix === 'pas-bien') { if (!boite && !corrige) ouvrir(); else boite?.champ.focus(); return; }
      const moi = ++tour;
      corrige = false; montrer('pas-bien'); dit.textContent = '';
      ouvrir();
      envoi = appel('/avis', { session: session(), question, note: 'pas-bien' }, PAS_NOTE);
      const r = await envoi;
      if (moi !== tour || !r.erreur) return;
      envoi = null;
      if (!boite) { montrer(''); dit.textContent = r.erreur; } // la boîte ouverte, elle, réessaiera avec « Envoyer »
    };

    function ouvrir() {
      const f = h('form', 'ent-boite'), champ = h('input'), id = 'ent-voulu-' + Math.random().toString(36).slice(2, 9);
      const lab = h('label', '', 'Qu’est-ce que tu voulais ?'), mot = h('p', 'ent-dit');
      lab.setAttribute('for', id);
      for (const [k, v] of Object.entries({ id, type: 'text', maxlength: '1000', autocomplete: 'off', placeholder: 'Exemple : les bourses pour étudier, pas la Bourse' })) champ.setAttribute(k, v);
      mot.setAttribute('role', 'status');
      const ok = h('button', 'ent-btn vert', 'Envoyer');
      ok.setAttribute('type', 'submit');
      const passer = bouton('discret', 'Passer', () => { fermer(); dit.textContent = 'C’est noté.'; envoi?.then(r => { if (r.erreur && choix === 'pas-bien') { montrer(''); dit.textContent = r.erreur; } }); pas.focus(); });
      const ligne = h('div', 'ent-champ'), bas = h('div', 'ent-boutons');
      // La bonne réponse (un texte, qui devient un exemple à valider) n'est pas « ce que tu voulais » (une demande, qui devient une leçon).
      const labBonne = h('label', '', 'La bonne réponse, si tu l’as (facultatif)'), bonne = h('textarea');
      labBonne.setAttribute('for', id + '-bonne');
      for (const [k, v] of Object.entries({ id: id + '-bonne', rows: '3', maxlength: String(MAX_TEXTE), placeholder: 'Écris ce que j’aurais dû te répondre' })) bonne.setAttribute(k, v);
      ligne.append(champ);
      bas.append(ok, passer);
      f.append(lab, ligne, labBonne, bonne, bas, mot);
      f.champ = champ;
      f.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation?.(); passer.onclick(); } };
      f.onsubmit = async e => {
        e.preventDefault();
        const attendu = texte(champ.value, 1000), bonneReponse = texte(bonne.value, MAX_TEXTE);
        if (!attendu && !bonneReponse) { mot.textContent = 'Écris en quelques mots ce que tu voulais, ou choisis « Passer ».'; champ.focus(); return; }
        if (ok.disabled) return;
        const moi = tour;
        ok.disabled = true; mot.textContent = 'Je note…';
        const premier = envoi ? await envoi : null, idErreur = cleDe(objet(premier?.d?.erreur)?.id);
        const entier = { session: session(), question, note: 'pas-bien', ...(attendu ? { attendu } : {}) };
        const r = await appel('/avis', bonneReponse ? { ...entier, bonneReponse, ...(idErreur != null ? { erreurId: idErreur } : {}) } : idErreur != null ? { erreurId: idErreur, attendu } : entier, PAS_NOTE);
        ok.disabled = false;
        if (moi !== tour) return;
        if (r.erreur) { mot.textContent = r.erreur; return; }
        const avaitFocus = f.contains(document.activeElement);
        corrige = true;
        if (boite === f) fermer();
        dit.textContent = texte(r.d.texte, 400) || 'Merci, j’ai compris. Je ferai mieux la prochaine fois.';
        if (avaitFocus) pas.focus();
      };
      boite = f;
      barre.after(f);
      champ.focus({ preventScroll: true });
      f.scrollIntoView?.({ block: 'nearest' });
    }

    // Une réponse courte n'avait pas de barre : si on lisait tout en bas, on y reste.
    const suivait = fil.scrollHeight - fil.scrollTop - fil.clientHeight < 80;
    barre.append(bien, pas, dit);
    if (suivait) fil.scrollTop = fil.scrollHeight;
    return true;
  }

  // ================= Vérifier ce qui arrive =================
  function noteSur(x) { const o = objet(x), total = nombre(o?.total); return total ? { ok: Math.min(nombre(o.ok), total), total } : null; }
  function etatSur(brut) {
    const d = objet(brut);
    if (!d || !Array.isArray(d.erreurs)) return null;
    const c = objet(d.compteurs) || {}, x = objet(d.examen), b = objet(d.cerveau) || {}, e = objet(d.exemples) || {};
    const lecons = liste(d.lecons).map(l => ({ id: cleDe(l?.id), type: texte(l?.type, 20), texte: texte(l?.texte), retiree: l?.etat === 'retiree', pourquoi: texte(l?.pourquoi, 300), quand: l?.quand })).filter(l => l.id != null && l.texte);
    // La leçon d'une erreur arrive en phrase, en objet, ou par son numéro.
    const lecon = l => (objet(l) ? texte(l.texte) : lecons.find(y => y.id === l)?.texte || (/\s/.test(String(l ?? '')) ? texte(l) : ''));
    const maintenant = noteSur(x?.maintenant), avant = noteSur(x?.avant);
    return {
      pause: d.pause === true, enCours: texte(d.enCours, 160), resume: texte(d.resume, 400),
      compteurs: { erreurs: nombre(c.erreurs), reparees: nombre(c.reparees), lecons: nombre(c.lecons), exemples: nombre(c.exemples) },
      examen: maintenant || avant ? { avant: avant || maintenant, maintenant: maintenant || avant, quand: x.quand, historique: liste(x.historique).map(y => ({ ...noteSur(y), quand: y?.quand, note: texte(y?.note, 160) })).filter(y => y.total) } : null,
      erreurs: d.erreurs.map(y => ({ id: cleDe(y?.id), question: texte(y?.question, MAX_TEXTE), probleme: texte(y?.probleme), etat: texte(y?.etat, 20), quand: y?.quand, lecon: lecon(y?.lecon) })).filter(y => y.id != null && y.question && y.etat !== 'ignoree'),
      lecons,
      aValider: liste(d.aValider).map(y => ({ id: cleDe(y?.id), question: texte(y?.question, MAX_TEXTE), reponse: texte(y?.reponse, 20000), corrige: y?.corrige === true, remplace: y?.remplace === true })).filter(y => y.id != null && y.question),
      acceptes: liste(d.acceptes).map(y => ({ id: cleDe(y?.id), question: texte(y?.question, MAX_TEXTE), reponse: texte(y?.reponse), corrige: y?.corrige === true })).filter(y => y.id != null && y.question),
      exemples: { acceptes: nombre(e.acceptes), vises: nombre(e.vises) },
      cerveau: { etat: texte(b.etat, 20), texte: texte(b.texte, 400), lien: adresse(b.lien), avant: noteSur(b.avant), apres: noteSur(b.apres) },
    };
  }

  // ================= La page « Progrès de Léo » =================
  let minuteur = null, dernier = null; // dernier : ce qu'on a vu la dernière fois, affiché tout de suite (la page ne saute pas)
  const RIEN = Object.freeze({});
  const ETATS = { 'a-apprendre': 'À apprendre', 'a-rejouer': 'À réessayer', apprise: 'Apprise', reparee: 'Réparée' };
  const SORTES = { sens: 'Un mot que je comprends mieux', phrase: 'Une phrase que je reconnais', consigne: 'Une consigne que je suis' };

  async function pageEntraineur(z) {
    poserStyle();
    clearTimeout(minuteur);
    let etat = null, tour = 0, fichier = null;
    const brouillons = new Map(), depliees = new Set(), S = {};
    const enTete = h('p', 'ent-resume'), cours = h('p', 'ent-cours'), coursTexte = h('span'), barre = h('i', 'ent-file');
    const contenu = h('div', 'ent-page');
    cours.setAttribute('role', 'status');
    barre.setAttribute('aria-hidden', 'true');
    cours.append(coursTexte, barre);
    cours.hidden = true;
    // Une section = un titre, un contenu redessiné seulement s'il a changé, et une ligne où Léo répond.
    for (const [cle, titre] of [['nombres', 'Mes examens'], ['rate', 'Ce que j’ai raté'], ['appris', 'Ce que j’ai appris'], ['valider', 'Exemples à valider'], ['cerveau', 'Entraîner mon cerveau'], ['reglages', 'Mes réglages']]) {
      const noeud = h('section', 'ent-section ent-' + cle), t = h('h3', '', titre), corps = h('div'), dit = h('p', 'ent-dit');
      t.setAttribute('id', 'ent-t-' + cle); t.setAttribute('tabindex', '-1');
      noeud.setAttribute('aria-labelledby', 'ent-t-' + cle);
      dit.setAttribute('role', 'status');
      noeud.append(t, corps, dit);
      S[cle] = { noeud, titre: t, corps, dit, empreinte: '' };
    }
    contenu.append(enTete, cours, ...Object.values(S).map(s => s.noeud));

    const dire = (s, t, souci) => { s.dit.textContent = t || ''; s.dit.classList.toggle('souci', !!souci); };
    // Redessine sans perdre ce qui est en train d'être écrit, ni la place du clavier.
    function poser(cle, donnees, dessin) {
      const s = S[cle], neuve = JSON.stringify([donnees, [...depliees]]);
      if (neuve === s.empreinte) return;
      const a = document.activeElement, dedans = a && s.corps.contains(a), c = dedans ? a.dataset.cle : '';
      const curseur = dedans && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
      s.empreinte = neuve;
      s.corps.replaceChildren(...dessin().filter(Boolean));
      if (dedans) retrouver(s, c, curseur);
    }
    function retrouver(s, cle, curseur) {
      const n = cle && [...s.corps.querySelectorAll('[data-cle]')].find(x => x.dataset.cle === cle && !x.disabled);
      (n || s.titre).focus({ preventScroll: !!n });
      if (n && curseur) n.setSelectionRange?.(...curseur);
    }
    // Un bouton de la page : il se grise, Léo répond dans la section, puis tout se remet à jour.
    async function agir(cle, b, suite, corps, { reussi = '', attente = '', fin } = RIEN) {
      if (b.disabled) return null;
      const s = S[cle], moi = ++tour, avaitFocus = document.activeElement === b;
      b.disabled = true;
      dire(s, attente);
      const r = await appel(suite, corps);
      b.disabled = false;
      if (r.erreur) { dire(s, r.erreur, true); if (avaitFocus) b.focus({ preventScroll: true }); if (moi === tour) suivre(); return null; }
      if (avaitFocus) b.focus({ preventScroll: true });
      fin?.(r.d);
      dire(s, typeof reussi === 'function' ? reussi(r.d) : reussi);
      const e = etatSur(r.d);
      if (e) { if (moi === tour) { etat = dernier = e; dessiner(); suivre(); } } else await recharger();
      return r.d;
    }
    async function recharger() {
      const moi = ++tour, r = await appel('');
      if (moi !== tour) return; // une réponse plus récente est déjà affichée
      const e = r.d && etatSur(r.d);
      if (e) { etat = dernier = e; if (contenu.parentNode !== z) z.replaceChildren(contenu); dessiner(); suivre(); return; }
      if (etat) { suivre(); return; } // on garde ce qui est affiché, on réessaiera
      const p = h('p', 'ent-vide', r.erreur && r.erreur !== SOUCI ? r.erreur : 'Je n’arrive pas à ouvrir mes progrès pour le moment.');
      p.setAttribute('role', 'status');
      z.replaceChildren(p, bouton('', 'Réessayer', () => recharger()));
    }
    // Toutes les 5 secondes, seulement si Léo travaille et si on regarde la page.
    function suivre() {
      clearTimeout(minuteur);
      if (!etat?.enCours) return;
      minuteur = setTimeout(() => {
        if (!z.isConnected || z.closest?.('[hidden]')) return; // page quittée : elle sera relue en revenant
        if (document.hidden) return suivre();
        recharger();
      }, PAUSE_MS);
    }
    function champ(tag, cle, defaut, attributs) {
      const c = h(tag);
      for (const [k, v] of Object.entries(attributs)) c.setAttribute(k, v);
      c.dataset.cle = cle;
      c.value = brouillons.get(cle) ?? defaut;
      c.oninput = () => brouillons.set(cle, c.value);
      return c;
    }
    // Les longues listes montrent d'abord 5 éléments.
    function lignes(cle, l, dessin, section = cle) {
      const tout = depliees.has(cle) || l.length <= MONTRES + 1, ul = h('ul', 'ent-liste');
      ul.append(...(tout ? l : l.slice(0, MONTRES)).map(dessin));
      return [ul, tout ? null : bouton('discret', `Voir les ${l.length - MONTRES} autres`, () => { depliees.add(cle); dessiner(); S[section].titre.focus({ preventScroll: true }); }, cle + ':tout')];
    }
    const vide = t => h('p', 'ent-vide', t);
    const intitule = x => { const haut = h('div', 'ent-haut'); haut.append(h('b', 'ent-question', x.question)); if (x.corrige) haut.append(h('span', 'ent-etat ok', 'corrigé par toi')); return haut; };
    // Les exemples déjà acceptés : repliés, et chacun peut être retiré.
    function pliables(l) {
      if (!l.length) return [];
      const ouvert = depliees.has('acceptes'), plier = bouton('discret', ouvert ? 'Cacher les exemples acceptés' : `Voir ${pluriel(l.length, 'exemple accepté', 'exemples acceptés')}`, () => { if (!depliees.delete('acceptes')) depliees.add('acceptes'); dessiner(); }, 'acceptes:plier');
      plier.setAttribute('aria-expanded', String(ouvert));
      return [plier, ...(ouvert ? lignes('acceptes:liste', l, x => {
        const li = h('li', 'ent-item ent-lecon ent-accepte'), t = h('div', 'ent-txt');
        const b = bouton('', 'Retirer', () => agir('valider', b, '/exemple', { id: x.id, decision: 'non' }, { reussi: 'D’accord, je ne le garde plus.' }), 'acceptes:' + x.id);
        b.setAttribute('aria-label', 'Retirer : ' + x.question);
        t.append(intitule(x), h('p', 'ent-doux', x.reponse));
        li.append(t, b);
        return li;
      }, 'valider') : [])];
    }
    const passerExamen = (cle, mot, classe) => {
      const b = bouton(classe, mot, () => agir(cle, b, '/examen', {}, { reussi: 'C’est parti. Tu peux continuer à me parler pendant ce temps.' }), cle + ':examen');
      b.disabled = !!etat.enCours;
      return b;
    };

    function dessiner() {
      const d = etat;
      enTete.textContent = d.resume || 'Chaque fois que tu me corriges, je m’améliore.';
      if (coursTexte.textContent !== d.enCours) coursTexte.textContent = d.enCours;
      cours.hidden = !d.enCours;
      const badge = d.enCours ? 1 : 0;

      poser('nombres', [d.examen, badge], () => {
        if (!d.examen) return [vide('Je n’ai pas encore passé d’examen. Je me pose quelques questions, et on voit combien j’en réussis.'), passerExamen('nombres', 'Passer mon premier examen', 'vert')];
        const { avant, maintenant, historique } = d.examen, ecart = maintenant.ok - avant.ok, memes = avant.total === maintenant.total;
        const grand = (nom, n, classe) => {
          const g = h('div', 'ent-note' + classe), jauge = h('div', 'ent-jauge'), i = h('i');
          i.style.width = Math.round(n.ok / n.total * 100) + '%';
          jauge.setAttribute('aria-hidden', 'true');
          jauge.append(i);
          const p = h('p', 'ent-grand');
          p.append(h('b', '', String(n.ok)), h('span', '', ` sur ${n.total}`));
          g.append(h('p', 'ent-nom', nom), p, jauge);
          return g;
        };
        const deux = h('div', 'ent-deux');
        deux.append(grand('Avant', avant, ''), grand('Maintenant', maintenant, ' actuel'));
        const phrase = !memes ? '' : ecart > 0 ? `${pluriel(ecart, 'bonne réponse', 'bonnes réponses')} de plus qu’au début.` : ecart < 0 ? `${pluriel(-ecart, 'bonne réponse', 'bonnes réponses')} de moins qu’au début. Corrige-moi, je vais me rattraper.` : 'Pareil qu’au début, pour l’instant.';
        const passes = historique.slice(-6);
        let histoire = null;
        if (passes.length > 1) {
          histoire = h('ol', 'ent-histoire');
          histoire.setAttribute('aria-label', 'Mes derniers examens');
          histoire.append(...passes.map(x => {
            const li = h('li'), j = h('span', 'ent-jauge'), i = h('i');
            j.setAttribute('aria-hidden', 'true');
            i.style.width = Math.round(x.ok / x.total * 100) + '%';
            j.append(i);
            li.append(h('span', 'ent-date', quand(x.quand)), j, h('span', 'ent-score', `${x.ok} sur ${x.total}`));
            if (x.note) li.append(h('small', '', x.note));
            return li;
          }));
        }
        return [deux, phrase ? h('p', 'ent-ecart', phrase) : null, histoire];
      });

      const erreurs = [...d.erreurs.filter(x => x.etat !== 'reparee'), ...d.erreurs.filter(x => x.etat === 'reparee')];
      poser('rate', erreurs, () => (erreurs.length ? lignes('rate', erreurs, x => {
        const li = h('li', 'ent-item'), haut = h('div', 'ent-haut'), finie = x.etat === 'reparee' || x.etat === 'apprise', cle = 'rate:' + x.id;
        haut.append(h('b', 'ent-question', x.question), h('span', 'ent-etat' + (finie ? ' ok' : ''), choisir(ETATS, x.etat, ETATS['a-apprendre'])));
        li.append(haut);
        if (x.probleme) li.append(h('p', 'ent-doux', x.probleme));
        if (x.lecon) li.append(h('p', '', 'Ce que je retiens : ' + x.lecon));
        const oublier = bouton('discret', 'Oublier', () => agir('rate', oublier, '/erreur', { id: x.id, ignorer: true }, { reussi: 'C’est oublié.', fin: () => brouillons.delete(cle) }), cle + ':oublier');
        oublier.setAttribute('aria-label', 'Oublier : ' + x.question);
        if (finie) { li.append(oublier); return li; }
        const f = h('form', 'ent-champ'), ok = h('button', 'ent-btn vert', 'Envoyer');
        const c = champ('input', cle, '', { type: 'text', maxlength: '1000', autocomplete: 'off', placeholder: 'Qu’est-ce que tu voulais ?', 'aria-label': `Qu’est-ce que tu voulais ? (${x.question})` });
        ok.setAttribute('type', 'submit');
        ok.dataset.cle = cle + ':ok';
        f.onsubmit = e => {
          e.preventDefault();
          const attendu = texte(c.value, 1000);
          if (!attendu) { dire(S.rate, 'Écris en quelques mots ce que tu voulais.', true); c.focus(); return; }
          return agir('rate', ok, '/avis', { erreurId: x.id, attendu }, { attente: 'Je note…', reussi: r => texte(r.texte, 400) || 'Merci, j’ai compris.', fin: () => brouillons.delete(cle) });
        };
        f.append(c, ok, oublier);
        li.append(f);
        return li;
      }) : [vide('Rien pour l’instant. Quand une réponse ne va pas, appuie sur « Pas bon » juste en dessous : elle arrivera ici.')]));

      poser('appris', d.lecons, () => (d.lecons.length ? lignes('appris', d.lecons, l => {
        const li = h('li', 'ent-item ent-lecon' + (l.retiree ? ' retiree' : '')), t = h('div', 'ent-txt'), cle = 'appris:' + l.id;
        t.append(h('p', '', l.texte), h('small', '', [l.retiree ? 'Retirée' : choisir(SORTES, l.type), l.pourquoi, quand(l.quand)].filter(Boolean).join(' · ')));
        const b = bouton('', l.retiree ? 'Remettre' : 'Retirer', () => agir('appris', b, '/lecon', { id: l.id, action: l.retiree ? 'remettre' : 'retirer' }, { reussi: l.retiree ? 'D’accord, je m’en sers à nouveau.' : 'D’accord, je ne m’en sers plus.' }), cle);
        b.setAttribute('aria-label', `${l.retiree ? 'Remettre' : 'Retirer'} : ${l.texte}`);
        li.append(t, b);
        return li;
      }) : [vide('Je n’ai pas encore de leçon. Dis-moi ce que tu voulais, et j’en écris une ici.')]));

      poser('valider', [d.aValider, d.acceptes], () => [...(d.aValider.length ? [h('p', 'ent-doux', 'Relis chaque réponse et corrige-la si tu veux. Je garde seulement celles que tu acceptes.'), ...lignes('valider', d.aValider, x => {
        const li = h('li', 'ent-item'), cle = 'valider:' + x.id, bas = h('div', 'ent-boutons');
        const c = champ('textarea', cle, x.reponse, { rows: '3', maxlength: '20000', 'aria-label': 'Ma réponse à : ' + x.question });
        const decider = (b, decision) => {
          const reponse = c.value.trim();
          if (decision === 'oui' && !reponse) { dire(S.valider, 'Écris une réponse, ou choisis « Non ».', true); c.focus(); return; }
          return agir('valider', b, '/exemple', { id: x.id, decision, ...(decision === 'oui' && reponse !== x.reponse ? { reponse } : {}) }, { reussi: decision === 'oui' ? 'Merci, je le garde.' : 'D’accord, je ne le garde pas.', fin: () => brouillons.delete(cle) });
        };
        const oui = bouton('vert', 'Oui, garde-le', () => decider(oui, 'oui'), cle + ':oui'), non = bouton('', 'Non', () => decider(non, 'non'), cle + ':non');
        oui.setAttribute('aria-label', 'Oui, garde-le : ' + x.question);
        non.setAttribute('aria-label', 'Non : ' + x.question);
        bas.append(oui, non);
        li.append(intitule(x), ...(x.remplace ? [h('p', 'ent-doux', 'Si tu dis oui, il remplace celui que tu avais accepté pour cette question.')] : []), c, bas);
        return li;
      })] : [vide('Rien à relire. Les bonnes réponses que tu me signales, ou que tu écris, arriveront ici.')]), ...pliables(d.acceptes)]);

      const { acceptes, vises } = d.exemples, b = d.cerveau;
      poser('cerveau', [d.exemples, b, badge, fichier], () => {
        const essai = b.etat === 'en-test', assez = vises > 0 && acceptes >= vises;
        const haut = h('div', 'ent-avance'), jauge = h('div', 'ent-jauge'), i = h('i');
        i.style.width = (vises ? Math.min(100, Math.round(acceptes / vises * 100)) : 0) + '%';
        jauge.setAttribute('aria-hidden', 'true');
        jauge.append(i);
        haut.append(h('p', '', vises ? `${pluriel(acceptes, 'exemple accepté', 'exemples acceptés')} sur ${vises} conseillés` : pluriel(acceptes, 'exemple accepté', 'exemples acceptés')), jauge);
        // Le serveur ne parle pas encore de cerveau à entraîner : on montre où on en est, sans bouton qui ne mène nulle part.
        if (!b.etat) return [h('p', 'ent-doux', `Quand j’en aurai ${vises || 50}, je te proposerai d’entraîner mon cerveau avec, gratuitement. Rien ne part sans toi.`), haut];
        const etape = (titre, aide, geste) => { const li = h('li'), t = h('div', 'ent-txt'); t.append(h('b', '', titre), h('p', 'ent-doux', aide)); li.append(t, geste); return li; };
        const preparer = bouton(assez && !fichier ? 'vert' : '', 'Préparer mes exemples', () => agir('cerveau', preparer, '/fichier', {}, {
          attente: 'Je prépare tes exemples…', reussi: r => (nombre(r.nombre) ? `C’est prêt : ${pluriel(nombre(r.nombre), 'exemple rangé', 'exemples rangés')} dans ton dossier Téléchargements.` : 'C’est prêt, dans ton dossier Téléchargements.'),
          fin: r => { fichier = { chemin: texte(r.chemin, 400), lien: adresse(r.lien) }; } }), 'cerveau:preparer');
        preparer.disabled = !acceptes;
        const lien = b.lien || fichier?.lien;
        let ouvrir;
        if (lien) {
          ouvrir = h('a', 'ent-btn' + (fichier ? ' vert' : ''), 'Ouvrir l’atelier gratuit');
          ouvrir.append(h('span', 'vh', ' (nouvel onglet)'));
          for (const [k, v] of [['href', lien], ['target', '_blank'], ['rel', 'noopener noreferrer']]) ouvrir.setAttribute(k, v);
          ouvrir.dataset.cle = 'cerveau:ouvrir';
        } else { ouvrir = bouton('', 'Ouvrir l’atelier gratuit', null, 'cerveau:ouvrir'); ouvrir.disabled = true; }
        const essayer = bouton('', 'J’ai fini, essaie mon nouveau cerveau', () => agir('cerveau', essayer, '/cerveau', {}, { attente: 'Je cherche ton nouveau cerveau…' }), 'cerveau:essayer');
        essayer.disabled = essai || !!d.enCours;
        const etapes = h('ol', 'ent-etapes');
        etapes.append(
          etape('Je prépare tes exemples', acceptes ? (fichier?.chemin ? 'Le fichier est ici : ' + fichier.chemin : 'Je mets tes exemples acceptés dans un fichier, dans Téléchargements.') : 'Accepte d’abord quelques exemples juste au-dessus.', preparer),
          etape('Tu m’entraînes, gratuitement', 'Une page internet s’ouvre. Donne-lui le fichier, puis suis ce qu’elle dit. Rien ne part sans toi.', ouvrir),
          etape('J’essaie le résultat', 'Laisse ce que la page te donne dans Téléchargements. Je passe le même examen, et je garde le meilleur des deux cerveaux.', essayer));
        const resultat = b.avant && b.apres ? h('p', 'ent-ecart', `Ancien cerveau : ${b.avant.ok} sur ${b.avant.total}. Nouveau : ${b.apres.ok} sur ${b.apres.total}.`) : null;
        const dit = b.texte || choisir({ garde: 'Mon nouveau cerveau est meilleur : je le garde.', refuse: 'Mon ancien cerveau reste meilleur : je le garde.', 'en-test': 'J’essaie mon nouveau cerveau…', pret: 'J’ai assez d’exemples : on peut y aller.' }, b.etat, 'Plus tu acceptes d’exemples, mieux je te comprends.');
        const avant = b.etat === 'garde' ? bouton('discret', 'Reprendre mon cerveau d’avant', () => agir('cerveau', avant, '/cerveau', { revenir: true }), 'cerveau:revenir') : null;
        return [h('p', 'ent-doux', dit), resultat, avant, haut, etapes];
      });

      poser('reglages', [d.pause, badge], () => {
        const li = h('div', 'ent-pause'), t = h('div', 'ent-txt'), nom = h('b', '', 'Faire une pause');
        nom.setAttribute('id', 'ent-pause-nom');
        t.append(nom, h('p', 'ent-doux', d.pause ? 'Je suis en pause : je n’apprends rien de nouveau.' : 'En ce moment, j’apprends quand tu me corriges.'));
        const b = h('button', 'ent-inter');
        for (const [k, v] of Object.entries({ type: 'button', role: 'switch', 'aria-checked': String(d.pause), 'aria-labelledby': 'ent-pause-nom' })) b.setAttribute(k, v);
        b.dataset.cle = 'reglages:pause';
        b.append(h('i'));
        b.onclick = () => agir('reglages', b, '/pause', { pause: !d.pause });
        li.append(t, b);
        const ex = h('div', 'ent-pause'), u = h('div', 'ent-txt');
        const fait = quand(d.examen?.quand);
        u.append(h('b', '', 'Mon examen'), h('p', 'ent-doux', 'Les mêmes questions à chaque fois, pour voir si je progresse.' + (fait ? ` Dernier examen : ${fait}.` : '')));
        ex.append(u, passerExamen('reglages', 'Repasser l’examen maintenant', ''));
        return [li, ex];
      });
    }

    if (dernier) { etat = dernier; z.replaceChildren(contenu); dessiner(); } else z.replaceChildren(h('p', 'ent-doux', 'Je regarde mes progrès…'));
    await recharger();
  }

  // ================= Style (seulement les couleurs du thème : clair et sombre suivent tout seuls) =================
  const CSS = `
.ent-ico{width:14px;height:14px;flex:none}
.ent-avis{position:relative;display:inline-flex;align-items:center;gap:6px}
.actions-leo .ent-avis[aria-pressed=true]{background:var(--vert-pale);border-color:var(--vert);color:var(--vert2)}
.ent-merci{font-size:13px;color:var(--doux);overflow-wrap:anywhere}
.ent-merci:empty,.ent-dit:empty{display:none}
.ent-boite{max-width:560px;scroll-margin-bottom:26px;margin-bottom:14px;padding:12px 14px;border:1px solid var(--ligne-forte);border-radius:14px;background:var(--surface);font-size:14.5px}
.ent-boite label{display:block;font-weight:650}
.ent-champ{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.ent-champ input,.ent-boite textarea,.ent-page textarea{box-sizing:border-box;min-width:0;border:1px solid var(--ligne-forte);border-radius:10px;background:var(--surface2);color:var(--encre);font:inherit;font-size:14.5px;padding:8px 11px}
.ent-champ input{flex:1 1 220px}
.ent-champ+label{margin-top:12px}
.ent-champ input::placeholder,.ent-boite textarea::placeholder{color:var(--doux);opacity:1}
.ent-champ input:focus-visible,.ent-boite textarea:focus-visible,.ent-page textarea:focus-visible{outline:2px solid var(--vert);outline-offset:1px;border-color:var(--vert)}
.ent-btn{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:6px 13px;border:1px solid var(--ligne-forte);border-radius:10px;background:var(--surface);color:var(--encre);font:inherit;font-size:13.5px;font-weight:600;line-height:1.3;text-decoration:none;text-align:center;cursor:pointer;transition:background .2s,border-color .2s}
.ent-btn:hover{background:var(--surface2);border-color:var(--vert)}
.ent-btn.vert{background:var(--vert);border-color:var(--vert);color:var(--sur-vert)}
.ent-btn.vert:hover{background:var(--vert2);border-color:var(--vert2)}
.ent-btn.discret{border-color:transparent;background:transparent;color:var(--doux)}
.ent-btn.discret:hover{color:var(--encre);background:var(--surface2)}
.ent-btn:disabled,.ent-inter:disabled{opacity:.5;cursor:default}
.ent-dit{margin:8px 0 0;font-size:13.5px;color:var(--vert2);overflow-wrap:anywhere}
.ent-dit.souci{color:var(--rouge)}
.ent-page{font-size:14.5px;line-height:1.5;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.ent-page :where(p,ul,ol,h3){margin:0;padding:0}
.ent-page :where(ul,ol){list-style:none}
.ent-resume{font-size:16.5px;font-weight:600;line-height:1.4;text-wrap:pretty}
.ent-section{margin-top:22px;padding-top:18px;border-top:1px solid var(--ligne)}
.ent-section>h3{margin-bottom:10px;font-size:15.5px;font-weight:700;scroll-margin-top:140px}
.ent-section>h3:focus{outline:none}
.ent-doux,.ent-vide{color:var(--doux);font-size:13.5px}
.ent-vide{max-width:62ch}
.ent-vide+.ent-btn{margin-top:10px}
.ent-cours{margin-top:10px!important;font-size:13.5px;color:var(--doux)}
.ent-file{display:block;position:relative;height:3px;margin-top:7px;border-radius:3px;background:var(--ligne);overflow:hidden}
.ent-file::after{content:"";position:absolute;inset:0 65% 0 0;border-radius:3px;background:var(--vert);animation:entFile 1.5s linear infinite}
@keyframes entFile{from{transform:translateX(-100%)}to{transform:translateX(290%)}}
.ent-deux{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.ent-note{padding:12px 14px 14px;border-radius:14px;background:var(--surface2)}
.ent-note.actuel{background:var(--vert-pale)}
.ent-nom{font-size:13px;font-weight:600;color:var(--doux)}
.ent-grand{line-height:1.2;color:var(--doux);font-size:15px}
.ent-grand b{font-size:34px;font-weight:720;letter-spacing:-.02em;color:var(--encre)}
.ent-jauge{display:block;height:8px;border-radius:99px;background:var(--ligne-forte);overflow:hidden}
.ent-jauge i{display:block;height:100%;border-radius:99px;background:var(--vert);transition:width .3s ease}
.ent-note .ent-jauge{margin-top:8px}
.ent-note:not(.actuel) .ent-jauge i{background:var(--doux)}
.ent-ecart{margin-top:10px!important;font-weight:600}
.ent-histoire{margin-top:12px!important;display:grid;gap:7px;font-size:13px}
.ent-histoire li{display:grid;grid-template-columns:84px minmax(40px,1fr) auto;align-items:center;gap:0 10px}
.ent-histoire small{grid-column:2/-1;color:var(--doux);font-size:12.5px}
.ent-date{color:var(--doux)}
.ent-item{padding:12px 0;border-top:1px solid var(--ligne)}
.ent-item:first-child{border-top:0;padding-top:0}
.ent-haut{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.ent-question{font-weight:650}
.ent-etat{flex:none;padding:2px 9px;border-radius:99px;background:var(--surface2);color:var(--doux);font-size:12px;font-weight:600}
.ent-etat.ok{background:var(--vert-pale);color:var(--vert2)}
.ent-item>.ent-btn.discret{margin:4px 0 0 -13px}
.ent-lecon,.ent-pause{display:flex;align-items:center;gap:12px}
.ent-txt{flex:1;min-width:0}
.ent-txt small{color:var(--doux);font-size:12.5px}
.ent-lecon .ent-btn{flex:none}
.ent-lecon.retiree .ent-txt p{color:var(--doux);text-decoration:line-through}
.ent-boite textarea,.ent-page textarea{display:block;width:100%;min-height:84px;margin-top:8px;resize:vertical}
.ent-valider .ent-doux+.ent-liste{margin-top:12px}
.ent-boutons{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.ent-avance{margin:12px 0 4px}
.ent-avance p{margin-bottom:6px;font-weight:600}
.ent-etapes{counter-reset:etape}
.ent-etapes li{counter-increment:etape;display:flex;align-items:center;gap:12px;padding:13px 0;border-top:1px solid var(--ligne)}
.ent-etapes li:first-child{border-top:0}
.ent-etapes li::before{content:counter(etape);flex:none;align-self:flex-start;display:grid;place-items:center;width:26px;height:26px;border-radius:50%;background:var(--vert-pale);color:var(--vert2);font-size:13px;font-weight:700}
.ent-etapes .ent-btn{flex:none;max-width:210px}
.ent-pause+.ent-pause{margin-top:16px}
.ent-inter{flex:none;position:relative;width:48px;height:28px;padding:0;border:1px solid var(--doux);border-radius:99px;background:var(--surface2);cursor:pointer;transition:background .2s,border-color .2s}
.ent-inter i{position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:var(--doux);transition:transform .2s ease,background .2s}
.ent-inter[aria-checked=true]{background:var(--vert);border-color:var(--vert)}
.ent-inter[aria-checked=true] i{transform:translateX(20px);background:var(--sur-vert)}
.ent-inter::after{content:"";position:absolute;inset:-9px}
@media (max-width:560px){
.ent-champ input{flex-basis:100%}
.ent-etapes li,.ent-pause:has(>.ent-btn){flex-wrap:wrap}
.ent-etapes .ent-txt{flex-basis:calc(100% - 38px)}
.ent-etapes .ent-btn{max-width:none;margin-left:38px;flex:1}
.ent-pause:has(>.ent-btn) .ent-txt{flex-basis:100%}
.ent-pause>.ent-btn{flex:1}
}
@media (pointer:coarse){.ent-avis::before{content:"";position:absolute;inset:-6px -2px}.ent-btn{min-height:44px}.ent-champ input,.ent-boite textarea,.ent-page textarea{font-size:16px;min-height:44px}}
@media (prefers-reduced-motion:reduce){.ent-page *,.ent-page *::after,.ent-btn{animation:none!important;transition:none!important}.ent-file::after{inset:0 50% 0 0}}
`;
  function poserStyle() {
    if (!document.head || document.getElementById('css-entraineur')) return;
    const s = h('style', '', CSS);
    s.id = 'css-entraineur';
    document.head.append(s);
  }

  Object.assign(globalThis, { boutonsAvis, pageEntraineur });
})();
