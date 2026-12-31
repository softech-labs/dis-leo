// Le moteur de dessin des animations de Léo (séance « Explication animée détaillée »).
// Une troupe fixe, dessinée ici trait par trait : Léo le lion (crinière de nuages) explique, Robi le robot joue l'IA,
// Sam pose les questions. Tout est calculé à partir du temps : dessiner(ctx, L, H, t, …) donne toujours la même image pour
// le même instant. La même fonction sert donc à jouer dans la discussion, dans la page autonome et à fabriquer la vidéo.
// Aucune image, aucune bibliothèque, aucun réseau. Ni flou ni ombre portée du navigateur : ça reste fluide sur un petit PC.
(() => {
  const ACTIONS = ['salue', 'explique', 'pointe', 'reflechit', 'content', 'surpris', 'marche', 'saute', 'montre'];
  const DECORS = ['bureau', 'classe', 'ville', 'nature', 'espace', 'maison', 'labo', 'marche'];
  const NOMS = { leo: 'Léo', robot: 'Robi', humain: 'Sam' };
  const TAILLES = { large: [1280, 720], haut: [720, 1280] };
  const POLICE = '"Archivo","Segoe UI",system-ui,-apple-system,"Noto Sans",sans-serif';
  const C = { encre: '#1b211e', doux: '#5d6863', vert: '#2f7d4f', vertF: '#1f5537', vertP: '#cfe5d6', papier: '#fbfaf6', gris: '#e4e6e1', gris2: '#c9cec8',
    terre: '#c4704f', brique: '#a9503a', bleu: '#5b86a3', bleuF: '#33566e', bleuP: '#d6e4ea', sable: '#ecdcc3', bois: '#b58a63', boisF: '#8b6545', blanc: '#ffffff', nuit: '#16252b' };
  const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
  const borne = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const mix = (a, b, k) => a + (b - a) * k;
  const doux = k => { k = borne(k); return k * k * (3 - 2 * k); };
  const sortie = k => 1 - Math.pow(1 - borne(k), 3);
  const ressort = k => { k = borne(k); return k === 0 || k === 1 ? k : 1 + Math.pow(2, -9 * k) * sin((k * 9 - .75) * (TAU / 3)); };
  // Du hasard toujours pareil : une même image à chaque lecture.
  const hasard = n => { const x = sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // ================= Petits outils de dessin =================
  const rond = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, max(0, r), 0, TAU); c.fillStyle = f; c.fill(); };
  const ovale = (c, x, y, a, b, f, rot = 0) => { c.beginPath(); c.ellipse(x, y, max(0, a), max(0, b), rot, 0, TAU); c.fillStyle = f; c.fill(); };
  function boite(c, x, y, l, h, r, f) { r = min(r, l / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + l, y, x + l, y + h, r); c.arcTo(x + l, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + l, y, r); c.closePath(); if (f) { c.fillStyle = f; c.fill(); } }
  const forme = (c, pts, f) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = f; c.fill(); };
  const trait = (c, pts, f, l) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = f; c.lineWidth = l; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
  const chemins = new Map(), chemin = d => { let p = chemins.get(d); if (!p) chemins.set(d, p = new Path2D(d)); return p; };
  const dans = (c, x, y, e, f, rot = 0) => { c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(Array.isArray(e) ? e[0] : e, Array.isArray(e) ? e[1] : e); f(); c.restore(); };
  // Un bras ou une jambe en deux segments : on donne l'épaule et la main, le coude se place tout seul.
  function membre(c, x0, y0, x1, y1, long, sens, l, f, bout, rBout) {
    let dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || .001; const m = long * .985;
    if (d > m) { dx *= m / d; dy *= m / d; x1 = x0 + dx; y1 = y0 + dy; d = m; }
    const h = Math.sqrt(max(0, long * long / 4 - d * d / 4)) * sens, cx = (x0 + x1) / 2 - dy / d * h, cy = (y0 + y1) / 2 + dx / d * h;
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx * 1.35 - (x0 + x1) * .175, cy * 1.35 - (y0 + y1) * .175, x1, y1);
    c.strokeStyle = f; c.lineWidth = l; c.lineCap = 'round'; c.stroke();
    if (bout) rond(c, x1, y1, rBout, bout);
    return [x1, y1];
  }

  // ================= La troupe =================
  // Chaque personnage est dessiné les pieds en (0,0), vers le haut, environ 300 points de haut.
  // p (la pose) : dx, dy, pli (écrasement), penche, tete, mainG, mainD (par rapport à l'épaule), regard, yeux, bouche (0 à 1), sourcil, pas.
  const REPOS = { dx: 0, dy: 0, pli: 0, penche: 0, tete: 0, teteY: 0, mainG: [-16, 62], mainD: [16, 62], rx: 0, ry: 0, yeux: 'ouverts', bouche: 0, sourire: .5, sourcil: 0, pas: null };

  // La pose d'une action, u secondes après son début. cote : 1 si l'objet est à droite du personnage, -1 à gauche.
  function pose(action, u, cote, parle, graine) {
    const p = { ...REPOS, mainG: [...REPOS.mainG], mainD: [...REPOS.mainD] }, s = u + graine * 1.7;
    p.pli = sin(s * 2.1) * .012; p.tete = sin(s * .9) * .025; p.penche = sin(s * .7) * .012;
    p.mainG[0] += sin(s * 1.3) * 3; p.mainD[0] += sin(s * 1.3 + 1) * 3;
    const avant = cote > 0 ? 'mainD' : 'mainG', arriere = cote > 0 ? 'mainG' : 'mainD', k = sortie(u / .45);
    const vers = (m, x, y) => { p[m][0] = mix(p[m][0], x, k); p[m][1] = mix(p[m][1], y, k); };
    if (action === 'salue') { vers(avant, cote * (44 + sin(u * 9) * 16), -58 + abs(cos(u * 9)) * 6); p.tete += cote * .07 * k; p.yeux = u % 3.4 < 1.5 ? 'ravis' : 'ouverts'; p.sourire = 1; }
    else if (action === 'explique') { const a = sin(u * 2.3), b = sin(u * 1.7 + 1.2); vers(avant, cote * (58 + a * 12), 4 + a * 22); vers(arriere, -cote * (44 + b * 8), 34 + b * 14); p.tete += a * .05; p.penche += cote * .03 * k; p.rx = cote * 2; p.sourcil = a > .3 ? 3 : 0; }
    else if (action === 'pointe') { const a = sin(u * 3.2) * 4; vers(avant, cote * (74 + a), -30 + a * .6); vers(arriere, -cote * 24, 40); p.penche += cote * .07 * k; p.tete += cote * .05 * k; p.rx = cote * 4 * k; p.ry = -1.5 * k; p.sourcil = 3; }
    else if (action === 'reflechit') { vers(avant, -cote * 2, -22 + sin(u * 2.6) * 3); vers(arriere, cote * 22, 40); p.tete += cote * .1 * k; p.rx = cote * 3 * k; p.ry = -4 * k; p.sourcil = 4; p.sourire = .15; }
    else if (action === 'content') { const a = abs(sin(u * 4.2)); vers('mainG', -46, -54 - a * 10); vers('mainD', 46, -54 - a * 10); p.dy -= a * 16 * k; p.pli += (a < .15 ? .05 : -.015) * k; p.yeux = 'ravis'; p.sourire = 1; }
    else if (action === 'surpris') { const a = u < .5 ? sin(u / .5 * Math.PI) : 0; vers('mainG', -34, -36); vers('mainD', 34, -36); p.dy -= a * 34; p.yeux = u < 1.6 ? 'grands' : 'ouverts'; p.sourcil = 8 * (u < 1.6 ? 1 : .3); p.sourire = 0; p.bouche = max(p.bouche, .55 * (1 - doux((u - .8) / .5))); }
    else if (action === 'marche') { const fin = 1.5, a = doux(u / fin); p.dx = -cote * (1 - a) * 420; if (u < fin) { p.pas = u * 11; p.dy -= abs(sin(p.pas)) * 7; p.mainG = [-14 + sin(p.pas) * 26, 52]; p.mainD = [14 - sin(p.pas) * 26, 52]; p.penche += cote * .05; } else { const b = u - fin, a2 = sin(b * 2.3), k2 = sortie(b / .4); p[avant] = [mix(p[avant][0], cote * (56 + a2 * 10), k2), mix(p[avant][1], 6 + a2 * 20, k2)]; } }
    else if (action === 'saute') { const T = 1.25, q = u % T / T, a = q < .62 ? sin(q / .62 * Math.PI) : 0; p.dy -= a * 66; p.pli += q > .62 && q < .74 ? .11 : q > .9 ? .07 : -a * .03; vers('mainG', -38, 24 - a * 74); vers('mainD', 38, 24 - a * 74); p.yeux = a > .3 ? 'ravis' : 'ouverts'; p.sourire = 1; }
    else if (action === 'montre') { const a = sin(u * 2) * 4; vers('mainG', cote * 40 - 20, -8 + a); vers('mainD', cote * 40 + 20, -8 + a); p.rx = cote * 3 * k; p.ry = 1; p.penche -= cote * .03; }
    if (parle > .04) { p.bouche = max(p.bouche, parle); p.teteY = -parle * 3; p.tete += sin(u * 5.3) * .018; }
    // Un battement de paupières de temps en temps.
    if (p.yeux === 'ouverts' && (s + graine * 2) % 3.7 < .13) p.yeux = 'fermes';
    return p;
  }
  // Celui qui écoute : il regarde celui qui parle et hoche la tête.
  function ecoute(u, cote, graine) {
    const p = pose('', u, cote, 0, graine + 3), q = (u + graine * 1.9) % 4.2;
    p.rx = cote * 3.6; p.ry = -.5; p.tete += cote * .04; if (q < .9) p.teteY = sin(q / .9 * TAU) * 4; p.sourire = .7; return p;
  }

  // La crinière : trois couronnes de petits cumulus (les mêmes que Léo dans la discussion).
  const CRINIERE = (() => { let g = 7; const al = () => (g = (g * 16807) % 2147483647) / 2147483647, o = [];
    for (const [n, R, a, b, d, e] of [[20, 84, 15, 22, Math.PI / 20, 1], [18, 68, 16, 22, 0, 0], [12, 52, 14, 18, Math.PI / 12, 0]]) for (let i = 0; i < n; i++) { const an = i / n * TAU + d + (al() - .5) * .18, r = R + (al() - .5) * 6; o.push([an, r, a + al() * (b - a), e, al()]); }
    return o; })();
  const BOUCHE_FERMEE = 'M100 147q5 5 10 0q5 5 10 0';
  function visageLion(c, p, t) {
    // repère du dessin d'origine : 220 × 220, centre du visage (110,120)
    const boing = (i, k) => sin(t * 1.6 + k * 9 + i) * 1.6;
    for (const cote of [1, 0]) CRINIERE.forEach(([an, r, ray, ext, k], i) => { if (ext !== cote) return; const v = boing(i, k) + p.bouche * 1.5, x = 110 + cos(an) * (r + v), y = 118 + sin(an) * (r + v) * .97;
      rond(c, x, y, ray, ext ? '#dfe7ea' : '#f1f5f6'); });
    CRINIERE.forEach(([an, r, ray, ext, k], i) => { if (sin(an) > .25) return; const v = boing(i, k), x = 110 + cos(an) * (r + v), y = 118 + sin(an) * (r + v) * .97; rond(c, x - ray * .18, y - ray * .22, ray * .66, ext ? '#eef3f4' : '#ffffff'); });
    rond(c, 74, 74, 13, '#f7f0e2'); rond(c, 74, 74, 6, '#f2b9a6'); rond(c, 146, 74, 13, '#f7f0e2'); rond(c, 146, 74, 6, '#f2b9a6');
    rond(c, 110, 122, 55, '#e6dac4'); rond(c, 110, 120, 54, '#fbf5e9');
    c.fillStyle = '#fbf3e4'; c.fill(chemin('M100 70q6-12 10 2q5-14 11-1q4-8 6 4q-8 6-27-5z')); c.strokeStyle = '#ecd9b4'; c.lineWidth = 1.5; c.stroke(chemin('M100 70q6-12 10 2q5-14 11-1q4-8 6 4q-8 6-27-5z'));
    ovale(c, 101, 139, 11, 9, '#fffdf8'); ovale(c, 119, 139, 11, 9, '#fffdf8');
    c.globalAlpha *= .45; ovale(c, 80, 134, 11, 6.5, '#ffb3b3'); ovale(c, 140, 134, 11, 6.5, '#ffb3b3'); c.globalAlpha /= .45;
    c.strokeStyle = '#c7b79c'; c.lineWidth = 3.5; c.lineCap = 'round'; c.save(); c.translate(0, -p.sourcil * .8); c.stroke(chemin('M78 88q10-7 20-1')); c.stroke(chemin('M122 87q10-6 20 1')); c.restore();
    if (p.yeux === 'ravis' || p.yeux === 'fermes') { c.strokeStyle = '#1d2433'; c.lineWidth = 4; const d = p.yeux === 'ravis' ? ['M79 112q10-12 20 0', 'M121 112q10-12 20 0'] : ['M79 110q10 5 20 0', 'M121 110q10 5 20 0']; d.forEach(x => c.stroke(chemin(x))); }
    else for (const x of [89, 131]) { const g = p.yeux === 'grands' ? 1.18 : 1; ovale(c, x, 110, 13 * g, 15 * g, '#fff'); rond(c, x + p.rx, 111 + p.ry, 8.5 * (g > 1 ? .8 : 1), '#1a2036'); rond(c, x + 3 + p.rx, 107 + p.ry, 3, '#fff'); rond(c, x - 2.5 + p.rx, 114 + p.ry, 1.3, 'rgba(255,255,255,.8)'); }
    c.fillStyle = '#d9776a'; c.fill(chemin('M100 125q10-5 20 0q-2 7-10 10q-8-3-10-10z'));
    boucheRonde(c, 110, 146, 9 + p.bouche * 3, p, '#3a2a2e', BOUCHE_FERMEE);
    [[96, 137], [101, 141], [96, 143], [124, 137], [119, 141], [124, 143]].forEach(([x, y]) => rond(c, x, y, 1.3, '#c9b493'));
  }
  // La bouche s'ouvre avec la voix (p.bouche, de 0 à 1).
  function boucheRonde(c, x, y, l, p, encre, fermee) {
    if (p.bouche > .1) { const h = 3 + p.bouche * 13; c.beginPath(); c.moveTo(x - l, y); c.quadraticCurveTo(x, y + h * 2, x + l, y); c.quadraticCurveTo(x, y - 3, x - l, y); c.fillStyle = '#7a2e36'; c.fill(); if (p.bouche > .4) ovale(c, x, y + h * .72, l * .5, h * .25, '#d9776a'); return; }
    c.strokeStyle = encre; c.lineWidth = 3; c.lineCap = c.lineJoin = 'round';
    if (fermee && p.sourire < .9) c.stroke(chemin(fermee)); else { const s = p.sourire * 9; c.beginPath(); c.moveTo(x - l, y - s * .25); c.quadraticCurveTo(x, y + s, x + l, y - s * .25); c.stroke(); }
  }
  const pieds = (p, e) => p.pas == null ? [[-e, 0], [e, 0]] : [[-e * .4 + sin(p.pas) * 26, -max(0, cos(p.pas)) * 14], [e * .4 - sin(p.pas) * 26, -max(0, -cos(p.pas)) * 14]];

  function leo(c, p, t) {
    const hy = -96, q = pieds(p, 21);
    // la queue, avec son petit nuage
    const b = sin(t * 2.2) * 12; c.beginPath(); c.moveTo(-24, -44); c.quadraticCurveTo(-78, -30, -74 + b * .5, -88 + b * .3); c.strokeStyle = '#e8d8b8'; c.lineWidth = 9; c.lineCap = 'round'; c.stroke();
    [[-8, 2, 10], [7, 3, 9], [0, -8, 11]].forEach(([x, y, r]) => rond(c, -74 + b * .5 + x, -94 + b * .3 + y, r, '#eef3f4'));
    q.forEach(([x, y], i) => { membre(c, i ? 17 : -17, -40, x, y - 9, 40, i ? -1 : 1, 20, '#ecdcbc'); ovale(c, x + 4, y - 7, 16, 8.5, '#f7eed9'); });
    c.beginPath(); c.moveTo(-31, hy - 6); c.bezierCurveTo(-46, -50, -40, -28, 0, -27); c.bezierCurveTo(40, -28, 46, -50, 31, hy - 6); c.closePath(); c.fillStyle = '#efe0c2'; c.fill();
    ovale(c, 0, -55, 24, 25, '#fbf5e9');
    dans(c, 0, hy - 74 + p.teteY, 1.02, () => { c.translate(-110, -122); visageLion(c, p, t); }, p.tete);
    // l'écharpe verte de Dis Léo, par-dessus la crinière
    c.beginPath(); c.moveTo(-36, hy - 9); c.quadraticCurveTo(0, hy + 14, 36, hy - 9); c.lineTo(33, hy + 5); c.quadraticCurveTo(0, hy + 28, -33, hy + 5); c.closePath(); c.fillStyle = C.vert; c.fill();
    const v = sin(t * 2.6) * 3; forme(c, [[12, hy + 11], [27, hy + 6], [31 + v, hy + 40], [16 + v, hy + 42]], C.vertF);
    // les bras passent devant la crinière, sinon on ne verrait pas ses gestes
    for (const [x, m, k] of [[-31, p.mainG, 1], [31, p.mainD, -1]]) { const X = x + m[0] * 1.35, Y = hy + 10 + m[1] * (m[1] < 0 ? 1.15 : .8); membre(c, x, hy + 10, X, Y, 96, k, 19, '#e3d0a9'); const [bx, by] = membre(c, x, hy + 10, X, Y, 96, k, 15, '#f3e6cb', '#fbf3e2', 12); for (const d of [-5, 0, 5]) rond(c, bx + d, by - 1 + abs(d) * .3, 1.4, '#d9c39a'); }
  }
  function robot(c, p, t) {
    const roule = p.dx * .05 + (p.pas || 0), hy = -118;
    // une seule roue : il roule au lieu de marcher
    dans(c, 0, -22, 1, () => { rond(c, 0, 0, 22, '#4a5753'); rond(c, 0, 0, 13, '#dfe4e0'); for (let i = 0; i < 4; i++) trait(c, [[0, 0], [cos(i * TAU / 4) * 12, sin(i * TAU / 4) * 12]], '#8d9994', 3); }, roule);
    boite(c, -15, -62, 30, 34, 8, '#8d9994');
    membre(c, -41, hy + 14, -41 + p.mainG[0], hy + 14 + p.mainG[1], 78, 1, 11, '#8d9994', C.vert, 11);
    boite(c, -45, hy - 6, 90, 72, 24, '#f4f6f3'); boite(c, -45, hy + 36, 90, 30, 15, '#dfe4e0'); boite(c, -45, hy + 30, 90, 14, 0, '#dfe4e0');
    boite(c, -22, hy + 12, 44, 26, 9, '#23322c'); for (let i = 0; i < 3; i++) { const a = .3 + .7 * abs(sin(t * 3 + i * 1.1)); boite(c, -15 + i * 11, hy + 33 - a * 15, 7, a * 15, 3, '#7fc79a'); }
    membre(c, 41, hy + 14, 41 + p.mainD[0], hy + 14 + p.mainD[1], 78, -1, 11, '#8d9994', C.vert, 11);
    boite(c, -9, hy - 20, 18, 18, 4, '#8d9994');
    dans(c, 0, hy - 62 + p.teteY, 1, () => {
      const an = sin(t * 3.1) * 5; trait(c, [[0, -44], [an * .5, -60], [an, -72]], '#8d9994', 5); rond(c, an, -76, 9, p.bouche > .1 ? '#7fc79a' : C.vert);
      boite(c, -66, -14, 14, 30, 6, C.vert); boite(c, 52, -14, 14, 30, 6, C.vert);
      boite(c, -58, -46, 116, 90, 30, '#dfe4e0'); boite(c, -58, -48, 116, 86, 30, '#f7f9f6'); boite(c, -46, -35, 92, 62, 20, '#23322c');
      const e = '#a7e3bd'; c.fillStyle = e;
      for (const x of [-20, 20]) { const X = x + p.rx * 1.2, Y = -10 + p.ry * 1.2;
        if (p.yeux === 'ravis') { c.beginPath(); c.arc(X, Y + 5, 10, Math.PI, 0); c.strokeStyle = e; c.lineWidth = 5; c.lineCap = 'round'; c.stroke(); }
        else if (p.yeux === 'fermes') boite(c, X - 9, Y - 2, 18, 4, 2, e);
        else { const g = p.yeux === 'grands' ? 1.3 : 1; boite(c, X - 8 * g, Y - 11 * g, 16 * g, 22 * g, 8 * g, e); } }
      // la bouche : une onde qui suit la voix
      c.beginPath(); for (let i = -16; i <= 16; i += 4) { const y = 15 + (p.bouche > .06 ? sin(i * .8 + t * 26) * p.bouche * 7 : (1 - (i / 16) ** 2) * p.sourire * 4); i === -16 ? c.moveTo(i, y) : c.lineTo(i, y); } c.strokeStyle = e; c.lineWidth = 3.5; c.lineCap = c.lineJoin = 'round'; c.stroke();
    }, p.tete);
  }
  function humain(c, p, t) {
    const peau = '#9a6240', peauF = '#7f4e32', hy = -152, q = pieds(p, 17);
    q.forEach(([x, y], i) => { membre(c, i ? 13 : -13, -70, x, y - 10, 66, i ? -1 : 1, 22, '#3c4a52'); boite(c, x - 13, y - 14, 34, 14, 7, '#f1efe8'); boite(c, x - 13, y - 5, 34, 5, 2, '#c9cec8'); });
    membre(c, -29, hy + 12, -29 + p.mainG[0], hy + 12 + p.mainG[1], 78, 1, 18, C.brique, peau, 10);
    c.beginPath(); c.moveTo(-34, hy + 10); c.quadraticCurveTo(-32, hy - 4, 0, hy - 5); c.quadraticCurveTo(32, hy - 4, 34, hy + 10); c.lineTo(32, -66); c.quadraticCurveTo(0, -58, -32, -66); c.closePath(); c.fillStyle = C.terre; c.fill();
    boite(c, -17, hy + 48, 34, 20, 8, C.brique); trait(c, [[-7, hy + 6], [-8, hy + 26]], '#f1efe8', 3); trait(c, [[7, hy + 6], [8, hy + 22]], '#f1efe8', 3);
    membre(c, 29, hy + 12, 29 + p.mainD[0], hy + 12 + p.mainD[1], 78, -1, 18, C.brique, peau, 10);
    boite(c, -10, hy - 18, 20, 22, 8, peauF);
    dans(c, 0, hy - 58 + p.teteY, 1, () => {
      ovale(c, -47, 6, 9, 11, peauF); ovale(c, 47, 6, 9, 11, peauF);
      // les cheveux : de petites boucles
      for (let i = 0; i < 15; i++) { const a = Math.PI * (.98 + i / 14 * 1.04); rond(c, cos(a) * 41, -8 + sin(a) * 41, 14 + hasard(i) * 4, '#2b1e19'); }
      ovale(c, 0, 4, 46, 48, peau); for (let i = 0; i < 8; i++) rond(c, -34 + i * 9.7, -36 - sin(i / 7 * Math.PI) * 7, 11, '#2b1e19');
      ovale(c, 0, -30, 34, 9, '#2b1e19');
      const Y = 4;
      if (p.yeux === 'ravis' || p.yeux === 'fermes') { c.strokeStyle = '#1d1512'; c.lineWidth = 4; c.lineCap = 'round'; for (const x of [-18, 18]) { c.beginPath(); c.moveTo(x - 8, Y); c.quadraticCurveTo(x, Y + (p.yeux === 'ravis' ? -11 : 4), x + 8, Y); c.stroke(); } }
      else for (const x of [-18, 18]) { const g = p.yeux === 'grands' ? 1.2 : 1; ovale(c, x, Y, 9.5 * g, 11 * g, '#fff'); rond(c, x + p.rx * .8, Y + 1 + p.ry * .8, 6, '#1d1512'); rond(c, x + 2 + p.rx * .8, Y - 2 + p.ry * .8, 2, '#fff'); }
      c.strokeStyle = '#2b1e19'; c.lineWidth = 4.5; c.lineCap = 'round'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 10, -13 - p.sourcil); c.quadraticCurveTo(s * 18, -18 - p.sourcil, s * 27, -13 - p.sourcil * .7); c.stroke(); }
      c.beginPath(); c.moveTo(-3, 16); c.quadraticCurveTo(1, 20, 5, 16); c.strokeStyle = peauF; c.lineWidth = 3.5; c.stroke();
      c.globalAlpha *= .35; ovale(c, -29, 19, 8, 5, '#d9776a'); ovale(c, 29, 19, 8, 5, '#d9776a'); c.globalAlpha /= .35;
      boucheRonde(c, 0, 29, 11, p, '#4a2820', null);
    }, p.tete);
  }
  const TROUPE = { leo, robot, humain };
  function personnage(c, qui, x, y, e, p, t) {
    const haut = -p.dy;
    c.save(); c.globalAlpha *= .16 * (1 - borne(haut / 160)); ovale(c, x + p.dx * e, y + 3, 62 * e * (1 - haut / 300), 9 * e, '#12231b'); c.restore();
    dans(c, x + p.dx * e, y + p.dy * e, [e * (1 + p.pli), e * (1 - p.pli)], () => TROUPE[qui](c, p, t), p.penche);
  }

  // ================= Les objets (dans un carré de 100, centré en 0,0) =================
  const OBJETS = {
    rien() {},
    ampoule(c, t) { const a = .75 + .25 * sin(t * 3); for (let i = 0; i < 8; i++) { const an = i / 8 * TAU + .39; trait(c, [[cos(an) * 41, -10 + sin(an) * 41], [cos(an) * (45 + a * 5), -10 + sin(an) * (45 + a * 5)]], '#e9b18f', 5); } rond(c, 0, -10, 31, '#fbe8d2'); rond(c, -9, -19, 9, '#fff'); boite(c, -13, 17, 26, 9, 3, '#8d9994'); boite(c, -11, 28, 22, 8, 3, '#6d7a75'); trait(c, [[-10, -4], [-5, 6], [0, -6], [5, 6], [10, -4]], C.terre, 3.5); trait(c, [[-5, 6], [-5, 17]], C.terre, 3); trait(c, [[5, 6], [5, 17]], C.terre, 3); },
    loupe(c, t) { const x = sin(t * 1.6) * 5; dans(c, x, 0, 1, () => { trait(c, [[18, 18], [38, 38]], C.boisF, 13); rond(c, -6, -6, 32, C.vertF); rond(c, -6, -6, 25, '#e6f1f4'); c.beginPath(); c.arc(-6, -6, 17, 3.4, 4.5); c.strokeStyle = '#fff'; c.lineWidth = 5; c.lineCap = 'round'; c.stroke(); }); },
    livre(c, t) { forme(c, [[0, -24], [-44, -32], [-44, 28], [0, 36], [44, 28], [44, -32]], C.vertF); forme(c, [[0, -28], [-39, -35], [-39, 22], [0, 30]], '#fffdf6'); forme(c, [[0, -28], [39, -35], [39, 22], [0, 30]], '#f3eee0'); for (let i = 0; i < 4; i++) { trait(c, [[-32, -22 + i * 11], [-8, -18 + i * 11]], C.gris2, 3); trait(c, [[8, -18 + i * 11], [32, -22 + i * 11]], C.gris2, 3); } const k = t * .45 % 1, a = cos(k * Math.PI); forme(c, [[0, -28], [39 * a, -35 - sin(k * Math.PI) * 9], [39 * a, 22 - sin(k * Math.PI) * 9], [0, 30]], a > 0 ? '#fffdf6' : '#f8f3e6'); },
    ordinateur(c, t) { boite(c, -42, -36, 84, 56, 7, '#4a5753'); boite(c, -37, -31, 74, 46, 4, '#e8f2ec'); [22, 38, 16].forEach((l, i) => { const k = borne((t * .7 % 2.4) - i * .5); boite(c, -30, -24 + i * 12, l * k + 1, 6, 3, i === 1 ? C.terre : C.vert); }); forme(c, [[-50, 24], [50, 24], [44, 33], [-44, 33]], '#c9cec8'); },
    telephone(c, t) { const v = sin(t * 22) * (t % 2.4 < .5 ? .05 : 0); dans(c, 0, 0, 1, () => { boite(c, -25, -44, 50, 88, 11, '#2b3833'); boite(c, -20, -36, 40, 70, 5, '#eef4ef'); boite(c, -15, -28, 24, 13, 6, C.vertP); boite(c, -7, -10, 22, 13, 6, C.vert); boite(c, -15, 8, 27, 13, 6, C.vertP); }, v); },
    graphique(c, t) { trait(c, [[-40, -36], [-40, 36], [42, 36]], '#8d9994', 4); [22, 36, 30, 58].forEach((h, i) => { const k = ressort(borne((t - .2 - i * .15) / .8)); boite(c, -32 + i * 18, 33 - h * k, 13, h * k, 3, i === 3 ? C.terre : C.vert); }); },
    fusee(c, t) { dans(c, sin(t * 9) * 1.2, sin(t * 2) * 5, 1, () => { const f = 16 + sin(t * 30) * 5; forme(c, [[-9, 28], [0, 30 + f], [9, 28]], '#e0906b'); forme(c, [[-5, 28], [0, 30 + f * .55], [5, 28]], '#fbe8d2'); forme(c, [[-15, 6], [-30, 28], [-13, 24]], C.vertF); forme(c, [[15, 6], [30, 28], [13, 24]], C.vertF); c.beginPath(); c.moveTo(0, -46); c.bezierCurveTo(24, -22, 18, 16, 12, 28); c.lineTo(-12, 28); c.bezierCurveTo(-18, 16, -24, -22, 0, -46); c.fillStyle = '#f7f9f6'; c.fill(); c.beginPath(); c.moveTo(0, -46); c.bezierCurveTo(9, -37, 14, -29, 16, -21); c.lineTo(-16, -21); c.bezierCurveTo(-14, -29, -9, -37, 0, -46); c.fillStyle = C.terre; c.fill(); rond(c, 0, -5, 10, C.bleuF); rond(c, 0, -5, 7, '#bcd6e2'); }, .22); },
    planete(c, t) { rond(c, 0, 0, 38, C.bleu); c.save(); c.beginPath(); c.arc(0, 0, 38, 0, TAU); c.clip(); const d = t * 11 % 110; for (const o of [d - 110, d]) { ovale(c, o - 30, -12, 22, 13, '#6fae84', .3); ovale(c, o + 6, 13, 17, 21, '#6fae84', -.3); ovale(c, o + 38, -16, 15, 9, '#6fae84'); ovale(c, o - 52, 20, 13, 9, '#6fae84'); } c.globalAlpha *= .13; ovale(c, 24, 12, 34, 50, '#12231b', .5); c.restore(); },
    plante(c, t) { const b = sin(t * 1.6) * .07; forme(c, [[-22, 14], [22, 14], [16, 44], [-16, 44]], C.terre); boite(c, -26, 8, 52, 11, 4, C.brique); dans(c, 0, 10, 1, () => { trait(c, [[0, 0], [0, -46]], C.vertF, 5); const f = (y, s, r) => { c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(s * 13, y - 26, s * r, y - 20); c.quadraticCurveTo(s * 23, y + 2, 0, y); c.fillStyle = s > 0 ? C.vert : '#4b9a69'; c.fill(); }; f(-6, -1, 35); f(-15, 1, 36); f(-28, -1, 29); f(-36, 1, 26); ovale(c, 0, -50, 7, 12, '#7fc79a'); }, b); },
    argent(c, t) { for (let i = 0; i < 4; i++) { const k = sortie((t - .15 * i) / .5), y = 32 - i * 11 - (1 - k) * 40; c.globalAlpha *= k || .001; ovale(c, -14, y + 6, 26, 9, '#a97b52'); ovale(c, -14, y, 26, 9, '#d8ab7c'); c.globalAlpha /= k || .001; } const s = abs(cos(t * 1.8)); dans(c, 24, 6 + sin(t * 2) * 3, [max(.12, s), 1], () => { rond(c, 0, 0, 23, '#a97b52'); rond(c, 0, 0, 18, '#e2bb91'); c.beginPath(); c.arc(1, 0, 9, .8, TAU - .8); c.strokeStyle = '#8b6545'; c.lineWidth = 4; c.stroke(); trait(c, [[-10, -3], [3, -3]], '#8b6545', 3); trait(c, [[-10, 3], [3, 3]], '#8b6545', 3); }); },
    horloge(c, t) { rond(c, 0, 0, 42, C.vertF); rond(c, 0, 0, 35, '#fffdf6'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; trait(c, [[cos(a) * 28, sin(a) * 28], [cos(a) * 31, sin(a) * 31]], '#8d9994', i % 3 ? 2 : 4); } const a = t * 1.4 - Math.PI / 2; trait(c, [[0, 0], [cos(a / 6 - 1) * 16, sin(a / 6 - 1) * 16]], C.encre, 5); trait(c, [[0, 0], [cos(a) * 25, sin(a) * 25]], C.terre, 3.5); rond(c, 0, 0, 4, C.encre); },
    carte(c, t) { [[-45, 0], [-15, 8], [15, 0]].forEach(([x, d], i) => forme(c, [[x, -30 + d], [x + 30, -30 + (8 - d)], [x + 30, 30 + (8 - d)], [x, 30 + d]], ['#dcebdd', '#c8dfcd', '#dcebdd'][i])); c.setLineDash([6, 6]); trait(c, [[-34, 20], [-16, 4], [2, 16], [22, -2]], C.terre, 3.5); c.setLineDash([]); const y = -abs(sin(t * 2.4)) * 7; dans(c, 22, -6 + y, 1, () => { c.beginPath(); c.moveTo(0, 4); c.bezierCurveTo(-22, -20, -14, -38, 0, -38); c.bezierCurveTo(14, -38, 22, -20, 0, 4); c.fillStyle = C.brique; c.fill(); rond(c, 0, -22, 6, '#fff'); }); },
    document(c, t) { boite(c, -28, -40, 62, 80, 5, '#d5dad4'); boite(c, -33, -43, 62, 80, 5, '#fffdf8'); [30, 44, 40, 44, 24].forEach((l, i) => boite(c, -25, -32 + i * 11, l * borne(t * 1.6 - i * .3) + 1, 5, 2, i ? C.gris2 : C.vert)); const k = ressort(borne((t - 1.6) / .6)); if (k > 0) dans(c, 20, 26, k, () => { rond(c, 0, 0, 17, C.vert); trait(c, [[-7, 0], [-2, 6], [8, -6]], '#fff', 4.5); }); },
    coeur(c, t) { const b = 1 + max(0, sin(t * 5)) ** 6 * .14; dans(c, 0, 4, b, () => { c.beginPath(); c.moveTo(0, 34); c.bezierCurveTo(-56, -4, -36, -44, 0, -20); c.bezierCurveTo(36, -44, 56, -4, 0, 34); c.fillStyle = '#c9594a'; c.fill(); ovale(c, -19, -16, 8, 5, '#eaa095', -.6); }); },
    engrenage(c, t) { const roue = (x, y, r, n, f, a) => dans(c, x, y, 1, () => { for (let i = 0; i < n; i++) { c.save(); c.rotate(i / n * TAU); boite(c, r - 5, -r * .17, r * .36, r * .34, 2, f); c.restore(); } rond(c, 0, 0, r, f); rond(c, 0, 0, r * .42, '#f4f6f3'); }, a); roue(-12, -8, 26, 9, C.vert, t * .9); roue(26, 22, 17, 6, C.terre, -t * 1.35 + .3); },
    marteau(c, t) { const q = t % 1.3 / 1.3, a = q < .6 ? -.5 * doux(q / .6) : q < .72 ? mix(-.5, .32, (q - .6) / .12) : mix(.32, 0, (q - .72) / .28); boite(c, -40, 32, 42, 9, 3, C.bois); boite(c, -25, 24, 9, 9, 2, '#8d9994'); dans(c, 34, 32, 1, () => { boite(c, -58, -46, 60, 9, 4, C.boisF); c.save(); c.translate(-52, -42); boite(c, -11, -14, 22, 30, 4, '#4a5753'); c.restore(); }, a * .5); },
    nuage(c, t) { dans(c, sin(t) * 4, 0, 1, () => { [[-22, 8, 20], [2, -6, 27], [27, 7, 19]].forEach(([x, y, r]) => rond(c, x, y + 3, r, '#c9d6db')); boite(c, -40, 8, 84, 23, 11, '#c9d6db'); [[-22, 4, 20], [2, -10, 27], [27, 3, 19]].forEach(([x, y, r]) => rond(c, x, y, r, '#fff')); boite(c, -40, 5, 84, 22, 11, '#fff'); }); },
    soleil(c, t) { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t * .3; trait(c, [[cos(a) * 33, sin(a) * 33], [cos(a) * (i % 2 ? 41 : 46), sin(a) * (i % 2 ? 41 : 46)]], '#e0906b', 6); } rond(c, 0, 0, 26, '#eeb089'); rond(c, -7, -8, 9, '#f8d6bd'); },
    maison(c) { boite(c, 14, -38, 10, 22, 1, C.brique); boite(c, -30, -8, 60, 46, 3, '#fbf5e9'); forme(c, [[-42, -4], [0, -42], [42, -4]], C.terre); boite(c, -9, 10, 18, 28, 3, C.vertF); rond(c, 5, 25, 1.8, '#e2bb91'); boite(c, 14, 4, 11, 12, 2, '#bcd6e2'); boite(c, -25, 4, 11, 12, 2, '#bcd6e2'); },
    avion(c, t) { dans(c, 0, sin(t * 2) * 5, 1, () => { boite(c, -42, -9, 78, 20, 10, '#f7f9f6'); forme(c, [[-42, -2], [-52, -28], [-38, -28], [-26, -8]], C.vert); forme(c, [[-6, 4], [-24, 34], [-10, 34], [18, 5]], '#c9d6db'); forme(c, [[-2, -8], [-14, -28], [-4, -28], [15, -8]], '#dfe7ea'); boite(c, 20, -5, 11, 7, 3, C.bleuF); for (let i = 0; i < 5; i++) rond(c, -26 + i * 9, -1, 2.4, C.bleu); }, -.14); },
    micro(c, t) { boite(c, -17, -42, 34, 54, 17, C.vertF); for (let i = 0; i < 4; i++) trait(c, [[-9, -30 + i * 9], [9, -30 + i * 9]], '#7fc79a', 3); c.beginPath(); c.arc(0, -4, 27, .15, Math.PI - .15); c.strokeStyle = '#8d9994'; c.lineWidth = 5; c.stroke(); trait(c, [[0, 24], [0, 38]], '#8d9994', 5); trait(c, [[-14, 40], [14, 40]], '#8d9994', 6); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { c.globalAlpha *= .35 + .45 * abs(sin(t * 4 - i)); c.beginPath(); c.arc(0, -16, 31 + i * 9, s > 0 ? -.45 : Math.PI - .45, s > 0 ? .45 : Math.PI + .45); c.strokeStyle = C.terre; c.lineWidth = 4; c.stroke(); c.globalAlpha /= .35 + .45 * abs(sin(t * 4 - i)); } },
    pile(c, t) { boite(c, -44, -21, 80, 42, 9, '#4a5753'); boite(c, 37, -9, 8, 18, 3, '#4a5753'); boite(c, -38, -15, 68, 30, 5, '#eef4ef'); const k = min(4, Math.floor(t * 1.8 % 6)); for (let i = 0; i <= min(3, k); i++) boite(c, -34 + i * 16, -11, 12, 22, 3, C.vert); },
    diplome(c, t) { forme(c, [[0, -32], [48, -12], [0, 8], [-48, -12]], C.vertF); c.beginPath(); c.moveTo(-26, 0); c.lineTo(-26, 18); c.quadraticCurveTo(0, 34, 26, 18); c.lineTo(26, 0); c.lineTo(0, 11); c.closePath(); c.fillStyle = C.vert; c.fill(); const b = sin(t * 2.4) * 4; trait(c, [[0, -12], [38, -6], [38 + b * .5, 14]], C.terre, 3.5); rond(c, 38 + b * .5, 18, 6, C.terre); },
    balance(c, t) { const a = sin(t * 1.5) * .13; boite(c, -3, -34, 6, 66, 3, C.boisF); boite(c, -22, 32, 44, 8, 4, C.boisF); rond(c, 0, -36, 6, C.boisF); for (const s of [-1, 1]) { const x = s * 34 * cos(a), y = -30 + s * 34 * sin(a); trait(c, [[0, -30], [x, y]], C.bois, 5); trait(c, [[x - 13, y + 32], [x, y], [x + 13, y + 32]], '#8d9994', 2); c.beginPath(); c.arc(x, y + 31, 15, 0, Math.PI); c.fillStyle = s > 0 ? C.terre : C.vert; c.fill(); } },
    cerveau(c, t) { [[-18, -16, 18], [-28, 4, 17], [-14, 18, 17], [18, -16, 18], [28, 4, 17], [14, 18, 17], [-4, -4, 20], [5, 2, 20]].forEach(([x, y, r]) => rond(c, x, y, r, '#e3a595')); c.strokeStyle = '#c57f6d'; c.lineWidth = 3.5; c.lineCap = 'round'; ['M0 -32Q-5 0 0 34', 'M-10 -20Q-24 -22 -24 -8', 'M-34 6Q-22 4 -18 16', 'M12 -20Q26 -20 23 -6', 'M34 8Q22 6 17 18', 'M-9 2Q-16 4 -12 -8', 'M9 6Q16 8 13 -4'].forEach(d => c.stroke(chemin(d))); for (let i = 0; i < 3; i++) { const k = (t * .8 + i / 3) % 1; c.globalAlpha *= 1 - k || .001; rond(c, [-26, 26, 0][i], [-26, -24, -36][i] - k * 14, 4.5, C.vert); c.globalAlpha /= 1 - k || .001; } },
    bouclier(c, t) { const f = 'M0 -44Q20 -30 38 -30Q40 22 0 44Q-40 22 -38 -30Q-20 -30 0 -44Z'; c.fillStyle = C.vertF; c.fill(chemin(f)); dans(c, 0, 0, .8, () => { c.fillStyle = C.vert; c.fill(chemin(f)); }); const k = sortie((t - .5) / .5); if (k > 0) trait(c, k < .4 ? [[-15, 1], [mix(-15, -4, k / .4), mix(1, 13, k / .4)]] : [[-15, 1], [-4, 13], [mix(-4, 17, (k - .4) / .6), mix(13, -13, (k - .4) / .6)]], '#fff', 8); },
  };

  // ================= Les décors =================
  // L, H : la taille ; s : la ligne du sol ; t : pour les petits mouvements.
  const nuageCiel = (c, x, y, e, f) => dans(c, x, y, e, () => { rond(c, -32, 4, 22, f); rond(c, 0, -10, 32, f); rond(c, 34, 2, 24, f); boite(c, -52, 0, 108, 26, 13, f); });
  const fond = (c, L, H, s, haut, sol, sol2) => { c.fillStyle = haut; c.fillRect(0, 0, L, H); c.fillStyle = sol; c.fillRect(0, s, L, H - s); if (sol2) { c.fillStyle = sol2; c.fillRect(0, s, L, 7); } };
  const FONDS = {
    bureau(c, L, H, s, t) { fond(c, L, H, s, '#eef0eb', '#d9cbb6', '#c6b498'); boite(c, L * .06, H * .1, L * .2, s * .5, 10, '#fff'); boite(c, L * .06 + 9, H * .1 + 9, L * .2 - 18, s * .5 - 18, 5, '#cfe1e8'); nuageCiel(c, L * .16 + sin(t * .3) * 18, H * .1 + s * .18, .7, '#fff'); c.fillStyle = '#fff'; c.fillRect(L * .16 - 4, H * .1, 8, s * .5);
      const x = L * .8; boite(c, x - 100, s * .26, 210, 10, 4, C.bois); [[-86, 34, C.vert], [-68, 42, '#8d9994'], [-52, 30, C.terre], [-38, 38, C.bleu], [28, 36, C.vertF], [46, 28, '#d8ab7c']].forEach(([d, h, f]) => boite(c, x + d, s * .26 - h, 14, h, 2, f)); boite(c, x + 78, s * .26 - 22, 22, 22, 5, '#fff'); boite(c, L * .38, s - 104, L * .56, 14, 5, '#bfa282'); boite(c, L * .41, s - 92, 12, 92, 2, '#a98b6a'); boite(c, L * .91, s - 92, 12, 92, 2, '#a98b6a'); },
    classe(c, L, H, s, t) { fond(c, L, H, s, '#f1efe8', '#d4c3aa', '#bfa886'); const l = min(L * .86, 1000), x = (L - l) / 2; boite(c, x - 12, H * .07 - 12, l + 24, s * .66 + 24, 8, C.bois); boite(c, x, H * .07, l, s * .66, 3, '#2f5a47'); c.globalAlpha *= .16; for (let i = 0; i < 6; i++) ovale(c, x + l * (.1 + i * .16), H * .07 + s * (.14 + hasard(i) * .4), l * .1, s * .035, '#dfeee4', -.2); c.globalAlpha /= .16; boite(c, x, H * .07 + s * .66 + 6, l, 9, 3, C.boisF); boite(c, x + l * .1, H * .07 + s * .66 - 2, 38, 8, 3, '#fff'); boite(c, x + l * .16, H * .07 + s * .66 - 2, 24, 8, 3, '#e9b18f'); },
    ville(c, L, H, s, t) { fond(c, L, H, s, '#dfeaec', '#c4cac5', '#b0b8b2'); for (let i = 0; i < 3; i++) nuageCiel(c, (L * (.2 + i * .38) + t * 9) % (L + 240) - 120, H * (.09 + hasard(i) * .1), .9, '#f6fafa');
      for (const [n, f, k] of [[11, '#c9d8da', .72], [8, '#a9bfbf', .5]]) for (let i = 0; i < n; i++) { const l = L / n, h = s * k * (.55 + hasard(i + n) * .5), x = i * l; boite(c, x + 2, s - h, l - 5, h + 6, 4, f); for (let a = 0; a < 3; a++) for (let b = 0; b * 34 < h - 34; b++) if (hasard(i * 31 + a * 7 + b * 3 + n) > .35) boite(c, x + l * .18 + a * l * .24, s - h + 16 + b * 34, l * .13, 15, 2, hasard(i + a * 5 + b) > .7 ? '#f6dfcb' : '#e3eeee'); }
      c.fillStyle = '#d9ddd8'; c.fillRect(0, s - 2, L, 16); },
    nature(c, L, H, s, t) { fond(c, L, H, s, '#e2eff0', '#a9cfa9'); rond(c, L * .84, H * .15, 44, '#f3cdb2'); for (let i = 0; i < 3; i++) nuageCiel(c, (L * (.12 + i * .4) + t * 7) % (L + 240) - 120, H * (.1 + hasard(i + 4) * .09), 1, '#fff');
      ovale(c, L * .18, s + 40, L * .42, s * .36, '#bfdcc0'); ovale(c, L * .82, s + 50, L * .5, s * .42, '#b2d4b4'); c.fillStyle = '#a9cfa9'; c.fillRect(0, s, L, H - s);
      for (const [x, e] of [[.05, 1], [.95, 1.15], [.72, .6]]) dans(c, L * x, s + 6, e, () => { boite(c, -8, -76, 16, 78, 5, C.boisF); const b = sin(t * 1.1 + x * 9) * 3; rond(c, -26 + b, -92, 32, '#5d9f72'); rond(c, 26 + b, -94, 32, '#5d9f72'); rond(c, b, -122, 38, '#6fae84'); });
      for (let i = 0; i < 26; i++) { const x = hasard(i + 60) * L, y = s + 14 + hasard(i + 90) * (H - s - 20), b = sin(t * 2 + i) * 3; trait(c, [[x - 5, y], [x - 7 + b, y - 11]], '#7fb58a', 3); trait(c, [[x, y], [x + b, y - 15]], '#7fb58a', 3); } },
    espace(c, L, H, s, t) { fond(c, L, H, s, '#1b3038', '#c3cac8', '#d9dedb'); for (let i = 0; i < 70; i++) { c.globalAlpha *= .35 + .6 * abs(sin(t * (.6 + hasard(i)) + i)); rond(c, hasard(i + 1) * L, hasard(i + 200) * s, 1.2 + hasard(i + 9) * 2, '#eaf3f0'); c.globalAlpha /= .35 + .6 * abs(sin(t * (.6 + hasard(i)) + i)); } dans(c, L * .87, H * .16, 1.1, () => OBJETS.planete(c, t * .5)); [[.1, 34], [.34, 20], [.66, 26], [.94, 18]].forEach(([x, r]) => { ovale(c, L * x, s + 34 + r, r * 1.8, r * .5, '#a9b2af'); ovale(c, L * x, s + 37 + r, r * 1.6, r * .38, '#b8c0bd'); }); },
    maison(c, L, H, s, t) { fond(c, L, H, s, '#f3ebdf', '#c9a987', '#b58a63'); for (let x = 0; x < L; x += 64) { c.fillStyle = 'rgba(181,138,99,.10)'; c.fillRect(x, 0, 30, s); } boite(c, L * .73, H * .1, L * .17, s * .4, 8, '#fff'); boite(c, L * .73 + 9, H * .1 + 9, L * .17 - 18, s * .4 - 18, 4, '#cfe1e8'); forme(c, [[L * .71, H * .08], [L * .77, H * .08], [L * .73, H * .1 + s * .46], [L * .71, H * .1 + s * .46]], '#a9c9b3'); forme(c, [[L * .92, H * .08], [L * .86, H * .08], [L * .9, H * .1 + s * .46], [L * .92, H * .1 + s * .46]], '#a9c9b3');
      const x = L * .1; boite(c, x, s - 130, 250, 92, 26, '#8fb79c'); boite(c, x - 20, s - 92, 48, 76, 20, '#7ba98a'); boite(c, x + 222, s - 92, 48, 76, 20, '#7ba98a'); boite(c, x + 8, s - 70, 234, 46, 14, '#9fc4ab'); boite(c, x + 4, s - 22, 12, 22, 2, C.boisF); boite(c, x + 234, s - 22, 12, 22, 2, C.boisF); boite(c, L * .2, H * .13, 84, 64, 4, C.bois); boite(c, L * .2 + 7, H * .13 + 7, 70, 50, 2, '#eef4ef'); ovale(c, L * .2 + 42, H * .13 + 48, 32, 14, '#8fb79c'); ovale(c, L * .5, s + 60, L * .32, 28, '#e4cdb0'); },
    labo(c, L, H, s, t) { fond(c, L, H, s, '#e9efed', '#cfd7d3', '#b9c3be'); for (let x = 40; x < L; x += 80) { c.fillStyle = 'rgba(141,153,148,.13)'; c.fillRect(x, 0, 2, s); } for (let y = 40; y < s; y += 80) { c.fillStyle = 'rgba(141,153,148,.13)'; c.fillRect(0, y, L, 2); }
      boite(c, L * .05, s - 96, L * .9, 16, 5, '#fff'); boite(c, L * .07, s - 82, L * .86, 82, 3, '#dfe5e2'); for (let i = 0; i < 4; i++) boite(c, L * (.1 + i * .215), s - 70, L * .17, 56, 4, '#eef2f0');
      const fiole = (x, f, k) => dans(c, x, s - 96, 1, () => { forme(c, [[-8, -62], [8, -62], [8, -38], [27, -4], [-27, -4]], 'rgba(255,255,255,.85)'); forme(c, [[-17, -22], [17, -22], [27, -3], [-27, -3]], f); boite(c, -11, -68, 22, 8, 3, '#c9d3ce'); for (let i = 0; i < 3; i++) { const q = (t * .6 + i / 3 + k) % 1; rond(c, (hasard(i + k * 9) - .5) * 18, -8 - q * 40, 3.4 * (1 - q), '#fff'); } }); fiole(L * .13, '#7fc79a', .1); fiole(L * .87, '#e0906b', .5); boite(c, L * .19, s - 150, 74, 54, 6, '#4a5753'); c.beginPath(); for (let i = 0; i <= 30; i++) { const y = s - 123 + sin(i * .7 + t * 5) * 9 * sin(i / 30 * Math.PI); i ? c.lineTo(L * .19 + 7 + i * 2, y) : c.moveTo(L * .19 + 7, y); } c.strokeStyle = '#7fc79a'; c.lineWidth = 3; c.stroke(); },
    marche(c, L, H, s, t) { fond(c, L, H, s, '#e6eeea', '#d8c9b1', '#c6b498'); nuageCiel(c, (L * .3 + t * 8) % (L + 200) - 100, H * .09, .9, '#fff'); const n = L > H ? 3 : 2; for (let i = 0; i < n; i++) { const l = L / n * .8, x = L / n * (i + .1), y = s - s * .52, f = [C.vert, C.terre, C.bleu][i]; boite(c, x + 8, y, 9, s - y, 2, C.boisF); boite(c, x + l - 17, y, 9, s - y, 2, C.boisF); const b = 7, w = l / b; for (let k = 0; k < b; k++) { c.fillStyle = k % 2 ? '#fbfaf6' : f; c.fillRect(x + k * w, y - 26, w + .6, 44); c.beginPath(); c.arc(x + (k + .5) * w, y + 18, w / 2, 0, Math.PI); c.fill(); } boite(c, x, s - 96, l, 96, 4, C.bois); boite(c, x, s - 104, l, 14, 4, '#c9a987'); for (let k = 0; k < Math.floor(l / 28); k++) rond(c, x + 18 + k * 28, s - 112, 13, ['#c9594a', '#7fae6e', '#e0906b'][(k + i) % 3]); } },
  };

  // ================= Le texte =================
  // « Oui ! » : le signe reste collé à son mot, jamais seul au début d'une ligne.
  const mots = t => String(t || '').replace(/[\s]+([!?:;»%€])/g, '\u00a0$1').replace(/«\s+/g, '«\u00a0').split(/[ \t\n\r]+/).filter(Boolean);
  function lignes(c, texte, large) { const o = []; let l = ''; for (const m of mots(texte)) { const e = l ? l + ' ' + m : m; if (l && c.measureText(e).width > large) { o.push(l); l = m; } else l = e; } if (l) o.push(l); return o; }
  // La plus grande taille qui tient dans la place donnée.
  function ajuster(c, texte, large, n, tMax, tMin, gras = 800, egal = true) { for (let t = tMax; ; t -= 2) { c.font = `${gras} ${t}px ${POLICE}`; const l = lignes(c, texte, large); if ((l.length <= n && l.every(x => c.measureText(x).width <= large)) || t <= tMin) return { t, l: l.length > n ? couper(c, l.slice(0, n), large) : egal ? equilibrer(c, texte, large, l) : l }; } }
  const couper = (c, l, large) => { let d = l.at(-1); while (d && c.measureText(d + '…').width > large) d = d.slice(0, -1); return [...l.slice(0, -1), d.trimEnd() + '…']; };
  // Des lignes de longueur proche : pas un mot tout seul sur la dernière.
  function equilibrer(c, texte, large, l) { if (l.length < 2) return l; let g = l; for (let w = large - 20; w > large * .5; w -= 20) { const e = lignes(c, texte, w); if (e.length > l.length || e.some(x => c.measureText(x).width > w)) break; g = e; } return g; }
  // Un titre dont les mots montent l'un après l'autre.
  function titreAnime(c, { t: taille, l }, x, y, u, couleur, centre) {
    c.font = `800 ${taille}px ${POLICE}`; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; let i = 0;
    l.forEach((lig, k) => { let X = centre ? x - c.measureText(lig).width / 2 : x; const e = c.measureText(' ').width; for (const m of lig.split(' ')) { const q = sortie((u - i * .07) / .4); if (q > 0) { c.save(); c.globalAlpha *= q; c.fillStyle = couleur; c.fillText(m, X, y + k * taille * 1.08 + (1 - q) * 26); c.restore(); } X += c.measureText(m).width + e; i++; } });
    return l.length * taille * 1.08;
  }

  // ================= Le minutage =================
  const INTRO = 2, OUTRO = 3.4, AVANT = .55, APRES = .6;
  const dureeLue = texte => borne(.9 + String(texte || '').length / 14.5, 2, 13); // lecture à voix posée, quand on n'a pas de son
  // sons : [{duree, niveaux?:[…], pas?:1/30} | null], une case par scène.
  function plan(sc, sons = []) {
    let d = INTRO; const scenes = sc.scenes.map((s, i) => { const parole = sons[i]?.duree || dureeLue(s.texte), av = AVANT + (s.action === 'marche' && !s.tableau ? .8 : 0), o = { debut: d, voix: d + av, finVoix: d + av + parole, parole, son: sons[i] || null }; o.finGestes = max(o.finVoix, o.voix + 1.7 * (aVie(s) ? 0 : s.tableau?.gestes?.length || 0), s.donnee && aVie(s) ? o.voix + 1.2 + .75 * LeoChiffres.combien(s.donnee) : 0); d = o.fin = o.finGestes + APRES; return o; });
    return { intro: INTRO, scenes, finScenes: d, duree: d + OUTRO };
  }
  // Le mouvement de la bouche : le vrai volume de la voix, sinon une cadence qui suit les mots.
  function niveau(p, sc, t) {
    const u = t - p.voix; if (u < 0 || u > p.parole) return 0;
    if (p.son?.niveaux) { const x = u / (p.son.pas || 1 / 30), i = Math.floor(x), n = p.son.niveaux; return mix(n[i] || 0, n[i + 1] || 0, x - i); }
    const car = sc.texte[Math.floor(u / p.parole * sc.texte.length)] || ''; return /[\s,.;:!?]/.test(car) ? .05 : .25 + .6 * abs(sin(u * 13)) * (.6 + .4 * hasard(Math.floor(u * 7)));
  }
  const sceneA = (pl, t) => { let i = pl.scenes.findIndex(s => t < s.fin); return i < 0 ? pl.scenes.length - 1 : i; };

  // Le rideau : les nuages de la crinière passent devant, et la scène change derrière. k va de 0 à 1 ; à .5 tout est couvert.
  function rideau(c, L, H, k) {
    if (k <= 0 || k >= 1) return; const n = Math.ceil(H / 95) + 1, l = L + 620, x = mix(-l, L + 310, k * .5 + doux(k) * .5) + 0;
    c.fillStyle = '#f1f5f6'; c.fillRect(x + 150, 0, l - 300, H);
    for (const [f, d, r] of [['#dfe7ea', 0, 96], ['#f1f5f6', 34, 88], ['#ffffff', 74, 70]]) for (let i = 0; i <= n; i++) { const y = i * 95 - 20 + (hasard(i + d) - .5) * 30, q = (hasard(i * 3 + d) - .5) * 46; rond(c, x + 130 + d + q, y, r, f); rond(c, x + l - 130 - d + q, y, r, f); }
  }
  const pastille = (c, texte, x, y, taille, fondC, encre, ancre = 'left') => { c.font = `650 ${taille}px ${POLICE}`; const l = c.measureText(texte).width + taille * 1.3, h = taille * 1.85, X = ancre === 'right' ? x - l : ancre === 'center' ? x - l / 2 : x; boite(c, X, y, l, h, h / 2, fondC); c.fillStyle = encre; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(texte, X + taille * .65, y + h / 2 + 1); return l; };
  // Un nom de site trop long finit par « … » plutôt que de passer sur le nom de celui qui parle.
  const tenirEn = (c, texte, taille, large) => { c.font = `650 ${taille}px ${POLICE}`; let x = texte; while (x.length > 12 && c.measureText(x).width > large - taille * 1.3) x = x.replace(/…$/, '').slice(0, -1).trimEnd() + '…'; return x; };
  const siteDe = x => String(x?.site || (() => { try { return new URL(x.url).hostname; } catch { return ''; } })()).replace(/^www\./, '');

  // ce qui est dit : les mots se colorent au rythme de la voix
  function sousTitre(c, s, p, t, u, sc, { xB, lB, bas, sens, haut, tMax, n: nMax, egal = false, decale = 24 }) {
    const kS = sortie((u - .2) / .4); c.textAlign = 'left';
    const st = ajuster(c, s.texte, lB - 64, nMax, tMax, 20, 600, egal), hL = st.t * 1.3, hS = st.l.length * hL + (haut ? 50 : 34), yB = bas - hS + (1 - kS) * 50;
    c.save(); c.globalAlpha *= kS; boite(c, xB, yB + 5, lB, hS, 24, 'rgba(18,35,27,.16)'); boite(c, xB, yB, lB, hS, 24, '#ffffff');
    c.font = `600 ${st.t}px ${POLICE}`; c.textBaseline = 'alphabetic'; const total = st.l.join(' ').length, lu = borne((t - p.voix) / p.parole) * total + 1; let n = 0;
    st.l.forEach((lig, k2) => { let x = xB + 32; const y = yB + (haut ? 31 : 17) + hL * k2 + st.t, e = c.measureText(' ').width; for (const m of lig.split(' ')) { c.fillStyle = n <= lu && t >= p.voix ? C.encre : '#98a29c'; c.fillText(m, x, y); x += c.measureText(m).width + e; n += m.length + 1; } });
    const lNom = pastille(c, NOMS[s.qui], sens > 0 ? xB + decale : xB + lB - 24, yB - 17, haut ? 21 : 18, { leo: C.vert, robot: '#4a5753', humain: C.brique }[s.qui], '#fff', sens > 0 ? 'left' : 'right');
    const so = s.fait && !s.modifie && sc.sources.find(x => x.n === s.fait.n); if (s.calcul && s.donnee?.type === 'liste') { /* des choix, pas un calcul : rien à prouver ici */ } else if (s.calcul) pastille(c, 'Calcul de Léo', sens > 0 ? xB + lB - 24 : xB + 24, yB - 17, haut ? 21 : 17, C.vertP, C.vertF, sens > 0 ? 'right' : 'left'); else if (so) pastille(c, tenirEn(c, `${s.dit ? 'À lire' : 'Source'} ${so.n} · ${so.date ? `${siteDe(so).slice(0, 24)} · ${so.date}` : siteDe(so)}`.slice(0, 56), haut ? 21 : 17, lB - decale - lNom - 24 - 14), sens > 0 ? xB + lB - 24 : xB + 24, yB - 17, haut ? 21 : 17, C.vertP, C.vertF, sens > 0 ? 'right' : 'left');
    c.restore(); return yB;
  }

  // ================= Une scène avec un tableau : on montre le mécanisme, Léo raconte dans son coin =================
  // Une scène de simulation (public/animation-chiffres.js) : Noé, le personnage inventé, et ses chiffres.
  const aVie = s => !!((s?.donnee || s?.acte && !s.tableau) && globalThis.LeoChiffres), INVENTE = 'Personnage inventé · calcul, pas un conseil';
  const aTableau = s => !!(s?.tableau?.acteurs?.length && globalThis.LeoScene), DEDANS = ['corps', 'sang'];
  // Entre deux scènes : même monde → l'histoire continue ; on entre dans le corps → on plonge ; sinon les nuages passent.
  function passage(a, b) { if (aVie(a) || aVie(b)) return aVie(a) && aVie(b) && LeoChiffres.suite(a, b) ? 'suite' : 'rideau'; if (!aTableau(a) || !aTableau(b)) return 'rideau'; const x = a.tableau.monde, y = b.tableau.monde; return x === y ? 'suite' : DEDANS.includes(y) && (DEDANS.includes(x) || a.tableau.acteurs.some(q => /^(corps|person|man|woman|child|boy|girl|baby|old)/.test(q.dessin))) ? 'plonge' : 'rideau'; }
  // Le médaillon : celui qui parle, en buste, qui regarde et montre l'action. Sa tête dépasse un peu du rond.
  function medaillon(c, qui, x, y, r, pp, t) {
    rond(c, x, y + 5, r + 6, 'rgba(18,35,27,.18)'); rond(c, x, y, r + 6, '#ffffff'); rond(c, x, y, r, { leo: '#d5e8db', robot: '#dfe4e0', humain: '#f0dcd0' }[qui]);
    const e = r / { leo: 100, robot: 92, humain: 88 }[qui]; c.save(); c.beginPath(); c.arc(x, y, r, 0, Math.PI); c.lineTo(x - r, y - r * 3); c.lineTo(x + r * 2.4, y - r * 3); c.lineTo(x + r * 2.4, y); c.closePath(); c.clip();
    dans(c, x, y + { leo: 150, robot: 160, humain: 190 }[qui] * e, [e * (1 + pp.pli), e * (1 - pp.pli)], () => TROUPE[qui](c, pp, t), pp.penche); c.restore();
  }
  function dessinerTableau(c, L, H, t, sc, pl, i) {
    const s = sc.scenes[i], p = pl.scenes[i], u = t - p.debut, haut = H > L, duree = p.fin - p.debut, ici = q => ({ tableau: sc.scenes[q].tableau, duree: pl.scenes[q].fin - pl.scenes[q].debut, voix: [pl.scenes[q].voix - pl.scenes[q].debut, pl.scenes[q].finGestes - pl.scenes[q].debut] });
    let d = i; while (d > 0 && passage(sc.scenes[d - 1], sc.scenes[d]) === 'suite') d--;
    // la plongée : on avance vers la poitrine, puis on se retrouve dedans
    const D = .55, vers = sc.scenes[i + 1] && passage(s, sc.scenes[i + 1]) === 'plonge' ? borne((u - duree + D) / D) : 0, de = i && passage(sc.scenes[i - 1], s) === 'plonge' ? borne(1 - u / D) : 0; c.save();
    if (vers > 0) { const [x, y] = LeoScene.plongee(L, H, s.tableau, haut) || [L / 2, H * .42], z = 1 + vers ** 2.2 * 7; c.translate(mix(x, L / 2, vers * vers), mix(y, H * .42, vers * vers)); c.scale(z, z); c.translate(-x, -y); } else if (de > 0) { const z = 1 + de * de * .5; c.translate(L / 2, H * .42); c.scale(z, z); c.translate(-L / 2, -H * .42); }
    LeoScene.dessiner(c, L, H, u, duree, s.tableau, { histoire: Array.from({ length: i - d }, (_, n) => ici(d + n)), voix: ici(i).voix, t, i, haut }); c.restore();
    const flash = vers > 0 ? doux((vers - .45) / .5) : doux(de * 1.1); if (flash > 0) { c.save(); c.globalAlpha *= flash; c.fillStyle = '#f7ddd2'; c.fillRect(0, 0, L, H); c.restore(); }
    // en haut : le titre court, le chiffre, et le rappel que c'est un dessin
    c.textAlign = 'left'; const k = sortie((u - .25) / .4), sort = 1 - borne((u - duree + .25) / .25) * (passage(s, sc.scenes[i + 1]) === 'suite' ? 1 : 0), x0 = haut ? 36 : 40, note = haut ? 19 : 17, court = /^Ce (?:que dit |qu’on sait)/.test(s.court || '') ? 'Le savais-tu ?' : s.court || '', tit = ajuster(c, court, haut ? L - 128 : L * (s.chiffre ? .5 : .66), haut ? 2 : 1, haut ? 46 : 38, 22), hT = tit.l.length ? tit.l.length * tit.t * 1.1 + (haut ? 26 : 24) : 0, lT = tit.l.length ? max(...tit.l.map(x => c.measureText(x).width)) + 50 : 0, yB0 = s.etat && globalThis.LeoChiffres ? leBandeau(c, L, H, t, u, sc, i) : 0, yT = yB0 ? yB0 + (haut ? 66 : 14) : haut ? 74 : 20;
    if (k > 0 && tit.l.length) { c.save(); c.globalAlpha *= k * sort; boite(c, x0, yT + 5, lT, hT, 18, 'rgba(18,35,27,.14)'); boite(c, x0, yT, lT, hT, 18, C.papier); boite(c, x0, yT, 9, hT, 4.5, C.vert); titreAnime(c, tit, x0 + 28, yT + (haut ? 13 : 11) + tit.t * .86, u - .25, C.encre, false); c.restore(); }
    if (s.chiffre && u > .9) { const q = ressort((u - .9) / .7) * sort; let n = haut ? 48 : 40; for (; n > 22; n -= 2) { c.font = `850 ${n}px ${POLICE}`; if (c.measureText(s.chiffre).width <= (haut ? L * .8 : L * .3)) break; } const l = c.measureText(s.chiffre).width + n, h2 = haut ? n * 1.4 : hT || n * 1.5, x = haut ? x0 : tit.l.length ? x0 + lT + 16 : x0, y = haut ? yT + (tit.l.length ? hT + 14 : 0) : yT; if (q > .01) dans(c, x + l / 2, y + h2 / 2, q, () => { boite(c, -l / 2, -h2 / 2, l, h2, 18, C.vert); c.font = `850 ${n}px ${POLICE}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.chiffre, 0, 2); }); }
    pastille(c, sc.simulation || s.acte ? INVENTE : 'Dessin simplifié', L - (haut ? 24 : 26), yB0 && haut ? yB0 + 14 : haut ? 22 : 24, sc.simulation || s.acte ? note + 2 : note, 'rgba(255,255,255,.88)', C.doux, 'right');
    // en bas : celui qui raconte, et ce qu'il dit
    raconte(c, L, H, t, u, sc, s, p, haut, i > d && sc.scenes[i - 1]?.qui === s.qui);
  }

  // ================= Une scène de simulation : Noé vit à gauche (ou en bas), ses chiffres bougent à droite (ou en haut) =================
  const infos = sc => { const m = sc.simulation || {}, r = m.resume || {}; return { devise: m.devise || '$', nom: m.nom || 'Noé', ageDebut: r.ageDebut, ageFin: r.ageFin }; };
  function leBandeau(c, L, H, t, u, sc, i) { const s = sc.scenes[i], avant = sc.scenes.slice(0, i).findLast(x => x.etat)?.etat || null; return LeoChiffres.bandeau(c, L, H, avant, s.etat, (u - .5) / 1.3, { ...infos(sc), acte: s.acte, t }); }
  // Le petit dessin d'une ligne : la bibliothèque des tableaux, sinon les objets de Léo.
  const petitDessin = (c, nom, t) => { if (OBJETS[nom]) OBJETS[nom](c, t); else if (globalThis.LeoScene) { try { LeoScene.objet(c, nom, t); } catch { /* sans dessin */ } } };
  function dessinerVie(c, L, H, t, sc, pl, i) {
    const s = sc.scenes[i], p = pl.scenes[i], u = t - p.debut, haut = H > L, duree = p.fin - p.debut, avant = sc.scenes[i - 1], lie = avant && passage(avant, s) === 'suite', relie = sc.scenes[i + 1] && passage(s, sc.scenes[i + 1]) === 'suite', d = s.donnee, inf = infos(sc);
    LeoChiffres.vie(c, L, H, s, u, { t, duree, avant: lie ? avant : null, seul: !d }); c.textAlign = 'left';
    const yB = s.etat ? leBandeau(c, L, H, t, u, sc, i) : 0; pastille(c, INVENTE, haut ? L / 2 : L - 26, haut ? (yB || 20) + 13 : 26, haut ? 23 : 19, 'rgba(255,255,255,.9)', C.doux, haut ? 'center' : 'right');
    // la carte du chiffre : elle reste en place quand l'histoire continue, seul son contenu change
    const K = haut ? { x: 28, y: (yB || 20) + 68, l: L - 56, b: 672 } : { x: 500, y: 92, l: 744, b: 556 }, m = haut ? 26 : 28, entre = lie ? 1 : sortie((u + .1) / .5), k = sortie((u - .15) / .35), sort = relie ? 1 - borne((u - duree + .25) / .25) : 1;
    if (d) {
      c.save(); c.globalAlpha *= entre; boite(c, K.x, K.y + 6, K.l, K.b - K.y, 26, 'rgba(18,35,27,.15)'); boite(c, K.x, K.y, K.l, K.b - K.y, 26, C.papier); c.restore(); let y = K.y + m * .8;
      if (s.court) { const q = ajuster(c, s.court, K.l - m * 2 - 14, haut ? 2 : 1, haut ? 40 : 34, haut ? 28 : 22), hT = q.l.length * q.t * 1.08; c.save(); c.globalAlpha *= k * sort; boite(c, K.x + m, y + 2, 7, hT - 2, 3.5, C.vert); titreAnime(c, q, K.x + m + 20, y + q.t * .85, u - .1, C.encre, false); c.restore(); y += hT + (haut ? 14 : 14); }
      c.save(); c.globalAlpha *= k * sort; c.translate(0, (1 - k) * 14); LeoChiffres.dessiner(c, { x: K.x + m, y, l: K.l - m * 2, h: K.b - m * .8 - y }, d, (t - p.voix) / max(.1, p.finGestes - p.voix), { haut, devise: inf.devise, t: u, objet: petitDessin }); c.restore();
    } else {
      // pas de chiffre : le titre, un objet, et Noé en grand
      const q = ajuster(c, s.court || '', haut ? L * .8 : L * .42, 3, haut ? 58 : 52, 26), hT = q.l.length * q.t * 1.08, l = q.l.length ? max(...q.l.map(x => c.measureText(x).width)) + 62 : 0, x = haut ? L / 2 - l / 2 : L * .53, y = haut ? (yB || 20) + 74 : 118;
      if (l) { c.save(); c.globalAlpha *= k * sort; boite(c, x, y + 5, l, hT + 40, 22, 'rgba(18,35,27,.13)'); boite(c, x, y, l, hT + 40, 22, C.papier); boite(c, x, y, 9, hT + 40, 4.5, C.vert); titreAnime(c, q, x + 32, y + 20 + q.t * .84, u - .15, C.encre, false); c.restore(); }
      const kO = ressort((u - .6) / .8) * sort, r = haut ? 66 : 92, xO = haut ? L * .2 : L * .74, yO = (haut ? 372 : 400) + sin(t * 1.7) * 4; if (s.objet && s.objet !== 'rien' && OBJETS[s.objet] && kO > 0) { rond(c, xO, yO + 6, r * kO, 'rgba(18,35,27,.13)'); rond(c, xO, yO, r * kO, C.papier); rond(c, xO, yO, r * .93 * kO, '#e6f0e8'); dans(c, xO, yO, r / 62 * kO, () => OBJETS[s.objet](c, max(0, u - .8))); }
      if (s.chiffre && u > .9) { const z = ressort((u - .9) / .7) * sort; let n = 66; for (; n > 28; n -= 2) { c.font = `850 ${n}px ${POLICE}`; if (c.measureText(s.chiffre).width <= (haut ? L * .7 : L * .36)) break; } const w = c.measureText(s.chiffre).width + 44, h2 = n * 1.3; if (z > .01) dans(c, haut ? L / 2 : x + w / 2, y + hT + 40 + 20 + h2 / 2, z, () => { boite(c, -w / 2, -h2 / 2, w, h2, 22, C.vert); c.font = `850 ${n}px ${POLICE}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.chiffre, 0, 2); }); }
    }
    raconte(c, L, H, t, u, sc, s, p, haut, lie && avant.qui === s.qui, 4); // quatre lignes au plus : ses pieds restent visibles
  }
  // En bas : le médaillon de celui qui raconte, et ce qu'il dit.
  function raconte(c, L, H, t, u, sc, s, p, haut, deja, lignesMax = 5) {
    const yS = sousTitre(c, s, p, t, u, sc, { xB: haut ? L * .04 : 190, lB: haut ? L * .92 : L - 214, bas: H * .965, sens: 1, haut, tMax: haut ? 35 : 30, n: haut ? lignesMax : 2, egal: true, decale: haut ? 172 : 24 });
    const geste = s.qui === 'humain' ? 'reflechit' : 'pointe', pp = pose(geste, deja ? 9 + t : u, 1, niveau(p, s, t), 0); pp.rx = 4; pp.ry = -2.5; if (geste === 'pointe') { pp.mainD = [72 + sin(t * 1.6) * 4, -96 + sin(t * 2.1) * 6]; pp.mainG = [-20, 46]; }
    dans(c, haut ? 100 : 98, haut ? yS - 58 : H - 92, max(.01, deja ? 1 : sortie((u - .05) / .5)), () => medaillon(c, s.qui, 0, 0, haut ? 76 : 74, pp, t));
  }

  function dessinerScene(c, L, H, t, sc, pl, i) {
    if (aVie(sc.scenes[i])) return dessinerVie(c, L, H, t, sc, pl, i);
    if (aTableau(sc.scenes[i])) return dessinerTableau(c, L, H, t, sc, pl, i);
    const s = sc.scenes[i], p = pl.scenes[i], u = t - p.debut, haut = H > L, sol = haut ? H * .715 : H * .765, sens = i % 2 ? -1 : 1, X = x => sens > 0 ? L * x : L * (1 - x), sombre = s.decor === 'espace' || s.decor === 'classe';
    // le décor, avec un très lent zoom
    const z = 1 + .035 * doux(u / (p.fin - p.debut)); c.save(); c.translate(L / 2, sol); c.scale(z, z); c.translate(-L / 2, -sol); (FONDS[s.decor] || FONDS.bureau)(c, L, H, sol, t); c.restore();
    // un voile clair derrière le titre : on le lit dans tous les décors
    const E = haut ? 1.5 : 1.22, xP = X(haut ? .32 : .2), xO = X(haut ? .74 : .545), yO = haut ? H * .375 : H * .5, rO = haut ? 92 : 96;
    const zone = haut ? { x: L * .5, l: L * .86, centre: true, y: H * .1 } : { x: sens > 0 ? L * .385 : L * .06, l: L * .555, centre: false, y: H * .135 };
    const uT = u - .35, k = sortie(uT / .4);
    c.textAlign = 'left'; const tit = ajuster(c, s.court || '', zone.l - 56, haut ? 3 : 2, haut ? 62 : 54, 26);
    const hT = tit.l.length * tit.t * 1.08, hB = hT + 40, larg = tit.l.length ? max(...tit.l.map(x => c.measureText(x).width)) + 56 : 0;
    if (tit.l.length && k > 0) { const bx = zone.centre ? zone.x - larg / 2 : zone.x; c.save(); c.globalAlpha *= k; boite(c, bx, zone.y - tit.t * .5 - 40 + 5, larg, hB, 22, 'rgba(18,35,27,.12)'); boite(c, bx, zone.y - tit.t * .5 - 40, larg, hB, 22, C.papier); boite(c, bx, zone.y - tit.t * .5 - 40, 9, hB, 4.5, C.vert); c.restore(); titreAnime(c, tit, zone.centre ? zone.x : bx + 30, zone.y - tit.t * .5 - 40 + 20 + tit.t * .84, uT, C.encre, zone.centre); }
    // ceux qui écoutent, un peu en arrière
    const autres = ['leo', 'humain', 'robot'].filter(q => q !== s.qui).slice(0, haut ? 1 : 2), dejaLa = i > 0;
    autres.forEach((q, n) => { const e = haut ? 1.02 : [.92, .84][n], x = X(haut ? .82 : [.79, .925][n]); personnage(c, q, x, sol + (haut ? 8 : 10 - n * 12), e, ecoute(t, -sens, n + 1), t + n); });
    // l'objet, sur son rond clair
    const tient = s.action === 'montre', kO = ressort((u - .6) / .8);
    const poserObjet = () => { if (!s.objet || s.objet === 'rien' || !OBJETS[s.objet] || kO <= 0) return;
      const b = sin(t * 1.7) * 4, x = tient ? xP + sens * (s.qui === 'leo' ? 62 : 48) * E : xO, y = tient ? sol - (s.qui === 'humain' ? 178 : s.qui === 'robot' ? 150 : 112) * E + b * .5 : yO + b, r = tient ? 62 * E * .8 : rO;
      if (!tient) { c.save(); c.globalAlpha *= .13; ovale(c, x, sol + 4, r * .7 * kO, 9, '#12231b'); c.restore(); rond(c, x, y + 6, r * kO, 'rgba(18,35,27,.13)'); rond(c, x, y, r * kO, sombre ? '#f4f7f3' : '#fbfaf6'); rond(c, x, y, r * .93 * kO, sombre ? '#dfece3' : '#e6f0e8'); }
      else { rond(c, x, y, r * .92 * kO, C.papier); }
      dans(c, x, y, r / 62 * kO, () => OBJETS[s.objet](c, max(0, u - .8)));
    };
    if (!tient) poserObjet();
    // le chiffre du fait, qui grandit
    if (s.chiffre && u > .9) { const q = ressort((u - .9) / .7), place = haut ? L * .84 : L * .3; let n = haut ? 96 : tit.l.length > 1 ? 64 : 84; for (; n > 34; n -= 4) { c.font = `850 ${n}px ${POLICE}`; if (c.measureText(s.chiffre).width <= place) break; } const l = c.measureText(s.chiffre).width, x = haut ? L / 2 : sens > 0 ? zone.x + 40 + l / 2 : zone.x + 40 + l / 2, y = max(H * (haut ? .22 : .285), zone.y - tit.t * .5 - 40 + hB + n * .75);
      dans(c, x, y, max(.01, q), () => { boite(c, -l / 2 - 24, -n * .66, l + 48, n * 1.26, 26, C.vert); c.font = `850 ${n}px ${POLICE}`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.chiffre, 0, 2); }, -.025 * sens); }
    // celui qui parle, devant
    const pp = pose(s.action, u, sens, niveau(p, s, t), i); personnage(c, s.qui, xP, sol + 26, E, pp, t); if (tient) poserObjet();
    if (s.action === 'reflechit') for (let n = 0; n < 3; n++) { const q = ressort((u - .5 - n * .25) / .5), y = sol - 340 * E + sin(t * 2 + n) * 4 - n * 20 * E; rond(c, xP + sens * (64 + n * 24) * E, y + 40 * E, (6 + n * 4) * E * q, sombre ? '#f4f7f3' : '#fff'); }
    if (s.action === 'content' || s.action === 'saute') for (let n = 0; n < 14; n++) { const q = ((u * .55 + hasard(n + i * 20)) % 1), a = hasard(n + 40) * TAU; c.save(); c.globalAlpha *= sin(q * Math.PI); dans(c, xP + cos(a) * 170 * E * (.5 + q * .5), sol - 240 * E - sin(q * Math.PI) * 60 + q * 130, 1, () => boite(c, -5, -3, 11, 7, 2, [C.vert, C.terre, C.bleu, '#7fc79a'][n % 4]), a + t * 3); c.restore(); }
    const lB = haut ? L * .9 : L * .8; sousTitre(c, s, p, t, u, sc, { xB: (L - lB) / 2, lB, bas: haut ? H * .945 : H * .955, sens, haut, tMax: haut ? 38 : 32, n: haut ? 5 : 2 });
  }
  function ouverture(c, L, H, t, sc) {
    const haut = H > L, sol = haut ? H * .72 : H * .8; FONDS.nature(c, L, H, sol, t); const e = haut ? 1.35 : 1.15;
    if (sc.simulation && globalThis.LeoChiffres) for (const [acte, x, m] of haut ? [['jeune', .17, 'salue'], ['age', .84, 'fier']] : [['enfant', .09, 'content'], ['jeune', .225, 'salue'], ['mur', .78, 'fier'], ['age', .91, 'calme']]) LeoChiffres.noe(c, L * x, sol + 16, 300 * e * .98, acte, t + x * 5, m, { miroir: x > .5 }); // sa vie entière, sur la première image
    else { personnage(c, 'humain', L * (haut ? .2 : .17), sol + 16, e * .82, ecoute(t, 1, 1), t); personnage(c, 'robot', L * (haut ? .82 : .85), sol + 16, e * .82, ecoute(t, -1, 2), t); } personnage(c, 'leo', L / 2, sol + 40, e, pose('salue', t, 1, 0, 0), t);
    c.textAlign = 'left'; const ti = ajuster(c, sc.titre || '', L * .8, 3, haut ? 70 : 62, 30), h = ti.l.length * ti.t * 1.08, y = haut ? H * .13 : H * .07, k = 1, l = max(200, ...ti.l.map(x => c.measureText(x).width)) + 80; c.save(); c.globalAlpha *= k; boite(c, L / 2 - l / 2, y + 6, l, h + 44, 30, 'rgba(18,35,27,.12)'); boite(c, L / 2 - l / 2, y, l, h + 44, 30, C.papier); c.restore(); titreAnime(c, ti, L / 2, y + 22 + ti.t * .84, t + 2, C.encre, true); // déjà posé : la première image sert de couverture à la vidéo
  }
  function cloture(c, L, H, t, u, sc) {
    const haut = H > L, sol = haut ? H * .8 : H * .86; fond(c, L, H, sol, '#eef3ee', '#d3e3d6', '#c1d6c6');
    const e = haut ? 1.05 : .95; personnage(c, 'leo', L * (haut ? .5 : .8), sol + 24, e * 1.12, pose('content', u, -1, 0, 0), t); if (!haut) personnage(c, 'humain', L * .93, sol + 8, e * .8, pose('salue', u + .3, -1, 0, 1), t); personnage(c, 'robot', haut ? L * .85 : L * .665, sol + 8, e * .78, pose('salue', u, haut ? -1 : 1, 0, 2), t); if (haut) personnage(c, 'humain', L * .15, sol + 8, e * .8, pose('salue', u + .3, 1, 0, 1), t);
    const x = L * .07, l = haut ? L * .86 : L * .5; let y = haut ? H * .1 : H * .15; c.textAlign = 'left'; titreAnime(c, ajuster(c, 'Pour vérifier', l, 1, haut ? 64 : 58, 30), x, y + 40, u, C.vertF); y += haut ? 110 : 96;
    [...sc.sources].sort((a, b) => !!b.date - !!a.date).slice(0, 5).forEach((s, i) => { const k = sortie((u - .3 - i * .12) / .4); if (k <= 0) return; c.save(); c.globalAlpha *= k; c.translate((1 - k) * -30, 0); const h = haut ? 92 : 78; boite(c, x, y, l, h, 18, '#fff'); rond(c, x + 38, y + h / 2, 19, C.vert); c.fillStyle = '#fff'; c.font = `750 20px ${POLICE}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(s.n), x + 38, y + h / 2 + 1); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.font = `650 ${haut ? 25 : 22}px ${POLICE}`; c.fillStyle = C.encre; let ti = String(s.titre || siteDe(s)); while (ti.length > 4 && c.measureText(ti).width > l - 100) ti = ti.slice(0, -2).trimEnd() + (ti.length > 5 ? '…' : ''); c.fillText(ti.replace(/…+$/, '…'), x + 74, y + h / 2 - 4); c.font = `550 ${haut ? 21 : 18}px ${POLICE}`; c.fillStyle = C.doux; c.fillText(`${siteDe(s).slice(0, 44)}${s.date ? ` · ${s.date}` : ''}`, x + 74, y + h / 2 + 23); c.restore(); y += h + 13; });
    c.font = `600 ${haut ? 24 : 20}px ${POLICE}`; c.fillStyle = C.vertF; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('Fait avec Dis Léo', x, H * .945); if (sc.simulation) { c.font = `600 ${haut ? 26 : 21}px ${POLICE}`; c.fillStyle = C.encre; ['Personnage inventé.', 'Les années passées ne disent pas l’avenir.', 'C’est un calcul, pas un conseil.'].forEach((x2, i) => c.fillText(x2, haut ? x : L * .62, H * (haut ? .85 : .2) + i * (haut ? 35 : 30))); }
  }
  // L'image à l'instant t. pl : plan(scenario, sons).
  function dessiner(c, L, H, t, sc, pl) {
    t = borne(t, 0, pl.duree); c.save(); c.globalAlpha = 1;
    if (t < pl.intro) ouverture(c, L, H, t, sc); else if (t >= pl.finScenes) cloture(c, L, H, t, t - pl.finScenes, sc); else dessinerScene(c, L, H, t, sc, pl, sceneA(pl, t));
    const D = .42; for (const b of [pl.intro, ...pl.scenes.filter((_, i) => !sc.scenes[i + 1] || passage(sc.scenes[i], sc.scenes[i + 1]) === 'rideau').map(x => x.fin)]) if (abs(t - b) < D) rideau(c, L, H, (t - b + D) / (2 * D));
    c.restore();
  }

  // ================= Le lecteur =================
  // jouerDans(element, scenario, options) : dessin + boutons. options.sons / options.bande (AudioBuffer) : la voix de la vidéo.
  // options.preparer : fabrique la voix au premier « Lire » seulement → { sons, bande, contexte }.
  // Sans bande, « Voix » lit avec une voix française de CE PC (jamais une voix en ligne : le texte partirait). Mouvement réduit (réglage du PC) : rien ne part tout seul, sauf juste après ton clic sur « regarder » (auto: 'clic').
  const h = (tag, classe, texte) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texte != null) n.textContent = texte; return n; };
  let enCours = null; // un seul dessin animé parle à la fois
  function jouerDans(el, sc, { sons = [], bande = null, contexte = null, auto = true, voix = true, preparer = null, surEtat } = {}) {
    if (!document.getElementById('style-anim')) { const st = h('style'); st.id = 'style-anim'; st.textContent = STYLE; document.head.append(st); }
    let pl = plan(sc, sons), t = 0, joue = false, avant = 0, img = 0, source = null, depart = 0, dite = -1, sonVu = -1, sonQuand = 0, attend = false, ferme = false, parle = voix;
    const [L, H] = TAILLES[sc.format] || TAILLES.large, reduit = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches, synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
    const boiteL = h('div', 'anim-lecteur'), toile = h('canvas', 'anim-toile'), barre = h('div', 'anim-barre'), bJ = h('button', 'anim-b anim-jouer'), curs = h('input', 'anim-curseur'), bV = h('button', 'anim-b'), bG = h('button', 'anim-b', 'Plein écran'), dit = h('p', 'anim-dit');
    const decrire = () => toile.setAttribute('aria-label', `Animation : ${sc.titre}. ${sc.scenes.map(s => `${NOMS[s.qui]} : ${s.texte}`).join(' ')}`); toile.setAttribute('role', 'img'); decrire();
    for (const b of [bJ, bV, bG]) b.setAttribute('type', 'button'); curs.type = 'range'; curs.min = 0; curs.max = 1000; curs.value = 0; curs.setAttribute('aria-label', 'Avancer dans l’animation'); dit.setAttribute('aria-live', 'polite');
    barre.append(bJ, curs, bV, bG); boiteL.append(toile, barre, dit); el.append(boiteL);
    const ctx = toile.getContext('2d'), tailler = () => { const dpr = min(2, globalThis.devicePixelRatio || 1), l = min(L * 1.5, max(320, (toile.clientWidth || L) * dpr)); toile.width = Math.round(l); toile.height = Math.round(l * H / L); };
    toile.style.aspectRatio = `${L} / ${H}`;
    const peindre = () => { ctx.setTransform(toile.width / L, 0, 0, toile.width / L, 0, 0); dessiner(ctx, L, H, t, sc, pl); if (document.activeElement !== curs || joue) curs.value = Math.round(t / pl.duree * 1000); };
    const etiquettes = () => { bJ.textContent = joue ? 'Pause' : t >= pl.duree ? 'Rejouer' : 'Lire'; bJ.setAttribute('aria-label', bJ.textContent + ' l’animation'); bV.textContent = parle ? 'Couper la voix' : 'Mettre la voix'; surEtat?.({ joue, t, duree: pl.duree }); };
    const couperSon = () => { try { source?.stop(); } catch { /* déjà fini */ } source = null; synth?.cancel(); attend = false; };
    const lancerSon = () => { couperSon(); dite = -1; if (!joue || !parle || !bande || !contexte) return; contexte.resume?.(); source = contexte.createBufferSource(); source.buffer = bande; source.connect(contexte.destination); depart = contexte.currentTime - t; sonVu = -1; sonQuand = performance.now(); source.start(0, min(t, bande.duration)); };
    // La voix du navigateur, scène par scène : si elle est plus lente que prévu, la scène l'attend.
    const voixFr = () => synth?.getVoices().filter(x => /^fr/i.test(x.lang) && x.localService)[0] || null;
    const dire = i => { if (!voixFr()) return; dite = i; const s = sc.scenes[i], u = new SpeechSynthesisUtterance(s.texte), u0 = voixFr(); u.lang = u0.lang; u.voice = u0; u.pitch = { leo: 1, robot: .7, humain: 1.25 }[s.qui]; attend = true; u.onend = u.onerror = () => { if (dite === i) attend = false; }; synth.speak(u); };
    const tour = maintenant => {
      if (ferme || !toile.isConnected) { couperSon(); joue = false; return; } if (!joue) return;
      // Le son donne l'heure. S'il n'avance plus (aucun haut-parleur branché), l'image continue toute seule.
      if (source) { const s = contexte.currentTime; if (s !== sonVu) { sonVu = s; sonQuand = maintenant; } else if (maintenant - sonQuand > 700) { couperSon(); depart = 0; } }
      if (source) t = contexte.currentTime - depart; else { const dt = min(.1, (maintenant - avant) / 1000); let n = t + dt; const i = sceneA(pl, t), p = pl.scenes[i];
        if (parle && synth && !bande && t < pl.finScenes) { if (n >= p.voix && dite !== i && t < p.finVoix) dire(i); if (attend && dite === i && n > p.finVoix && t - p.finVoix < 8) { n = p.finVoix - .01; } } t = n; }
      avant = maintenant; const i = t >= pl.intro && t < pl.finScenes ? sceneA(pl, t) : -1, texte = i < 0 ? '' : `${NOMS[sc.scenes[i].qui]} : ${sc.scenes[i].texte}`; if (dit.textContent !== texte) dit.textContent = texte;
      if (t >= pl.duree) { t = pl.duree; joue = false; couperSon(); etiquettes(); } peindre(); if (joue) img = requestAnimationFrame(tour); };
    let prepare = null;
    // Un autre scénario dans le même lecteur (un chiffre changé au curseur) : on reste au même endroit du film. montrer : si on était au tout
    // début ou à la fin, on va là où le changement se voit (la dernière courbe).
    const remplacer = (sc2, { sons: s2 = [], bande: b2 = null, contexte: c2 = null, preparer: p2 = null, montrer = false } = {}) => {
      const dedans = t >= pl.intro && t < pl.finScenes, i = dedans ? sceneA(pl, t) : -1, part = i < 0 ? 0 : (t - pl.scenes[i].debut) / (pl.scenes[i].fin - pl.scenes[i].debut), etaitFin = t >= pl.finScenes; couperSon(); dite = -1;
      sc = sc2; sons = s2; bande = b2; contexte = c2 || contexte; preparer = p2; prepare = null; pl = plan(sc, sons); const ici = i > 0 || i === 0 && !montrer, k = ici ? min(i, pl.scenes.length - 1) : montrer && !joue ? sc.scenes.findLastIndex(s => s.donnee?.type === 'courbe') : -1;
      if (k >= 0) { const p = pl.scenes[k]; t = ici ? p.debut + part * (p.fin - p.debut) : p.finGestes; } else if (etaitFin) t = pl.duree; t = borne(t, 0, pl.duree); avant = performance.now(); if (joue) lancerSon(); decrire(); peindre(); etiquettes();
    };
    const jouer = async () => {
      if (preparer && !bande) { bJ.disabled = true; bJ.textContent = 'Un instant…'; try { prepare ||= preparer(); const r = await prepare; if (r?.bande) { ({ sons = [], bande, contexte } = r); pl = plan(sc, sons); bV.hidden = false; } } catch { /* la voix du navigateur prend le relais */ } preparer = null; bJ.disabled = false; if (ferme) return; }
      enCours?.pause(); enCours = moi; if (t >= pl.duree - .02) t = 0; joue = true; avant = performance.now(); lancerSon(); etiquettes(); cancelAnimationFrame(img); img = requestAnimationFrame(tour); };
    const pause = () => { if (enCours === moi) enCours = null; joue = false; couperSon(); etiquettes(); peindre(); };
    const aller = x => { t = borne(x, 0, pl.duree); if (joue) { avant = performance.now(); lancerSon(); } peindre(); etiquettes(); };
    bJ.onclick = () => joue ? pause() : jouer(); curs.oninput = () => aller(curs.value / 1000 * pl.duree); toile.onclick = () => bJ.click();
    bV.onclick = () => { parle = !parle; if (joue) lancerSon(); else couperSon(); etiquettes(); }; bG.onclick = () => { document.fullscreenElement ? document.exitFullscreen() : boiteL.requestFullscreen?.(); };
    if (!boiteL.requestFullscreen) bG.hidden = true; if (!bande && !synth) bV.hidden = true;
    let ro = null; if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => { tailler(); peindre(); }); ro.observe(toile); }
    const cache = () => { if (document.hidden && joue) pause(); }; document.addEventListener('visibilitychange', cache);
    tailler(); t = 0; peindre(); etiquettes(); document.fonts?.ready?.then(() => { if (!ferme) peindre(); }); const moi = { jouer, pause, aller, remplacer, plan: () => pl, element: boiteL, etat: () => ({ joue, t, duree: pl.duree }), fermer() { ferme = true; pause(); ro?.disconnect(); document.removeEventListener('visibilitychange', cache); boiteL.remove(); } };
    if (auto && (!reduit || auto === 'clic') && !document.hidden) jouer();
    return moi;
  }
  // Le style du lecteur : les couleurs viennent de la page (variables), avec un repli sobre pour la page autonome.
  const STYLE = '.anim-lecteur{display:flex;flex-direction:column;gap:8px;max-width:100%}.anim-toile{display:block;width:100%;border-radius:16px;cursor:pointer;background:var(--surface2,Canvas)}.anim-lecteur:fullscreen{background:var(--surface,Canvas);justify-content:center;padding:12px}.anim-lecteur:fullscreen .anim-toile{width:auto;max-width:100%;max-height:calc(100vh - 110px);margin:auto}.anim-barre{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.anim-curseur{flex:1;min-width:110px;min-height:44px;accent-color:var(--vert,seagreen)}.anim-b{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--ligne-forte,GrayText);background:var(--surface,Canvas);color:var(--encre,CanvasText);font:inherit;font-weight:600;cursor:pointer}.anim-jouer{background:var(--vert,seagreen);border-color:var(--vert,seagreen);color:var(--sur-vert,white)}.anim-b:focus-visible,.anim-curseur:focus-visible{outline:3px solid var(--vert,seagreen);outline-offset:2px}.anim-dit{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);margin:0}';

  Object.assign(globalThis, { LeoAnimation: { ACTIONS, DECORS, OBJETS: Object.keys(OBJETS), NOMS, TAILLES, plan, niveau, passage, dessiner, jouerDans, objet: (c, nom, t) => OBJETS[nom]?.(c, t), personnage: (c, qui, action, t) => personnage(c, qui, 0, 0, 1, pose(action, t, 1, 0, 0), t) } });
})();
