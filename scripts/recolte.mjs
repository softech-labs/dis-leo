// Récolte réelle (temporaire) : les vraies réponses des moteurs et les vraies pages, pour rejouer hors ligne.
import { gzipSync } from 'node:zlib';
import * as A from '../src/approfondie.mjs';
import { moteurWeb } from '../src/recherche.mjs';
import { lirePage } from '../src/sources.mjs';
const out = [];
for (const [sujet, ouverture] of [['bourses encore ouvertes en Belgique', true], ['bourses encore ouvertes en Belgique', true], ['bourses encore ouvertes au Canada', true], ['concours police Cameroun 2027', true], ['pompe à chaleur ou climatisation', false]]) {
  const x = { sujet, ouverture, q: {}, p: {} };
  const r = await A.rechercheApprofondie(sujet, { ouverture, moteur: async (q, o) => { const l = await moteurWeb(q, o); x.q[q] = l; return l; }, lire: async (u, o) => { let v = null; const t = await lirePage(u, { ...o, noter: y => { v = y; o.noter?.(y); } }); x.p[u] = { t: /^\s*%PDF/.test(t) ? '%PDF' : t.replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<svg\b[\s\S]*?<\/svg>|<!--[\s\S]*?-->/gi, '').slice(0, 260000), v }; return t; } });
  console.log(sujet, Object.keys(x.p).length, r.dossier?.bilan); out.push(x);
}
const b = gzipSync(JSON.stringify(out), { level: 9 }).toString('base64'); console.log('taille', b.length); for (let i = 0; i < b.length; i += 6000) console.log('@@' + b.slice(i, i + 6000));
