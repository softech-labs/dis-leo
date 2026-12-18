// ---------- Bureau de Claude : personnages vivants (clignent, sourient, tapent quand ils travaillent) ----------
const CL_LOOK={
  patron:{peau:'#5b3a29',cheveux:'court',couleur:'#151010',haut:'#f4f4f2',nom:'Toi',poste:'Le patron',service:'top'}, // nom remplacé par le prénom du profil (pageClaude)
  claude:{peau:'#d08a6a',cheveux:'claude',couleur:'#3a3f3c',haut:'#e8e1d5',nom:'Claude',poste:'Chef d’équipe',service:'top'},
  'chef-de-projet':{peau:'#6e4630',cheveux:'long',couleur:'#1b1411',haut:'#7d9a86',femme:1},
  architecte:{peau:'#4a2f22',cheveux:'court',couleur:'#6f6a66',haut:'#4b5350',lunettes:1,barbe:1},
  explorateur:{peau:'#a8775a',cheveux:'chignon',couleur:'#3b2518',haut:'#f1eee8',femme:1},
  'dev-moteur':{peau:'#6a432e',cheveux:'afro',couleur:'#161111',haut:'#8b9490'},
  'dev-interface':{peau:'#4f3224',cheveux:'tresses',couleur:'#120d0b',haut:'#5f8a6c',femme:1},
  testeur:{peau:'#73492f',cheveux:'chignon',couleur:'#1a1310',haut:'#ffffff',lunettes:1,femme:1},
  securite:{peau:'#3f281d',cheveux:'rase',couleur:'#120d0b',haut:'#3c4a52'},
  relecteur:{peau:'#c99a7c',cheveux:'court',couleur:'#4a3324',haut:'#eef1f3',lunettes:1,barbe:1},
  'avis-exterieur':{peau:'#9a6b4f',cheveux:'court',couleur:'#1f1813',haut:'#d7dcd9',badge:'GPT'},
  documentaliste:{peau:'#e2b896',cheveux:'long',couleur:'#8a6a45',haut:'#e9dfcf',femme:1}
};
const CL_SERVICES=[['direction','Direction et conception',['chef-de-projet','architecte']],['dev','Développement',['explorateur','dev-moteur','dev-interface']],['qualite','Qualité',['testeur','securite','relecteur','avis-exterieur']],['com','Documentation',['documentaliste']]];
function teinte(h,f){const n=parseInt(h.slice(1),16),c=[n>>16,n>>8&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(f<0?v*(1+f):v+(255-v)*f))));return'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('')}
let CL_UID=0;
function avatarSVG(o){const u='av'+(CL_UID++),p=o.peau,po=teinte(p,-.28),pc=teinte(p,.18),hc=o.couleur,h=o.haut;
  const cheveuxDerriere=o.cheveux==='long'?`<path d="M55 58Q51 112 64 120L96 120Q109 112 105 58Z" fill="${hc}"/>`:o.cheveux==='tresses'?`<path d="M55 56Q49 116 62 124L98 124Q111 116 105 56Z" fill="${hc}"/><g stroke="${teinte(hc,.18)}" stroke-width="1.2" opacity=".6">${[60,66,94,100].map(x=>`<path d="M${x} 74v44" stroke-dasharray="3 3"/>`).join('')}</g>`:o.cheveux==='afro'?`<circle cx="80" cy="50" r="31" fill="${hc}"/>`:'';
  const devant={court:`<path d="M58 57Q57 31 80 31Q103 31 102 57Q97 43 80 42Q63 43 58 57Z" fill="${hc}"/>`,long:`<path d="M57 64Q54 31 80 31Q106 31 103 64Q101 45 86 41Q73 48 59 50Z" fill="${hc}"/>`,afro:`<path d="M58 54Q59 33 80 33Q101 33 102 54Q93 42 80 42Q67 42 58 54Z" fill="${hc}"/>`,chignon:`<circle cx="80" cy="29" r="10" fill="${hc}"/><path d="M57 60Q56 32 80 32Q104 32 103 60Q99 44 80 43Q61 44 57 60Z" fill="${hc}"/>`,tresses:`<path d="M57 60Q55 31 80 31Q105 31 103 60Q98 42 80 41Q62 42 57 60Z" fill="${hc}"/>`,rase:`<path d="M58 57Q57 33 80 33Q103 33 102 57Q97 44 80 43Q63 44 58 57Z" fill="${hc}" opacity=".45"/>`,claude:''}[o.cheveux]||'';
  const casque=o.cheveux==='claude'?`<path d="M57 60Q57 30 80 30Q103 30 103 60" fill="none" stroke="#3a3f3c" stroke-width="3.2" stroke-linecap="round"/><rect x="53" y="56" width="8" height="13" rx="3" fill="#3a3f3c"/><rect x="99" y="56" width="8" height="13" rx="3" fill="#3a3f3c"/><path d="M57 68Q60 82 72 81" fill="none" stroke="#3a3f3c" stroke-width="2" stroke-linecap="round"/><circle cx="73" cy="81" r="2.2" fill="#3a3f3c"/>`:'';
  const sourcil=o.cheveux==='claude'?'#7a4a36':o.cheveux==='rase'?'#1a1210':hc;
  const oeil=x=>`<g><ellipse cx="${x}" cy="58" rx="4.3" ry="3" fill="#fbfbf8"/><g class="iris"><circle cx="${x}" cy="58.2" r="2.35" fill="#3a2618"/><circle cx="${x}" cy="58.2" r="1.15" fill="#0d0a08"/><circle cx="${x+.8}" cy="57.3" r=".65" fill="#fff"/></g><ellipse class="paupiere" cx="${x}" cy="58" rx="4.8" ry="3.4" fill="${p}"/><path d="M${x-4.4} 56.6Q${x} 54.3 ${x+4.4} 56.6" fill="none" stroke="${po}" stroke-width=".9"/></g>`;
  return `<svg viewBox="0 0 160 150" class="cl-svg" aria-hidden="true"><defs>
<radialGradient id="${u}t" cx="40%" cy="32%" r="75%"><stop offset="0" stop-color="${pc}"/><stop offset=".62" stop-color="${p}"/><stop offset="1" stop-color="${po}"/></radialGradient>
<linearGradient id="${u}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${teinte(h,.12)}"/><stop offset="1" stop-color="${teinte(h,-.22)}"/></linearGradient>
<linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbfa"/><stop offset="1" stop-color="#dfe3e0"/></linearGradient>
<radialGradient id="${u}l" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#a9e6c0"/><stop offset="1" stop-color="#a9e6c0" stop-opacity="0"/></radialGradient></defs>
<rect x="45" y="62" width="70" height="72" rx="18" fill="#424a47"/><rect x="49" y="66" width="62" height="64" rx="15" fill="#525b57"/>
<g class="tete-g">${cheveuxDerriere}
<path d="M33 150Q35 106 80 100Q125 106 127 150Z" fill="url(#${u}h)"/><path d="M70 100Q80 112 90 100" fill="none" stroke="${teinte(h,-.3)}" stroke-width="1.4"/>
${o.badge?`<rect x="98" y="116" width="20" height="9" rx="2" fill="#2d5470"/><text x="108" y="123" font-size="6.5" font-family="system-ui" font-weight="700" fill="#fff" text-anchor="middle">${o.badge}</text>`:''}
<rect x="72" y="82" width="16" height="22" rx="7" fill="${po}"/>
<ellipse cx="59" cy="62" rx="4" ry="6" fill="${p}"/><ellipse cx="101" cy="62" rx="4" ry="6" fill="${p}"/>
<ellipse cx="80" cy="60" rx="21" ry="25.5" fill="url(#${u}t)"/>
${o.barbe?`<path d="M60 66Q62 88 80 90Q98 88 100 66Q96 80 80 82Q64 80 60 66Z" fill="${hc}" opacity=".82"/>`:''}
${devant}${casque}
<path d="M66.5 51.5Q71.5 48.6 76 51" fill="none" stroke="${sourcil}" stroke-width="2" stroke-linecap="round"/><path d="M84 51Q88.5 48.6 93.5 51.5" fill="none" stroke="${sourcil}" stroke-width="2" stroke-linecap="round"/>
${oeil(71)}${oeil(89)}
${o.lunettes?`<g fill="none" stroke="#262a28" stroke-width="1.3"><rect x="64.5" y="53" width="13" height="10" rx="4"/><rect x="82.5" y="53" width="13" height="10" rx="4"/><path d="M77.5 57h5"/></g>`:''}
<path d="M80 60Q78.4 67 76.6 69.4Q80 71.4 83.4 69.4" fill="none" stroke="${po}" stroke-width="1.3" stroke-linecap="round"/>
<g class="joues" fill="#e0786a"><ellipse cx="66" cy="70" rx="4.5" ry="2.6"/><ellipse cx="94" cy="70" rx="4.5" ry="2.6"/></g>
<path class="bouche-n" d="M73.5 77.4Q80 79.6 86.5 77.4" fill="none" stroke="#7a3d31" stroke-width="1.8" stroke-linecap="round"/>
<g class="bouche-s"><path d="M71.5 75.6Q80 85.5 88.5 75.6Q80 78.6 71.5 75.6Z" fill="#6e2a22"/><path d="M73.5 76.4Q80 78.4 86.5 76.4L86 77.6Q80 79.4 74 77.6Z" fill="#fff"/></g>
<ellipse class="lueur" cx="94" cy="66" rx="16" ry="22" fill="url(#${u}l)"/></g>
<rect x="0" y="117" width="160" height="33" fill="url(#${u}b)"/><rect x="0" y="117" width="160" height="1.6" fill="#fff"/>
<g><path d="M13 104h16l-2 13H15Z" fill="#cfd5d1"/><path d="M21 104Q13 92 15 84Q22 92 21 104Q24 90 31 86Q29 97 21 104Z" fill="#5d8a69"/></g>
<rect x="34" y="107" width="10" height="11" rx="2" fill="#f4f4f2" stroke="#d6dbd8"/><path d="M44 110q4 0 4 3t-4 3" fill="none" stroke="#d6dbd8" stroke-width="1.4"/>
<g class="ordi"><path d="M100 84h40a3 3 0 0 1 3 3v28h-46v-28a3 3 0 0 1 3-3Z" fill="#d7dcd9"/><path d="M100 84h40a3 3 0 0 1 3 3v28h-46v-28a3 3 0 0 1 3-3Z" fill="none" stroke="#bfc6c2"/><circle cx="120" cy="99" r="3" fill="#c4cbc7"/><path d="M92 115h56l-4 5H96Z" fill="#c9cfcc"/><ellipse class="lueur" cx="118" cy="118" rx="26" ry="4" fill="#a9e6c0"/></g>
<g class="mains"><path d="M45 110Q47 125 71 119" fill="none" stroke="url(#${u}h)" stroke-width="11" stroke-linecap="round"/><path d="M115 110Q114 123 103 117" fill="none" stroke="url(#${u}h)" stroke-width="11" stroke-linecap="round"/><ellipse class="m1" cx="76" cy="117.5" rx="6.5" ry="3.8" fill="${p}"/><ellipse class="m2" cx="99" cy="116" rx="6.5" ry="3.8" fill="${p}"/></g></svg>`}
function posteCl(id,info){const o=CL_LOOK[id]||{peau:'#8a5a40',cheveux:'court',couleur:'#1b1411',haut:'#9aa39f'};
  const d=el('div',{class:'cl-poste'+(id==='claude'?' chef':''),'data-sa':id});d.innerHTML=avatarSVG(o);
  d.querySelectorAll('.paupiere').forEach(x=>{x.style.setProperty('--d',(-Math.random()*5).toFixed(2)+'s');x.style.setProperty('--cl',(4+Math.random()*3).toFixed(2)+'s')});
  const k=d.querySelectorAll('.paupiere');if(k[1])k[1].style.cssText=k[0].style.cssText;
  d.append(el('b',{},info?.poste||o.poste||id),el('small',{},info?.modele?('Modèle : '+info.modele):(o.nom||'')),el('span',{class:'cl-st'},'Disponible'));
  d.title=info?.role||'';return d}
