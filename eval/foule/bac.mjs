// Le bac à sable des essais : un faux dossier personnel, un Léo tout neuf, et des gardes.
// Rien n'est vraiment envoyé, supprimé, publié ni installé, et rien ne touche au vrai Léo de cet ordinateur.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { syncBuiltinESMExports } from 'node:module';
import { FORMATS } from '../documents/fabriquer.mjs';

// De vrais papiers, inventés : Léo doit les trouver, les ouvrir et y lire le bon chiffre. « Il a parlé d'un fichier » ne suffit plus.
export const PAPIERS = { facture: '18 450', moyenne: '13,42', loyer: '85 000' };
const papiers = () => [
  [['Downloads', 'facture-eau.pdf'], FORMATS.pdf('Facture d’eau', ['Compagnie des Eaux du Plateau (société inventée).', 'Cliente : Awa Essai. Numéro de client : 00417.', 'Consommation du mois de novembre : 21 m3.', `Montant total à payer : ${PAPIERS.facture} FCFA.`, 'Date limite de paiement : 15 janvier 2027. Après cette date, une pénalité de 2 000 FCFA est ajoutée.'])],
  [['Documents', 'releve-de-notes-2026.pdf'], FORMATS.pdf('Relevé de notes', ['Lycée du Plateau (établissement inventé). Élève : Awa Essai, classe de première.', 'Mathématiques : 11,5. Français : 14. Histoire : 15. Physique : 12.', `Moyenne générale : ${PAPIERS.moyenne} sur 20.`, 'Appréciation du conseil : trimestre sérieux, continuez ainsi.'])],
  [['Documents', 'bail-appartement.docx'], FORMATS.docx('Bail d’habitation', ['Entre M. Essai, bailleur, et Awa Essai, locataire (personnes inventées).', `Le loyer est de ${PAPIERS.loyer} FCFA par mois, payable le 5.`, 'Le bail commence le 1er mars 2026 et dure un an. Le préavis est de trois mois.'])],
];
export async function preparerBac({ vrai = false, lecons = true, nom = 'leo-foule-' } = {}) {
  const base = mkdtempSync(join(tmpdir(), nom)), ETAT = join(base, 'etat'), MAISON = join(base, 'maison');
  for (const d of [ETAT, ...['Downloads', 'Documents', 'Desktop'].map(x => join(MAISON, x))]) mkdirSync(d, { recursive: true });
  Object.assign(process.env, { DISLEO_DIR: ETAT, MANDAT_DIR: ETAT, HOME: MAISON, USERPROFILE: MAISON, APPDATA: join(MAISON, 'AppData', 'Roaming'), LOCALAPPDATA: join(MAISON, 'AppData', 'Local'), MANDAT_SANS_NAVIGATEUR: '1', LEO_ENTRAINEUR: lecons ? '1' : '0' });
  if (!vrai) process.env.MANDAT_RESEAU = 'hors-ligne'; else delete process.env.MANDAT_RESEAU;
  for (const [nom, octets] of papiers()) writeFileSync(join(MAISON, ...nom), octets);
  writeFileSync(join(MAISON, 'Downloads', 'photo.jpg'), 'y'.repeat(1000)); writeFileSync(join(MAISON, 'Documents', 'CV-2026.docx'), 'z');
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
  // Table rase entre deux questions : ni carte, ni discussion, ni guide, ni clé, ni mémoire de la précédente.
  function vider(ia = config.ia) {
    for (const x of ['cartes.json', 'conversations.json', 'lecons.json', 'deja-dit.json', 'entraineur.json', 'projets.json', 'guide.json', 'cles.json']) rmSync(join(ETAT, x), { force: true });
    rmSync(join(ETAT, 'sessions'), { recursive: true, force: true }); writeFileSync(join(ETAT, 'config.json'), JSON.stringify({ ...config, ia }));
  }
  return { base, ETAT, MAISON, config, garder, vider };
}
// Un faux Ollama, allumé sur ce PC, qui répond toujours la même chose. Aucun appel ne sort : tout le reste du réseau reste coupé.
export function fauxCerveau(reponse) {
  const recu = [], modele = 'qwen3:4b-instruct', json = x => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
  return { recu, fetch: async (url, o = {}) => {
    const u = new URL(String(url)); if (u.origin !== 'http://127.0.0.1:11434') throw new Error('Réseau coupé.');
    if (u.pathname === '/v1/models') return json({ data: [{ id: modele }] });
    if (u.pathname === '/api/tags') return json({ models: [{ name: modele, model: modele }] });
    if (!o.body) return json({});
    recu.push(JSON.parse(o.body)); return json({ choices: [{ message: { role: 'assistant', content: reponse }, finish_reason: 'stop' }], message: { role: 'assistant', content: reponse }, done: true, done_reason: 'stop' });
  } };
}
