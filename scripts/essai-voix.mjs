#!/usr/bin/env node
// Essai en vrai de la voix de Léo, sous Windows et Linux : vrai téléchargement (environ 245 Mo), vrai programme, vrais sons.
//   node scripts/essai-voix.mjs [--leo=giovanni|daan|estelle] [--sorties=dossier]
// Tout se passe dans un dossier temporaire au nom accentué, effacé à la fin. --sorties : garde les sons, pour les écouter.
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const opt = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3), sorties = opt('sorties'), leo = opt('leo');
const maison = mkdtempSync(join(tmpdir(), 'Zoé Élan à voix ')); process.env.DISLEO_DIR = process.env.MANDAT_DIR = maison; if (sorties) mkdirSync(sorties, { recursive: true });
const V = await import('../src/animation/voix.mjs'); if (leo) V.pourTests({ leo });
let rate = 0; const verifier = (ok, quoi) => { console.log(`${ok ? 'OK  ' : 'RATÉ'}  ${quoi}`); if (!ok) rate++; return ok; };
const chrono = async f => { const t = Date.now(), r = await f(); return [r, (Date.now() - t) / 1000]; }, attendre = ms => new Promise(ok => setTimeout(ok, ms));
// Le son est-il audible, sans saturer, avec son silence de fin ?
function mesurer(b) {
  const hz = b.readUInt32LE(24), x = new Int16Array(b.buffer.slice(b.byteOffset + 44, b.byteOffset + b.length)); let pic = 0, fin = 0, e = 0, n = 0;
  for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > pic) pic = a; if (a > 300) { fin = i; e += a * a; n++; } }
  return { hz, duree: x.length / hz, pic: pic / 32768, silence: (x.length - fin) / hz, volume: 20 * Math.log10(Math.sqrt(e / (n || 1)) / 32768) };
}
const bon = m => m.duree > 0.8 && m.duree < 40 && m.pic > 0.05 && m.pic < 0.96 && m.silence > 0.15, dire = m => `${m.duree.toFixed(1)} s de son, ${m.hz} Hz, volume ${m.volume.toFixed(1)} dB, sommet ${m.pic.toFixed(2)}, silence de fin ${m.silence.toFixed(2)} s`;

try {
  console.log(`${process.platform} ${process.arch}, Node ${process.version}, dossier « ${maison} »`, V.etat());
  const [t, s] = await chrono(async () => { const t = V.installer(); let vu = ''; while (t.statut === 'en-cours') { if (t.etape !== vu && (t.pourcent ?? 0) % 10 === 0) console.log(`      ${t.pourcent ?? 0} % ${t.etape}`); vu = t.etape; await attendre(200); } return t; });
  if (verifier(t.statut === 'fait', `préparée en ${s.toFixed(0)} s : ${t.etape}`)) {
    const e = V.etat(); console.log(`      ${e.credits}`); verifier(/Pocket/.test(e.credits), 'c’est la voix naturelle, pas celle de secours');
    const id = 'essaidelavoi', scenes = [['humain', 'C’est quoi, un vaccin ?'], ['leo', 'Un vaccin montre à ton corps un portrait du microbe. Ton corps apprend à le reconnaître, sans tomber malade.'], ['robot', 'En 1980, la variole a disparu : 100 % des pays, grâce au vaccin.'], ['leo', 'Il est 17 h 30, ça coûte 2,50 €, et le CO₂ n’y est pour rien.']].map(([qui, texte]) => ({ qui, texte }));
    const [sons, s2] = await chrono(() => V.parler({ id, scenes })), duree = sons.reduce((a, x) => a + x.duree, 0); verifier(true, `quatre phrases en ${s2.toFixed(1)} s pour ${duree.toFixed(1)} s de son (${(s2 / duree).toFixed(2)})`);
    const l = sons.map((x, i) => { const m = mesurer(readFileSync(x.chemin)); verifier(bon(m), `${scenes[i].qui} : ${dire(m)}`); if (sorties) copyFileSync(x.chemin, join(sorties, `${i + 1}-${scenes[i].qui}.wav`)); return m.volume; });
    verifier(Math.max(...l) - Math.min(...l) < 4, `les voix ont le même volume (écart ${(Math.max(...l) - Math.min(...l)).toFixed(1)} dB)`);
    const reponse = 'Le ciel est bleu à cause de la lumière du soleil. [1] Elle se disperse dans l’air, et le bleu se disperse le plus. Le soir, elle traverse plus d’air : il reste le rouge.';
    const [un, s3] = await chrono(() => V.lire(reponse, 0)); const m = mesurer(un.son); verifier(bon(m), `le chat commence à parler en ${s3.toFixed(1)} s (${un.total} morceaux) : ${dire(m)}`); if (sorties) writeFileSync(join(sorties, '5-chat.wav'), un.son);
    const stop = new AbortController(); setTimeout(() => stop.abort(), 300); const [r, s4] = await chrono(() => V.lire(reponse, 1, { signal: stop.signal }).catch(e => e)); verifier(r instanceof V.Refus && s4 < 3, `arrêter marche (${s4.toFixed(1)} s)`);
  }
  verifier(V.retirer({ confirme: true }).etat === 'absente', 'retirée'); let reste = []; try { reste = readdirSync(join(maison, 'outils', 'voix')); } catch { /* tout est parti */ } verifier(!reste.length, `rien ne reste ${reste}`);
} catch (e) { verifier(false, String(e?.stack || e)); }
finally { await attendre(300); try { rmSync(maison, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.log(`      dossier d’essai pas encore effacé : ${e.message}`); } }
process.exit(rate ? 1 : 0);
