// Arrêter l'ouvrier sans fermer Léo. Node a un défaut : si un fil est arrêté pile pendant qu'il prépare une décompression, TOUT le programme
// tombe (« Assertion failed: close before init », vu le 29 déc. 2026 dans les tests Windows, reproduit sous Linux).
// Deux cases partagées évitent cet instant : l'ouvrier dit quand il décompresse, Léo dit quand il veut arrêter.
import { createRequire, syncBuiltinESMExports } from 'node:module';
const OCCUPE = 0, ARRET = 1;
export const creerFrein = () => new Int32Array(new SharedArrayBuffer(8));

// Côté ouvrier : chaque décompression passe par ici. Si Léo veut arrêter, l'ouvrier n'en commence plus et attend la fin.
export function poserFrein(frein) {
  if (!frein) return;
  let dedans = 0;
  const garder = faire => {
    if (dedans) return faire();
    Atomics.store(frein, OCCUPE, 1);
    if (Atomics.load(frein, ARRET)) { Atomics.store(frein, OCCUPE, 0); Atomics.wait(frein, ARRET, 1); }
    dedans++; try { return faire(); } finally { dedans--; Atomics.store(frein, OCCUPE, 0); }
  };
  const zlib = createRequire(import.meta.url)('node:zlib');
  for (const nom of Object.keys(zlib)) { const vrai = zlib[nom]; if (typeof vrai === 'function' && nom.endsWith('Sync')) zlib[nom] = function (...a) { return garder(() => vrai.apply(this, a)); }; }
  // PDF.js décompresse au fil de l'eau : seul l'instant où l'outil est créé compte.
  for (const nom of ['DecompressionStream', 'CompressionStream']) { const Vrai = globalThis[nom]; if (Vrai) globalThis[nom] = new Proxy(Vrai, { construct: (C, a) => garder(() => new C(...a)) }); }
  syncBuiltinESMExports();
}
// Côté Léo : attendre que l'ouvrier soit hors de cet instant, puis l'arrêter. Une longue décompression (un fichier piégé) est déjà
// bien au-delà de sa préparation après une demi-seconde : on l'arrête alors sans attendre sa fin.
export async function arreter(w, frein, { patience = 500 } = {}) {
  Atomics.store(frein, ARRET, 1);
  const fin = Date.now() + patience;
  while (Atomics.load(frein, OCCUPE) && Date.now() < fin) await new Promise(ok => setTimeout(ok, 2));
  return w.terminate();
}
