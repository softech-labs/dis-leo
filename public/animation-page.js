// « Explication animée détaillée », dans la discussion : la carte du scénario à valider, le lecteur, la voix et la vidéo.
// Le dessin est dans animation.js ; les scénarios et les sons viennent de ce PC (/api/animations). Rien n'est envoyé ailleurs.
// Comme rendu.js et dossier.js : tout est construit avec createElement / textContent, jamais d'écriture HTML.
(() => {
  const CSS = `
.ani{display:flex;flex-direction:column;gap:14px;max-width:760px;margin:4px 0 14px;padding:16px;border:1px solid var(--ligne);border-radius:20px;background:var(--surface);color:var(--encre);animation:ani-entre .35s cubic-bezier(.22,1,.36,1)}
@keyframes ani-entre{from{opacity:0;transform:translateY(10px)}}
.ani h3{margin:0;font-size:1.12rem;line-height:1.25;text-wrap:balance}
.ani p{margin:0}.ani-doux{color:var(--doux);font-size:.92rem}
.ani-scenes{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
.ani-scene{display:grid;grid-template-columns:176px 1fr;gap:12px;align-items:start;padding:10px;border-radius:16px;background:var(--surface2)}
.ani-haut .ani-scene{grid-template-columns:96px 1fr}
.ani-vignette{width:100%;height:auto;display:block;border-radius:11px}
.ani-corps{display:flex;flex-direction:column;gap:6px;min-width:0}
.ani-qui{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:.85rem;color:var(--doux)}
.ani-qui b{color:var(--encre);font-size:.95rem}
.ani-dit{line-height:1.45;overflow-wrap:anywhere}
.ani-source{color:var(--vert2);font-weight:600;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere}
.ani-ligne{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ani-b{min-height:44px;padding:0 16px;border-radius:13px;border:1px solid var(--ligne-forte);background:var(--surface);color:var(--encre);font:inherit;font-weight:600;cursor:pointer;transition:transform .12s ease-out,background-color .15s ease-out}
.ani-b:active{transform:scale(.97)}.ani-b:disabled{opacity:.55;cursor:default}
.ani-b.oui{background:var(--vert);border-color:var(--vert);color:var(--sur-vert)}
.ani-b.petit{min-height:40px;padding:0 12px;font-size:.88rem}
.ani-b[aria-pressed=true]{background:var(--vert-pale);border-color:var(--vert);color:var(--vert2)}
.ani-b:focus-visible,.ani-champ:focus-visible,.ani-source:focus-visible,.ani summary:focus-visible{outline:3px solid var(--vert);outline-offset:2px}
.ani-champ{width:100%;min-height:92px;padding:10px 12px;border-radius:12px;border:1px solid var(--ligne-forte);background:var(--surface);color:var(--encre);font:inherit;resize:vertical;box-sizing:border-box}
.ani-choix{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.ani-choix label{display:flex;flex-direction:column;gap:4px;font-size:.85rem;color:var(--doux)}
.ani-choix select{min-height:44px;border-radius:12px;border:1px solid var(--ligne-forte);background:var(--surface);color:var(--encre);font:inherit;padding:0 10px}
.ani-jauge{height:8px;border-radius:6px;background:var(--surface2);overflow:hidden}.ani-jauge i{display:block;height:100%;width:100%;transform-origin:left;transform:scaleX(0);background:var(--vert);transition:transform .25s linear}
.ani-note{padding:12px 14px;border-radius:14px;background:var(--surface2);display:flex;flex-direction:column;gap:10px}
.ani-video{width:100%;max-height:70vh;border-radius:16px;background:var(--surface2)}
.ani-haut .anim-lecteur{max-width:340px;margin:0 auto}
.ani summary{cursor:pointer;min-height:40px;display:flex;align-items:center;font-weight:600}
.ani-liste{margin:0;padding-left:1.2em;display:flex;flex-direction:column;gap:6px}
@media (max-width:560px){.ani{padding:12px}.ani-scene,.ani-haut .ani-scene{grid-template-columns:1fr}.ani-haut .ani-vignette{max-width:180px}.ani-ligne>.oui{flex:1 1 100%}}
@media (prefers-reduced-motion:reduce){.ani,.ani-b,.ani-jauge i{animation:none!important;transition:none!important}}
`;
  const h = (tag, classe, texte) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texte != null) n.textContent = texte; return n; };
  function poserStyle() { if (document.getElementById('style-ani')) return; const s = h('style'); s.id = 'style-ani'; s.textContent = CSS; document.head.append(s); }
  const bouton = (texte, clic, classe = '') => { const b = h('button', ('ani-b ' + classe).trim(), texte); b.setAttribute('type', 'button'); b.onclick = clic; return b; };
  const NOMS = { donnee: { compteur: 'un grand nombre', cascade: 'ce qui part et ce qui reste', parts: 'les parts', courbe: 'trois chemins', compare: 'des barres à comparer', frise: 'les étapes de sa vie', echelle: 'des petits carrés', liste: 'une liste dans l’ordre' }, action: { salue: 'fait coucou', explique: 'explique', pointe: 'montre du doigt', reflechit: 'réfléchit', content: 'est content', surpris: 'est surpris', marche: 'arrive en marchant', saute: 'saute', montre: 'tient un objet' },
    decor: { bureau: 'Bureau', classe: 'Salle de classe', ville: 'Ville', nature: 'Nature', espace: 'Espace', maison: 'Maison', labo: 'Laboratoire', marche: 'Marché' }, qui: { leo: 'Léo', robot: 'Robi le robot', humain: 'Sam' },
    objet: { rien: 'Aucun', ampoule: 'Ampoule', loupe: 'Loupe', livre: 'Livre', ordinateur: 'Ordinateur', telephone: 'Téléphone', graphique: 'Graphique', fusee: 'Fusée', planete: 'Planète', plante: 'Plante', argent: 'Argent', horloge: 'Horloge', carte: 'Carte', document: 'Document', coeur: 'Cœur', engrenage: 'Engrenages', marteau: 'Marteau', nuage: 'Nuage', soleil: 'Soleil', maison: 'Maison', avion: 'Avion', micro: 'Micro', pile: 'Pile', diplome: 'Diplôme', balance: 'Balance', cerveau: 'Cerveau', bouclier: 'Bouclier' } };
  // Un lien n'est cliquable que s'il est en http(s), sans identifiant caché.
  function lien(source) { let u; try { u = new URL(source.url); } catch { return null; } if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null; const a = h('a', 'ani-source', `Source ${source.n} : ${source.site || u.hostname.replace(/^www\./, '')}`); a.setAttribute('href', u.href); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); a.title = source.titre || ''; return a; }
  const demander = async (chemin, corps, o) => { const r = await api(chemin, corps, o); if (r?.erreur) throw new Error(r.erreur); return r; };
  // Avant de dessiner : la police, et les dessins libres (un seul fichier, sur ce PC, lu une fois et seulement si on ouvre une animation).
  let dessins = null;
  const lireDessins = () => dessins ||= fetch('/tiers/fluent/dessins.json').then(r => r.ok ? r.json() : Promise.reject(new Error('dessins'))).then(d => { globalThis.LeoScene?.ajouterDessins(d); }).catch(() => { dessins = null; });
  const police = () => Promise.all([document.fonts?.load ? Promise.all([document.fonts.load('800 40px Archivo'), document.fonts.load('600 30px Archivo')]).catch(() => {}) : null, lireDessins()]);

  // ================= La bande son =================
  // Chacun a sa voix (src/animation/voix.mjs) ; celle de Robi garde un tout petit grain de robot. De légers bruitages suivent l'image.
  // Un seul contexte audio pour toute la page : les navigateurs en limitent le nombre.
  let contexteAudio = null;
  const VITESSE = { leo: 1, robot: 1, humain: 1 };
  async function bandeSon(scenario, sons) {
    const Contexte = globalThis.AudioContext || globalThis.webkitAudioContext; if (!Contexte || typeof OfflineAudioContext === 'undefined') return null;
    const contexte = contexteAudio ||= new Contexte(), A = LeoAnimation, tampons = await Promise.all(scenario.scenes.map(async (s, i) => { if (!sons[i]?.chemin) return null; const r = await fetch(lienFichier(sons[i].chemin), { headers: { 'x-mandat': JETON } }); if (!r.ok) throw new Error('Je n’arrive pas à lire la voix.'); return contexte.decodeAudioData(await r.arrayBuffer()); }));
    const infos = tampons.map((b, i) => { if (!b) return null; const v = VITESSE[scenario.scenes[i].qui], d = b.getChannelData(0), pas = Math.max(1, Math.round(b.sampleRate * v / 30)), niveaux = []; let haut = .001; for (let k = 0; k < d.length; k += pas) { let e = 0, n = 0; for (let j = k; j < Math.min(d.length, k + pas); j += 4) { e += d[j] * d[j]; n++; } const x = Math.sqrt(e / n); niveaux.push(x); if (x > haut) haut = x; } return { duree: b.duration / v, niveaux: niveaux.map(x => Math.min(1, x / haut * 1.15)), pas: 1 / 30 }; });
    const pl = A.plan(scenario, infos), F = 44100, hors = new OfflineAudioContext(1, Math.ceil(pl.duree * F), F), sortie = hors.createDynamicsCompressor(); sortie.connect(hors.destination);
    tampons.forEach((b, i) => { if (!b) return; const s = hors.createBufferSource(); s.buffer = b; s.playbackRate.value = VITESSE[scenario.scenes[i].qui]; const g = hors.createGain(); g.gain.value = 1.15; s.connect(g);
      if (scenario.scenes[i].qui === 'robot') { const t = hors.createGain(); t.gain.value = .93; const o = hors.createOscillator(), p = hors.createGain(); o.type = 'triangle'; o.frequency.value = 58; p.gain.value = .07; o.connect(p); p.connect(t.gain); o.start(pl.scenes[i].voix); o.stop(pl.scenes[i].finVoix + .1); g.connect(t); t.connect(sortie); const e = hors.createDelay(.1), eg = hors.createGain(); e.delayTime.value = .012; eg.gain.value = .35; t.connect(e); e.connect(eg); eg.connect(sortie); } else g.connect(sortie);
      s.start(pl.scenes[i].voix); });
    const note = (t, f1, f2, d, v) => { const o = hors.createOscillator(), g = hors.createGain(); o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(sortie); o.start(t); o.stop(t + d + .02); };
    const souffle = (t, v) => { const n = Math.floor(F * .7), b = hors.createBuffer(1, n, F), d = b.getChannelData(0); let g0 = 7; for (let i = 0; i < n; i++) { g0 = g0 * 16807 % 2147483647; d[i] = (g0 / 1073741823 - 1) * Math.sin(i / n * Math.PI) ** 2; } const s = hors.createBufferSource(), f = hors.createBiquadFilter(), g = hors.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1500, t + .35); f.frequency.linearRampToValueAtTime(350, t + .7); g.gain.value = v; s.connect(f); f.connect(g); g.connect(sortie); s.start(Math.max(0, t)); };
    [523, 659, 784].forEach((f, i) => note(.35 + i * .11, f, f * 1.002, .32, .05)); souffle(pl.intro - .35, .12);
    pl.scenes.forEach((p, i) => { const s = scenario.scenes[i], g = s.tableau?.gestes?.length || 0; if (A.passage(s, scenario.scenes[i + 1]) !== 'suite') souffle(p.fin - .35, .12); for (let k = 0; k < g; k++) note(p.voix + k * (p.finGestes - p.voix) / g + .1, 330, 520, .16, .028); if (!s.tableau && s.objet !== 'rien') note(p.debut + .62, 420, 760, .11, .05); if (scenario.scenes[i].chiffre) note(p.debut + .92, 560, 980, .14, .05); });
    [784, 659, 1046].forEach((f, i) => note(pl.finScenes + .45 + i * .12, f, f * 1.002, .4, .045));
    return { contexte, bande: await hors.startRendering(), sons: infos };
  }

  // ================= La vidéo =================
  // Fabriquée ici, image par image, par le navigateur lui-même (mediabunny range les images et le son dans le fichier).
  const respirer = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  async function fabriquerVideo(scenario, son, { avance = () => {}, signal } = {}) {
    if (typeof VideoEncoder === 'undefined') throw new Error('Ce navigateur ne sait pas fabriquer de vidéo. Ouvre Léo dans Edge ou Chrome, et réessaie.');
    const M = await import('/tiers/mediabunny.mjs'), A = LeoAnimation, [L, H] = A.TAILLES[scenario.format] || A.TAILLES.large, E = 1.5, l = L * E, ht = H * E, IPS = 30, debit = 3e6; await police();
    const taille = { width: l, height: ht, bitrate: debit }, image = await M.canEncodeVideo('avc', taille) ? 'avc' : await M.canEncodeVideo('vp9', taille) ? 'vp9' : null; if (!image) throw new Error('Ce navigateur ne sait pas fabriquer cette vidéo. Ouvre Léo dans Edge ou Chrome, et réessaie.');
    const voix = son?.bande ? (await M.canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: 44100, bitrate: 128000 }) ? 'aac' : await M.canEncodeAudio('opus', { numberOfChannels: 1, sampleRate: 44100, bitrate: 96000 }) ? 'opus' : null) : null;
    const toile = document.createElement('canvas'); toile.width = l; toile.height = ht; const c = toile.getContext('2d', { alpha: false }), pl = A.plan(scenario, son?.sons || []), n = Math.ceil(pl.duree * IPS);
    const sortie = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() }), piste = new M.CanvasSource(toile, { codec: image, bitrate: debit, keyFrameInterval: 2 }); sortie.addVideoTrack(piste, { frameRate: IPS });
    let pisteSon = null; if (voix) { pisteSon = new M.AudioBufferSource({ codec: voix, bitrate: voix === 'aac' ? 128000 : 96000 }); sortie.addAudioTrack(pisteSon); }
    try {
      await sortie.start(); if (pisteSon) { await pisteSon.add(son.bande); pisteSon.close?.(); }
      for (let i = 0; i < n; i++) { if (signal?.aborted) throw Object.assign(new Error('Vidéo arrêtée.'), { arret: true }); c.setTransform(E, 0, 0, E, 0, 0); A.dessiner(c, L, H, i / IPS, scenario, pl); await piste.add(i / IPS, 1 / IPS); if (i % 6 === 0) { avance(i / n); await respirer(); } }
      await sortie.finalize();
    } catch (e) { try { await sortie.cancel(); } catch { /* déjà arrêtée */ } throw e; }
    avance(1); return { octets: sortie.target.buffer, son: voix, duree: pl.duree, images: n };
  }

  // ================= La carte =================
  // etat : { scenario, artefact, video } tel que le moteur le donne.
  async function animationDansChat(fil, bulle, id, { joue = false } = {}) {
    if (!/^[\w-]{6,40}$/.test(String(id || ''))) return null; poserStyle();
    const boite = h('section', 'ani'); boite.setAttribute('aria-label', 'Animation'); boite.append(h('p', 'ani-doux', 'J’ouvre l’animation…'));
    if (bulle?.nextSibling && bulle.parentNode === fil) fil.insertBefore(boite, bulle.nextSibling); else fil.append(boite);
    let lecteur = null, etat = null, edition = -1, son = null, arretVideo = null, vivant = 0, curseurs = null;
    const vider = () => { lecteur?.fermer(); lecteur = null; curseurs?.fermer(); curseurs = null; boite.replaceChildren(); };
    const dire = (texte, zone = boite) => { let p = zone.querySelector?.('.ani-etat'); if (!p) { p = h('p', 'ani-doux ani-etat'); p.setAttribute('role', 'status'); zone.append(p); } p.textContent = texte; return p; };
    const agir = async (b, f) => { const avant = boite.querySelectorAll('button'); avant.forEach(x => { x.disabled = true; }); try { await f(); } catch (e) { avant.forEach(x => { x.disabled = false; }); dire(String(e?.message || 'Ça n’a pas marché. Réessaie.')); } };
    const changer = async (b, corps, garde) => agir(b, async () => { etat = await demander(`animations/${id}/modifier`, corps); if (!garde) edition = -1; son = null; montrerScenario(); });
    // « Change les chiffres » : le panneau est dans animation-chiffres.js (il sert aussi à la page qui se joue seule). Un seul envoi à la fois ;
    // apres() redessine ce qui est à l'écran quand le PC a refait le film.
    function poserCurseurs(zone, { change = () => {}, apres }) {
      const s = etat.scenario; if (!s.simulation || !globalThis.LeoChiffres || !globalThis.LeoSimulation) return; const file = []; let envoi = false; const tour = vivant;
      const envoyer = async p => { const i = file.findIndex(x => x.id === p.id && !p.remettre); if (i >= 0) file[i] = p; else file.push(p); if (envoi) return; envoi = true; try { while (file.length) { const r = await demander(`animations/${id}/hypotheses`, file.shift()); if (tour !== vivant) return; etat = r; son = null; } curseurs?.maj(etat.scenario.simulation); apres(); zone.querySelector('.ani-etat')?.remove(); } catch (e) { file.length = 0; if (tour === vivant) { curseurs?.maj(etat.scenario.simulation); apres(); } if (tour === vivant) dire(String(e?.message || 'Ça n’a pas marché. Réessaie.'), zone); } finally { envoi = false; } };
      curseurs = LeoChiffres.panneau(zone, s.simulation, { sources: s.sources, change, lache: (quoi, valeur) => envoyer({ id: quoi, valeur }), remettre: () => envoyer({ remettre: true }), note: s.scenes.some(x => x.modifie) ? 'Les phrases que tu as récrites seront remplacées : elles parlent des anciens chiffres.' : '' });
    }
    const formats = () => { const z = h('div', 'ani-ligne'); z.setAttribute('role', 'group'); z.setAttribute('aria-label', 'Forme de l’image'); for (const [f, t] of [['large', 'Écran large'], ['haut', 'Téléphone (TikTok, Reels)']]) { const b = bouton(t, () => { if (etat.scenario.format === f) return; const v = etat.scenario.etat === 'valide'; son = null; arretVideo?.abort(); agir(b, async () => { etat = await demander(`animations/${id}/modifier`, { format: f }); v ? await montrerFilm(true) : montrerScenario(); }); }, 'petit'); b.setAttribute('aria-pressed', String(etat.scenario.format === f)); z.append(b); } return z; };

    function vignette(i) {
      const s = etat.scenario, A = LeoAnimation, [L, H] = A.TAILLES[s.format], c = h('canvas', 'ani-vignette'), l = 352; c.width = l; c.height = Math.round(l * H / L); c.setAttribute('aria-hidden', 'true');
      const peindre = () => { const x = c.getContext('2d'), pl = A.plan(s); x.setTransform(l / L, 0, 0, l / L, 0, 0); const p = pl.scenes[i]; A.dessiner(x, L, H, s.scenes[i].tableau || s.scenes[i].donnee ? p.voix + (p.finGestes - p.voix) * (s.scenes[i].donnee ? .97 : .82) : p.voix + 1.9, s, pl); }; police().then(peindre); return c;
    }
    function choix(nom, valeur, titre) { const l = h('label', '', titre), s = h('select'); for (const [k, t] of Object.entries(NOMS[nom])) { const o = h('option', '', t); o.value = k; if (k === valeur) o.selected = true; s.append(o); } s.name = nom; l.append(s); return l; }
    function carteScene(s, i) {
      const sc = etat.scenario, li = h('li', 'ani-scene'), z = h('div', 'ani-corps'), q = h('div', 'ani-qui'); q.append(h('b', '', NOMS.qui[s.qui]), h('span', '', s.donnee ? `raconte ; on voit : ${NOMS.donnee[s.donnee.type] || 'les chiffres'}` : s.tableau ? `raconte ; on voit : ${s.tableau.acteurs.map(a => a.nom).join(', ')}` : NOMS.action[s.action])); z.append(q);
      if (edition === i) {
        const t = h('textarea', 'ani-champ'); t.value = s.texte; t.maxLength = 170; t.setAttribute('aria-label', `Ce que dit ${NOMS.qui[s.qui]}`);
        const g = h('div', 'ani-choix'); g.append(choix('qui', s.qui, 'Qui parle')); if (!s.tableau && !s.donnee) g.append(choix('action', s.action, 'Ce qu’il fait'), choix('decor', s.decor, 'Le lieu'), choix('objet', s.objet, 'L’objet'));
        const l = h('div', 'ani-ligne'), deplacer = d => e => { const o = sc.scenes.map((_, k) => k); [o[i], o[i + d]] = [o[i + d], o[i]]; changer(e.currentTarget, { ordre: o }); }; l.append(bouton('Garder', e => { const p = { scene: i, texte: t.value }; for (const x of g.querySelectorAll('select')) p[x.name] = x.value; changer(e.currentTarget, p); }, 'oui petit'), bouton('Annuler', () => { edition = -1; montrerScenario(); boite.querySelectorAll('.ani-scene')[i]?.querySelector('button')?.focus(); }, 'petit')); if (i > 0) l.append(bouton('Monter la scène', deplacer(-1), 'petit')); if (i < sc.scenes.length - 1) l.append(bouton('Descendre la scène', deplacer(1), 'petit')); if (sc.scenes.length > 3) l.append(bouton('Retirer la scène', e => changer(e.currentTarget, { retirer: i }), 'petit')); z.append(t, g, l); setTimeout(() => t.focus({ preventScroll: true }), 30);
      } else {
        z.append(h('p', 'ani-dit', s.texte)); const simple = x => x.replace(/^À retenir\s*[:.]\s*/, '').replace(/[\s.!?…]+/g, ' ').trim().toLowerCase();
        if (s.fait && simple(s.fait.texte) !== simple(s.texte)) z.append(h('p', 'ani-doux', `${s.dit ? 'Phrase simple écrite par l’équipe de Léo. Sur la page à lire, on trouve' : 'Le fait lu'} : « ${s.fait.texte} »`)); const src = s.fait && !s.modifie && sc.sources.find(x => x.n === s.fait.n), a = src && lien(src); z.append(a || h('span', 'ani-doux', s.modifie ? 'Tes mots' : s.calcul || s.donnee && !s.fait ? 'Calcul de Léo, avec les chiffres ci-dessous' : s.fait ? 'Fait de la réponse' : 'La question'));
        const l = h('div', 'ani-ligne');
        // Une phrase plus simple que Léo n'ose pas mettre tout seul : elle a des mots que le fait n'a pas. Tu compares, tu décides.
        if (s.simple) { z.append(h('p', 'ani-doux', `${s.hesite === 'nuance' ? 'Plus simple, mais moins précis' : 'Plus simple, avec des mots en plus'} : « ${s.simple} » Compare avec la phrase du dessus.`)); l.append(bouton('Prendre la phrase simple', e => changer(e.currentTarget, { scene: i, texte: s.simple }), 'petit')); }
        l.append(bouton('Changer', () => { edition = i; montrerScenario(); }, 'petit')); z.append(l);
      }
      li.append(vignette(i), z); return li;
    }
    function montrerScenario() {
      vivant++; arretVideo?.abort(); vider(); const s = etat.scenario; boite.className = 'ani' + (s.format === 'haut' ? ' ani-haut' : ''); const ol = h('ol', 'ani-scenes'); s.scenes.forEach((x, i) => ol.append(carteScene(x, i)));
      const l = h('div', 'ani-ligne'); l.append(bouton('Valider et regarder', e => agir(e.currentTarget, async () => { etat = await demander(`animations/${id}/valider`, {}); await montrerFilm(true); if (typeof majFichiers === 'function') majFichiers(); }), 'oui'), ...(s.simulation ? [] : [bouton('Écris-le autrement', e => { const b = e.currentTarget; if (s.scenes.some(x => x.modifie) && !b.dataset.sur) { b.dataset.sur = 1; b.textContent = 'Remplacer tes phrases ?'; setTimeout(() => { delete b.dataset.sur; b.textContent = 'Écris-le autrement'; }, 4000); return; } agir(b, async () => { dire('J’écris une autre version…'); etat = await demander(`animations/${id}/refaire`, {}); son = null; montrerScenario(); }); })]));
      boite.append(h('h3', '', s.titre), h('p', 'ani-doux', s.simulation ? 'Voici le scénario. Noé est inventé, les calculs sont faits par Léo. Change les phrases ou les chiffres, puis valide.' : 'Voici le scénario. Sous chaque phrase, tu vois le fait lu et sa source. Change ce que tu veux, puis valide.'), formats(), ol); const zc = h('div'); boite.append(zc, l);
      poserCurseurs(zc, { apres: () => { const liste = h('ol', 'ani-scenes'); edition = -1; etat.scenario.scenes.forEach((x, i) => liste.append(carteScene(x, i))); boite.querySelector('.ani-scenes')?.replaceWith(liste); const t = boite.querySelector('h3'); if (t) t.textContent = etat.scenario.titre; } });
    }
    function sources() { const s = etat.scenario, d = h('details'), ul = h('ul', 'ani-liste'); d.append(h('summary', '', `Les sources (${s.sources.length})`)); for (const x of s.sources) { const a = lien(x), li = h('li'); if (a) li.append(a, document.createTextNode(`${x.titre ? ` ${x.titre}` : ''}${x.date ? ` (${x.date})` : ''}`)); else li.textContent = x.titre || x.site; ul.append(li); } d.append(ul); return d; }
    // La voix : si elle est sur le PC, on fabrique les sons ; sinon le navigateur lit, et on propose de l'ajouter.
    async function preparerVoix() { globalThis.arreterVoixLeo?.(); if (son) return { etat: 'prete', parle: true, credits: son.credits }; let v; try { v = await demander('animations/voix'); } catch { return { etat: 'indisponible' }; } if (!v.parle) return v; const p = boite.querySelector('.ani-etat'), tic = p && setInterval(async () => { const x = await api(`animations/voix/${id}`).catch(() => null); if (x?.total && p.isConnected) p.textContent = `Les personnages répètent leur texte… ${x.fait} sur ${x.total}`; }, 1500); try { const r = await demander(`animations/voix/${id}`, {}); son = await bandeSon(etat.scenario, r.sons || []); if (son) son.credits = v.credits; } catch (e) { return { ...v, souci: String(e?.message || '') }; } finally { clearInterval(tic); } return v; }
    function noteVoix(v, tour) {
      if (v.etat === 'prete' && !v.souci && !v.mieux) return null; const z = h('div', 'ani-note');
      if (v.souci) { z.append(h('p', '', 'La vraie voix n’a pas marché cette fois : ton navigateur lit à la place.'), h('p', 'ani-doux', v.souci)); return z; }
      if (v.etat === 'indisponible') return null;
      const p = h('p', '', v.mieux ? 'J’ai une voix plus naturelle à te proposer. Elle est gratuite et reste sur ton PC.' : 'Sans voix ajoutée, seule la voix de ton navigateur lit, s’il en a une, et la vidéo reste muette. Tu veux ma vraie voix, naturelle et en français ? Elle est gratuite et reste sur ton PC.'), b = bouton(`${v.mieux ? 'Prendre la nouvelle voix' : 'Ajouter ma voix'} (${v.taille || 'environ 245 Mo'})`, e => agir(e.currentTarget, async () => suivreVoix((await demander('animations/voix/installer', {})).travail)), 'oui');
      const suivreVoix = async t => { z.replaceChildren(h('p', '', 'J’ajoute la voix…')); const j = h('div', 'ani-jauge'), i = h('i'); j.append(i); z.append(j); const pd = dire('', z); boite.querySelectorAll('button').forEach(x => { x.disabled = false; });
        let x = t; while (x?.statut === 'en-cours') { if (tour !== vivant || !boite.isConnected) return; i.style.transform = `scaleX(${(x.pourcent || 0) / 100})`; pd.textContent = x.etape || ''; await new Promise(r => setTimeout(r, 1000)); const l = await api('travaux').catch(() => []); x = Array.isArray(l) && l.find(y => y.id === t.id) || x; }
        if (tour !== vivant) return; if (x?.statut === 'fait') return montrerFilm(true); z.replaceChildren(h('p', '', x?.etape || 'Je n’ai pas pu ajouter la voix.'), bouton('Réessayer', e => agir(e.currentTarget, async () => suivreVoix((await demander('animations/voix/installer', {})).travail)))); };
      z.append(p, b); if (v.etat === 'en-cours' && v.travail) suivreVoix(v.travail); return z;
    }
    async function montrerFilm(lire) {
      const tour = ++vivant; arretVideo?.abort(); vider(); const s = etat.scenario; boite.className = 'ani' + (s.format === 'haut' ? ' ani-haut' : ''); boite.append(h('h3', '', s.titre)); await police(); let v; if (lire || son) { const p = dire('Les personnages répètent leur texte…'); v = await preparerVoix(); p.remove(); } else v = await demander('animations/voix').catch(() => ({ etat: 'indisponible' })); if (tour !== vivant) return;
      const scene = h('div'), zc = h('div'), preparer = () => !son && v.parle && !v.souci ? async () => { await preparerVoix(); return son; } : null; boite.append(scene, zc); lecteur = LeoAnimation.jouerDans(scene, s, { sons: son?.sons, bande: son?.bande, contexte: son?.contexte, auto: lire && 'clic', preparer: preparer() });
      const n = noteVoix(v, tour), zv = h('div', 'ani-corps'), l = h('div', 'ani-ligne'), bv = bouton('Faire la vidéo', () => video(zv, bv), 'oui'); l.append(bv, bouton('Changer le scénario', () => { edition = -1; montrerScenario(); })); boite.append(formats(), l, zv); if (n) boite.append(n); boite.append(sources()); if (v.parle) { const d = boite.querySelector('details'), r = bouton('Retirer la voix de ce PC', e => { const b = e.currentTarget; if (!b.dataset.sur) { b.dataset.sur = 1; b.textContent = 'Oui, la retirer'; setTimeout(() => { delete b.dataset.sur; b.textContent = 'Retirer la voix de ce PC'; }, 4000); return; } agir(b, async () => { await demander('animations/voix/retirer', { confirme: true }); son = null; await montrerFilm(false); }); }, 'petit'); d.append(h('p', 'ani-doux', v.credits || ''), r); d.querySelector('summary').textContent += ' et la voix'; } if (etat.video) montrerVideo(zv, etat.video);
      // en bougeant, le film change sous tes yeux (sans voix) ; au relâchement, le PC le refait, et la voix sera répétée au prochain « Lire »
      poserCurseurs(zc, { change: sim => { arretVideo?.abort(); if (lecteur.etat().joue) lecteur.pause(); lecteur.remplacer(LeoChiffres.recrire(etat.scenario, sim), { montrer: true }); }, apres: () => { lecteur.remplacer(etat.scenario, { preparer: preparer(), montrer: true }); boite.querySelector('h3').textContent = etat.scenario.titre; if (zv.querySelector('video')) zv.replaceChildren(h('p', 'ani-doux', 'Les chiffres ont changé : refais la vidéo. L’ancienne reste dans Vidéos › Léo Studio.')); } });
    }
    function montrerVideo(z, v) { const e = h('video', 'ani-video'); e.controls = true; e.preload = 'metadata'; e.src = lienFichier(v.chemin); const l = h('div', 'ani-ligne'); l.append(bouton('Voir où elle est rangée', () => api('fichier/montrer', { chemin: v.chemin })), bouton('Ouvrir', () => api('fichier/ouvrir', { chemin: v.chemin }))); z.replaceChildren(h('p', '', `Ta vidéo est prête : « ${v.nom} », dans Vidéos › Léo Studio.`), e, l); }
    async function video(z, b) {
      lecteur?.pause(); b.disabled = true; const arret = arretVideo = new AbortController(), film = etat.scenario, marque = etat.marque || ''; const j = h('div', 'ani-jauge'), i = h('i'), t = h('p', '', 'Je dessine la vidéo, image par image…'); t.setAttribute('role', 'status'); j.append(i); const stop = bouton('Arrêter', () => arret.abort()); z.replaceChildren(t, j, stop);
      try {
        if (!son) await preparerVoix(); if (arret.signal.aborted) throw Object.assign(new Error('Vidéo arrêtée.'), { arret: true });
        const f = await fabriquerVideo(film, son, { signal: arret.signal, avance: k => { i.style.transform = `scaleX(${k * .97})`; t.textContent = `Je dessine la vidéo : ${Math.round(k * 100)} %`; } }); t.textContent = 'Je la range sur ton PC…'; stop.remove();
        const r = await fetch(`/api/animations/${id}/video`, { method: 'POST', headers: { 'x-mandat': JETON, 'Content-Type': 'application/octet-stream', 'x-marque': marque }, body: f.octets }).then(x => x.json()); if (r.erreur) throw new Error(r.erreur); if (!r.ancien) etat.video = r; montrerVideo(z, r); if (f.son === 'opus') z.append(h('p', 'ani-doux', 'Si une appli ne lit pas le son, refais la vidéo avec Léo ouvert dans Edge ou Chrome.')); animationDansChat.derniere = { ...r, son: f.son, duree: f.duree, images: f.images };
      } catch (e) { z.replaceChildren(h('p', '', e?.arret ? 'J’ai arrêté la vidéo.' : String(e?.message || 'La vidéo n’a pas marché. Réessaie.'))); }
      b.disabled = false; if (arretVideo === arret) arretVideo = null;
    }
    try { etat = await demander('animations/' + id); } catch (e) { boite.replaceChildren(h('p', 'ani-doux', String(e?.message || 'Je ne retrouve pas cette animation.'))); return boite; }
    if (etat.scenario.etat === 'valide') await montrerFilm(joue); else montrerScenario();
    boite.scrollIntoView?.({ block: 'nearest' }); return boite;
  }
  Object.assign(globalThis, { animationDansChat, fabriquerVideo, bandeSon });
})();
