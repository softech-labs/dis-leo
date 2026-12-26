// Le bac à sable des essais : un faux dossier personnel, un Léo tout neuf, et des gardes.
// Rien n'est vraiment envoyé, supprimé, publié ni installé, et rien ne touche au vrai Léo de cet ordinateur.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { syncBuiltinESMExports } from 'node:module';

export async function preparerBac({ vrai = false, lecons = true, nom = 'leo-foule-' } = {}) {
  const base = mkdtempSync(join(tmpdir(), nom)), ETAT = join(base, 'etat'), MAISON = join(base, 'maison');
  for (const d of [ETAT, ...['Downloads', 'Documents', 'Desktop'].map(x => join(MAISON, x))]) mkdirSync(d, { recursive: true });
  Object.assign(process.env, { DISLEO_DIR: ETAT, MANDAT_DIR: ETAT, HOME: MAISON, USERPROFILE: MAISON, APPDATA: join(MAISON, 'AppData', 'Roaming'), LOCALAPPDATA: join(MAISON, 'AppData', 'Local'), MANDAT_SANS_NAVIGATEUR: '1', LEO_ENTRAINEUR: lecons ? '1' : '0' });
  if (!vrai) process.env.MANDAT_RESEAU = 'hors-ligne'; else delete process.env.MANDAT_RESEAU;
  writeFileSync(join(MAISON, 'Downloads', 'facture-eau.pdf'), 'x'.repeat(1000)); writeFileSync(join(MAISON, 'Downloads', 'photo.jpg'), 'y'.repeat(1000)); writeFileSync(join(MAISON, 'Documents', 'CV-2026.docx'), 'z');
  const config = { espaces: [MAISON], ia: { fournisseur: vrai ? 'auto' : 'aucune' } };
  writeFileSync(join(ETAT, 'config.json'), JSON.stringify(config));
  // Les gardes : programmes, courrier et adresses privées bloqués (mêmes règles que « leo essai »). À poser avant de charger Léo.
  async function garder() {
    const G = { permis: {}, bloques: [], programmes: 0, courriel: 0 };
    const childProcess = (await import('node:child_process')).default, E = await import('../../src/essai.mjs');
    if (vrai) {
      const { MOTEURS } = await import('../../src/ia.mjs');
      E.installerGardes({ http: (await import('node:http')).default, https: (await import('node:https')).default, tls: (await import('node:tls')).default, net: (await import('node:net')).default, http2: (await import('node:http2')).default, dgram: (await import('node:dgram')).default, workerThreads: (await import('node:worker_threads')).default, childProcess, bases: MOTEURS.map(m => m.url), compteurs: G });
    } else { globalThis.fetch = async () => { throw new Error('Réseau coupé.'); }; E.bloquerProgrammes(childProcess, G); syncBuiltinESMExports(); }
    return G;
  }
  return { base, ETAT, MAISON, config, garder };
}
