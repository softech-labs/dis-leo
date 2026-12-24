// Présentations animées : Léo raconte ta journée, un projet ou un sujet en scènes animées.
// 1. Tout de suite : une page HTML animée (artefact) qui se joue toute seule, comme sur Claude.
// 2. Si tu veux : la même présentation en vraie vidéo MP4 (Remotion), dans Vidéos › Léo Studio.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const court = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const echap = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Les sources ----------
export async function sourceAujourdhui() {
  const S = await import('./sessions.mjs'), A = await import('./artefacts.mjs');
  const jour = new Date().toISOString().slice(0, 10);
  const sessions = S.liste().liste.filter(x => (x.maj || '').startsWith(jour));
  let txt = '';
  for (const e of sessions.slice(0, 8)) {
    const s = S.lireSession(e.id);
    txt += `\n# Discussion « ${s.titre} »\n` + s.messages.filter(m => (m.quand || '').startsWith(jour)).slice(-14).map(m => `${m.qui === 'moi' ? 'Lui' : 'Léo'} : ${court(S.texteSortant(m), 220)}`).join('\n');
  }
  const arts = A.liste().filter(a => true).slice(0, 6);
  if (arts.length) txt += `\n# Documents créés\n` + arts.map(a => `- ${a.titre}`).join('\n');
  try { const Ag = await import('./agents.mjs'); const v = await Ag.vue(); const m = v.missions.filter(x => (x.quand || '').startsWith(jour)); if (m.length) txt += `\n# Missions d'agents\n` + m.map(x => `- ${x.texte} (${x.statut})`).join('\n'); } catch {}
  return { titre: 'Ma journée avec Léo', texte: txt.slice(0, 9000) };
}
export async function sourceProjet(id) {
  const Pj = await import('./projets.mjs'); const p = Pj.lire(id);
  const lire = f => { try { return readFileSync(join(p.dossier, f), 'utf8').slice(0, 3000); } catch { return ''; } };
  return { titre: p.nom, texte: `Projet « ${p.nom} » (${Pj.TYPES[p.type]?.nom}).\nInstructions : ${p.instructions}\nREADME :\n${lire('README.md')}\nPLAN :\n${lire('PLAN.md')}\nStructure :\n${Pj.arbreTexte(Pj.arbre(p.dossier, { profondeur: 2, max: 50 }))}` };
}

// ---------- Les scènes (le cerveau écrit, Léo vérifie) ----------
export async function scenes(source, demande, rediger) {
  const brut = await rediger(`Tu prépares une présentation animée courte et percutante (5 à 7 scènes) à partir des informations ci-dessous.
Règles : n'invente rien qui n'y soit pas ; textes très courts (titre ≤ 6 mots, 2 à 3 points de ≤ 8 mots) ; une scène = une idée ; première scène = accroche, dernière = prochaine étape.
Choisis pour chaque scène un emoji parlant.
Réponds UNIQUEMENT en JSON : {"titre":"…","sousTitre":"…","scenes":[{"emoji":"…","titre":"…","points":["…","…"]}]}
Demande : ${demande}
Informations :
${source.texte}`, { repli: null, critique: false, memoire: false, tache: 'redaction' });
  try {
    const j = JSON.parse(String(brut).slice(String(brut).indexOf('{'), String(brut).lastIndexOf('}') + 1));
    const sc = (j.scenes || []).slice(0, 8).map(x => ({ emoji: court(x.emoji || '✨', 4), titre: court(x.titre, 60), points: (x.points || []).slice(0, 4).map(p => court(p, 80)) })).filter(x => x.titre);
    if (sc.length >= 2) return { titre: court(j.titre || source.titre, 60), sousTitre: court(j.sousTitre || '', 90), scenes: sc };
  } catch {}
  return null;
}

