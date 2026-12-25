// Des personnes simulées, toutes différentes : âge, pays, métier, aisance avec l'informatique, façon d'écrire.
// Idée reprise de MiroFish et d'OASIS (beaucoup de personnes inventées), mais ici elles parlent au VRAI Léo.
// Deux sources de personnes :
//  - la petite table ci-dessous (toujours disponible, tirage fixe : la même graine donne la même foule) ;
//  - Nemotron-Personas (NVIDIA, données libres, personnes fictives proches des vraies statistiques de France et de Belgique),
//    lues en ligne seulement pendant l'essai sur GitHub (voir chargerNemotron) : rien n'est recopié dans le dépôt.
export function hasard(graine) { let a = graine >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const tirer = (r, l) => l[Math.floor(r() * l.length)];
const LIEUX = [['Cameroun', ['Yaoundé', 'Douala', 'Bafoussam', 'Garoua']], ['France', ['Lyon', 'Lille', 'Marseille', 'Rennes']], ['Belgique', ['Liège', 'Bruxelles', 'Namur']], ['Canada', ['Ottawa', 'Montréal', 'Québec']], ['Sénégal', ['Dakar', 'Thiès']], ['Côte d’Ivoire', ['Abidjan', 'Bouaké']], ['Maroc', ['Rabat', 'Fès']], ['Suisse', ['Genève', 'Lausanne']]];
const METIERS = ['infirmière', 'chauffeur', 'comptable', 'professeur', 'vendeuse', 'étudiant', 'développeur', 'cuisinier', 'coiffeuse', 'agriculteur', 'secrétaire', 'électricien', 'retraitée', 'mécanicien', 'aide-soignante', 'commerçant'];
const PRENOMS = ['Aïcha', 'Paul', 'Fatou', 'Marie', 'Jules', 'Inès', 'Hervé', 'Lina', 'Moussa', 'Claire'];
// Façons d'écrire. Le poids suit l'aisance : un débutant ou une personne âgée fait plus de fautes, un jeune écrit en SMS.
export const STYLES = ['soigné', 'poli', 'sans-accents', 'sms', 'fautes', 'majuscules', 'raconte', 'vouvoie'];
export function creerPersonne(r, base = {}) {
  const [pays, villes] = tirer(r, LIEUX), age = base.age ?? 14 + Math.floor(r() * 70);
  const p = r(), aisance = age > 65 ? (p < .75 ? 'débutant' : 'moyen') : age < 30 ? (p < .25 ? 'débutant' : p < .7 ? 'moyen' : 'à l’aise') : p < .4 ? 'débutant' : p < .8 ? 'moyen' : 'à l’aise';
  const styles = age < 30 ? ['sms', 'sms', 'sans-accents', 'fautes', 'soigné'] : age > 60 ? ['majuscules', 'poli', 'vouvoie', 'fautes', 'raconte'] : STYLES;
  return { pays: base.pays || pays, ville: base.ville || tirer(r, villes), age, metier: base.metier || tirer(r, METIERS), prenom: tirer(r, PRENOMS), aisance, style: tirer(r, styles) };
}
const SMS = [[/\bqu['’]est[- ]ce qu(e |['’])/gi, 'c koi '], [/\bc['’]est\b/gi, 'c'], [/\bje veux\b/gi, 'jveux'], [/\bje n['’]ai\b/gi, 'jai'], [/\bj['’]ai\b/gi, 'g'], [/\bquoi\b/gi, 'koi'], [/\bque\b/gi, 'ke'], [/\bqui\b/gi, 'ki'], [/\bpour\b/gi, 'pr'], [/\bbeaucoup\b/gi, 'bcp'], [/\bpourquoi\b/gi, 'pk'], [/\bdans\b/gi, 'ds'], [/\bavec\b/gi, 'ac'], [/\btoujours\b/gi, 'tjr'], [/\bquel(le)?s?\b/gi, 'kel'], [/\bmaintenant\b/gi, 'mtn'], [/\btout\b/gi, 'tt'], [/\bordinateur\b/gi, 'ordi']];
const sansAccents = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, ' ').replace(/ +/g, ' ');
function faute(t, r) { // une ou deux fautes de frappe dans des mots assez longs
  const m = t.split(' '), longs = m.map((x, i) => [x, i]).filter(([x]) => /^[\p{L}]{5,}$/u.test(x)).map(x => x[1]);
  for (let k = 0; k < Math.min(longs.length, r() < .4 ? 2 : 1); k++) { const i = tirer(r, longs), x = m[i], j = 1 + Math.floor(r() * (x.length - 3)), g = r();
    m[i] = g < .35 ? x.slice(0, j) + x[j + 1] + x[j] + x.slice(j + 2) : g < .65 ? x.slice(0, j) + x.slice(j + 1) : g < .85 ? x.slice(0, j) + x[j] + x.slice(j) : x.replace(/ai/, 'é').replace(/s$/, ''); }
  return m.join(' ');
}
const vouvoyer = t => t.replace(/\b([ée])cris-moi\b/giu, '$1crivez-moi').replace(/([\p{L}]+?)(?:e|s)?-moi\b/gu, (_, v) => `${v.replace(/ez$/, '')}ez-moi`).replace(/\btu peux\b/gi, 'pouvez-vous').replace(/\btu sais\b/gi, 'vous savez').replace(/\btu utilises\b/gi, 'vous utilisez').replace(/\bton\b/g, 'votre');
// La phrase telle que CETTE personne la tape.
export function ecrire(phrase, p, r) {
  let t = phrase.replace(/\{(\w+)\}/g, (_, k) => p[k] || '');
  if (p.style === 'poli') t = `Bonjour Léo, ${t}, s’il te plaît. Merci d’avance`;
  if (p.style === 'raconte') t = `${tirer(r, [`Je suis ${p.metier} à ${p.ville} et je ne m’y connais pas trop.`, `J’ai ${p.age} ans, je débute avec l’ordinateur.`, 'Voilà mon problème.'])} ${t[0].toUpperCase()}${t.slice(1)}`;
  if (p.style === 'vouvoie') t = `Bonjour, ${vouvoyer(t)} svp`;
  if (p.style === 'sms') { for (const [a, b] of SMS) t = t.replace(a, b); t = sansAccents(t).toLowerCase(); if (r() < .3) t += ' stp'; }
  if (p.style === 'sans-accents') t = sansAccents(t);
  if (p.style === 'fautes') t = faute(sansAccents(t), r);
  if (p.style === 'majuscules') t = t.toUpperCase();
  return t;
}
// Les personnes de NVIDIA, par paquets de 100, avec l'API publique de Hugging Face. Un tirage au sort des pages, sans clé.
export async function chargerNemotron(nombre, { jeu = 'nvidia/Nemotron-Personas-France', graine = 7, fetch: f = fetch } = {}) {
  const r = hasard(graine), api = 'https://datasets-server.huggingface.co', q = encodeURIComponent(jeu);
  const infos = await (await f(`${api}/splits?dataset=${q}`)).json(), s = infos.splits?.[0]; if (!s) throw new Error('Jeu de personnes introuvable.');
  const out = [];
  while (out.length < nombre) {
    const debut = Math.floor(r() * 90_000);
    const rep = await f(`${api}/rows?dataset=${q}&config=${encodeURIComponent(s.config)}&split=${encodeURIComponent(s.split)}&offset=${debut}&length=100`);
    if (!rep.ok) throw new Error(`Personnes en ligne : ${rep.status}`);
    const lignes = (await rep.json()).rows || []; if (!lignes.length) throw new Error('Personnes en ligne : page vide.');
    for (const { row } of lignes) out.push({ age: Number(row.age) || undefined, metier: String(row.occupation || row.occupation_description || '').toLowerCase().slice(0, 40) || undefined, ville: row.commune || row.city || row.municipality || undefined, pays: /Belgium/.test(jeu) ? 'Belgique' : 'France' });
    await new Promise(ok => setTimeout(ok, 250)); // poli avec un service gratuit
  }
  return out.slice(0, nombre);
}