function bulleCl(id,texte,duree=4500,vert){const p=document.querySelector(`#claude .cl-poste[data-sa="${CSS.escape(id)}"]`);if(!p)return;p.querySelector('.bulle-b')?.remove();const b=el('div',{class:'bulle-b'+(vert?' droite':'')},texte);p.append(b);setTimeout(()=>{b.classList.add('part');setTimeout(()=>b.remove(),450)},duree)}
function sourireCl(id,ms=2600){const p=document.querySelector(`#claude .cl-poste[data-sa="${CSS.escape(id)}"]`);if(!p)return;p.classList.add('sourit');setTimeout(()=>p.classList.remove('sourit'),ms)}
// Organigramme unique : les 8 services de Léo. Chaque service montre mes sous-agents, ses collègues de l'équipe de Léo et son responsable.
function bureauClaude(dep,agentsLeo,ag={}){
  const top=el('div',{class:'cl-rang'},posteCl('patron'),posteCl('claude'));
  const par=Object.fromEntries(dep.equipe.map(a=>[a.nom,a]));
  const orga=ag.organigramme||[],equipe=ag.equipe||[],nomDe=id=>equipe.find(a=>a.id===id)?.nom||'';
  const grouper=orga.length?orga.map(s=>[s.id,s.nom,dep.equipe.filter(a=>(a.service||'dev')===s.id).map(a=>a.nom),s]):CL_SERVICES;
  const services=el('div',{class:'cl-services'},...grouper.map(([k,t,ids,s])=>{const pr=ids.filter(i=>par[i]);const leo=s?equipe.filter(a=>a.service===k&&a.famille!=='claude'&&a.id!=='leo-chef'):[];if(!pr.length&&!leo.length)return'';
      return el('div',{class:'service cl-serv'},el('div',{class:'titre-service'},el('b',{},t),s?el('small',{class:'resp-nom'+(s.responsable?'':' vide')},s.responsable?'Responsable : '+nomDe(s.responsable):'Responsable : à nommer'):''),
        el('div',{class:'cl-rang'},...pr.map(i=>{const p=posteCl(i,par[i]);if(s&&s.responsable==='sa-'+i){p.classList.add('responsable');p.prepend(el('span',{class:'resp'},'Responsable'))}return p})),
        leo.length?el('small',{class:'cl-collegues'},'Avec l’équipe de Léo : '+leo.map(a=>a.nom).join(', ')):'')}),
    ...dep.equipe.filter(a=>!grouper.some(s=>s[2].includes(a.nom))).map(a=>el('div',{class:'service cl-serv'},el('div',{class:'cl-rang'},posteCl(a.nom,a)))));
  const salle=el('div',{class:'cl-salle'},el('div',{class:'titre-service'},el('b',{},'Salle de formation'),el('small',{},'Mon équipe forme les agents de Léo. Leurs fiches sont ajoutées à chacune de leurs tâches.')),
    el('div',{class:'cl-eleves'},...agentsLeo.map(a=>el('div',{class:'cl-eleve','data-leo':a.id,title:a.formation?('Formé par '+a.formation.de+' :\n• '+a.formation.regles.join('\n• ')):'Pas encore formé'},a.visage?el('img',{src:a.visage,alt:''}):'',el('span',{},a.nom),el('i',{},a.formation?'✓ formé par '+a.formation.de:'à former')))),
    el('button',{class:'btn vert',id:'clFormer',onclick:async ev=>{const b=ev.currentTarget;b.disabled=true;b.textContent='Formation en cours…';const r=await api('claude/former',{});if(r.erreur){dire(r.erreur,'desole');b.disabled=false;b.textContent='Former l’équipe de Léo';return}bulleCl('claude','Équipe, on forme les agents de Léo. Relecteur, testeur : à vous !',5000,1);majClaude()}},'Former l’équipe de Léo'));
  return el('div',{class:'cl-bureau'},top,services,salle)}