// ---------- 1. La page animée ----------
export function html({ titre, sousTitre, scenes: sc }) {
  const diapos = [{ emoji: '🦁', titre, points: sousTitre ? [sousTitre] : [], une: true }, ...sc];
  const corps = diapos.map((d, i) => `<section class="d${d.une ? ' une' : ''}" data-i="${i}"><div class="e">${echap(d.emoji)}</div><h1>${echap(d.titre).split(' ').map((m, k) => `<span style="--k:${k}">${m}</span>`).join(' ')}</h1>${d.points.length ? `<ul>${d.points.map((p, k) => `<li style="--k:${k}">${echap(p)}</li>`).join('')}</ul>` : ''}</section>`).join('');
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${echap(titre)}</title>
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;font-family:"Inter","Segoe UI",system-ui,sans-serif;background:#0b0f0d;color:#fff;overflow:hidden}
.fond{position:fixed;inset:-20%;background:radial-gradient(60% 50% at 30% 30%,#2f7d4f 0%,transparent 60%),radial-gradient(50% 45% at 75% 70%,#3b6fa3 0%,transparent 60%),#0b0f0d;filter:blur(30px);animation:bouge 18s ease-in-out infinite alternate}
@keyframes bouge{to{transform:translate(4%,-3%) scale(1.08) rotate(3deg)}}
.grain{position:fixed;inset:0;opacity:.07;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E")}
.d{position:fixed;inset:0;display:flex;flex-direction:column;justify-content:center;padding:8vmin 10vmin;opacity:0;pointer-events:none;transition:opacity .6s}
.d.on{opacity:1}
.e{font-size:clamp(44px,9vmin,96px);transform:scale(.4) rotate(-12deg);opacity:0}
.d.on .e{animation:pop .7s cubic-bezier(.2,1.6,.4,1) forwards}
@keyframes pop{to{transform:none;opacity:1}}
h1{font-size:clamp(34px,7.5vmin,84px);line-height:1.03;letter-spacing:-.03em;margin:.3em 0 .35em;font-weight:850}
h1 span{display:inline-block;opacity:0;transform:translateY(40px)}
.d.on h1 span{animation:monte .7s cubic-bezier(.2,1,.3,1) forwards;animation-delay:calc(.15s + var(--k)*.08s)}
@keyframes monte{to{opacity:1;transform:none}}
ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.55em}
li{font-size:clamp(18px,3.4vmin,34px);font-weight:600;color:#e9f3ec;opacity:0;transform:translateX(-30px);display:flex;gap:.6em;align-items:center}
li::before{content:"";width:.55em;height:.55em;border-radius:50%;background:#5fae7e;flex:none;box-shadow:0 0 18px #5fae7e}
.d.on li{animation:glisse .6s cubic-bezier(.2,1,.3,1) forwards;animation-delay:calc(.7s + var(--k)*.22s)}
@keyframes glisse{to{opacity:1;transform:none}}
.une h1{font-size:clamp(40px,9vmin,104px)}.une li{color:#bfe3cc;font-weight:500}.une li::before{display:none}
.barre{position:fixed;left:0;bottom:0;height:6px;background:#5fae7e;box-shadow:0 0 16px #5fae7e;width:0}
.nav{position:fixed;right:18px;bottom:18px;display:flex;gap:8px;z-index:3}
.nav button{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;border-radius:99px;padding:8px 14px;font:inherit;font-size:14px;cursor:pointer;backdrop-filter:blur(8px)}
.num{position:fixed;left:22px;bottom:18px;font-size:13px;opacity:.7}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.e,h1 span,li{opacity:1;transform:none}}
</style></head><body><div class="fond"></div><div class="grain"></div>${corps}<div class="barre" id="b"></div><div class="num" id="n"></div>
<div class="nav"><button id="p" aria-label="Précédente">‹</button><button id="j">⏸ Pause</button><button id="s" aria-label="Suivante">›</button></div>
<script>
const d=[...document.querySelectorAll('.d')],b=document.getElementById('b'),n=document.getElementById('n');let i=0,lecture=true,t0=performance.now();const DUREE=4200;
function montrer(k){d.forEach(x=>x.classList.remove('on'));i=(k+d.length)%d.length;void d[i].offsetWidth;d[i].classList.add('on');n.textContent=(i+1)+' / '+d.length;t0=performance.now()}
function boucle(t){const p=Math.min(1,(t-t0)/DUREE);b.style.width=((i+p)/d.length*100)+'%';if(lecture&&p>=1){if(i<d.length-1)montrer(i+1);else lecture=false}requestAnimationFrame(boucle)}
document.getElementById('s').onclick=()=>montrer(i+1);document.getElementById('p').onclick=()=>montrer(i-1);
document.getElementById('j').onclick=e=>{lecture=!lecture;e.target.textContent=lecture?'⏸ Pause':'▶ Lecture';t0=performance.now()};
addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')montrer(i+1);if(e.key==='ArrowLeft')montrer(i-1)});
montrer(0);requestAnimationFrame(boucle);
</script></body></html>`;
}
