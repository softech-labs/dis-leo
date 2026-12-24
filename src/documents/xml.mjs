// Un petit lecteur XML, en une seule passe (temps proportionnel à la taille). Il suffit pour Word et PowerPoint.
// Les entités inventées par le fichier (DTD) ne sont jamais dépliées : pas de « bombe XML ».
const NOMMEES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const decoder = t => t.includes('&') ? t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos);/gi, (m, e) => {
  if (e[0] !== '#') return NOMMEES[e.toLowerCase()];
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  try { return n > 0 ? String.fromCodePoint(n) : ''; } catch { return ''; }
}) : t;

// Appelle ouvre(nom, attr, vide), ferme(nom) et texte(t). nom : sans préfixe (« w:p » → « p »). attr(x) : la valeur d'un attribut.
export function parcourir(xml, { ouvre = () => {}, ferme = () => {}, texte = () => {} }) {
  let i = 0;
  const n = xml.length;
  while (i < n) {
    const d = xml.indexOf('<', i);
    if (d < 0) { texte(decoder(xml.slice(i))); return; }
    if (d > i) texte(decoder(xml.slice(i, d)));
    if (xml.startsWith('<!--', d)) { const f = xml.indexOf('-->', d); i = f < 0 ? n : f + 3; continue; }
    if (xml.startsWith('<![CDATA[', d)) { const f = xml.indexOf(']]>', d); texte(xml.slice(d + 9, f < 0 ? n : f)); i = f < 0 ? n : f + 3; continue; }
    const f = xml.indexOf('>', d);
    if (f < 0) return; // balise coupée : la suite manque
    i = f + 1;
    const c = xml[d + 1];
    if (c === '?' || c === '!') continue;
    if (c === '/') { ferme(sansPrefixe(xml.slice(d + 2, f).trim())); continue; }
    const vide = xml[f - 1] === '/', corps = xml.slice(d + 1, vide ? f - 1 : f);
    let e = 0; while (e < corps.length && !/\s/.test(corps[e])) e++;
    const nom = sansPrefixe(corps.slice(0, e)), reste = corps.slice(e);
    ouvre(nom, a => { const m = valeurDe(a).exec(reste); return m ? decoder(m[1] ?? m[2]) : undefined; }, vide);
    if (vide) ferme(nom);
  }
}
// attr('val') : avec ou sans préfixe ; attr('*:id') : avec un préfixe obligatoire (« r:id », jamais « id »).
const RE = new Map();
const valeurDe = a => { let r = RE.get(a); if (!r) RE.set(a, r = new RegExp(`(?:^|\\s)${a.startsWith('*:') ? '[\\w.-]+:' + a.slice(2) : '(?:[\\w.-]+:)?' + a}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`)); return r; };
const sansPrefixe = s => { const k = s.indexOf(':'); return k < 0 ? s : s.slice(k + 1); };
