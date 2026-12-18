// ---------- Page Claude : Claude Code dirige ses sous-agents ; l'utilisateur décide ----------
let suiviClaude=null,CL_DEPOT='mandat',CL_PREMIER=true;
const CL_STATUT={'en-cours':'⏳ En cours','a-valider':'🟢 Prêt — à toi de décider','fini':'✅ Terminé','fusionnee':'✅ Fusionné (pas encore poussé)','abandonnee':'Abandonné','interrompue':'⏹ Interrompu','echec':'❌ Échec'};
async function pageClaude(){const z=$('#claude');CL_PREMIER=true;CL_VUS=new Set();if(!z.childElementCount)z.append(el('p',{class:'vide'},'Je regarde si Claude Code est prêt…'));
  const[v,ag,fo]=await Promise.all([api('claude'),api('agents').catch(()=>({equipe:[]})),api('claude/formations').catch(()=>({}))]);z.replaceChildren();
  const dep=v.depots.find(d=>d.id===CL_DEPOT)||v.depots[0];CL_DEPOT=dep.id;const prenom=String(v.prenom||'').trim().slice(0,40);CL_LOOK.patron.nom=prenom||'Toi';
  const agentsLeo=(ag.equipe||[]).filter(a=>['interne','cerveau','cli','perso'].includes(a.type)&&a.id!=='claude-code').map(a=>({id:a.id,nom:a.nom,visage:a.visage,formation:fo[a.id]}));
  const etat=el('div',{id:'clEtat',style:'display:flex;gap:10px;align-items:center;flex-wrap:wrap'});
  const sel=el('select',{onchange:()=>{CL_DEPOT=sel.value;pageClaude()}},...v.depots.map(d=>{const o=el('option',{value:d.id},d.nom+' ('+d.equipe.length+' sous-agents)');if(d.id===CL_DEPOT)o.selected=true;return o}));
  const txt=el('textarea',{placeholder:'Ex. : ajoute un bouton « exporter en PDF » sur la page Projets, avec son test.'});
  const go=async m=>{if(!txt.value.trim()){dire('Écris la mission d’abord.','question');return}const r=await api('claude/mission',{texte:txt.value,depot:CL_DEPOT,mode:m});if(r.erreur){dire(r.erreur,'desole');return}txt.value='';humeur('joie');bulleCl('claude','Reçu ! Je réunis l’équipe.',3500,1);sourireCl('patron');majClaude()};
  const form=el('div',{class:'cl-form'},el('b',{},'Confier une mission à Claude'),sel,txt,
    el('div',{style:'display:flex;gap:8px;flex-wrap:wrap'},el('button',{class:'btn cl-go',onclick:()=>go('plan')},'Préparer un plan (ne touche à rien)'),el('button',{class:'btn vert cl-go',onclick:()=>go('travail')},'Faire le travail (copie isolée)')),
    el('small',{style:'opacity:.7'},'« Faire le travail » crée une copie séparée du projet (worktree). Claude et ses sous-agents y codent et testent. Rien n’arrive dans ton projet sans ton clic « Fusionner », et rien n’est poussé sur GitHub.'));
  z.append(el('div',{class:'pp'},el('h1',{},'Claude'),el('p',{class:'sous'},'Mon équipe Claude Code. Je dirige mes sous-agents : un modèle par tâche, un avis extérieur d’un autre modèle, et je forme les agents de Léo. Toi, tu es le patron : tu décides de ce qui entre dans ton projet.'),
    etat,bureauClaude(dep,agentsLeo,dep.id==='mandat'?ag:{}),form,el('h2',{},'Missions'),el('div',{id:'clMissions'})));
  setTimeout(()=>bulleCl('claude',(prenom?'Bonjour '+prenom+'.':'Bonjour.')+' L’équipe est au complet.',4200,1),600);
  rendreClaude(v)}
