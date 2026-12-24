// ---------- Léo collègue, étape 2 : des réponses vivantes ----------
// Ce fichier dessine les réponses de Léo comme Claude ou ChatGPT : titres, listes, tableaux, code, liens,
// graphiques, étapes « Je cherche… ✓ », sources en pastilles, barre d'actions, et lecture du flux en direct.
// Règle d'or : le texte vient du cerveau ou du web, donc on construit TOUT avec createElement / textContent.
// Jamais d'écriture HTML brute. Un lien n'est cliquable que s'il commence par http:// ou https://.
(() => {
  const LIMITE = 100000; // au-delà, on coupe : une réponse de chat n'est jamais aussi longue
  const NS = 'http://www.w3.org/2000/svg';
  const CACHE = new WeakMap(); // conteneur → blocs déjà dessinés (on ne redessine que ce qui change)
  const nf = n => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });

  function h(tag, classe, texte) {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texte != null) n.textContent = texte;
    return n;
  }
  function s(tag, attrs, texte) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, String(attrs[k]));
    if (texte != null) n.textContent = texte;
    return n;
  }
  // Seuls http et https passent ; tout le reste (javascript:, data:, file:…) est refusé.
  function lienSur(u) {
    if (typeof u !== 'string') return null;
    const t = u.trim();
    if (!/^https?:\/\//i.test(t)) return null;
    try { const x = new URL(t); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; }
  }
  function lienExterne(href, classe) {
    const a = h('a', classe);
    a.setAttribute('href', href);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
    return a;
  }
  function boutonCopier(lire, libelle = 'Copier') {
    const b = h('button', 'btn-copier', libelle);
    b.setAttribute('type', 'button');
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(lire()); b.textContent = 'Copié ✓'; }
      catch { b.textContent = 'Copie impossible'; }
      setTimeout(() => { b.textContent = libelle; }, 1800);
    };
    return b;
  }

  // ================= Markdown : découpage en blocs =================
  const RE_FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/;
  const RE_TITRE = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
  const RE_HR = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
  const RE_LISTE = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
  const RE_CITATION = /^ {0,3}>\s?(.*)$/;
  const RE_SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  const retrait = l => l.match(/^\s*/)[0].replace(/\t/g, '    ').length;
  const estTableau = (l, suivante) => l.includes('|') && suivante != null && suivante.includes('|') && RE_SEP.test(suivante);
  const debutDeBloc = l => RE_FENCE.test(l) || RE_TITRE.test(l) || RE_HR.test(l) || RE_CITATION.test(l) || RE_LISTE.test(l);
  function cellules(l) {
    let t = l.trim();
    if (t.startsWith('|')) t = t.slice(1);
    if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
    return t.split(/(?<!\\)\|/).slice(0, 20).map(c => c.trim().replace(/\\\|/g, '|'));
  }
  function finDeFence(l, marque) {
    const t = l.trim();
    return retrait(l) <= 3 && t.length >= marque.length && t[0] === marque[0] && [...t].every(c => c === marque[0]);
  }

  function analyser(lignes, prof = 0) {
    const out = [];
    let i = 0;
    while (i < lignes.length) {
      const l = lignes[i];
      if (!l.trim()) { i++; continue; }
      let m;
      if ((m = l.match(RE_FENCE))) {
        const debut = i, marque = m[1], corps = [];
        let ferme = false;
        for (i++; i < lignes.length; i++) { if (finDeFence(lignes[i], marque)) { ferme = true; i++; break; } corps.push(lignes[i]); }
        out.push({ type: 'code', lang: m[2].toLowerCase().slice(0, 20), code: corps.join('\n'), ferme, src: lignes.slice(debut, i).join('\n') });
        continue;
      }
      if ((m = l.match(RE_TITRE))) { out.push({ type: 'titre', niveau: m[1].length, texte: m[2], src: l }); i++; continue; }
      if (RE_HR.test(l)) { out.push({ type: 'hr', src: l }); i++; continue; }
      if (estTableau(l, lignes[i + 1])) {
        const debut = i, entete = cellules(l);
        const aligns = cellules(lignes[i + 1]).map(c => /^:-+:$/.test(c) ? 'centre' : /-:$/.test(c) ? 'droite' : '');
        const rangs = [];
        for (i += 2; i < lignes.length && lignes[i].trim() && lignes[i].includes('|') && rangs.length < 200; i++) rangs.push(cellules(lignes[i]));
        out.push({ type: 'tableau', entete, aligns, rangs, src: lignes.slice(debut, i).join('\n') });
        continue;
      }
      if (RE_CITATION.test(l) && prof < 6) {
        const debut = i, dedans = [];
        while (i < lignes.length && RE_CITATION.test(lignes[i])) { dedans.push(lignes[i].match(RE_CITATION)[1]); i++; }
        out.push({ type: 'citation', enfants: analyser(dedans, prof + 1), src: lignes.slice(debut, i).join('\n') });
        continue;
      }
      if ((m = l.match(RE_LISTE)) && prof < 6) {
        const debut = i, ordonnee = /\d/.test(m[2]), base = retrait(l), items = [];
        const depart = ordonnee ? parseInt(m[2], 10) : 1;
        while (i < lignes.length) {
          const x = lignes[i], mm = x.match(RE_LISTE);
          if (mm && retrait(x) <= base + 1) {
            if (/\d/.test(mm[2]) !== ordonnee) break; // autre sorte de liste : nouveau bloc
            items.push([mm[3]]); i++; continue;
          }
          if (!x.trim()) {
            let k = i + 1;
            while (k < lignes.length && !lignes[k].trim()) k++;
            const nx = lignes[k], nm = nx != null && nx.match(RE_LISTE);
            if (nx != null && ((nm && retrait(nx) <= base + 1 && /\d/.test(nm[2]) === ordonnee) || retrait(nx) > base + 1)) { items[items.length - 1].push(''); i++; continue; }
            break;
          }
          const r = retrait(x);
          if (r > base) { items[items.length - 1].push(x.replace(/\t/g, '    ').slice(Math.min(r, base + 4))); i++; continue; }
          if (!debutDeBloc(x) && !estTableau(x, lignes[i + 1])) { items[items.length - 1].push(x); i++; continue; } // suite paresseuse
          break;
        }
        out.push({ type: 'liste', ordonnee, depart, items: items.map(it => analyser(it, prof + 1)), src: lignes.slice(debut, i).join('\n') });
        continue;
      }
      const debut = i, para = [l];
      for (i++; i < lignes.length; i++) {
        const x = lignes[i];
        if (!x.trim() || debutDeBloc(x) || estTableau(x, lignes[i + 1])) break;
        para.push(x);
      }
      out.push({ type: 'para', texte: para.join('\n'), src: lignes.slice(debut, i).join('\n') });
    }
    return out;
  }

  // ================= Markdown : le texte dans une ligne =================
  // 1 `code` · 3-4 [texte](lien) · 5 renvoi [n] · 6 adresse nue · 7-8 **gras** · 9 ~~barré~~ · 10-11 *italique* · 12 \échappé
  // Lecteur en un seul passage (temps linéaire) : il rend les mêmes groupes qu'une grosse expression régulière,
  // mais sans retour arrière catastrophique. Avant, « *a » répété 20 000 fois bloquait la page 1,5 s, car chaque
  // « * » sans fermeture relisait tout le reste du texte. Ici, le prochain fermant valide de chaque marque
  // (**, __, ~~, *, _, `) est calculé une seule fois, de droite à gauche.
  const RE_LIEN = /\[([^\[\]\n]{1,300})\]\(\s*<?((?:[^\s()<>]|\([^\s()<>]*\)){1,2048})>?\s*\)/y;
  const RE_RENVOI = /\[(\d{1,2})\]/y;
  const RE_URL = /https?:\/\/[^\s<>"'`()\[\]]{2,2048}/y;
  const RE_ECHAPPE = /\\([\\`*_{}\[\]()#+\-.!|~>])/y;
  const espace = c => /\s/.test(c);
  const motif = c => /[\p{L}\p{N}]/u.test(c || '');

  function lecteurEnLigne(t) {
    const n = t.length, proch = {};
    // fermant[q] = premier q' >= q où la marque peut fermer (-1 : aucun) ; calculé à la demande, une fois.
    const fermant = (cle, ok) => {
      if (!proch[cle]) { const a = new Int32Array(n + 2).fill(-1); for (let q = n - 1; q >= 0; q--) a[q] = ok(q) ? q : a[q + 1]; proch[cle] = a; }
      return proch[cle];
    };
    const double = c => q => t[q] === c && t[q + 1] === c && q > 0 && !espace(t[q - 1]);
    const simple = c => q => t[q] === c && q > 0 && !espace(t[q - 1]) && t[q - 1] !== '\\';
    let runs = null; // suites de ` : longueur → débuts (croissants)
    const suites = () => {
      if (runs) return runs;
      runs = new Map();
      for (let q = 0; q < n;) { if (t[q] !== '`') { q++; continue; } let f = q; while (t[f] === '`') f++; const L = f - q; if (!runs.has(L)) runs.set(L, []); runs.get(L).push(q); q = f; }
      return runs;
    };
    const groupe = (i, tout, g) => { const m = [tout]; m.index = i; Object.assign(m, g); return m; };
    const colle = (re, i) => { re.lastIndex = i; return re.exec(t); };
    function code(i) {
      let f = i; while (t[f] === '`') f++;
      const L = f - i;
      if (f >= n) return null;
      const l = suites().get(L);
      if (!l) return null;
      let a = 0, b = l.length; // premier début >= f + 1 (au moins un caractère dedans)
      while (a < b) { const c = (a + b) >> 1; if (l[c] < f + 1) a = c + 1; else b = c; }
      if (a >= l.length) return null;
      const c = l[a];
      return groupe(i, t.slice(i, c + L), { 1: t.slice(i, f), 2: t.slice(f, c) });
    }
    function gras(i) {
      const d = t.slice(i, i + 2);
      if ((d !== '**' && d !== '__') || i + 2 >= n || espace(t[i + 2])) return null;
      const q = fermant(d, double(d[0]))[i + 3];
      return q < 0 ? null : groupe(i, t.slice(i, q + 2), { 7: d, 8: t.slice(i + 2, q) });
    }
    function barre(i) {
      if (t[i + 1] !== '~' || i + 2 >= n || espace(t[i + 2])) return null;
      const q = fermant('~~', double('~'))[i + 3];
      return q < 0 ? null : groupe(i, t.slice(i, q + 2), { 9: t.slice(i + 2, q) });
    }
    function italique(i) {
      const c = t[i], s = t[i + 1];
      if (i + 1 >= n || espace(s) || s === '*' || s === '_') return null;
      const q = fermant(c, simple(c))[i + 2];
      return q < 0 ? null : groupe(i, t.slice(i, q + 1), { 10: c, 11: t.slice(i + 1, q) });
    }
    return {
      lastIndex: 0,
      exec() {
        for (let i = this.lastIndex; i < n; i++) {
          const c = t[i];
          let m = null, x;
          if (c === '`') m = code(i);
          else if (c === '[') {
            if ((x = colle(RE_LIEN, i))) m = groupe(i, x[0], { 3: x[1], 4: x[2] });
            else if ((x = colle(RE_RENVOI, i))) m = groupe(i, x[0], { 5: x[1] });
          } else if (c === 'h') { if ((x = colle(RE_URL, i))) m = groupe(i, x[0], { 6: x[0] }); }
          else if (c === '*' || c === '_') m = gras(i) || italique(i);
          else if (c === '~') m = barre(i);
          else if (c === '\\') { if ((x = colle(RE_ECHAPPE, i))) m = groupe(i, x[0], { 12: x[1] }); }
          else if (c === '\n') m = groupe(i, '\n', {});
          if (m) { this.lastIndex = i + m[0].length; return m; }
        }
        this.lastIndex = n;
        return null;
      },
    };
  }

  function enLigne(texte, parent, prof = 0) {
    if (prof > 6) { parent.append(document.createTextNode(texte)); return; }
    const re = lecteurEnLigne(texte);
    let pos = 0, m;
    const texteBrut = t => { if (t) parent.append(document.createTextNode(t)); };
    while ((m = re.exec(texte))) {
      const avant = texte[m.index - 1], apres = texte[m.index + m[0].length];
      // _italique_ ou __gras__ collés à un mot (nom_de_fichier) : on laisse le texte tel quel
      if ((m[7] === '__' || m[10] === '_') && (motif(avant) || motif(apres))) { re.lastIndex = m.index + 1; continue; }
      texteBrut(texte.slice(pos, m.index));
      pos = m.index + m[0].length;
      if (m[0] === '\n') parent.append(document.createElement('br'));
      else if (m[1]) parent.append(h('code', '', m[2].replace(/^ (.+) $/, '$1')));
      else if (m[3] != null) {
        const href = lienSur(m[4]);
        if (href) { const a = lienExterne(href); a.setAttribute('title', href); enLigne(m[3], a, prof + 1); parent.append(a); }
        else enLigne(m[3], parent, prof + 1); // lien douteux : on garde seulement le texte
      } else if (m[5]) {
        const r = h('span', 'renvoi', '[' + m[5] + ']');
        r.dataset.n = m[5];
        parent.append(r);
      } else if (m[6]) {
        let u = m[6];
        const queue = u.match(/[.,;:!?»'"]+$/);
        if (queue) { u = u.slice(0, -queue[0].length); pos -= queue[0].length; re.lastIndex = pos; }
        const href = lienSur(u);
        if (href) { const a = lienExterne(href); a.textContent = u; parent.append(a); } else texteBrut(u);
      } else if (m[7]) { const b = h('strong'); enLigne(m[8], b, prof + 1); parent.append(b); }
      else if (m[9] != null) { const b = h('del'); enLigne(m[9], b, prof + 1); parent.append(b); }
      else if (m[10]) { const b = h('em'); enLigne(m[11], b, prof + 1); parent.append(b); }
      else if (m[12]) texteBrut(m[12]);
    }
    texteBrut(texte.slice(pos));
  }

  // ================= Markdown : dessin des blocs =================
  function blocCode(b) {
    const z = h('div', 'code-md');
    const tete = h('div', 'code-tete');
    tete.append(h('span', '', b.lang || 'code'), boutonCopier(() => b.code));
    const pre = h('pre');
    pre.append(h('code', '', b.code));
    z.append(tete, pre);
    return z;
  }
  function dessiner(b, opts, prof = 0) {
    switch (b.type) {
      case 'titre': { const n = h('h' + Math.min(6, b.niveau + 2)); enLigne(b.texte, n); return n; }
      case 'hr': return h('hr');
      case 'para': { const p = h('p'); enLigne(b.texte, p); return p; }
      case 'citation': { const q = h('blockquote'); for (const e of b.enfants) q.append(dessiner(e, opts, prof + 1)); return q; }
      case 'liste': {
        const l = h(b.ordonnee ? 'ol' : 'ul');
        if (b.ordonnee && b.depart !== 1) l.setAttribute('start', String(b.depart));
        for (const it of b.items) {
          const li = h('li');
          it.forEach((e, k) => {
            if (e.type === 'para' && (k === 0 || it.length <= 2) && it.filter(x => x.type === 'para').length === 1) {
              const t = e.texte.match(/^\[( |x|X)\]\s+([\s\S]*)$/); // case à cocher (lecture seule)
              if (t) { li.classList.add('tache'); li.append(h('span', 'case', t[1] === ' ' ? '☐ ' : '☑ ')); enLigne(t[2], li); }
              else enLigne(e.texte, li);
            } else li.append(dessiner(e, opts, prof + 1));
          });
          l.append(li);
        }
        return l;
      }
      case 'tableau': {
        const z = h('div', 'tableau-md');
        z.setAttribute('role', 'region'); z.setAttribute('aria-label', 'Tableau'); z.setAttribute('tabindex', '0');
        const t = h('table'), th = h('thead'), tr = h('tr'), tb = h('tbody');
        const cl = k => b.aligns[k] ? 'a-' + b.aligns[k] : '';
        b.entete.forEach((c, k) => { const x = h('th', cl(k)); x.setAttribute('scope', 'col'); enLigne(c, x); tr.append(x); });
        th.append(tr);
        for (const r of b.rangs) {
          const ligne = h('tr');
          for (let k = 0; k < b.entete.length; k++) { const x = h('td', cl(k)); enLigne(r[k] || '', x); ligne.append(x); }
          tb.append(ligne);
        }
        t.append(th, tb); z.append(t);
        return z;
      }
      case 'code': {
        if (b.lang === 'graphique') {
          let donnees = null;
          try { donnees = JSON.parse(b.code); } catch { donnees = null; }
          const g = donnees && graphiqueSVG(donnees);
          if (g) return g;
          if (!b.ferme && opts.enDirect) return h('div', 'graphique-attente', 'Je dessine le graphique…');
        }
        return blocCode(b);
      }
    }
    return h('p', '', b.src);
  }

  // Dessine `texte` dans `conteneur`. On peut le rappeler sur un texte qui grossit : les blocs déjà finis
  // sont gardés tels quels (pas de clignotement), seul le dernier bloc est redessiné.
  function rendreMarkdown(texte, conteneur, opts = {}) {
    const src = String(texte ?? '').replace(/\r\n?/g, '\n').slice(0, LIMITE);
    const blocs = analyser(src.split('\n'));
    const avant = CACHE.get(conteneur) || [];
    const apres = blocs.map((b, i) => {
      const cle = b.type + '\u0000' + b.src + (opts.enDirect && b.type === 'code' && !b.ferme ? '\u0000direct' : '');
      return avant[i] && avant[i].cle === cle ? avant[i] : { cle, noeud: dessiner(b, opts) };
    });
    conteneur.classList.add('md');
    const enfants = [...conteneur.childNodes];
    const memes = enfants.length === avant.length && enfants.every((n, i) => n === avant[i].noeud);
    if (!memes) conteneur.replaceChildren(...apres.map(x => x.noeud));
    else {
      apres.forEach((x, i) => { if (enfants[i] !== x.noeud) { if (enfants[i]) conteneur.replaceChild(x.noeud, enfants[i]); else conteneur.appendChild(x.noeud); } });
      for (let k = apres.length; k < enfants.length; k++) conteneur.removeChild(enfants[k]);
    }
    CACHE.set(conteneur, apres);
    return conteneur;
  }

  // Le texte en direct : on garde tout, on redessine au plus une fois par image (requestAnimationFrame).
  function rendreEnDirect(conteneur, apres) {
    let texte = '', prevu = false, fini = false;
    const planifier = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(f, 16);
    const peindre = () => { prevu = false; if (fini) return; rendreMarkdown(texte, conteneur, { enDirect: true }); if (apres) apres(); };
    return {
      ajouter(m) { texte += String(m ?? ''); if (!prevu) { prevu = true; planifier(peindre); } },
      get texte() { return texte; },
      // « efface » du serveur : le cerveau recommence, on repart d'une bulle vide.
      vider() { texte = ''; if (!prevu) { prevu = true; planifier(peindre); } },
      terminer(final) { fini = true; rendreMarkdown(final ?? texte, conteneur); if (apres) apres(); },
    };
  }

  // ================= Graphiques SVG faits main =================
  // ```graphique {"type":"barres"|"courbe"|"anneau","titre":"…","valeurs":[{"nom":"…","valeur":12}]}
  // Seulement des nombres : tout le reste est coupé et posé en textContent.
  function donneesGraphique(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    if (!['barres', 'courbe', 'anneau'].includes(o.type)) return null;
    if (!Array.isArray(o.valeurs) || !o.valeurs.length || o.valeurs.length > 24) return null;
    const valeurs = [];
    for (const v of o.valeurs) {
      if (!v || typeof v !== 'object' || typeof v.valeur !== 'number' || !Number.isFinite(v.valeur) || Math.abs(v.valeur) > 1e15) return null;
      valeurs.push({ nom: String(v.nom ?? '').trim().slice(0, 40) || '—', valeur: v.valeur });
    }
    if (o.type === 'anneau' && (valeurs.some(v => v.valeur < 0) || !valeurs.some(v => v.valeur > 0))) return null;
    return { type: o.type, titre: typeof o.titre === 'string' ? o.titre.trim().slice(0, 100) : '', unite: typeof o.unite === 'string' ? o.unite.trim().slice(0, 12) : '', valeurs };
  }
  const court = (t, n) => (t.length > n ? t.slice(0, Math.max(1, n - 1)) + '…' : t);

  function graphiqueSVG(brut) {
    const d = donneesGraphique(brut);
    if (!d) return null;
    const u = d.unite ? ' ' + d.unite : '';
    const nomType = { barres: 'graphique en barres', courbe: 'courbe', anneau: 'graphique en anneau' }[d.type];
    const resume = (d.titre ? d.titre + ' — ' : '') + nomType + ' : ' + d.valeurs.map(v => v.nom + ' ' + nf(v.valeur) + u).join(', ');
    const W = 360, H = 210;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': resume, class: 'g-svg g-' + d.type });
    svg.append(s('title', {}, resume));
    const n = d.valeurs.length;
    if (d.type === 'anneau') {
      const total = d.valeurs.reduce((a, v) => a + v.valeur, 0), r = 62, C = 2 * Math.PI * r;
      let deja = 0;
      d.valeurs.forEach((v, k) => {
        const part = v.valeur / total, lg = part * C;
        const c = s('circle', { cx: 92, cy: 105, r, class: 'g-part p' + (k % 6), 'stroke-dasharray': `${lg.toFixed(2)} ${(C - lg).toFixed(2)}`, 'stroke-dashoffset': (-deja).toFixed(2), transform: 'rotate(-90 92 105)' });
        c.append(s('title', {}, `${v.nom} : ${nf(v.valeur)}${u} (${nf(part * 100)} %)`));
        svg.append(c);
        deja += lg;
      });
      svg.append(s('text', { x: 92, y: 101, class: 'g-total', 'text-anchor': 'middle' }, nf(total) + u));
      svg.append(s('text', { x: 92, y: 120, class: 'g-nom', 'text-anchor': 'middle' }, 'au total'));
      const pas = Math.min(24, 180 / n);
      d.valeurs.slice(0, 12).forEach((v, k) => {
        const y = 105 - (Math.min(n, 12) * pas) / 2 + k * pas + pas / 2;
        svg.append(s('rect', { x: 182, y: y - 6, width: 12, height: 12, rx: 3, class: 'g-case p' + (k % 6) }));
        svg.append(s('text', { x: 200, y: y + 4, class: 'g-legende' }, court(v.nom, 16) + ' · ' + nf(v.valeur / total * 100) + ' %'));
      });
      return figure(svg, d.titre);
    }
    const haut = 26, bas = 34, gauche = 10, droite = 10, hP = H - haut - bas, lP = W - gauche - droite;
    const vals = d.valeurs.map(v => v.valeur);
    let min = Math.min(0, ...vals), max = Math.max(0, ...vals);
    if (max === min) max = min + 1;
    const y = v => haut + ((max - v) / (max - min)) * hP;
    const pasX = lP / n, maxCar = Math.max(3, Math.floor(pasX / 6.4));
    const montrerNom = k => n <= 10 || k % Math.ceil(n / 10) === 0;
    svg.append(s('line', { x1: gauche, x2: W - droite, y1: y(0).toFixed(1), y2: y(0).toFixed(1), class: 'g-axe' }));
    if (d.type === 'barres') {
      const lb = Math.max(4, pasX * 0.62);
      d.valeurs.forEach((v, k) => {
        const cx = gauche + pasX * k + pasX / 2, y0 = y(0), y1 = y(v.valeur);
        const r = s('rect', { x: (cx - lb / 2).toFixed(1), y: Math.min(y0, y1).toFixed(1), width: lb.toFixed(1), height: Math.max(1, Math.abs(y0 - y1)).toFixed(1), rx: 4, class: 'g-barre' + (v.valeur < 0 ? ' negatif' : '') });
        r.append(s('title', {}, `${v.nom} : ${nf(v.valeur)}${u}`));
        svg.append(r);
        if (n <= 12) svg.append(s('text', { x: cx.toFixed(1), y: (v.valeur < 0 ? y1 + 13 : y1 - 6).toFixed(1), class: 'g-val', 'text-anchor': 'middle' }, nf(v.valeur)));
        if (montrerNom(k)) svg.append(s('text', { x: cx.toFixed(1), y: H - 12, class: 'g-nom', 'text-anchor': 'middle' }, court(v.nom, maxCar)));
      });
    } else {
      const pts = d.valeurs.map((v, k) => [n === 1 ? W / 2 : gauche + 8 + ((lP - 16) * k) / (n - 1), y(v.valeur)]);
      const ligne = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      if (n > 1) svg.append(s('polygon', { points: `${pts[0][0].toFixed(1)},${y(Math.max(min, 0)).toFixed(1)} ${ligne} ${pts[n - 1][0].toFixed(1)},${y(Math.max(min, 0)).toFixed(1)}`, class: 'g-aire' }));
      svg.append(s('polyline', { points: ligne, class: 'g-ligne', fill: 'none' }));
      d.valeurs.forEach((v, k) => {
        const [px, py] = pts[k];
        const c = s('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: 4, class: 'g-point' });
        c.append(s('title', {}, `${v.nom} : ${nf(v.valeur)}${u}`));
        svg.append(c);
        if (n <= 8 || k === n - 1) svg.append(s('text', { x: px.toFixed(1), y: (py - 9).toFixed(1), class: 'g-val', 'text-anchor': 'middle' }, nf(v.valeur)));
        if (montrerNom(k)) svg.append(s('text', { x: px.toFixed(1), y: H - 12, class: 'g-nom', 'text-anchor': 'middle' }, court(v.nom, maxCar)));
      });
    }
    return figure(svg, d.titre);
  }
  function figure(svg, titre) {
    const f = h('figure', 'graphique-md');
    f.append(svg);
    if (titre) f.append(h('figcaption', '', titre));
    return f;
  }

  // ================= Étapes repliables (« Je cherche sur le web… ✓ ») =================
  let numeroEtapes = 0;
  function blocEtapes() {
    const z = h('div', 'etapes-leo');
    z.hidden = true;
    const id = 'etapes-leo-' + (++numeroEtapes);
    const tete = h('button', 'etapes-tete');
    tete.setAttribute('type', 'button');
    tete.setAttribute('aria-expanded', 'true');
    tete.setAttribute('aria-controls', id);
    const rond = h('span', 'etapes-rond');
    rond.setAttribute('aria-hidden', 'true');
    const resume = h('span', 'etapes-resume');
    const fleche = h('span', 'etapes-fleche', '›');
    fleche.setAttribute('aria-hidden', 'true');
    tete.append(rond, resume, fleche);
    const liste = h('ol', 'etapes-liste');
    liste.id = id;
    z.append(tete, liste);
    const etapes = [];
    let replie = false;
    const enCours = () => etapes.find(e => e.etat === 'en-cours');
    function maj() {
      const c = enCours(), n = etapes.length;
      z.classList.toggle('actif', !!c);
      z.classList.toggle('replie', replie);
      tete.setAttribute('aria-expanded', String(!replie));
      liste.hidden = replie;
      resume.textContent = replie || !c ? n + (n > 1 ? ' étapes' : ' étape') + (c ? ' · ' + c.texte : ' ✓') : c.texte;
      for (const e of etapes) {
        e.li.className = 'etape ' + e.etat;
        e.t.textContent = e.texte;
        e.vh.textContent = e.etat === 'fait' ? ' (fait)' : ' (en cours)';
      }
    }
    function nouvelle(texte, etat) {
      const li = h('li'), marque = h('span', 'etape-marque'), t = h('span', 'etape-texte'), vh = h('span', 'vh');
      marque.setAttribute('aria-hidden', 'true');
      li.append(marque, t, vh);
      liste.append(li);
      etapes.push({ texte, etat, li, t, vh });
    }
    function ajouter(e) {
      const texte = String(e?.texte ?? '').trim().slice(0, 160);
      const etat = e?.etat === 'fait' ? 'fait' : 'en-cours';
      if (!texte) return;
      z.hidden = false;
      const c = enCours();
      if (etat === 'fait' && c) { c.etat = 'fait'; c.texte = texte; }
      else { if (c) c.etat = 'fait'; nouvelle(texte, etat); }
      maj();
    }
    function basculer(oui) { replie = !!oui; maj(); }
    tete.onclick = () => basculer(!replie);
    return {
      noeud: z, ajouter,
      replier: () => basculer(true),
      ouvrir: () => basculer(false),
      terminer() { for (const e of etapes) e.etat = 'fait'; replie = true; maj(); },
      get nombre() { return etapes.length; },
      get replie() { return replie; },
    };
  }

  // ================= Sources en pastilles numérotées =================
  // `l` vient de sourcesSures() (tableau.html) : protocole déjà revérifié ; on le revérifie quand même.
  function pastillesSources(l) {
    const z = h('div', 'pastilles-leo');
    z.setAttribute('role', 'note');
    z.setAttribute('aria-label', 'Sources vérifiées');
    z.append(h('p', 'titre', 'Sources vérifiées'));
    const ul = h('ul');
    for (const x of Array.isArray(l) ? l : []) {
      const href = lienSur(x && x.url);
      if (!href) continue;
      const titre = String(x.titre || x.site || '').slice(0, 140), site = String(x.site || '').slice(0, 60);
      const a = lienExterne(href, 'pastille');
      a.setAttribute('aria-label', `Source ${x.n} : ${titre} (${site})`);
      a.append(h('span', 'p-num', String(x.n)));
      const im = typeof x.image === 'string' ? lienSur(x.image) : null;
      if (im && im.startsWith('https:')) {
        const jeton = typeof JETON === 'string' ? JETON : '';
        const img = h('img', 'apercu');
        img.setAttribute('alt', '');
        img.setAttribute('loading', 'lazy');
        img.setAttribute('decoding', 'async');
        img.setAttribute('referrerpolicy', 'no-referrer');
        img.onerror = () => img.remove();
        img.setAttribute('src', `/api/apercu?j=${encodeURIComponent(jeton)}&u=${encodeURIComponent(im)}`);
        a.append(img);
      }
      a.append(h('span', 'p-site', site), h('span', 'p-titre', titre));
      const bulle = h('span', 'p-bulle', titre + (site ? ' — ' + site : ''));
      bulle.setAttribute('aria-hidden', 'true');
      a.append(bulle);
      const li = h('li');
      li.append(a);
      ul.append(li);
    }
    z.append(ul);
    return z;
  }
  function parcourir(n, f) { for (const c of [...(n.childNodes || [])]) { f(c); parcourir(c, f); } }
  // Les renvois [n] d'une bulle markdown deviennent des liens vers la même source (ou restent du texte).
  function relierRenvoisMd(b, par) {
    const cibles = [];
    parcourir(b, c => { if (c.classList && c.classList.contains('renvoi') && c.dataset && c.dataset.n && c.tagName !== 'A') cibles.push(c); });
    for (const c of cibles) {
      const x = par.get(String(c.dataset.n)), href = x && lienSur(x.url);
      if (!href) continue;
      const a = lienExterne(href, 'renvoi');
      a.textContent = '[' + c.dataset.n + ']';
      a.setAttribute('title', String(x.titre || '').slice(0, 140));
      a.setAttribute('aria-label', 'Source ' + c.dataset.n + ' : ' + String(x.titre || '').slice(0, 140));
      c.parentNode.replaceChild(a, c);
    }
  }

  // ================= Barre d'actions sous une réponse =================
  function barreActions(texte) {
    const z = h('div', 'actions-leo');
    z.setAttribute('role', 'group');
    z.setAttribute('aria-label', 'Actions sur la réponse');
    const t = String(texte ?? '');
    if (t.trim().length >= 40) { const b = boutonCopier(() => t); b.setAttribute('aria-label', 'Copier la réponse'); b.classList.add('action'); z.append(b); }
    return z;
  }

  // ================= Lecture d'un flux text/event-stream =================
  // Lit `lecteur` (response.body.getReader()) et appelle surEvenement(nom, data) pour chaque événement complet.
  // Les paquets peuvent couper une ligne ou un caractère en deux ; les lignes « : ping » sont ignorées.
  // surEvenement peut rendre false pour arrêter la lecture.
  async function lireFluxSSE(lecteur, surEvenement) {
    const dec = new TextDecoder();
    let tampon = '', nb = 0, stop = false;
    const traiter = bloc => {
      let ev = 'message';
      const data = [];
      for (const ligne of bloc.split('\n')) {
        if (!ligne || ligne[0] === ':') continue;
        const k = ligne.indexOf(':');
        const champ = k < 0 ? ligne : ligne.slice(0, k);
        let val = k < 0 ? '' : ligne.slice(k + 1);
        if (val[0] === ' ') val = val.slice(1);
        if (champ === 'event') ev = val;
        else if (champ === 'data') data.push(val);
      }
      if (!data.length) return;
      nb++;
      if (surEvenement(ev, data.join('\n')) === false) stop = true;
    };
    const decouper = () => {
      let i;
      while (!stop && (i = tampon.indexOf('\n\n')) >= 0) { traiter(tampon.slice(0, i)); tampon = tampon.slice(i + 2); }
    };
    while (!stop) {
      const { done, value } = await lecteur.read();
      if (done) break;
      let t = tampon + dec.decode(value, { stream: true });
      let garde = '';
      if (t.endsWith('\r')) { garde = '\r'; t = t.slice(0, -1); }
      tampon = t.replace(/\r\n?/g, '\n');
      decouper();
      tampon += garde;
    }
    if (stop) { try { await lecteur.cancel?.(); } catch { /* déjà fermé */ } return nb; }
    tampon = (tampon + dec.decode()).replace(/\r\n?/g, '\n');
    decouper();
    if (!stop && tampon.trim()) traiter(tampon);
    return nb;
  }

  Object.assign(globalThis, { rendreMarkdown, rendreEnDirect, graphiqueSVG, blocEtapes, pastillesSources, relierRenvoisMd, barreActions, lireFluxSSE, lienSurRendu: lienSur });
})();
