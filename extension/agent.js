// « Léo prend la main » : Léo apparaît sur la page, la parcourt devant toi (curseur + tête de lion),
// t'explique ce qu'il comprend, te pose ses questions (il continue pendant que tu réponds),
// remplit ce qu'il peut, et te laisse TOUJOURS cliquer toi-même sur Envoyer / Publier / Payer / Supprimer.
// Échap ou « Reprendre la main » l'arrête immédiatement.
(() => {
  if (window.__leoAgent) { window.__leoAgent.montrer(); return; }
  // Même liste que src/extension.mjs (le serveur refait le contrôle : défense en double).
  const DANGER = /envoy|send|publi|post(er)?\b|repost|republi|partag|share|pay|achet|buy|commander|order|supprim|delete|effacer|retirer|confirm|valider|submit|soumettre|s.inscri|subscribe|sign ?(up|in)|s.identifier|connexion|log ?in|se connecter|connect|suivre|follow|j.aime|like|comment|message|transf[eé]r|virement|donner|don\b|checkout|r[ée]serv/i;
  // Sites protégés : Léo n'y clique et n'y écrit jamais tout seul. Il montre, tu fais.
  const SITES_PROTEGES = ['linkedin.com', 'lnkd.in'];
  const protege = () => { const h = location.hostname.toLowerCase().replace(/\.$/, ''); return SITES_PROTEGES.some(d => h === d || h.endsWith('.' + d)); };
  const lisible = t => /\p{L}{2,}/u.test(String(t || ''));
  const SENSIBLE = el => el.type === 'password' || /cc-|card|iban|cvv|cvc|password|passwd|otp|one-time/i.test((el.autocomplete || '') + ' ' + (el.name || '') + ' ' + (el.id || ''));
  const attendre = ms => new Promise(r => setTimeout(r, ms));
  const parler = (chemin, corps) => new Promise(r => chrome.runtime.sendMessage({ leo: true, chemin, corps }, x => r(x || { erreur: 'Pas de réponse' })));

  // ---------- Décor : cadre, tête qui se déplace, panneau de discussion ----------
  const hote = document.createElement('div'); hote.id = 'leo-agent'; document.documentElement.append(hote);
  const ombre = hote.attachShadow({ mode: 'open' });
  ombre.innerHTML = `<style>
   .cadre{position:fixed;inset:0;pointer-events:none;border:4px solid #8b7cf6;border-radius:6px;box-shadow:inset 0 0 40px rgba(139,124,246,.35);z-index:2147483640;animation:pulse 2.4s infinite}
   .cadre.agit{border-color:#e8590c;box-shadow:inset 0 0 40px rgba(232,89,12,.35)}
   @keyframes pulse{50%{box-shadow:inset 0 0 70px rgba(139,124,246,.55)}}
   .bandeau{position:fixed;top:10px;left:50%;transform:translateX(-50%);background:#2b2140;color:#fff;font:600 13px system-ui;padding:7px 14px;border-radius:99px;z-index:2147483646;display:flex;gap:10px;align-items:center;pointer-events:auto}
   .bandeau button{background:#fff;color:#2b2140;border:0;border-radius:99px;padding:4px 10px;font:600 12px system-ui;cursor:pointer}
   .tete{position:fixed;width:58px;height:58px;z-index:2147483645;transition:left .7s cubic-bezier(.3,.7,.2,1),top .7s cubic-bezier(.3,.7,.2,1);pointer-events:none;filter:drop-shadow(0 6px 10px rgba(43,33,64,.3));animation:flotte 2.2s ease-in-out infinite}
   .tete{width:76px;height:76px}.tete svg{width:76px;height:76px;overflow:visible}
   .tete .criniere circle{animation:respire 3s ease-in-out infinite}@keyframes respire{50%{opacity:.75}}
   .tete .pupilles{transition:transform .35s}
   .tete .paupieres rect{animation:cligne 4.5s infinite}@keyframes cligne{0%,93%,100%{height:0}96%{height:10px}}
   .tete .pensee{opacity:0}.tete[data-humeur=reflechit] .pensee{opacity:1;animation:pense 1.2s infinite}@keyframes pense{50%{transform:translateY(-3px)}}
   .tete[data-humeur=reflechit] svg{animation:hue 3s linear infinite}@keyframes hue{to{filter:hue-rotate(360deg)}}
   .tete[data-humeur=lit] .pupilles{animation:lit 1.1s ease-in-out infinite}@keyframes lit{0%,100%{transform:translateX(-2px)}50%{transform:translateX(2.5px)}}
   .tete[data-humeur=lit] svg{animation:incline 2.2s ease-in-out infinite}@keyframes incline{50%{transform:rotate(-6deg)}}
   .tete[data-humeur=ecrit] svg{animation:tape .25s ease-in-out infinite}@keyframes tape{50%{transform:translateY(2px)}}
   .tete[data-humeur=ecrit] .bouche{d:path("M-4 10q4 2 8 0")}
   .tete[data-humeur=content] .bouche{d:path("M-6 9q6 7 12 0")}
   .tete[data-humeur=video] .pupilles{transform:translateY(-1px)}
   @keyframes flotte{50%{transform:translateY(-6px)}}
   .curseur{position:fixed;width:22px;height:22px;z-index:2147483646;transition:left .7s cubic-bezier(.3,.7,.2,1),top .7s cubic-bezier(.3,.7,.2,1);pointer-events:none}
   .halo{position:fixed;border:3px solid #8b7cf6;border-radius:8px;background:rgba(139,124,246,.12);z-index:2147483644;pointer-events:none;transition:all .5s}
   .halo.danger{border-color:#e8590c;background:rgba(232,89,12,.12)}
   .panneau{position:fixed;right:16px;bottom:16px;width:340px;max-height:60vh;display:flex;flex-direction:column;background:#fbfaff;border:1px solid #d9d3ea;border-radius:18px;box-shadow:0 20px 50px rgba(43,33,64,.25);z-index:2147483646;font:14px/1.45 system-ui,"Segoe UI",sans-serif;color:#2b2140;pointer-events:auto}
   .tetepan{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid #ece9f6}.tetepan img{width:28px;height:28px;border-radius:8px}.tetepan b{flex:1}
   .tetepan small{color:#6b6385;font-weight:400}
   .fil{overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
   .m{background:#fff;border:1px solid #ece9f6;border-radius:12px;padding:8px 10px;white-space:pre-line}.m.moi{align-self:flex-end;background:#2b2140;color:#fff;border-color:#2b2140}
   .m.q{border-color:#8b7cf6;background:#f3f0ff}.m.a{border-color:#e8590c;background:#fff4ec}
   .saisie{display:flex;gap:6px;padding:10px 12px;border-top:1px solid #ece9f6}.saisie input{flex:1;border:1px solid #d9d3ea;border-radius:10px;padding:8px 10px;font:inherit}
   .saisie button,.b{border:0;border-radius:10px;padding:8px 12px;background:#8b7cf6;color:#fff;font:600 13px system-ui;cursor:pointer}
   .b.gris{background:#eceaf3;color:#2b2140}
   @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  </style>
  <div class="cadre"></div>
  <div class="bandeau">🦁 Léo regarde cette page <button id="stop">Reprendre la main (Échap)</button></div>
  <div class="halo" style="display:none"></div>
  <svg class="curseur" viewBox="0 0 24 24"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#2b2140" stroke="#fff" stroke-width="1.5"/></svg>
  <div class="tete" data-humeur="regarde"><svg viewBox="-40 -40 80 80" width="64" height="64">
   <g class="criniere">${[0,30,60,90,120,150,180,210,240,270,300,330].map(a=>`<circle r="11" cx="${(Math.cos(a*Math.PI/180)*27).toFixed(1)}" cy="${(Math.sin(a*Math.PI/180)*27).toFixed(1)}" fill="${a%60?'#c9d4ff':'#f4d58d'}"/>`).join('')}</g>
   <circle r="22" fill="#fbf3e6"/><circle cx="-14" cy="-19" r="5" fill="#f3d9c8"/><circle cx="14" cy="-19" r="5" fill="#f3d9c8"/>
   <g class="yeux"><circle class="oeil" cx="-8" cy="-3" r="4.2" fill="#fff"/><circle class="oeil" cx="8" cy="-3" r="4.2" fill="#fff"/><g class="pupilles"><circle cx="-8" cy="-3" r="2.4" fill="#2b2140"/><circle cx="8" cy="-3" r="2.4" fill="#2b2140"/></g><g class="paupieres"><rect x="-13" y="-8" width="10" height="0" fill="#fbf3e6"/><rect x="3" y="-8" width="10" height="0" fill="#fbf3e6"/></g></g>
   <g class="lunettes"><circle cx="-8" cy="-3" r="6.5" fill="none" stroke="#2b2140" stroke-width="1.6"/><circle cx="8" cy="-3" r="6.5" fill="none" stroke="#2b2140" stroke-width="1.6"/><path d="M-1.5-3h3" stroke="#2b2140" stroke-width="1.6"/></g>
   <circle cx="-14" cy="7" r="3.2" fill="#f7c6c6" opacity=".7"/><circle cx="14" cy="7" r="3.2" fill="#f7c6c6" opacity=".7"/>
   <path d="M-3 5l3 2.5 3-2.5z" fill="#e8907a"/><path class="bouche" d="M-5 10q5 4 10 0" stroke="#2b2140" stroke-width="1.6" fill="none" stroke-linecap="round"/>
   <g class="pensee"><circle cx="24" cy="-28" r="2" fill="#8b7cf6"/><circle cx="30" cy="-34" r="2.6" fill="#8b7cf6"/><circle cx="37" cy="-38" r="3.2" fill="#8b7cf6"/></g>
  </svg></div>
  <div class="panneau"><div class="tetepan"><img src="${chrome.runtime.getURL('icone.png')}" alt=""><b>Léo <small id="etat">regarde…</small></b></div><div class="fil" id="fil"></div>
   <div class="saisie"><input id="champ" placeholder="Réponds-moi ou dis-moi quoi faire…"><button id="env">➤</button></div></div>`;
  const $ = s => ombre.querySelector(s);
  const humeur = h => { tete.dataset.humeur = h; };
  const tete = $('.tete'), curseur = $('.curseur'), halo = $('.halo'), fil = $('#fil'), cadre = $('.cadre');
  const ajouter = (t, cls = '') => { const d = document.createElement('div'); d.className = 'm ' + cls; d.textContent = t; fil.append(d); fil.scrollTop = 1e9; return d; };
  const etat = t => { $('#etat').textContent = t; humeur(/réfléchit/.test(t) ? 'reflechit' : /lit|regarde/.test(t) ? 'lit' : /écrit/.test(t) ? 'ecrit' : /vidéo/.test(t) ? 'video' : /fini/.test(t) ? 'content' : 'regarde'); };
  let actif = true, reponses = [], historique = [], enCours = false, dernierObjectif = '';
  const arreter = () => { actif = false; hote.remove(); document.querySelectorAll('[data-leo-id]').forEach(e => e.removeAttribute('data-leo-id')); delete window.__leoAgent; removeEventListener('keydown', echap, true); };
  const echap = e => { if (e.key === 'Escape') arreter(); };
  addEventListener('keydown', echap, true);
  $('#stop').onclick = arreter;
  const envoyer = () => { const v = $('#champ').value.trim(); if (!v) return; $('#champ').value = ''; ajouter(v, 'moi'); reponses.push(v); if (!enCours) boucle(dernierObjectif); };
  $('#env').onclick = envoyer; $('#champ').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') envoyer(); };
  tete.style.left = (innerWidth - 120) + 'px'; tete.style.top = '60px'; curseur.style.left = (innerWidth / 2) + 'px'; curseur.style.top = '80px';

  async function viser(el, danger = false) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' }); await attendre(450);
    const r = el.getBoundingClientRect();
    curseur.style.left = (r.left + Math.min(r.width / 2, 40)) + 'px'; curseur.style.top = (r.top + r.height / 2) + 'px';
    const tx = Math.min(innerWidth - 96, r.right + 14), ty = Math.max(54, r.top - 66);
    tete.style.left = tx + 'px'; tete.style.top = ty + 'px';
    const dx = (r.left + r.width / 2) - (tx + 32), dy = (r.top + r.height / 2) - (ty + 32), n = Math.hypot(dx, dy) || 1;
    ombre.querySelector('.pupilles').style.transform = `translate(${(dx / n * 1.8).toFixed(1)}px, ${(dy / n * 1.8).toFixed(1)}px)`;
    Object.assign(halo.style, { display: 'block', left: r.left - 4 + 'px', top: r.top - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
    halo.classList.toggle('danger', danger); await attendre(750);
  }

  // ---------- Ce que Léo « voit » : une carte légère de la page ----------
  function carte() {
    const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const els = [...document.querySelectorAll('h1,h2,h3,a[href],button,[role=button],input:not([type=hidden]),textarea,select,[contenteditable=true],label,[role=tab]')].filter(e => vis(e) && !hote.contains(e)).slice(0, 140);
    return els.map((e, i) => { e.dataset.leoId = String(i);
      const t = (e.innerText || e.value || e.getAttribute('aria-label') || e.placeholder || e.title || '').replace(/\s+/g, ' ').trim().slice(0, 90);
      const role = /^H\d$/.test(e.tagName) ? e.tagName.toLowerCase() : e.isContentEditable ? 'zone-texte' : e.tagName === 'A' ? 'lien' : /INPUT|TEXTAREA|SELECT/.test(e.tagName) ? `champ:${e.type || e.tagName.toLowerCase()}` : 'bouton';
      return { id: i, role, texte: t, risque: role === 'bouton' || role === 'lien' ? DANGER.test(t) : false, sensible: /champ|zone/.test(role) ? SENSIBLE(e) : false };
    }).filter(x => x.texte || x.role.startsWith('champ') || x.role === 'zone-texte');
  }
  // Vidéos : Léo lit les sous-titres (YouTube, ou pistes <track> de la page) pour comprendre ce qui est dit.
  async function transcription() {
    try {
      if (/youtube\.com$/.test(location.hostname) && location.pathname === '/watch') {
        const src = [...document.scripts].map(x => x.textContent).find(t => t.includes('"captionTracks"'));
        const m = src && src.match(/"captionTracks":(\[.*?\])/);
        if (m) {
          const pistes = JSON.parse(m[1]);
          const p = pistes.find(x => /^fr/.test(x.languageCode)) || pistes.find(x => /^en/.test(x.languageCode)) || pistes[0];
          const j = await (await fetch(p.baseUrl + '&fmt=json3')).json();
          return (j.events || []).map(e => (e.segs || []).map(x => x.utf8).join('')).join(' ').replace(/\s+/g, ' ').slice(0, 15000);
        }
      }
      for (const v of document.querySelectorAll('video')) for (const t of v.textTracks || []) {
        t.mode = 'hidden'; await attendre(300);
        const c = [...(t.cues || [])].map(x => x.text).join(' ');
        if (c) return c.slice(0, 15000);
      }
    } catch {}
    return '';
  }
  const elem = id => document.querySelector(`[data-leo-id="${id}"]`);

  async function ecrire(el, texte) {
    el.focus();
    if (el.isContentEditable) { for (const ch of texte) { document.execCommand('insertText', false, ch); await attendre(12); } }
    else { el.value = ''; for (const ch of texte) { el.value += ch; el.dispatchEvent(new Event('input', { bubbles: true })); await attendre(12); } el.dispatchEvent(new Event('change', { bubbles: true })); }
  }

  // ---------- La boucle : regarder → comprendre → expliquer / demander → agir ----------
  async function boucle(objectif) {
    enCours = true; dernierObjectif = objectif;
    try { await tourner(objectif); } finally { enCours = false; }
  }
  async function tourner(objectif) {
    etat('regarde…');
    for (let tour = 0; actif && tour < 8; tour++) {
      const elements = carte();
      // Parcours visible : Léo survole les titres avant de réfléchir.
      if (tour === 0) for (const t of elements.filter(e => /^h[12]$/.test(e.role)).slice(0, 3)) { if (!actif) return; await viser(elem(t.id)); }
      let video = '';
      if (tour === 0 && document.querySelector('video')) { etat('écoute la vidéo…'); humeur('video'); video = await transcription(); if (video) ajouter('🎬 J’ai lu ce qui est dit dans la vidéo.'); }
      etat('réfléchit…'); halo.style.display = 'none';
      const rep = await parler('/api/ext/agent', { objectif, tour, video, page: { url: location.href, titre: document.title, texte: (document.querySelector('main,article') || document.body).innerText.slice(0, 7000), elements }, historique, reponses: reponses.splice(0) });
      if (!actif) return;
      if (rep.erreur) { ajouter(rep.erreur, 'a'); etat('en pause'); return; }
      if (rep.fiabilite) ajouter({ fiable: '✅ Ça semble fiable. ', douteux: '⚠️ Prudence : c’est douteux. ', arnaque: '⛔ Arnaque probable : ignore-la. ' }[rep.fiabilite] + (rep.pourquoi || ''), rep.fiabilite === 'fiable' ? '' : 'a');
      if (rep.dire) ajouter(rep.dire);
      if (rep.retenu?.length) ajouter('📌 Je retiens : ' + rep.retenu.join(' · '));
      if (rep.question) ajouter('❓ ' + rep.question, 'q');
      historique.push({ tour, dire: rep.dire, question: rep.question, actions: (rep.actions || []).map(a => `${a.type} ${a.id ?? ''}`) });
      for (const a of (rep.actions || []).slice(0, 5)) {
        if (!actif) return;
        const el = a.id !== undefined && elem(a.id); const info = elements.find(e => e.id === Number(a.id));
        if (a.type === 'lire' || a.type === 'surligner') { if (el) { etat('lit…'); await viser(el); } continue; }
        if (a.type === 'defiler') { scrollBy({ top: innerHeight * 0.8, behavior: 'smooth' }); await attendre(700); continue; }
        if (!el || !info) continue;
        if (protege() && ['ecrire', 'cliquer', 'ouvrir'].includes(a.type)) { await viser(el, true); ajouter(`Sur ce site, je ne clique et je n’écris jamais à ta place${info.texte ? ` (« ${info.texte} »)` : ''} : je te montre, tu le fais toi-même.`, 'a'); continue; }
        if (a.type === 'ecrire') {
          if (info.sensible) { await viser(el, true); ajouter(`Je ne remplis jamais ce champ (« ${info.texte || info.role} ») : c’est à toi.`, 'a'); continue; }
          cadre.classList.add('agit'); etat('écrit…'); await viser(el); await ecrire(el, String(a.texte || '').slice(0, 3000)); cadre.classList.remove('agit'); continue;
        }
        if (a.type === 'ouvrir') {
          if (info.risque || DANGER.test(info.texte) || !lisible(info.texte) || !/^lien/.test(info.role)) { await viser(el, true); ajouter(`Je n’ouvre pas ce lien${lisible(info.texte) ? ` (« ${String(info.texte).slice(0, 80)} »)` : ''} : il me semble risqué ou peu clair. Ouvre-le toi-même si tu veux.`, 'a'); continue; }
          etat('ouvre une page…'); await viser(el);
          historique.push({ tour, dire: `J’ouvre « ${info.texte} »` });
          await parler('/api/ext/suite', {});
          chrome.runtime.sendMessage({ leoSuite: true, objectif, historique: historique.slice(-6), restant: 8 - tour - 1 });
          await attendre(300); el.click(); return;
        }
        if (a.type === 'cliquer') {
          if (info.risque || DANGER.test(info.texte) || !lisible(info.texte)) { await viser(el, true); ajouter(`À toi de cliquer sur « ${info.texte || 'ce bouton'} » si tout te va : je ne le fais jamais à ta place.`, 'a'); continue; }
          cadre.classList.add('agit'); etat('clique…'); await viser(el); el.click(); await attendre(1200); cadre.classList.remove('agit'); continue;
        }
      }
      if (rep.fini) { etat('a fini'); halo.style.display = 'none'; return; }
      // Il a posé une question et doit attendre ta réponse pour continuer ? Sinon il avance en parallèle.
      if (rep.attendre) { etat('attend ta réponse…'); while (actif && !reponses.length) await attendre(400); }
      else await attendre(600);
    }
    etat('en pause');
  }

  window.__leoAgent = { montrer: () => { hote.style.display = ''; }, lancer: o => boucle(o), continuer: (o, h) => { historique = h || []; ajouter('Me revoilà sur la nouvelle page.'); return boucle(o); } };
})();
