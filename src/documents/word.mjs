// Lire un .docx : les paragraphes, les titres, les tableaux, les notes, et les images à regarder ensuite.
// Word n'enregistre pas les numéros de page : Léo cite donc le titre de la partie et le numéro du paragraphe.
import { parcourir } from './xml.mjs';
import { relations } from './zip.mjs';
import { erreur } from './erreurs.mjs';

const MAX_LETTRES = 3_000_000;
const TITRE = /^(?:heading|titre|title|überschrift|título)\s*\d*$/i;
// Un titre écrit à la main, sans style : « Article 3 – Durée », « CHAPITRE II ».
const TITRE_ECRIT = /^(?:article|chapitre|section|partie|annexe|titre|chapter|part|appendix)\s+(?:\d{1,3}|[ivxlc]{1,6})(?![\p{L}\d])/iu;

function styles(zip) {
  const t = new Set(); if (!zip.a('word/styles.xml')) return t;
  let id = null;
  parcourir(zip.texte('word/styles.xml'), {
    ouvre(nom, a) { if (nom === 'style') id = a('styleId'); else if (id && nom === 'name' && TITRE.test(a('val') || '')) t.add(id); else if (id && nom === 'outlineLvl' && Number(a('val')) < 9) t.add(id); },
    ferme(nom) { if (nom === 'style') id = null; },
  });
  return t;
}

// Une partie du document (corps, notes, en-tête) → [{ texte, titre, images: [rId] }]
export function paragraphes(xml, stylesTitre = new Set()) {
  const out = []; let p = null, enTexte = false, saute = 0, run = null, cellule = null, ligne = null, prof = 0; const pile = [];
  let graphiques = 0;
  const dire = t => { if (p && !run?.cache) { p.texte += t; if (t.trim()) { p.lettres += t.length; if (run?.gras) p.gras += t.length; } } };
  parcourir(xml, {
    ouvre(nom, a, vide) {
      if (saute) { if (!vide) saute++; return; }
      if (nom === 'Fallback' || nom === 'moveFrom' || nom === 'del') { // et le texte supprimé ou déplacé ailleurs (suivi des modifications)
        if (!vide) saute = 1; return; } // la même zone de texte, écrite une 2e fois pour les vieux Word
      if (nom === 'p') { if (p) pile.push(p); p = { texte: '', titre: false, images: [], gras: 0, lettres: 0, liste: false }; }
      else if (nom === 'r') run = { gras: false, cache: false };
      else if (nom === 'b' && run) run.gras = !/^(?:0|false)$/.test(a('val') || '');
      else if (nom === 'vanish' && run) run.cache = !/^(?:0|false)$/.test(a('val') || ''); // texte caché : tu ne le vois pas, Léo non plus
      else if (nom === 't') enTexte = true;
      else if (nom === 'tab' && run) dire('\t');
      else if (nom === 'br' || nom === 'cr') dire('\n');
      else if (nom === 'noBreakHyphen') dire('-');
      else if (nom === 'pStyle' && p) p.titre = stylesTitre.has(a('val')) || TITRE.test(a('val') || '');
      else if (nom === 'outlineLvl' && p) p.titre = Number(a('val')) < 9;
      else if (nom === 'numPr' && p) p.liste = true;
      else if (nom === 'blip' && p) { const id = a('embed'); if (id) p.images.push(id); }
      else if (nom === 'imagedata' && p) { const id = a('*:id'); if (id) p.images.push(id); }
      else if (nom === 'chart') graphiques++;
      else if (nom === 'tbl') prof++;
      else if (nom === 'tr' && prof === 1) ligne = { cellules: [], images: [] };
      else if (nom === 'tc' && prof === 1) cellule = [];
    },
    ferme(nom) {
      if (saute) { saute--; return; }
      if (nom === 't') enTexte = false;
      else if (nom === 'r') run = null;
      else if (nom === 'p' && p) {
        const f = p; p = pile.pop() || null;
        f.texte = f.texte.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
        if (cellule) { if (f.texte) cellule.push(f.texte); ligne?.images.push(...f.images); }
        else if (f.texte || f.images.length) {
          const court = f.texte.length <= 120 && !f.texte.includes('\n');
          const titre = !!f.texte && court && (f.titre || (TITRE_ECRIT.test(f.texte) && f.texte.length <= 80 && !/[.;,]$/.test(f.texte)) || (!f.liste && f.lettres > 2 && f.gras >= f.lettres * .95 && f.texte.length <= 80 && !/[.;,:]$/.test(f.texte)));
          out.push({ texte: (f.liste && !titre ? '- ' : '') + f.texte, titre, images: f.images });
        }
      }
      else if (nom === 'tc' && prof === 1) { ligne?.cellules.push((cellule || []).join(' / ')); cellule = null; }
      else if (nom === 'tr' && prof === 1) { if (ligne && (ligne.cellules.some(Boolean) || ligne.images.length)) out.push({ texte: ligne.cellules.join(' | '), titre: false, images: ligne.images, tableau: true }); ligne = null; }
      else if (nom === 'tbl') prof--;
    },
    texte(t) { if (enTexte && !saute) dire(t); },
  });
  out.graphiques = graphiques;
  return out;
}

export function lireWord(zip) {
  const principal = zip.noms.find(n => /^word\/document\d*\.xml$/.test(n)); if (!principal) throw erreur('abime');
  const st = styles(zip), rel = relations(zip, principal), unites = [], images = [], avertissements = [];
  const l = paragraphes(zip.texte(principal), st);
  let u = null, k = 0, lettres = 0;
  const partie = titre => { u = { n: unites.length + 1, lieu: titre ? `« ${titre.slice(0, 80)} »` : 'début du document', titre: titre || '', paragraphes: [] }; unites.push(u); };
  for (const p of l) {
    k++; if ((lettres += p.texte.length) > MAX_LETTRES) { avertissements.push(`document énorme : j’ai lu jusqu’au paragraphe ${k} sur ${l.length}`); break; }
    if (p.titre) partie(p.texte); else if (!u) partie('');
    if (p.texte) u.paragraphes.push({ n: k, texte: p.texte });
    for (const id of p.images) { const r = rel.get(id); if (r && zip.a(r.cible)) images.push({ nom: r.cible, lieu: `image du paragraphe ${k}`, unite: u.n }); }
  }
  const ajout = (nom, lieu) => { if (!zip.a(nom)) return; const t = paragraphes(zip.texte(nom), st).filter(p => p.texte); if (t.length) unites.push({ n: unites.length + 1, lieu, titre: '', paragraphes: t.map((p, i) => ({ n: i + 1, texte: p.texte })) }); };
  ajout('word/footnotes.xml', 'notes de bas de page'); ajout('word/endnotes.xml', 'notes de fin');
  const vus = new Set();
  for (const nom of zip.noms.filter(n => /^word\/(?:header|footer)\d*\.xml$/.test(n)).slice(0, 12)) {
    const t = paragraphes(zip.texte(nom)).map(p => p.texte).filter(Boolean).join('\n');
    if (t && !vus.has(t)) { vus.add(t); unites.push({ n: unites.length + 1, lieu: /header/.test(nom) ? 'en-tête de page' : 'pied de page', titre: '', paragraphes: [{ n: 1, texte: t }] }); }
  }
  if (l.graphiques) avertissements.push(`${l.graphiques} graphique${l.graphiques > 1 ? 's' : ''}`);
  return { format: 'word', total: k, unites: unites.filter(x => x.paragraphes.length), images, avertissements };
}
