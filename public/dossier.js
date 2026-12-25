// ---------- Recherche approfondie : le dossier classé, dans le chat ----------
// Léo a cherché, lu et comparé ; ce fichier range le résultat sous sa bulle : la meilleure piste d'abord,
// puis des groupes de cartes cliquables avec la vraie image de la page (passée par /api/apercu, jamais en direct).
// Règle d'or, comme rendu.js : tout vient du web, donc TOUT est construit avec createElement / textContent.
// Un lien n'est gardé que s'il commence par http:// ou https:// ; une image, seulement https://.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const MAX_GROUPES = 5, MAX_FICHES = 12, MAX_SOURCES = 12;
  const TITRES = { ouvert: 'Ouvert maintenant', bientot: 'Ouvre bientôt', 'a-confirmer': 'À confirmer', reserve: 'Pour ceux qui y vivent déjà, ou pour en partir', ferme: 'Fermé pour le moment', lire: 'À lire', plus: 'Aussi utile' };
  const STATUTS = { ouvert: 'Ouvert', bientot: 'Ouvre bientôt', 'a-confirmer': 'À confirmer', ferme: 'Fermé' };
  const COURBE = 'cubic-bezier(.22,1,.36,1)';

  // ================= Vérifier ce qui arrive =================
  const objet = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : null);
  const liste = x => (Array.isArray(x) ? x : []);
  function texte(x, max) {
    if (typeof x !== 'string') return '';
    // Caractères invisibles et inverseurs de sens (un nom pourrait s'afficher à l'envers) : retirés.
    const t = x.slice(0, max * 4).replace(/[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, ' ').replace(/ {2,}/g, ' ').trim();
    return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
  }
  const entier = (x, max) => (Number.isInteger(x) && x >= 0 && x <= max ? x : null);
  function adresse(u, httpsSeulement) {
    if (typeof u !== 'string' || u.length > 2048 || !/^https?:\/\//i.test(u.trim())) return null;
    try {
      const x = new URL(u.trim());
      if (x.username || x.password) return null; // « https://banque.fr@piege.org » : on n'affiche pas
      return x.protocol === 'https:' || (!httpsSeulement && x.protocol === 'http:') ? x : null;
    } catch { return null; }
  }
  const nomDeSite = x => x.hostname.replace(/^www\./, '');

  function dossierSur(brut) {
    const d = objet(brut);
    if (!d || (d.v != null && d.v !== 1)) return null;
    const sources = [], nums = new Set();
    for (const s of liste(d.sources)) {
      if (sources.length >= MAX_SOURCES) break;
      const u = adresse(objet(s)?.url), n = u && Number.isInteger(s.n) && s.n > 0 && s.n < 100 ? s.n : null;
      if (!n || nums.has(n)) continue;
      nums.add(n);
      const site = texte(s.site, 60) || nomDeSite(u);
      sources.push({ n, titre: texte(s.titre, 140) || site, url: u.href, site, officiel: s.officiel === true });
    }
    const renvoi = n => (nums.has(n) ? n : null);
    const phrase = (x, max = 260) => { const o = typeof x === 'string' ? { texte: x } : objet(x), t = o && texte(o.texte, max); return t ? { texte: t, n: renvoi(o.n) } : null; };
    const phrases = (l, max = 8) => liste(l).slice(0, max).map(x => phrase(x)).filter(Boolean);
    let numero = 0, meilleurVu = false;
    const fiche = brute => {
      const f = objet(brute), nom = f && texte(f.nom, 140);
      if (!nom) return null;
      numero++;
      const l = objet(f.lien), u = l && adresse(l.url), im = adresse(f.image, true);
      const meilleur = f.meilleur === true && !meilleurVu;
      if (meilleur) meilleurVu = true;
      return {
        id: texte(f.id, 40), nom, lieu: texte(f.lieu, 60), statut: Object.hasOwn(STATUTS, f.statut) ? f.statut : '', statutTexte: texte(f.statutTexte, 140),
        jours: entier(f.jours, 3650), meilleur, montant: phrase(f.montant, 160), conditions: phrases(f.conditions),
        pourToi: liste(f.pourToi).slice(0, 6).map(x => ({ texte: texte(objet(x)?.texte, 220), bon: objet(x)?.bon === true })).filter(x => x.texte),
        attention: phrases(f.attention, 6), faire: phrase(f.faire), points: phrases(f.points),
        lien: u ? { url: u.href, site: texte(l.site, 60) || nomDeSite(u), titre: texte(l.titre, 140), officiel: l.officiel === true, selon: l.officiel === true ? '' : texte(l.selon, 60) } : null,
        image: im ? im.href : '', sources: [...new Set(liste(f.sources).filter(n => nums.has(n)))].slice(0, 6),
      };
    };
    const groupes = [];
    for (const brute of liste(d.groupes)) {
      const g = objet(brute);
      if (!g) continue;
      const id = Object.hasOwn(TITRES, g.id) ? g.id : 'plus', deja = groupes.find(x => x.id === id);
      if (!deja && groupes.length >= MAX_GROUPES) continue;
      const place = MAX_FICHES - (deja ? deja.fiches.length : 0);
      const fiches = liste(g.fiches).slice(0, Math.max(0, place)).map(fiche).filter(Boolean);
      if (!fiches.length) continue;
      if (deja) deja.fiches.push(...fiches);
      else groupes.push({ id, titre: texte(g.titre, 80) || TITRES[id], fiches });
    }
    const aOuvrir = liste(d.aOuvrir).slice(0, 8).map(x => {
      const o = objet(x), u = o && adresse(o.url), titre = o && (texte(o.titre, 140) || texte(o.site, 60) || (u && nomDeSite(u)));
      return titre ? { titre, site: texte(o.site, 60) || (u ? nomDeSite(u) : ''), url: u ? u.href : '', raison: texte(o.raison, 160), dit: texte(o.dit, 260) } : null;
    }).filter(Boolean);
    const manques = liste(d.manques).slice(0, 8).map(x => texte(x, 220)).filter(Boolean);
    const b = objet(d.bilan) || {};
    const etat = ['en-cours', 'arrete'].includes(d.etat) ? d.etat : 'fini', sujet = texte(d.sujet, 120);
    if (!sujet && !numero && !aOuvrir.length && !manques.length) return null;
    return {
      v: 1, sujet: sujet || 'Ma recherche', date: texte(d.date, 40), genre: d.genre === 'ouverture' ? 'ouverture' : 'general', etat, groupes, aOuvrir, manques, sources,
      bilan: { tours: entier(b.tours, 99), recherches: entier(b.recherches, 999), pages: entier(b.pages, 9999), sites: entier(b.sites, 9999), secondes: Number.isFinite(b.secondes) && b.secondes >= 0 && b.secondes < 86400 ? Math.round(b.secondes) : null },
    };
  }

  // ================= Petits outils de dessin =================
  function h(tag, classe, contenu) {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (contenu != null) n.textContent = contenu;
    return n;
  }
  const ICONES = {
    oui: 'M3.5 8.5l3 3 6-7', attention: 'M8 3.2v5.6M8 12.2v.1', officiel: 'M8 1.8l5 1.9v3.9c0 3-2 5.4-5 6.6-3-1.2-5-3.6-5-6.6V3.7zM5.7 7.9l1.7 1.7 3-3.4',
    sortir: 'M6 3.5h6.5V10M12.3 3.7 4 12', plus: 'M4 6.2l4 4 4-4',
  };
  function icone(nom) {
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 16 16', class: 'dos-ico', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    p.setAttribute('d', ICONES[nom]);
    s.append(p);
    return s;
  }
  function lien(url, classe, contenu) {
    const a = h('a', classe, contenu);
    a.setAttribute('href', url);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
    return a;
  }
  // [3] → la source n° 3 (dans un nouvel onglet), comme dans la bulle de Léo.
  function renvoi(n, par) {
    const s = par.get(n);
    if (!s) return null;
    const a = lien(s.url, 'dos-renvoi', String(n));
    a.setAttribute('title', s.titre);
    a.setAttribute('aria-label', `Source ${n} : ${s.titre}`);
    return a;
  }
  function phraseEn(tag, classe, x, par) {
    const n = h(tag, classe);
    n.append(h('span', '', x.texte));
    const r = x.n && renvoi(x.n, par);
    if (r) n.append(document.createTextNode('\u00a0'), r); // espace insécable : le numéro ne part pas seul à la ligne
    return n;
  }
  const majuscule = t => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const pluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
  function duree(s) { return s < 90 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`; }
  function phraseBilan(b, enCours) {
    const p = [];
    if (b.pages) p.push(`${pluriel(b.pages, 'page lue', 'pages lues')}${b.sites ? ` sur ${pluriel(b.sites, 'site', 'sites')}` : ''}`);
    else if (b.recherches) p.push(pluriel(b.recherches, 'recherche', 'recherches'));
    if (b.secondes && !enCours) p.push(`en ${duree(b.secondes)}`);
    return p.join(', ');
  }
  const mouvementReduit = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

  // ================= Une carte =================
  // Le nœud vit aussi longtemps que la piste : on remplace son contenu, jamais la carte, son image ni son <details>.
  function creerCarte() {
    const noeud = h('article', 'dos-carte');
    const image = h('div', 'dos-image'), nomSite = h('span', 'dos-tuile'), pastille = h('span', 'dos-statut');
    const corps = h('div', 'dos-corps'), titre = h('h5', 'dos-nom'), meta = h('p', 'dos-meta'), faits = h('div', 'dos-faits');
    const pied = h('div', 'dos-pied'), plus = h('details', 'dos-plus'), resume = h('summary'), resumeTexte = h('span'), dedans = h('div', 'dos-dedans');
    const fouiller = h('button', 'dos-fouiller', 'Approfondir');
    nomSite.setAttribute('aria-hidden', 'true');
    fouiller.setAttribute('type', 'button');
    resume.append(resumeTexte, icone('plus'));
    plus.append(resume, dedans);
    image.append(nomSite, pastille);
    pied.append(plus, fouiller);
    corps.append(titre, meta, faits, pied);
    noeud.append(image, corps);
    let empreinte = '', photo = '', img = null;

    function poserPhoto(url) {
      if (url === photo) return;
      photo = url;
      if (img) { img.remove(); img = null; }
      if (!url) return;
      const i = h('img');
      img = i;
      // Le nom du site reste dessous : si l'image manque ou se casse, on voit une tuile sobre, jamais une icône cassée.
      i.onload = () => i.classList.add('la');
      i.onerror = () => { i.remove(); if (img === i) img = null; noeud.classList.add('sans-photo'); };
      const jeton = typeof JETON === 'string' ? JETON : '';
      for (const [k, v] of [['alt', ''], ['loading', 'lazy'], ['decoding', 'async'], ['referrerpolicy', 'no-referrer'], ['src', `/api/apercu?j=${encodeURIComponent(jeton)}&u=${encodeURIComponent(url)}`]]) i.setAttribute(k, v);
      nomSite.after(i);
    }
    function bloc(titreBloc, items, classe) {
      const z = h('div', 'dos-bloc' + (classe ? ' ' + classe : '')), ul = h('ul');
      z.append(h('h6', '', titreBloc), ul);
      ul.append(...items);
      return z;
    }
    function maj(f, d, grande) {
      const par = new Map(d.sources.map(s => [s.n, s]));
      noeud.classList.toggle('dos-grande', grande);
      const neuve = JSON.stringify([f, grande, d.genre, d.sources.map(s => [s.n, s.url])]);
      if (neuve === empreinte) return;
      empreinte = neuve;
      noeud.classList.toggle('sans-lien', !f.lien);
      noeud.classList.toggle('dos-ferme', f.statut === 'ferme');
      poserPhoto(f.image);
      noeud.classList.toggle('sans-photo', !img);
      noeud.classList.toggle('sans-statut', !f.statut);
      nomSite.textContent = f.lien ? f.lien.site : f.lieu || f.nom;
      // Pastille : l'état, et combien de jours il reste.
      const reste = f.jours == null ? '' : f.statut === 'ouvert' ? (f.jours === 0 ? 'dernier jour' : `encore ${pluriel(f.jours, 'jour', 'jours')}`) : f.statut === 'bientot' && f.jours > 0 ? `dans ${pluriel(f.jours, 'jour', 'jours')}` : '';
      pastille.hidden = !f.statut;
      pastille.className = 'dos-statut' + (f.statut ? ' s-' + f.statut : '') + (f.statut === 'ouvert' && f.jours != null && f.jours <= 14 ? ' presse' : '');
      pastille.textContent = f.statut ? STATUTS[f.statut] + (reste ? ' · ' + reste : '') : '';
      // Le nom : son lien s'étire (CSS) sur toute la carte, donc l'image aussi est cliquable, sans lien dans un lien.
      let a = null;
      if (f.lien) { a = lien(f.lien.url, 'dos-lien', f.nom); if (f.lien.titre && f.lien.titre !== f.nom) a.setAttribute('title', f.lien.titre); a.append(icone('sortir'), h('span', 'vh', ' (nouvel onglet)')); }
      titre.replaceChildren(a || document.createTextNode(f.nom));
      const m = [];
      if (f.lien) m.push(h('span', 'dos-site', f.lien.site));
      if (f.lien?.officiel) { const o = h('span', 'dos-officiel'); o.append(icone('officiel'), h('span', '', 'site officiel')); m.push(o); }
      else if (f.lien?.selon) m.push(h('span', '', `« officiel » selon ${f.lien.selon}`));
      if (f.lieu) m.push(h('span', '', f.lieu));
      const num = f.sources.map(n => renvoi(n, par)).filter(Boolean);
      if (num.length) { const s = h('span', 'dos-lus'); s.append(...num); m.push(s); }
      meta.hidden = !m.length;
      meta.replaceChildren(...m);
      // Ce qu'on lit sans rien ouvrir : la date, l'argent, et (sujet général) les points à retenir.
      const vus = [], enTete = d.genre === 'general' ? f.points.slice(0, grande ? 4 : 3) : [];
      const quand = reste ? f.statutTexte.replace(/\s*\((?:encore|dans|plus que)[^)]*\)\s*$/i, '') : f.statutTexte; // déjà dit dans la pastille
      if (quand && quand.toLowerCase() !== (STATUTS[f.statut] || '').toLowerCase()) vus.push(h('p', 'dos-quand', majuscule(quand)));
      if (f.montant) { const p = phraseEn('p', 'dos-montant', f.montant, par); p.prepend(h('span', 'vh', 'Montant : ')); vus.push(p); }
      // Ce qui te concerne se voit tout de suite, l'obstacle d'abord : pas besoin d'ouvrir les détails pour savoir qu'une piste n'est pas pour toi.
      const toi = [...f.pourToi].sort((x, y) => x.bon - y.bon), toiVus = toi.slice(0, grande ? 3 : 2);
      const ligneToi = x => { const li = h('li', x.bon ? 'bon' : 'pas-bon'); li.append(icone(x.bon ? 'oui' : 'attention'), h('span', 'vh', x.bon ? 'Ça va : ' : 'Attention : '), h('span', '', x.texte)); return li; };
      if (toiVus.length) { const z = bloc('Pour toi', toiVus.map(ligneToi), 'dos-toi'); z.children[0].append(h('small', '', 'comparé sur ton PC')); vus.push(z); }
      if (enTete.length) { const ul = h('ul', 'dos-points'); ul.append(...enTete.map(x => phraseEn('li', '', x, par))); vus.push(ul); }
      if (d.genre !== 'general' && f.statut !== 'ferme' && !f.montant && !f.conditions.length) vus.push(h('p', 'dos-vide', 'Montant et conditions : pas trouvés. À vérifier sur la page.'));
      if (grande && f.faire) { const p = phraseEn('p', 'dos-faire', f.faire, par); p.prepend(h('b', '', 'À faire d’abord : ')); vus.push(p); }
      faits.hidden = !vus.length;
      faits.replaceChildren(...vus);
      // Le reste, replié.
      const suite = [], points = f.points.slice(enTete.length);
      const lignes = l => l.map(x => phraseEn('li', '', x, par));
      if (toi.length > toiVus.length) suite.push(bloc('Pour toi', toi.slice(toiVus.length).map(ligneToi), 'dos-toi'));
      if (f.conditions.length) suite.push(bloc('Conditions', lignes(f.conditions)));
      if (f.attention.length) suite.push(bloc('À surveiller', lignes(f.attention)));
      if (points.length) suite.push(bloc('À savoir', lignes(points)));
      if (f.faire && !grande) suite.push(bloc('À faire', lignes([f.faire])));
      plus.hidden = !suite.length;
      resumeTexte.textContent = f.conditions.length ? 'Conditions et détails' : 'Voir les détails';
      dedans.replaceChildren(...suite);
      fouiller.setAttribute('aria-label', `Approfondir : ${f.nom}`);
      fouiller.onclick = () => {
        if (typeof envoyer !== 'function') return;
        // Une réponse est déjà en route : on montre le bouton Arrêter au lieu d'envoyer par-dessus.
        if (envoyer.enFlux || envoyer.enRoute) { if (envoyer.enFlux && typeof verrouEnvoi === 'function') verrouEnvoi(true, true); return; }
        envoyer(`Recherche approfondie sur ${f.nom}`);
      };
    }
    return { noeud, maj };
  }

  // ================= La vue entière =================
  // vueDossier(d, { suivre, anime }) → { noeud, maj(d2), arreter(), donnees, vide }
  //   suivre : fonction appelée après chaque mise à jour ; anime:false : dossier relu dans l'historique, rien ne bouge.
  function vueDossier(brut, { suivre, anime = true } = {}) {
    poserStyle();
    let d = null;
    const noeud = h('section', 'dossier-leo');
    const tete = h('div', 'dos-tete'), sujet = h('h3', 'dos-sujet'), bilan = h('p', 'dos-bilan');
    const cours = h('p', 'dos-cours'), coursTexte = h('span'), barre = h('i', 'dos-barre');
    cours.setAttribute('role', 'status');
    barre.setAttribute('aria-hidden', 'true');
    cours.append(coursTexte, barre);
    tete.append(sujet, bilan, cours);
    const une = h('div', 'dos-une'), uneTitre = h('h4', '', 'Commence par celle-ci');
    une.append(uneTitre);
    const zone = h('div', 'dos-groupes');
    const ouvrir = h('div', 'dos-autre'), manque = h('div', 'dos-autre');
    const src = h('details', 'dos-sources'), srcTitre = h('summary'), srcTexte = h('span'), srcListe = h('ol');
    srcTitre.append(srcTexte, icone('plus'));
    src.append(srcTitre, srcListe);
    noeud.append(tete, une, zone, ouvrir, manque, src);
    const cartes = [];           // { id, nom, carte }
    const groupes = new Map();   // id → { noeud, titre, grille }
    const cle = t => t.toLowerCase();

    function carteDe(f, prises) {
      let c = (f.id && cartes.find(x => x.id === f.id && !prises.has(x))) || cartes.find(x => x.nom === cle(f.nom) && !prises.has(x));
      const neuve = !c;
      if (neuve) { c = { carte: creerCarte() }; cartes.push(c); }
      c.id = f.id; c.nom = cle(f.nom);
      prises.add(c);
      return { c, neuve };
    }
    function groupeDe(id) {
      let g = groupes.get(id);
      if (g) return g;
      const repli = id === 'ferme'; // ce qui est fermé reste replié : on ne perd pas de temps dessus
      const n = h(repli ? 'details' : 'div', 'dos-groupe g-' + id), titre = h('h4'), grille = h('div', 'dos-grille');
      if (repli) { const s = h('summary'); s.append(titre, icone('plus')); n.append(s, grille); } else n.append(titre, grille);
      g = { noeud: n, titre, grille, repli };
      groupes.set(id, g);
      return g;
    }
    // Range les enfants dans l'ordre voulu en ne déplaçant que ce qui a bougé (le reste ne clignote pas).
    function ranger(parent, voulus, debut = 0) {
      const enfants = [...parent.children].slice(debut);
      for (const n of enfants) if (!voulus.includes(n)) parent.removeChild(n);
      voulus.forEach((n, i) => { const la = parent.children[debut + i]; if (la === n) return; if (la) parent.insertBefore(n, la); else parent.append(n); });
    }
    const place = n => { const a = n.getBoundingClientRect(), b = noeud.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, l: a.width, haut: a.top, bas: a.bottom }; };
    const aLecran = r => r.bas > -200 && r.haut < (globalThis.innerHeight || 900) + 200;

    function dessiner() {
      const enCours = d.etat === 'en-cours';
      noeud.setAttribute('aria-label', `Dossier : ${d.sujet}`);
      noeud.classList.toggle('en-cours', enCours);
      sujet.textContent = majuscule(d.sujet);
      const p = [d.date, phraseBilan(d.bilan, enCours)].filter(Boolean).join(' · ');
      bilan.textContent = p;
      bilan.hidden = !p;
      const dire = enCours ? 'Je cherche encore. Les pistes arrivent ici.' : d.etat === 'arrete' ? 'Recherche arrêtée : voici ce que j’avais trouvé.' : '';
      if (coursTexte.textContent !== dire) coursTexte.textContent = dire;
      cours.hidden = !dire;
      barre.hidden = !enCours;

      const prises = new Set(), neuves = [];
      const prendre = (f, grande) => { const { c, neuve } = carteDe(f, prises); c.carte.maj(f, d, grande); if (neuve) neuves.push(c.carte.noeud); return c.carte.noeud; };
      const enTete = d.groupes.flatMap(g => g.fiches).find(f => f.meilleur && f.statut !== 'ferme');
      ranger(une, enTete ? [prendre(enTete, true)] : [], 1);
      une.hidden = !enTete;
      const dessines = [];
      for (const g of d.groupes) {
        const fiches = g.fiches.filter(f => f !== enTete);
        if (!fiches.length) continue;
        const z = groupeDe(g.id);
        z.titre.textContent = g.titre + (z.repli ? ` (${fiches.length})` : '');
        ranger(z.grille, fiches.map(f => prendre(f, false)));
        dessines.push(z.noeud);
      }
      ranger(zone, dessines);
      for (let i = cartes.length - 1; i >= 0; i--) if (!prises.has(cartes[i])) cartes.splice(i, 1);

      ouvrir.hidden = !d.aOuvrir.length;
      const l1 = h('ul');
      l1.append(...d.aOuvrir.map(x => {
        const li = h('li'), t = x.url ? lien(x.url, 'dos-vers', x.titre) : h('b', '', x.titre), meta = [x.site !== x.titre && x.site, x.raison].filter(Boolean).join(' : ');
        li.append(t);
        if (meta) li.append(h('small', '', meta));
        if (x.dit) li.append(h('span', 'dos-dit', x.dit));
        return li;
      }));
      ouvrir.replaceChildren(h('h4', '', 'À ouvrir toi-même'), h('p', 'dos-aide', 'Je n’ai pas pu lire ces pages. Un clic, et tu les vois.'), l1);
      manque.hidden = !d.manques.length;
      const l2 = h('ul');
      l2.append(...d.manques.map(x => h('li', '', x)));
      manque.replaceChildren(h('h4', '', 'Ce qui me manque'), l2);
      src.hidden = !d.sources.length;
      srcTexte.textContent = d.sources.length > 1 ? `Les ${d.sources.length} sources` : 'La source';
      srcListe.replaceChildren(...d.sources.map(s => {
        const li = h('li');
        li.append(h('span', 'dos-num', String(s.n)), lien(s.url, 'dos-vers', s.titre));
        const m = h('small', '', s.site);
        if (s.officiel) { const o = h('span', 'dos-officiel'); o.append(icone('officiel'), h('span', '', 'site officiel')); m.append(o); }
        li.append(m);
        return li;
      }));
      return neuves;
    }

    function maj(suite) {
      const propre = dossierSur(suite);
      if (!propre) return false;
      const premiere = !d, bouge = anime && !mouvementReduit() && typeof noeud.animate === 'function';
      const visible = bouge && noeud.isConnected !== false;
      const avant = new Map();
      if (visible && !premiere) for (const { carte } of cartes) if (carte.noeud.isConnected) avant.set(carte.noeud, place(carte.noeud));
      const actif = document.activeElement && noeud.contains?.(document.activeElement) ? document.activeElement : null;
      d = propre;
      const neuves = dessiner();
      if (actif && document.activeElement !== actif && noeud.contains(actif)) actif.focus({ preventScroll: true }); // une carte déplacée garde le clavier
      if (bouge) {
        // Les cartes déjà là glissent vers leur nouvelle place ; les nouvelles arrivent l'une après l'autre.
        const bouges = [];
        for (const [n, a] of avant) {
          if (!n.isConnected) continue;
          const b = place(n), dx = a.x - b.x, dy = a.y - b.y;
          if (b.l && a.l && (Math.abs(dx) > 1 || Math.abs(dy) > 1) && (aLecran(a) || aLecran(b))) bouges.push([n, dx, dy]);
        }
        for (const [n, dx, dy] of bouges) n.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 280, easing: COURBE });
        neuves.forEach((n, i) => n.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: Math.min(i, 8) * 50, easing: COURBE, fill: 'backwards' }));
      }
      if (typeof suivre === 'function') suivre();
      return true;
    }
    maj(brut);
    return {
      noeud, maj,
      arreter() { if (d) maj({ ...d, etat: 'arrete' }); },
      finir() { if (d && d.etat === 'en-cours') maj({ ...d, etat: 'fini' }); },
      get donnees() { return d; },
      get vide() { return !d || !(d.groupes.length || d.aOuvrir.length || d.manques.length); },
    };
  }

  // ================= Dans le fil =================
  // La lecture se fait de haut en bas : on montre le début (la bulle), on ne tire jamais la page vers la fin du dossier.
  const enBas = fil => fil.scrollHeight - fil.scrollTop - fil.clientHeight < 140;
  function montrerDebut(fil, b) {
    if (!b.getBoundingClientRect || !fil.scrollTo) return;
    fil.scrollTo({ top: fil.scrollTop + b.getBoundingClientRect().top - fil.getBoundingClientRect().top - 12, behavior: mouvementReduit() ? 'instant' : 'smooth' });
  }
  // Pendant la recherche (événement « dossier ») : la vue naît sous la bulle `b`, puis se met à jour en place.
  function dossierEnDirect(fil, b, brut, vue) {
    if (vue) { vue.maj(brut); return vue; }
    const d = dossierSur(brut);
    if (!d) return null;
    const suivait = enBas(fil), v = vueDossier(d);
    b.after(v.noeud);
    if (suivait) montrerDebut(fil, b);
    return v;
  }
  // La version finale (réponse finie, ou discussion relue). `haut` : où en était la lecture avant que dire() ne bouge le fil.
  function dossierFinal(fil, b, brut, { vue = null, anime = true, haut = null } = {}) {
    const d = dossierSur(brut), suivait = !vue && anime && enBas(fil);
    if (d) {
      if (d.etat === 'en-cours') d.etat = anime ? 'fini' : 'arrete';
      if (vue) vue.maj(d); else { vue = vueDossier(d, { anime }); b.after(vue.noeud); }
      if (typeof relierRenvois === 'function') relierRenvois(b, d.sources); // les [n] de la bulle → les mêmes sources
    } else if (vue) vue.finir();
    if (vue && haut != null) fil.scrollTo?.({ top: haut, behavior: 'instant' });
    else if (vue && suivait) montrerDebut(fil, b);
    return vue;
  }

  // ================= Style (seulement les couleurs du thème : clair et sombre suivent tout seuls) =================
  const CSS = `
.panneau .fil>.dossier-leo,.dossier-leo{container:dossier/inline-size;margin-top:10px;margin-bottom:18px;font-size:14.5px;line-height:1.5;color:var(--encre);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.dossier-leo :where(h3,h4,h5,h6,p,ul,ol){margin:0;padding:0}
.dossier-leo :where(ul,ol){list-style:none}
.dos-tete{padding-bottom:14px;border-bottom:1px solid var(--ligne)}
.en-cours .dos-tete{padding-bottom:0;border-bottom:0}
.dos-sujet{font-size:21px;font-weight:720;line-height:1.2;letter-spacing:-.02em;text-wrap:balance}
.dos-bilan{margin-top:4px;font-size:13px;color:var(--doux)}
.dos-cours{margin-top:10px;font-size:13.5px;color:var(--doux)}
.dos-barre{display:block;position:relative;height:2px;margin-top:8px;border-radius:2px;background:var(--ligne);overflow:hidden}
.dos-barre::after{content:"";position:absolute;inset:0 65% 0 0;border-radius:2px;background:var(--vert);animation:dosBarre 1.5s linear infinite}
@keyframes dosBarre{from{transform:translateX(-100%)}to{transform:translateX(290%)}}
.dossier-leo h4{margin:26px 0 10px;font-size:16.5px;font-weight:700;line-height:1.3;letter-spacing:-.01em}
.dos-une h4{margin-top:18px}
.dos-grille{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
.dos-carte{position:relative;display:flex;flex-direction:column;min-width:0;border:1px solid var(--ligne-forte);border-radius:16px;background:var(--surface);overflow:hidden;transition:border-color .18s ease,box-shadow .18s ease}
.dos-image{position:relative;aspect-ratio:2/1;flex:none;display:grid;place-items:center;overflow:hidden;background:var(--surface2);border-bottom:1px solid var(--ligne)}
.dos-tuile{padding:0 18px;font-size:16px;font-weight:650;letter-spacing:-.01em;color:var(--doux);text-align:center}
.dos-image img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:var(--surface2);opacity:0;transition:opacity .28s ease}
.dos-image img.la{opacity:1}
.dos-statut{position:absolute;left:10px;top:10px;display:inline-flex;align-items:center;gap:7px;max-width:calc(100% - 20px);padding:4px 11px 4px 9px;border-radius:99px;background:var(--surface);color:var(--encre);border:1px solid var(--ligne-forte);font-size:12.5px;font-weight:650;line-height:1.4}
.dos-statut::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;border:2px solid var(--doux)}
.dos-statut.s-ouvert::before{border-color:var(--vert);background:var(--vert)}
.dos-statut.s-bientot::before{border-color:var(--vert)}
.dos-statut.s-ferme{color:var(--doux)}
.dos-statut.s-ferme::before{height:2px;width:9px;border:0;border-radius:2px;background:var(--doux)}
.dos-statut.presse{background:var(--vert);border-color:var(--vert);color:var(--sur-vert)}
.dos-statut.presse::before{border-color:var(--sur-vert);background:var(--sur-vert)}
.dos-corps{flex:1;display:flex;flex-direction:column;min-width:0;padding:13px 15px 11px}
.dos-nom{font-size:16px;font-weight:700;line-height:1.3;letter-spacing:-.01em}
.dos-lien{color:var(--encre);text-decoration:none}
.dos-lien::after{content:"";position:absolute;inset:0;border-radius:15px}
.dos-lien:focus-visible{outline:none}
.dos-lien:focus-visible::after{outline:2px solid var(--vert);outline-offset:-3px}
.dos-ico{width:14px;height:14px;flex:none}
.dos-lien .dos-ico{width:12px;height:12px;margin-left:5px;color:var(--doux)}
.dos-meta{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;margin-top:3px;font-size:13px;color:var(--doux)}
.dos-officiel{display:inline-flex;align-items:center;gap:4px;color:var(--vert2);font-weight:600;white-space:nowrap}
.dos-lus{display:inline-flex;gap:4px}
.dos-renvoi{position:relative;z-index:1;display:inline-block;min-width:19px;padding:0 5px;border-radius:99px;background:var(--vert-pale);color:var(--vert2);font-size:11.5px;font-weight:700;line-height:18px;text-align:center;text-decoration:none;vertical-align:.1em}
.dos-renvoi::before{content:"";position:absolute;inset:-5px -2px}
.dos-renvoi:is(:hover,:focus-visible){background:var(--vert);color:var(--sur-vert)}
.dos-faits{display:grid;gap:5px;margin-top:9px}
.dos-vide{color:var(--doux);font-size:13.5px}
.dos-montant{font-size:15.5px;font-weight:700}
.dos-points,.dos-bloc ul{display:grid;gap:5px}
.dossier-leo :is(.dos-points,.dos-bloc:not(.dos-toi) ul,.dos-autre ul)>li{position:relative;padding-left:15px}
.dossier-leo :is(.dos-points,.dos-bloc:not(.dos-toi) ul,.dos-autre ul)>li::before{content:"";position:absolute;left:2px;top:.62em;width:5px;height:5px;border-radius:50%;background:var(--vert)}
.dos-pied{position:relative;z-index:1;margin-top:auto;padding-top:11px;min-height:47px;pointer-events:none}
.dos-pied>*{pointer-events:auto}
.dossier-leo summary{display:inline-flex;align-items:center;gap:6px;min-height:36px;cursor:pointer;list-style:none;font-weight:600;border-radius:8px}
.dossier-leo summary::-webkit-details-marker{display:none}
.dossier-leo summary .dos-ico{color:var(--doux);transition:transform .18s ease}
.dossier-leo details[open]>summary .dos-ico{transform:rotate(180deg)}
.dos-plus>summary{font-size:13.5px;color:var(--vert2)}
.dos-plus:not([open]){width:max-content;max-width:100%}
.dos-dedans{display:grid;gap:14px;padding:8px 0 6px;font-size:14px}
.dos-bloc h6{margin-bottom:5px;font-size:13px;font-weight:700}
.dos-toi{padding:10px 12px;border-radius:10px;background:var(--surface2)}
.dos-bloc h6 small{margin-left:8px;font-size:12px;font-weight:450;color:var(--doux)}
.dos-faits>.dos-toi{margin-top:4px;font-size:14px}
.dos-toi .pas-bon{font-weight:650}
.dos-toi li{display:flex;gap:8px}
.dos-toi .dos-ico{margin-top:.22em;color:var(--doux)}
.dos-toi .bon .dos-ico{color:var(--vert)}
.dos-fouiller{position:absolute;right:0;top:11px;min-height:36px;padding:0 13px;border:1px solid var(--ligne-forte);border-radius:10px;background:var(--surface);color:var(--encre);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;transition:border-color .18s ease,background .18s ease,transform .14s ease-out}
.dos-fouiller:active{transform:scale(.97)}
.dos-ferme :is(.dos-image img,.dos-tuile){filter:grayscale(1)}
.dos-grande>.dos-image{aspect-ratio:16/9}
.dossier-leo .sans-photo>.dos-image{display:block;aspect-ratio:auto;height:auto;min-height:0;padding:12px 15px 0;background:none;border:0}
.sans-photo .dos-statut{position:static}
.sans-photo:not(.sans-statut) .dos-tuile{display:none}
.sans-photo.sans-statut>.dos-image{display:none}
.sans-photo.sans-statut .dos-corps{padding-top:15px}
.dos-grande .dos-nom{font-size:19px;line-height:1.25}
.dos-grande .dos-montant{font-size:17px}
.dos-grande .dos-faire{margin-top:3px;max-width:70ch}
.dos-groupe>summary{margin-top:20px}
.dos-groupe>summary h4{margin:0;color:var(--doux)}
.dos-groupe>summary+.dos-grille{margin-top:8px}
.dos-autre ul{display:grid;gap:10px}
.dos-autre small,.dos-sources small{color:var(--doux);font-size:13px}
.dos-autre :is(small,.dos-dit){display:block}
.dos-dit{font-size:13.5px;max-width:70ch}
.dossier-leo .dos-aide{margin:-6px 0 10px;font-size:13.5px;color:var(--doux)}
.dos-vers{color:var(--vert2);font-weight:600;text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--vert2) 35%,transparent);text-underline-offset:3px}
.dos-vers:hover{text-decoration-color:var(--vert2)}
.dos-sources{margin-top:22px;padding-top:8px;border-top:1px solid var(--ligne)}
.dos-sources li{display:grid;grid-template-columns:26px minmax(0,1fr);gap:0 8px;padding:5px 0}
.dos-sources li small{grid-column:2;display:flex;flex-wrap:wrap;gap:0 10px}
.dos-num{color:var(--doux);font-size:13px;font-weight:650;text-align:right;line-height:1.65}
.dossier-leo+.flux-stop{position:sticky;bottom:6px;z-index:3}
@media (hover:hover) and (pointer:fine){
.dos-carte:not(.sans-lien):hover{border-color:var(--vert);box-shadow:var(--ombre)}
.dos-carte:hover .dos-lien{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}
.dos-fouiller:hover{border-color:var(--vert);background:var(--surface2)}
}
@media (pointer:coarse){.dossier-leo summary,.dos-fouiller{min-height:44px}.dos-pied{min-height:55px}}
@container dossier (min-width:560px){
.dos-grille{grid-template-columns:repeat(2,minmax(0,1fr))}
.dos-grille:has(.dos-plus[open]){align-items:start}
.dos-grille>.dos-carte:only-child{grid-column:1/-1;flex-direction:row}
.dos-grille>.dos-carte:only-child>.dos-image{width:38%;aspect-ratio:auto;min-height:170px;border-bottom:0;border-right:1px solid var(--ligne)}
.dos-grande>.dos-image{aspect-ratio:3/1}
.dossier-leo .dos-grande.sans-photo>.dos-image{padding:16px 20px 0}
.dos-grille>.dos-carte.sans-photo:only-child{flex-direction:column}
.dossier-leo .dos-grille>.sans-photo:only-child>.dos-image{width:auto;min-height:0;border:0}
.dos-grande>.dos-corps{padding:17px 20px 14px}
.dos-grande .dos-nom{font-size:22px}
}
@media (prefers-reduced-motion:reduce){.dossier-leo *,.dossier-leo *::before,.dossier-leo *::after{animation:none!important;transition:none!important}.dos-barre::after{inset:0 50% 0 0}}
`;
  function poserStyle() {
    if (!document.head || document.getElementById('css-dossier')) return;
    const s = h('style', '', CSS);
    s.id = 'css-dossier';
    document.head.append(s);
  }

  Object.assign(globalThis, { dossierSur, vueDossier, dossierEnDirect, dossierFinal });
})();
