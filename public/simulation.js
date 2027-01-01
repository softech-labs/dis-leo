// La simulation « fortune » : un personnage inventé, Noé, et son argent, année après année. Tout est calculé ici, jamais par un cerveau.
// PUR : ni page, ni réseau, ni hasard caché. Mêmes hypothèses + même graine = mêmes nombres, sur le PC comme dans la page (les curseurs).
// Comment : on tire une année RÉELLE au sort (toutes ses colonnes ensemble : quand les actions chutent, on garde ce qu'ont fait les obligations la même année),
// on répartit à nouveau, on retire les frais, les dépenses et la hausse des prix. 1 500 vies ; on montre la mauvaise (1 sur 10 finit plus bas),
// celle du milieu et la bonne (1 sur 10 finit plus haut). Ce que cela ne dit pas : l'avenir, ni un autre pays que les États-Unis.
// - ANNEES, SOURCES                    : les années et les pages lues, avec leur numéro.
// - argentCourt(n, devise)             : « 5,96 milliards $ » (à l'écran) ; argentDit : « 5,96 milliards de dollars » (à voix haute).
// - calculer(hypotheses, graine)       : tous les nombres.     - scenes(sim) : le film, écrit avec ces nombres.
// - changer(sim, id, valeur)           : une autre simulation, avec cette valeur bornée et le reste accordé (les parts font toujours 100).
(() => {
  'use strict';
  const { min, max, round, floor, pow, log10, ceil, abs } = Math, borner = (v, a, b) => min(max(v, a), b);

  // ---------- Les années ----------
  // [année, actions dividendes compris, bons à 3 mois, obligations d'État 10 ans, immobilier, or, hausse des prix], en %. États-Unis.
  // Tableau d'Aswath Damodaran (NYU Stern), histretSP.html lu le 30 déc. 2026 ; hausse des prix : histret.html (1928-2022), puis l'indice des prix de
  // décembre à décembre (306,746 ; 315,605 ; 324,054). Contrôlé année par année avec l'autre moitié du tableau (« valeur de 100 $ ») : un seul écart,
  // obligations 2025 (7,80 % écrit, 8,29 % d'après les valeurs) ; on garde le 7,80 % écrit, le plus prudent.
  const ANNEES = [
    [1928,43.81,3.08,0.84,1.49,0.1,-1.16], [1929,-8.3,3.16,4.2,-2.06,-0.15,0.58], [1930,-25.12,4.55,4.54,-4.3,0.1,-6.4], [1931,-43.84,2.31,-2.56,-8.15,-17.38,-9.32], [1932,-8.64,1.07,8.79,-10.47,21.28,-10.27], [1933,49.98,0.96,1.86,-3.81,27.26,0.76], [1934,-1.19,0.28,7.96,2.91,31.75,1.52],
    [1935,46.74,0.17,4.47,9.77,0.43,2.99], [1936,31.94,0.17,5.02,3.22,0.09,1.45], [1937,-35.34,0.28,1.38,2.56,-0.23,2.86], [1938,29.28,0.07,4.21,-0.87,0.17,-2.78], [1939,-1.1,0.05,4.41,-1.3,-1.23,0], [1940,-10.67,0.04,5.4,3.31,-1.66,0.71], [1941,-12.77,0.13,-2.02,-8.38,0,9.93],
    [1942,19.17,0.34,2.29,3.33,0,9.03], [1943,25.06,0.38,2.49,11.45,0,2.96], [1944,19.03,0.38,2.58,16.58,0,2.3], [1945,35.82,0.38,3.8,11.78,2.54,2.25], [1946,-8.43,0.38,3.13,24.1,0,18.13], [1947,5.2,0.6,0.92,21.26,0,8.84], [1948,5.7,1.05,1.95,2.06,0,2.73],
    [1949,18.3,1.12,4.66,0.09,-8.7,-1.83], [1950,30.81,1.2,0.43,3.64,9.56,5.8], [1951,23.68,1.52,-0.3,6.05,0,5.96], [1952,18.15,1.72,2.27,4.41,-0.35,0.91], [1953,-1.21,1.89,4.14,11.52,0.69,0.6], [1954,52.56,0.94,3.29,0.92,0.57,-0.37], [1955,32.6,1.72,-1.34,0,-0.03,0.37],
    [1956,7.44,2.62,-2.26,0.91,-0.11,2.83], [1957,-10.46,3.22,6.8,2.72,-0.11,3.04], [1958,43.72,1.77,-2.1,0.66,0.43,1.76], [1959,12.06,3.39,-2.65,0.11,0,1.52], [1960,0.34,2.87,11.64,0.77,0.48,1.36], [1961,26.64,2.35,2.06,0.98,-0.06,0.67], [1962,-8.81,2.77,5.69,0.32,-0.06,1.23],
    [1963,22.61,3.16,1.68,2.14,-0.4,1.65], [1964,16.42,3.55,3.73,1.26,0.03,1.2], [1965,12.4,3.95,0.72,1.66,0.06,1.92], [1966,-9.97,4.86,2.91,1.22,0.03,3.36], [1967,23.8,4.29,-1.58,2.32,-0.51,3.28], [1968,10.81,5.34,3.27,4.13,12.47,4.71], [1969,-8.24,6.67,-5.01,6.99,5.01,5.9],
    [1970,3.56,6.39,16.75,8.22,-9.45,5.57], [1971,14.22,4.33,9.79,4.24,16.69,3.27], [1972,18.76,4.06,2.82,2.98,48.78,3.41], [1973,-14.31,7.04,3.66,3.42,72.96,8.94], [1974,-25.9,7.85,1.99,10.07,66.15,12.1], [1975,37,5.79,3.61,6.77,-24.8,7.13], [1976,23.83,4.98,15.98,8.18,-4.1,5.04],
    [1977,-6.98,5.26,1.29,14.65,22.64,6.68], [1978,6.51,7.18,-0.78,15.72,37.01,8.99], [1979,18.52,10.05,0.67,13.74,126.55,13.25], [1980,31.74,11.39,-2.99,7.4,15.19,12.35], [1981,-4.7,14.04,8.2,5.1,-32.6,8.91], [1982,20.42,11.09,32.81,0.56,15.62,3.83], [1983,22.34,8.95,3.2,4.75,-16.8,3.79],
    [1984,6.15,9.92,13.73,4.68,-19.38,4.04], [1985,31.24,7.72,25.71,7.47,6,3.79], [1986,18.49,6.15,24.28,9.61,18.96,1.19], [1987,5.81,5.96,-4.96,7.85,24.53,4.33], [1988,16.54,6.89,8.22,7.22,-15.26,4.41], [1989,31.48,8.39,17.69,4.39,-2.84,4.64], [1990,-3.06,7.75,6.24,-0.69,-3.11,6.25],
    [1991,30.23,5.54,15,-0.17,-8.56,2.98], [1992,7.49,3.51,9.36,0.82,-5.73,2.97], [1993,9.97,3.07,14.21,2.16,17.68,2.81], [1994,1.33,4.37,-8.04,2.52,-2.17,2.6], [1995,37.2,5.66,23.48,1.79,0.98,2.53], [1996,22.68,5.15,1.43,2.43,-4.59,3.38], [1997,33.1,5.2,9.94,4.02,-21.41,1.7],
    [1998,28.34,4.91,14.92,6.44,-0.83,1.61], [1999,20.89,4.78,-8.25,7.68,0.85,2.68], [2000,-9.03,6,16.66,9.29,-5.44,3.44], [2001,-11.85,3.48,5.57,6.68,0.75,1.6], [2002,-21.97,1.64,15.12,9.56,25.57,2.48], [2003,28.36,1.03,0.38,9.81,19.89,2.04], [2004,10.74,1.4,4.49,13.64,4.65,3.34],
    [2005,4.83,3.22,2.87,13.51,17.77,3.34], [2006,15.61,4.85,1.96,1.73,23.2,2.52], [2007,5.48,4.48,10.21,-5.4,31.92,4.11], [2008,-36.55,1.4,20.1,-12,4.32,-0.02], [2009,25.94,0.15,-11.12,-3.85,25.04,2.81], [2010,14.82,0.14,8.46,-4.12,29.24,1.44], [2011,2.1,0.05,16.04,-3.89,12.02,3.06],
    [2012,15.89,0.09,2.97,6.44,5.68,1.76], [2013,32.15,0.06,-9.1,10.72,-27.61,1.51], [2014,13.52,0.03,10.75,4.5,0.12,0.65], [2015,1.38,0.05,1.28,5.19,-12.11,0.64], [2016,11.77,0.32,0.69,5.31,8.1,2.05], [2017,21.61,0.95,2.8,6.21,12.66,2.13], [2018,-4.23,1.97,-0.02,4.52,-0.93,2],
    [2019,31.21,2.11,9.64,3.69,19.08,2.31], [2020,18.02,0.36,11.33,10.43,24.17,1.32], [2021,28.47,0.04,-4.42,18.86,-3.75,7.19], [2022,-18.04,2.09,-17.83,5.65,0.55,6.44], [2023,26.06,5.28,3.88,5.68,13.26,3.35], [2024,24.88,5.18,-1.64,3.96,25.96,2.89], [2025,17.78,4.21,7.8,1.58,66.22,2.68],
  ];
  const SOURCES = [
    [1, 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/histretSP.html', 'Ce qu’ont rapporté actions, obligations, immobilier et or depuis 1928', 'NYU Stern (Damodaran)'],
    [2, 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/histret.html', 'La hausse des prix aux États-Unis, année par année', 'NYU Stern (Damodaran)'],
    [3, 'https://carta.com/data/founder-ownership-2026-full-report', 'La part des fondateurs à chaque tour d’investisseurs, 2026', 'Carta'],
    [4, 'https://angelcapitalassociation.org/blog/the-startup-class-of-2018-where-are-they-now/', 'Les jeunes pousses de 2018 : que sont-elles devenues ?', 'Angel Capital Association (Carta)'],
    [5, 'https://www.irs.gov/taxtopics/tc409', 'L’impôt sur les gains de vente (20 %)', 'IRS, le fisc américain'],
    [6, 'https://www.irs.gov/taxtopics/tc559', 'L’impôt de 3,8 % sur les revenus de placements', 'IRS, le fisc américain'],
    [7, 'https://www.impots.gouv.fr/particulier/questions/jai-realise-une-plus-value-mobiliere-comment-est-elle-imposee', 'L’impôt sur les gains de vente en France (31,4 %)', 'impots.gouv.fr'],
    [8, 'https://assets.kpmg.com/content/dam/kpmg/ca/pdf/2026/01/ca-combined-top-marginal-tax-rates-for-individuals-2026.pdf', 'Les impôts les plus hauts au Canada en 2026', 'KPMG Canada'],
    [9, 'https://export.agence-adocc.com/fr/fiches-pays/cameroun/environnement-des-affaires', 'L’impôt sur les gains de vente au Cameroun (16,5 %)', 'Agence AD’OCC'],
    [10, 'https://www.finra.org/investors/insights/managing-financial-windfall', 'Que faire quand on reçoit une grosse somme', 'FINRA'],
    [11, 'https://www.ubs.com/content/dam/assets/wm/static/gfo/global-family-office-report-en-2026.pdf', 'Où 307 grandes familles mettent leur argent, 2026', 'UBS'],
    [12, 'https://www.ubs.com/content/dam/assets/wm/static/noindex/gfo/docs/gfo-report-2025-final-single-pages.pdf', 'Ce que coûte la gestion d’une grande fortune, 2025', 'UBS'],
    [13, 'https://law.cornell.edu/uscode/text/26/4942', 'La loi américaine sur les fondations (5 % par an)', 'Université Cornell'],
  ].map(([n, url, titre, site]) => ({ n, url, titre, site }));

  // ---------- Écrire l'argent ----------
  const MOT = { $: ['dollar', 'dollars'], '€': ['euro', 'euros'], FCFA: ['franc CFA', 'francs CFA'], '£': ['livre', 'livres'], CHF: ['franc suisse', 'francs suisses'] };
  const chiffres = (v, d = 0) => { const [a, b] = v.toFixed(d).split('.'), c = b?.replace(/0+$/, ''); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (c ? `,${c}` : ''); };
  const trois = v => { if (!(v > 0)) return 0; const p = pow(10, floor(log10(v)) - 2); return p >= 1 ? round(v / p) * p : round(v * pow(10, 2 - floor(log10(v)))) / pow(10, 2 - floor(log10(v))); }; // trois chiffres qui comptent
  function morceaux(n) {
    const v = trois(abs(Number(n) || 0)), signe = n < 0 && v ? '−' : '', u = v >= 1e9 ? [1e9, 'milliard'] : v >= 1e6 ? [1e6, 'million'] : null;
    if (!u) return { t: signe + chiffres(round(v)), un: round(v) < 2 };
    const x = v / u[0]; return { t: `${signe}${chiffres(x, x >= 100 ? 0 : x >= 10 ? 1 : 2)} ${u[1]}${x < 2 ? '' : 's'}`, gros: true };
  }
  const argentCourt = (n, devise = '$') => `${morceaux(n).t} ${devise}`, nombre = n => morceaux(n).t;
  const argentDit = (n, devise = '$') => { const m = morceaux(n), [un, des] = MOT[devise] || [devise, devise]; return `${m.t} ${m.gros ? (/^[aeiou]/.test(des) ? `d’${des}` : `de ${des}`) : m.un ? un : des}`; };
  const pct = v => `${chiffres(v, 1)} %`;

  // ---------- Calculer ----------
  const PARTS = ['actions', 'obligations', 'immobilier', 'or', 'liquide'], COLONNE = [1, 3, 4, 5, 2], VIES = 1500;
  const NOMS = { actions: 'Actions et entreprises', obligations: 'Obligations', immobilier: 'Immobilier', or: 'Or', liquide: 'Liquide' };
  const melange = graine => { let a = graine >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }; // mulberry32
  // Combien vaut 1 un an plus tard, hausse des prix retirée, pour chaque année réelle.
  const croit = (poids, frais = 0) => ANNEES.map(a => (1 + poids.reduce((s, p, j) => s + p * a[COLONNE[j]], 0) / 100) * (1 - frais) / (1 + a[6] / 100));
  const LIQUIDE = [0, 0, 0, 0, 1], TOUT_ACTIONS = [1, 0, 0, 0, 0], KRACH = [1, 2, 3, 4]; // 1929, 1930, 1931, 1932
  const an = (w, R, depense, verse) => max(0, w - depense) * R + verse * (1 + R) / 2; // les dépenses partent au début de l'année, l'épargne arrive tout au long
  function suivre(tirage, duree, { depart, depense = 0, verse = 0, des = 0, attente = 0, poids, frais = 0, don = 0, kDon = -1 }) {
    const place = croit(poids, frais), dort = croit(LIQUIDE), w = new Float64Array(VIES).fill(depart), tri = new Float64Array(VIES), bas = [], milieu = [], haut = [];
    const fondation = don ? new Float64Array(VIES) : null, verseAuxAutres = don ? new Float64Array(VIES) : null, lire = q => tri[floor(q * (VIES - 1))]; let donne = 0;
    const noter = () => { tri.set(w); tri.sort(); bas.push(round(lire(.1))); milieu.push(round(lire(.5))); haut.push(round(lire(.9))); };
    noter();
    for (let k = 0; k < duree; k++) {
      const m = borner(attente - 12 * k, 0, 12) / 12, R = m ? place.map((p, i) => pow(dort[i], m) * pow(p, 1 - m)) : place, v = k >= des ? verse : 0;
      for (let i = 0; i < VIES; i++) {
        const a = tirage[i * duree + k]; w[i] = an(w[i], R[a], depense, v);
        if (fondation && k > kDon - 1) { const p = fondation[i] * .05; verseAuxAutres[i] += p; fondation[i] = (fondation[i] - p) * place[a]; } // au moins 5 % par an
      }
      if (don && k === kDon - 1) { for (let i = 0; i < VIES; i++) { fondation[i] = w[i] * don; w[i] -= fondation[i]; } tri.set(fondation); tri.sort(); donne = round(lire(.5)); }
      noter();
    }
    let distribue = 0; if (don) { tri.set(verseAuxAutres); tri.sort(); distribue = round(lire(.5)); }
    return { bas, milieu, haut, fin: w, donne, distribue };
  }
  const valeurs = h => Object.fromEntries((Array.isArray(h) ? h : []).map(x => [x.id, Number(x.valeur) || 0]));
  const varianteDe = v => ('prixVente' in v ? 'vente' : 'parMois' in v ? 'epargne' : 'gain');
  const deja = new Map(); // les derniers calculs : la page demande scenes() puis calculer() avec les mêmes hypothèses
  function calculer(hypotheses, graine = 1) {
    const v = valeurs(hypotheses), cle = `${graine}|${JSON.stringify(v)}`; if (deja.has(cle)) return deja.get(cle);
    const variante = varianteDe(v), age0 = variante === 'vente' ? v.ageVente : variante === 'gain' ? v.ageGain : v.ageDebut, duree = borner(round(v.ageFin - age0), 5, 90), g = melange(graine);
    // Avant : du prix à ce qui reste vraiment.
    const prix = variante === 'vente' ? v.prixVente : variante === 'gain' ? v.gain : v.depart || 0, brut = round(prix * (variante === 'vente' ? v.part / 100 : 1)), impot = round(brut * (v.impot || 0) / 100), reste = brut - impot, verse = variante === 'epargne' ? v.parMois * 12 : 0;
    // Après : 1 500 vies, les mêmes tirages pour tous les « et si ».
    const somme = PARTS.reduce((s, p) => s + (v[p] || 0), 0) || 1, poids = PARTS.map(p => (v[p] || 0) / somme), frais = (v.frais || 0) / 100, attente = v.attente || 0;
    const tirage = new Uint8Array(VIES * duree); for (let i = 0; i < tirage.length; i++) tirage[i] = floor(g() * ANNEES.length);
    const kDon = min(duree - 1, max(min(15, round(duree * .43)), min(10, floor(duree / 2)) + 1, ceil(attente / 12) + 1)), don = (v.dons || 0) / 100;
    const base = { depart: reste, depense: v.depenses || 0, verse, attente, poids, frais, don, kDon }, r = suivre(tirage, duree, base), dort = suivre(tirage, duree, { ...base, poids: LIQUIDE, frais: 0 });
    // Le krach frappe juste après avoir placé (l'épargnant, lui, à mi-chemin : au début il n'a presque rien à perdre).
    const k0 = variante === 'epargne' ? round(duree / 2) : ceil(attente / 12), avant = r.milieu[k0], traverser = p => { const c = croit(p, frais); return round(KRACH.reduce((w, a) => an(w, c[a], base.depense, verse), avant)); };
    const ages = Array.from({ length: duree + 1 }, (_, k) => age0 + k), fin = r.milieu[duree], total = reste + verse * duree, tard = verse ? min(10, floor(duree / 2)) : 0;
    const objectif = v.objectif || 0, kObjectif = objectif ? r.milieu.findIndex(x => x >= objectif) : -1;
    const out = Object.freeze({ variante, ages, age0, duree, vies: VIES, prix, autres: prix - brut, brut, impot, reste, verse, total, bas: r.bas, milieu: r.milieu, haut: r.haut, liquide: dort.milieu, placer: { k: k0, age: age0 + k0, argent: avant },
      crise: { avant, reparti: traverser(poids), actions: traverser(TOUT_ACTIONS) }, seule: { avant, apres: round(avant * .2), cinq: round(avant * .96) }, don: don ? { k: kDon, age: age0 + kDon, montant: r.donne, distribue: r.distribue } : null,
      ...(tard ? { tard: { ans: tard, milieu: suivre(tirage, duree, { ...base, des: tard }).milieu[duree] } } : {}), ...(objectif ? { objectif, ageObjectif: kObjectif < 0 ? null : age0 + kObjectif, reussis: r.fin.reduce((n, x) => n + (x >= objectif), 0) } : {}),
      moins: r.fin.reduce((n, x) => n + (x < total), 0), resume: { ageDebut: age0, ageFin: age0 + duree, bas: r.bas[duree], milieu: fin, haut: r.haut[duree] } });
    if (deja.size > 5) deja.delete(deja.keys().next().value); deja.set(cle, out); return out;
  }

  // ---------- Changer une hypothèse ----------
  const TAUX_DEPENSES = { vente: .005, gain: .03 };
  // Les bornes qui dépendent d'une autre valeur (on ne vend pas avant d'avoir créé), et les dépenses choisies par l'équipe, qui suivent la fortune.
  function accorder(hypotheses) {
    const l = hypotheses.map(h => ({ ...h })), de = id => l.find(h => h.id === id), poser = (h, a, b) => { if (!h) return; h.min = a; h.max = max(a, b); h.valeur = borner(h.valeur, h.min, h.max); };
    const debut = de('ageVente') || de('ageGain') || de('ageDebut'), creation = de('ageCreation'), fin = de('ageFin');
    if (debut) debut.valeur = borner(debut.valeur, creation ? 13 : 5, 80);
    if (creation) poser(creation, 12, debut.valeur - 1); if (fin) poser(fin, debut.valeur + 5, 100); if (debut) poser(debut, creation ? creation.valeur + 1 : 5, min(80, fin.valeur - 5));
    const dep = de('depenses'); if (dep) { const v = valeurs(l), vente = 'prixVente' in v, reste = (vente ? v.prixVente * v.part / 100 : v.gain) * (1 - v.impot / 100); if (dep.origine !== 'toi') dep.valeur = trois(reste * TAUX_DEPENSES[vente ? 'vente' : 'gain']); dep.min = 0; dep.max = max(dep.valeur, trois(reste * .2)); dep.pas = max(1, pow(10, floor(log10(max(1, dep.max))) - 2)); }
    return l;
  }
  // Les cinq parts font 100 : celle que tu bouges reste, les autres bougent en proportion.
  function repartir(l, id, valeur) {
    const h = l.find(x => x.id === id), autres = l.filter(x => PARTS.includes(x.id) && x !== h), v = borner(round(valeur * 10) / 10, 0, 100), s = autres.reduce((a, x) => a + x.valeur, 0); h.valeur = v;
    if (s > 0) for (const x of autres) x.valeur = round(x.valeur * (100 - v) / s * 10) / 10; else (autres.find(x => x.id === 'liquide') || autres.find(x => x.id === 'actions')).valeur = round((100 - v) * 10) / 10;
    const gros = autres.reduce((a, x) => (x.valeur > a.valeur ? x : a)), ecart = 100 - l.filter(x => PARTS.includes(x.id)).reduce((a, x) => a + x.valeur, 0); gros.valeur = max(0, round((gros.valeur + ecart) * 10) / 10);
    for (const x of autres) if (x.origine === 'source') { x.origine = 'choix'; delete x.source; }
  }
  function changer(sim, id, valeur) {
    const l = (sim?.hypotheses || []).map(h => ({ ...h })), h = l.find(x => x.id === id), v = typeof valeur === 'string' ? Number(valeur.replace(/\s/g, '').replace(',', '.') || NaN) : typeof valeur === 'number' ? valeur : NaN; if (!h || !Number.isFinite(v)) return sim;
    if (PARTS.includes(id)) repartir(l, id, v); else h.valeur = borner(h.unite === 'argent' ? trois(v) : h.unite === '%' ? round(v * 100) / 100 : round(v), h.min, h.max);
    h.origine = 'toi'; delete h.source; const hypotheses = accorder(l); return { ...sim, hypotheses, resume: { ...calculer(hypotheses, sim.graine).resume } };
  }

  // ---------- Le film ----------
  const TEXTE = 170, AUJOURDHUI = ' d’aujourd’hui', acteDe = age => (age < 13 ? 'enfant' : age < 30 ? 'jeune' : age < 45 ? 'adulte' : age < 65 ? 'mur' : 'age');
  const GEANT = { FCFA: 3e9 }; // à partir d'ici, une société de famille et un bureau ont un sens (5 millions en dollars, en euros…)
  const AVERTIR = 'Personnage inventé. Calculs faits avec les années passées, qui ne disent pas l’avenir. Ce n’est pas un conseil.';
  const dire = (...l) => l.find(t => t.length <= TEXTE) || l.at(-1); // la version la plus complète qui se dit d'un souffle
  const liste = (nom, items, ici) => ({ type: 'liste', items: items.map(([n, dessin]) => ({ nom: n, dessin })), ...(ici === undefined ? {} : { ici }) });
  function titre(sim) {
    const v = valeurs(sim.hypotheses), d = x => argentDit(x, sim.devise);
    return sim.variante === 'vente' ? `Noé vend son entreprise ${d(v.prixVente)}` : sim.variante === 'gain' ? `Noé et ses ${d(v.gain)}` : `Noé met ${d(v.parMois)} de côté par mois`;
  }
  function scenes(sim) {
    const v = valeurs(sim.hypotheses), r = calculer(sim.hypotheses, sim.graine), { variante, duree } = r, H = id => sim.hypotheses.find(h => h.id === id), D = n => (n < 1 ? 'rien' : argentDit(n, sim.devise)), N = n => (n < 1 ? 'rien' : nombre(n)), AUJ = n => (n < 1 ? '' : AUJOURDHUI), C = n => argentCourt(n, sim.devise);
    const af = r.resume.ageFin, gros = r.reste >= (GEANT[sim.devise] || 5e6), out = [], fait = (n, texte) => ({ fait: { n, texte }, dit: true });
    let reel = null; // un « et si » garde en haut l'âge et l'argent de la vraie vie de Noé : elle avance, elle ne revient pas en arrière
    const S = (court, texte, donnee, age, argent, plus = {}) => { if (plus.etSi) [age, argent] = reel; else if (argent !== null) reel = [age, argent]; const { etSi, ...reste } = plus; out.push({ qui: 'leo', action: 'explique', decor: 'bureau', objet: 'argent', court, texte, chiffre: '', donnee, ...(argent === null ? {} : { etat: { age, argent: max(0, round(argent)) } }), acte: acteDe(age), ...reste }); };
    const robot = { qui: 'robot', action: 'montre' }, sam = { qui: 'humain', action: 'reflechit', etSi: true }, ici = r.placer;
    const parts = PARTS.map(p => ({ id: p, valeur: v[p] || 0 })).filter(p => p.valeur > 0).sort((a, b) => b.valeur - a.valeur);
    const comparer = (...b) => ({ type: 'compare', unite: 'argent', barres: b.map(([nom, valeur, ton]) => ({ nom, valeur: round(valeur), ton })) });
    const courbe = (k, reperes) => { const saut = ceil((k + 1) / 60), garde = r.ages.slice(0, k + 1).map((_, i) => i).filter(i => i % saut === 0 || i === k).slice(-60), de = l => garde.map(i => l[i]); return { type: 'courbe', x: de(r.ages), series: [{ nom: 'Mauvaise', ton: 'bas', valeurs: de(r.bas) }, { nom: 'Milieu', ton: 'milieu', valeurs: de(r.milieu) }, { nom: 'Bonne', ton: 'haut', valeurs: de(r.haut) }], ...(reperes.length ? { reperes } : {}), bande: true }; };
    const don = r.don?.montant >= 1 ? r.don : null, vide = ici.argent < 1, repereDon = don ? [{ x: don.age, nom: 'Don' }] : [];
    const ruine = () => S('Tout est parti', `Noé dépense ${D(v.depenses)} par an. C’est trop : à ${ici.age} ans, il n’a déjà plus rien. Même une grande somme finit par s’en aller.`, comparer(['Ce qu’il avait', r.reste, 'milieu'], ['Ses dépenses par an', v.depenses, 'bas']), ici.age, 0, { ...robot, action: 'surpris' });
    // Ce que chaque film partage, quelle que soit l'origine de l'argent.
    const echelle = () => {
      const unite = max(1, pow(10, floor(log10(max(1, r.reste))) - 2)), n = round(r.reste / unite), jour = unite / 100, ans = round(n * 100 / 365);
      S('À quoi ça ressemble ?', dire(...(jour >= 1 && ans > 1 ? [`Un petit carré vaut ${D(unite)}. Il en faut ${chiffres(n)} pour dessiner sa fortune. En dépensant ${D(jour)} chaque jour, elle durerait ${ans} ans.`] : []), `Un petit carré vaut ${D(unite)}. Il en faut ${chiffres(n)} pour dessiner tout son argent.`),
        { type: 'echelle', petit: { nom: C(unite), valeur: unite }, grand: { nom: 'L’argent de Noé', valeur: r.reste } }, r.age0, r.reste, robot);
    };
    const premier = () => {
      const m = v.attente, conseil = 'La FINRA, un organisme américain qui protège les épargnants, conseille d’éviter les grandes décisions pendant les 6 à 12 premiers mois.', impotDit = r.impot ? [['L’impôt mis de côté', 'receipt']] : [];
      S('Dans quoi en premier ?', m ? `En premier : ${r.impot ? 'l’impôt mis à part, ' : ''}une réserve sûre et ${gros ? 'une petite équipe' : 'un conseiller'} de confiance. Puis ${m === 1 ? 'un mois' : `${m} mois`} de pause : il rate peut-être une hausse, mais évite les erreurs.` : `En premier : ${r.impot ? 'l’impôt mis à part, puis ' : ''}une réserve sûre. Ici, Noé n’attend pas pour placer le reste : il gagne du temps, mais risque une erreur de débutant.`,
        liste('', [...impotDit, ['Une réserve sûre', 'bank'], ...(m ? [[gros ? 'Une équipe de confiance' : 'Un conseiller de confiance', 'handshake'], [`${m} mois de pause`, 'hourglass-not-done']] : []), ['Les placements, à la fin', 'chart-increasing']], 0), r.age0, r.reste, m ? fait(10, conseil) : {});
    };
    const repartition = (age, argent) => {
      const DIT = { actions: 'en morceaux d’entreprises', obligations: 'en prêts à des États', immobilier: 'en immobilier', or: 'en or', liquide: 'en liquide' }, [a, b, c] = parts, source = PARTS.every(p => H(p)?.origine === 'source');
      S(b ? 'Il répartit son argent' : 'Tout au même endroit', b ? dire(...(c ? [`Noé répartit : ${pct(a.valeur)} ${DIT[a.id]}, ${pct(b.valeur)} ${DIT[b.id]}, ${pct(c.valeur)} ${DIT[c.id]}${parts.length > 3 ? '…' : '.'} Si une case tombe, les autres peuvent compenser.`] : []), `Noé répartit : surtout ${pct(a.valeur)} ${DIT[a.id]} et ${pct(b.valeur)} ${DIT[b.id]}. Si une case tombe, l’autre peut compenser.`) : `Noé met tout ${DIT[a.id]}. C’est simple, mais si cette case tombe, aucune autre ne peut compenser.`,
        { type: 'parts', centre: C(argent), parts: parts.map(p => ({ nom: NOMS[p.id], valeur: p.valeur, montant: round(argent * p.valeur / 100) })) }, age, argent, source ? fait(11, 'Dans le rapport UBS 2026, 307 grandes familles placent 32 % en actions cotées, 17 % en entreprises non cotées et 11 % en immobilier.') : {});
    };
    const structure = () => S('Il range sa fortune', `Il range sa fortune : une société de famille tient les biens, un bureau surveille et rend des comptes${don ? ', une fondation donne' : ''}. Un testament évite les disputes plus tard.`,
      liste('', [['Une société de famille', 'classical-building'], ['Un bureau qui surveille', 'magnifying-glass-tilted-left'], ...(don ? [['Une fondation qui donne', 'handshake']] : []), ['Un testament', 'scroll']]), ici.age, ici.argent);
    const plusTard = () => {
      const k = min(10, floor(duree / 2)), x = r.milieu[k];
      S(`${k} ans après`, dire(`On calcule ${chiffres(r.vies)} vies avec de vraies années passées. ${k} ans après, au milieu, ${x < 1 ? 'il n’a plus rien' : `il a ${D(x)}${AUJOURDHUI}`}. Dans les mauvaises : ${N(r.bas[k])}.`, `On calcule ${chiffres(r.vies)} vies. ${k} ans après, au milieu, ${x < 1 ? 'il n’a plus rien' : `il a ${D(x)}${AUJOURDHUI}`}. Dans les mauvaises : ${N(r.bas[k])}.`), courbe(k, []), r.age0 + k, x, robot);
    };
    const crise = () => {
      const { avant, reparti: a, actions: b } = r.crise, morale = a > b * 1.02 ? 'Répartir amortit la chute.' : a < b * .98 ? 'Ici, sa répartition fait moins bien.' : 'Ici, c’est presque pareil.';
      S('Et si une crise arrivait ?', dire(`Et si quatre années comme 1929 à 1932 arrivaient ${variante === 'epargne' ? `à ses ${ici.age} ans` : 'juste après'} ? ${a < 1 ? 'Il n’aurait plus rien' : `Il aurait encore ${D(a)}`}. Tout en actions : ${N(b)}. ${morale}`, `Et avec quatre années comme 1929 à 1932 ? ${a < 1 ? 'Il n’aurait plus rien' : `Il aurait ${D(a)}`}. Tout en actions : ${N(b)}. ${morale}`), comparer(['Avant la crise', avant, 'gris'], ['Sa répartition', a, 'milieu'], ['Tout en actions', b, 'bas']), ici.age, avant,
        { ...sam, ...fait(1, 'Selon le tableau de Damodaran, les actions américaines ont perdu 43,84 % en 1931. La même année, les obligations d’État ont perdu 2,56 %.') });
    };
    const seule = () => S('Et tout dans une seule ?', dire(...(variante === 'epargne' ? [`Imaginons : à ${ici.age} ans, tout est dans une seule entreprise, et elle perd 80 %. Ses ${D(r.seule.avant)} deviennent ${N(r.seule.apres)}. Avec 5 % dedans : ${N(r.seule.cinq)}.`] : []), `Imaginons : il met tout dans une seule entreprise, et elle perd 80 %. Ses ${D(r.seule.avant)} deviennent ${N(r.seule.apres)}. Avec 5 % dedans, il garderait ${N(r.seule.cinq)}.`, `Imaginons : tout dans une seule entreprise, et elle perd 80 %. Il lui reste ${D(r.seule.apres)}. Avec 5 % dedans : ${N(r.seule.cinq)}.`),
      comparer(['Avant', r.seule.avant, 'gris'], ['5 % dans cette entreprise', r.seule.cinq, 'milieu'], ['Tout dans cette entreprise', r.seule.apres, 'bas']), ici.age, r.seule.avant, { ...sam, action: 'surpris' });
    const dormir = () => {
      const a = r.liquide[duree], b = r.resume.milieu, morale = a < b * .98 ? (a < r.total * .98 ? 'Moins de chutes, mais l’argent fond.' : 'Moins de chutes, mais ça grandit peu.') : a > b * 1.02 ? 'Ici, le plus sûr aurait mieux marché.' : 'Ici, c’est presque pareil.';
      S('Et tout au plus sûr ?', dire(`Et si tout allait en prêts courts à l’État ? À ${af} ans : ${D(a)}${AUJ(a)}, au lieu de ${N(b)}. ${morale}`, `Et si tout allait en prêts courts à l’État ? À ${af} ans : ${D(a)}, au lieu de ${N(b)}. ${morale}`), comparer(['Tout au plus sûr', a, 'gris'], ['Sa répartition', b, 'milieu']), af, a,
        { ...sam, ...fait(2, 'Selon le tableau de Damodaran, les prix ont augmenté de 18,13 % aux États-Unis pendant la seule année 1946.') });
    };
    const donner = () => don && S('Il donne une part', dire(`À ${don.age} ans, il donne ${pct(v.dons)} à une fondation : ${D(don.montant)}${AUJOURDHUI}. Il est moins riche, mais elle distribue ${N(don.distribue)} avant ses ${af} ans.`, `À ${don.age} ans, il donne ${pct(v.dons)} à une fondation : ${D(don.montant)}. Elle distribue ${N(don.distribue)} avant ses ${af} ans.`, `À ${don.age} ans, il donne ${D(don.montant)} à une fondation. Avant ses ${af} ans, elle en distribue ${N(don.distribue)}.`),
      comparer(['Donné à la fondation', don.montant, 'milieu'], ['Distribué ensuite', don.distribue, 'haut']), don.age, r.milieu[don.k], { action: 'content', ...fait(13, 'La loi américaine demande à une fondation privée de distribuer chaque année environ 5 % de ce qu’elle possède.') });
    const issues = reperes => S('Trois fins possibles', dire(`À ${af} ans, trois fins possibles, en argent d’aujourd’hui. Mauvaise : ${N(r.resume.bas)}. Au milieu : ${N(r.resume.milieu)}. Bonne : ${D(r.resume.haut)}.`), courbe(duree, reperes), af, r.resume.milieu,
      { ...robot, ...fait(1, 'Damodaran, professeur à New York, publie ce qu’ont rapporté chaque année depuis 1928 les actions, les obligations, l’immobilier et l’or aux États-Unis.') });
    const retenir = (idee, items) => S('À retenir', `À retenir : ${idee} ${AVERTIR}`, liste('', items), af, r.resume.milieu, { action: 'salue' });

    if (variante === 'vente') {
      const ac = v.ageCreation, p = v.part, [a, b] = [.3175, .5594].map(t => round(100 * pow(p / 100, t))), { ageVente: av } = v, tech = { ia: 'un outil d’intelligence artificielle', tech: 'un produit numérique' }[sim.quoi];
      S('Voici Noé', dire(`Voici Noé, un personnage inventé. À ${av} ans, il vend son entreprise ${D(r.prix)}. On va suivre ses choix et son argent, année après année, jusqu’à ses ${af} ans.`, `Voici Noé, un personnage inventé. À ${av} ans, il vend son entreprise ${D(r.prix)}. On va suivre ses choix et son argent jusqu’à ses ${af} ans.`), { type: 'frise', etapes: [{ age: ac, nom: 'Il crée' }, { age: av, nom: 'Il vend' }, ...(ici.age > av ? [{ age: ici.age, nom: 'Il place' }] : []), ...(don ? [{ age: don.age, nom: 'Il donne' }] : []), { age: af, nom: 'Le bilan' }], ici: 0 }, ac, null, { action: 'salue' });
      S('L’idée', `À ${ac} ans, Noé crée ${tech ? `${tech} et ` : ''}sa jeune entreprise. C’est un pari : près d’une sur deux ferme en quelques années. S’il perd, il recommence.`, { type: 'parts', centre: 'Créées en 2018', parts: [{ nom: 'Fermées', valeur: 49.6 }, { nom: 'Encore là', valeur: 45 }, { nom: 'Rachetées ou en Bourse', valeur: 5.4 }] }, ac, 0, { objet: 'ampoule', ...fait(4, 'Sur 3 067 jeunes entreprises américaines créées en 2018 et suivies par Carta, 1 522 avaient fermé en 2024 et 161 avaient été rachetées.') });
      if (p >= 99.5) S('Il garde tout', 'Noé ne prend aucun investisseur : il garde toute son entreprise. Il avance avec son propre argent, donc plus lentement, mais tout ce qu’elle vaut est à lui.', { type: 'compare', unite: '%', barres: [{ nom: 'Au départ', valeur: 100, ton: 'gris' }, { nom: 'À la vente', valeur: 100, ton: 'milieu' }] }, ac, 0);
      else S('Des investisseurs arrivent', `Pour grandir vite, il vend des morceaux de son entreprise à des investisseurs. Ils apportent de l’argent, mais sa part baisse : de 100 % à ${pct(p)}.`, { type: 'compare', unite: '%', barres: [{ nom: 'Au départ', valeur: 100, ton: 'gris' }, ...(a > b && b > p && a < 100 ? [{ nom: '1er tour', valeur: a, ton: 'gris' }, { nom: '2e tour', valeur: b, ton: 'gris' }] : []), { nom: 'À la vente', valeur: p, ton: 'milieu' }] }, round((ac + av) / 2), 0, H('part')?.origine === 'source' ? fait(3, 'Selon Carta, l’équipe qui a fondé l’entreprise garde en général 56 % après un premier tour d’investisseurs, 36 % après le suivant (série A) et 16,1 % en série C.') : {});
      S('Il vend', `À ${av} ans, il vend. Une grande société paie ${D(r.prix)} pour toute l’entreprise. Mais attention : ce prix n’est pas ce que Noé reçoit.`.replace(p >= 99.5 && !r.impot ? / Mais attention.*$/ : /^$/, p >= 99.5 && !r.impot ? ' Ici, tout est pour lui : c’est très rare.' : ''), { type: 'compteur', nom: 'Le prix de vente', de: 0, a: r.prix }, av, 0, { action: 'content' });
      const fois = r.prix / r.reste, compare = fois >= 2 ? `, environ ${chiffres(round(fois))} fois moins que le prix` : '';
      S(fois > 1.01 ? 'Le prix n’est pas la fortune' : 'Ce qui lui revient', dire(`${p >= 99.5 ? `Tout est à lui : ${N(r.brut)}` : `Sa part, ${pct(p)}, fait ${N(r.brut)}`}. ${r.impot ? `L’impôt prend ${N(r.impot)}` : 'Aucun impôt n’est compté ici'}. Il lui reste ${D(r.reste)}${compare}.`), { type: 'cascade', etapes: [{ nom: 'Prix de vente', valeur: r.prix, sens: 'total' }, ...(r.autres ? [{ nom: 'Part des autres', valeur: r.autres, sens: 'moins' }] : []), ...(r.impot ? [{ nom: 'Impôt', valeur: r.impot, sens: 'moins' }] : []), { nom: 'Pour Noé', valeur: r.reste, sens: 'reste' }] }, av, r.reste,
        { ...robot, ...(H('impot')?.source === 5 ? fait(6, 'Le fisc américain ajoute un impôt de 3,8 % sur les revenus de placements des personnes seules qui gagnent plus de 200 000 dollars.') : {}) });
      echelle(); premier(); if (vide) ruine(); else { repartition(ici.age, ici.argent); if (gros) structure(); crise(); seule(); dormir(); plusTard(); donner(); } /* les « et si » juste après le placement : le bandeau montre la somme dont ils parlent */ issues([{ x: av, nom: 'Vente' }, ...repereDon]);
      retenir(r.prix > r.reste ? 'le prix de vente n’est pas la fortune.' : 'chaque choix a une conséquence.', [[r.prix > r.reste ? 'Le prix n’est pas la fortune' : 'Chaque choix compte', 'money-bag'], ['Attendre avant de placer', 'hourglass-not-done'], ['Ne pas tout mettre au même endroit', 'umbrella']]);
    } else if (variante === 'gain') {
      const ag = v.ageGain, g = D(r.prix), recu = { loterie: `il gagne ${g} à la loterie`, heritage: `il reçoit un héritage de ${g}`, contrat: `il signe un gros contrat : ${g}` }[sim.quoi] || `il a ${g} à placer`;
      S('Voici Noé', `Voici Noé, un personnage inventé. À ${ag} ans, ${recu}. On va suivre ses choix et son argent jusqu’à ses ${af} ans.`, { type: 'frise', etapes: [{ age: ag, nom: 'Il reçoit' }, ...(ici.age > ag ? [{ age: ici.age, nom: 'Il place' }] : []), ...(don ? [{ age: don.age, nom: 'Il donne' }] : []), { age: af, nom: 'Le bilan' }], ici: 0 }, ag, null, { action: 'salue' });
      if (r.impot) S('Après l’impôt', `Sur ${N(r.prix)}, l’impôt prend ${N(r.impot)}. Il lui reste ${D(r.reste)}. S’il dépensait tout avant de payer l’impôt, il aurait une dette.`, { type: 'cascade', etapes: [{ nom: 'La somme', valeur: r.prix, sens: 'total' }, { nom: 'Impôt', valeur: r.impot, sens: 'moins' }, { nom: 'Pour Noé', valeur: r.reste, sens: 'reste' }] }, ag, r.reste, robot);
      else S('L’argent arrive', v.depenses >= 1 ? `Il a maintenant ${D(r.reste)}. On suppose l’impôt déjà payé. Premier choix de Noé : ne dépenser que ${N(v.depenses)} par an, pour que cet argent dure.` : `Il a maintenant ${D(r.reste)}. On suppose l’impôt déjà payé. Premier choix de Noé : ne rien dépenser, pour que cet argent grandisse.`, { type: 'compteur', nom: 'Sur son compte', de: 0, a: r.reste }, ag, r.reste, { action: 'content' });
      echelle(); premier(); if (vide) ruine(); else { repartition(ici.age, ici.argent); if (gros && don) structure(); crise(); seule(); dormir(); donner(); } issues([{ x: ag, nom: 'Départ' }, ...repereDon]);
      retenir(v.attente ? 'Noé a attendu, puis réparti.' : 'chaque choix a une conséquence.', [['Garder une réserve', 'bank'], ['Attendre avant de placer', 'hourglass-not-done'], ['Ne pas tout mettre au même endroit', 'umbrella']]);
    } else {
      const a0 = v.ageDebut, k = min(10, floor(duree / 2)), mis = r.reste + r.verse * k, vaut = r.milieu[k], partir = r.reste ? ` Il part avec ${D(r.reste)}.` : '';
      S('Voici Noé', `Voici Noé, un personnage inventé. Dès ${a0} ans, il met ${D(v.parMois)} de côté chaque mois. On va suivre son argent jusqu’à ses ${af} ans.`, { type: 'frise', etapes: [{ age: a0, nom: 'Il commence' }, { age: a0 + k, nom: `${k} ans après` }, { age: af, nom: 'Le bilan' }], ici: 0 }, a0, null, { action: 'salue' });
      S('Un petit effort', dire(`Chaque mois, ${D(v.parMois)}. En un an, cela fait ${N(r.verse)}.${partir} Son choix : dépenser un peu moins aujourd’hui pour être plus tranquille demain.`, `En un an, il met ${D(r.verse)} de côté.${partir} Il dépense un peu moins aujourd’hui, pour demain.`), { type: 'compteur', nom: 'Mis de côté en un an', de: 0, a: r.verse, ...(r.reste ? { note: `Départ : ${C(r.reste)}` } : {}) }, a0, r.reste);
      S('Dans quoi en premier ?', 'En premier, il garde une petite réserve pour les coups durs. Ensuite seulement, il place le reste. Sans réserve, une panne l’obligerait à reprendre ses placements.', liste('', [['Une réserve sûre', 'bank'], ['Un versement chaque mois', 'calendar'], ['Les placements, à la fin', 'chart-increasing']], 0), a0, r.reste);
      repartition(a0 + 1, r.milieu[1]);
      S(`${k} ans après`, dire(`${k} ans plus tard, il a mis ${N(mis)} de côté. Au milieu de ${chiffres(r.vies)} vies tirées, cela vaut ${D(vaut)}${AUJOURDHUI}. ${vaut > mis ? `Ses placements ont ajouté ${N(trois(vaut) - trois(mis))}.` : 'Les placements n’ont rien ajouté.'}`, `${k} ans plus tard, il a mis ${N(mis)} de côté. Au milieu des vies tirées, cela vaut ${D(vaut)}${AUJOURDHUI}.`), comparer(['Ce qu’il a mis', mis, 'gris'], ['Ce que ça vaut', vaut, 'milieu']), a0 + k, vaut, robot);
      dormir(); crise(); seule();
      S('Et s’il commençait plus tard ?', dire(`Et s’il commençait ${r.tard.ans} ans plus tard ? À ${af} ans, au milieu, il aurait ${D(r.tard.milieu)}, au lieu de ${N(r.resume.milieu)}. Le temps fait une grande partie du travail.`.replace(r.tard.milieu < r.resume.milieu ? /^$/ : / Le temps.*$/, '')), comparer(['Plus tard', r.tard.milieu, 'bas'], ['Tout de suite', r.resume.milieu, 'milieu']), af, r.tard.milieu, sam);
      if (r.objectif) S('Le but', r.ageObjectif === null ? `Son but : ${D(r.objectif)}. Au milieu des vies tirées, il n’y arrive pas avant ${af} ans : il aurait ${N(r.resume.milieu)}. Il faudrait verser plus, ou plus longtemps.` : `Son but : ${D(r.objectif)}. Au milieu des vies tirées, il l’atteint à ${r.ageObjectif} ans. Dans ${r.reussis === r.vies ? 'toutes les vies' : `${chiffres(r.reussis)} vies sur ${chiffres(r.vies)}`}, il l’a à ${af} ans.`,
        comparer(['Son but', r.objectif, 'gris'], [`Au milieu, à ${af} ans`, r.resume.milieu, 'milieu']), r.ageObjectif ?? af, r.ageObjectif === null ? r.resume.milieu : r.milieu[r.ageObjectif - a0], { ...robot, etSi: r.ageObjectif !== null && r.ageObjectif < reel[0] });
      issues([{ x: a0, nom: 'Départ' }]);
      retenir(r.resume.milieu > r.total ? 'petit à petit, le temps aide.' : 'chaque choix a une conséquence.', [['Garder une réserve', 'bank'], ['Verser chaque mois', 'calendar'], ['Commencer tôt', 'seedling']]);
    }
    return out;
  }
  globalThis.LeoSimulation = Object.freeze({ ANNEES, SOURCES, PARTS, argentCourt, argentDit, calculer, scenes, changer, accorder, titre });
})();