let CL_VUS=new Set(),CL_DORT=null;
function animerBureau(missions){const enCours=missions.find(m=>m.statut==='en-cours');const actifs=new Map((enCours?.actifs||[]).map(a=>[a.qui,a.quoi]));
  document.querySelectorAll('#claude .cl-poste').forEach(p=>{const id=p.dataset.sa,trav=id==='claude'?!!enCours:actifs.has(id);p.classList.toggle('travaille',trav);
    p.querySelector('.cl-st').textContent=trav?(id==='claude'?'Dirige l’équipe':'Au travail'):id==='patron'?'Décide':'Disponible';
    let pe=p.querySelector('.pense');const t=id==='claude'?(enCours?.etape||''):actifs.get(id);if(trav&&t){if(!pe){pe=el('span',{class:'pense'});p.append(pe)}pe.textContent=t.slice(0,46)}else pe?.remove()});
  for(const m of missions)(m.evenements||[]).forEach((e,i)=>{const k=m.id+':'+i;if(CL_VUS.has(k))return;CL_VUS.add(k);if(!m.statut||m.statut!=='en-cours'&&!e.formation)return;
    setTimeout(()=>{if(e.formation){bulleCl(e.de,'→ '+(document.querySelector(`.cl-eleve[data-leo="${CSS.escape(e.a)}"] span`)?.textContent||e.a)+' : '+e.texte,5200,1);sourireCl(e.de);document.querySelector(`.cl-eleve[data-leo="${CSS.escape(e.a)}"]`)?.classList.add('apprend')}
      else if(e.de==='claude'&&e.a){bulleCl('claude',e.a+', à toi : '+e.texte,4500,1);sourireCl(e.a,1500)}else if(e.fini){bulleCl(e.de,'Fini ✓',3000);sourireCl(e.de);sourireCl('claude',1800)}else if(e.de==='claude')bulleCl('claude',e.texte,5000,1)},(i%6)*900)});
  clearInterval(CL_DORT);CL_DORT=setInterval(()=>{if($('#claude').hidden)return;const ps=[...document.querySelectorAll('#claude .cl-poste:not(.travaille)')];const p=ps[Math.floor(Math.random()*ps.length)];if(p)sourireCl(p.dataset.sa,2200)},7000)}