async function majClaude(){if($('#claude').hidden)return;const v=await api('claude');rendreClaude(v)}
function rendreClaude(v){const e=v.etat,ms=v.missions.filter(m=>m.depot===CL_DEPOT);
  $('#clEtat').replaceChildren(el('span',{class:'cl-etat'+(e.connecte?'':' non')},e.connecte?'✅ Claude Code connecté'+(e.version?' · '+e.version:''):'❌ '+(e.detail||'Claude Code pas prêt')),
    el('button',{class:'btn discret',onclick:async ev=>{ev.currentTarget.textContent='Vérification…';await api('claude/etat',{});majClaude()}},'Revérifier'),
    v.alerte?el('div',{class:'cl-alerte',style:'flex-basis:100%;padding:8px 12px;border-radius:8px;background:#eef3ee;border:1px solid #b9cbb9;font-size:14px'},'⚠️ '+v.alerte.detail):'');
  document.querySelectorAll('#claude .cl-go,#clFormer').forEach(b=>{if(b.id==='clFormer'&&b.textContent.includes('cours')&&!ms.some(m=>m.statut==='en-cours'))b.textContent='Former l’équipe de Léo';b.disabled=!e.connecte||(b.id==='clFormer'&&ms.some(m=>m.statut==='en-cours'&&/Formation/.test(m.texte)))});
  const liste=ms.length?ms.map(m=>{const act=el('div',{class:'ag-act'});
      if(m.statut==='en-cours')act.append(el('button',{class:'btn discret',onclick:async()=>{await api('claude/mission/'+m.id+'/arreter',{});majClaude()}},'Arrêter'));
      if(m.statut==='a-valider')act.append(el('button',{class:'btn vert',onclick:async ev=>{const b=ev.currentTarget;if(!b.dataset.arme){b.dataset.arme=1;b.textContent='Confirmer la fusion';return}const r=await api('claude/mission/'+m.id+'/fusionner',{});dire(r.erreur||r.message,r.erreur?'desole':'joie');if(!r.erreur){sourireCl('claude');sourireCl('patron')}majClaude()}},'Fusionner dans mon projet'));
      if(['a-valider','fini','echec','interrompue'].includes(m.statut)&&m.mode==='travail')act.append(el('button',{class:'btn discret',onclick:async ev=>{const b=ev.currentTarget;if(!b.dataset.arme){b.dataset.arme=1;b.textContent='Jeter ce travail ?';return}await api('claude/mission/'+m.id+'/abandonner',{});majClaude()}},'Abandonner'));
      const fil=(m.evenements||[]).slice(-8).map(x=>el('div',{class:'cl-ev'},el('b',{},(x.de==='claude'?'Claude':x.de)+(x.a?' → '+(x.a==='claude'?'Claude':x.a):'')+' : '),x.texte));
      return el('div',{class:'cl-mission'},el('div',{style:'display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap'},el('b',{},(m.mode==='plan'?'Plan · ':'Travail · ')+m.texte.slice(0,90)),el('span',{},CL_STATUT[m.statut]||m.statut)),
        m.etape?el('small',{style:'opacity:.7'},m.etape+'…'):'',fil.length?el('div',{class:'cl-fil'},...fil):'',m.tests?el('div',{style:'font-size:13px;margin-top:6px'},'Tests : '+m.tests):'',
        m.diff?el('pre',{},'Fichiers changés :\n'+m.diff):'',m.journal&&m.statut!=='en-cours'?el('details',{open:''},el('summary',{},'Compte rendu de Claude'),el('pre',{},m.journal)):'',act)}):[el('p',{class:'vide'},'Aucune mission pour l’instant.')];
  $('#clMissions').replaceChildren(...liste);
  if(CL_PREMIER){ms.forEach(m=>(m.evenements||[]).forEach((x,i)=>CL_VUS.add(m.id+':'+i)));CL_PREMIER=false}
  animerBureau(ms);
  if(ms.some(m=>m.statut==='en-cours'&&/Formation/.test(m.texte))===false&&ms[0]?.formes&&!document.querySelector('.cl-eleve.forme-ok'))document.querySelectorAll('.cl-eleve').forEach(x=>{const f=ms[0].formes.find(y=>y.agent===x.dataset.leo);if(f){x.classList.add('forme-ok');x.querySelector('i').textContent='✓ formé par '+f.de}});
  clearTimeout(suiviClaude);if(ms.some(m=>m.statut==='en-cours'))suiviClaude=setTimeout(majClaude,typeof Direct==='object'&&Direct.branche()?8000:3500)} // journal en direct : on relance moins souvent
