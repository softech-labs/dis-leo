// Lire un .pptx : chaque diapo dans l'ordre de la présentation, son titre, son texte, ses tableaux, ses notes et ses images.
import { parcourir } from './xml.mjs';
import { relations } from './zip.mjs';
import { erreur } from './erreurs.mjs';

export function texteDiapo(xml) {
  const lignes = [], images = []; let titre = '', enTitre = false, p = null, enTexte = false, cellule = null, ligne = null, graphiques = 0, saute = 0, cachee = false;
  parcourir(xml, {
    ouvre(nom, a, vide) {
      if (saute) { if (!vide) saute++; return; }
      if (nom === 'Fallback') { if (!vide) saute = 1; return; }
      if (nom === 'sld') cachee = /^(?:0|false)$/.test(a('show') || '');
      else if (nom === 'sp') enTitre = false;
      else if (nom === 'ph') enTitre = /^(?:title|ctrTitle)$/.test(a('type') || '');
      else if (nom === 'p') p = '';
      else if (nom === 't') enTexte = true;
      else if (nom === 'br' && p !== null) p += '\n';
      else if (nom === 'blip') { const id = a('embed'); if (id) images.push(id); }
      else if (nom === 'chart') graphiques++;
      else if (nom === 'tr') ligne = [];
      else if (nom === 'tc') cellule = [];
    },
    ferme(nom) {
      if (saute) { saute--; return; }
      if (nom === 't') enTexte = false;
      else if (nom === 'p' && p !== null) { const t = p.replace(/[ \t\u00a0]+/g, ' ').trim(); p = null; if (!t) return; if (cellule) cellule.push(t); else { if (enTitre && !titre) titre = t.replace(/\n/g, ' '); lignes.push(t); } }
      else if (nom === 'tc') { ligne?.push((cellule || []).join(' / ')); cellule = null; }
      else if (nom === 'tr') { if (ligne?.some(Boolean)) lignes.push(ligne.join(' | ')); ligne = null; }
      else if (nom === 'sp') enTitre = false;
    },
    texte(t) { if (enTexte && p !== null && !saute) p += t; },
  });
  return { titre, lignes, images, graphiques, cachee };
}

export function lireDiapos(zip) {
  if (!zip.a('ppt/presentation.xml')) throw erreur('abime');
  const rel = relations(zip, 'ppt/presentation.xml'), ordre = [];
  parcourir(zip.texte('ppt/presentation.xml'), { ouvre(nom, a) { if (nom === 'sldId') { const r = rel.get(a('*:id')); if (r && zip.a(r.cible)) ordre.push(r.cible); } } });
  const liste = ordre.length ? ordre : zip.noms.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(/\d+/.exec(a)) - Number(/\d+/.exec(b)));
  const unites = [], images = [], avertissements = []; let graphiques = 0, lettres = 0;
  liste.slice(0, 3000).forEach((nom, i) => {
    if (lettres > 3_000_000) return;
    const u = { n: i + 1, lieu: `diapo ${i + 1}`, titre: '', paragraphes: [] };
    try {
      const d = texteDiapo(zip.texte(nom)), r = relations(zip, nom);
      u.titre = d.titre; graphiques += d.graphiques;
      if (d.cachee) u.lieu += ' (masquée)';
      u.paragraphes = d.lignes.map((texte, k) => ({ n: k + 1, texte }));
      const notes = [...r.values()].find(x => x.type === 'notesSlide');
      if (notes && zip.a(notes.cible)) { const t = texteDiapo(zip.texte(notes.cible)).lignes.filter(x => !/^(?:\d{1,4}|<.{1,10}>|‹.{1,10}›)$/.test(x)).join('\n'); if (t) u.paragraphes.push({ n: u.paragraphes.length + 1, texte: `Notes de l’orateur : ${t}` }); }
      for (const id of d.images) { const x = r.get(id); if (x && zip.a(x.cible)) images.push({ nom: x.cible, lieu: `image de la diapo ${i + 1}`, unite: i + 1 }); }
    } catch (e) { if (e?.code === 'protege' || e?.code === 'trop-gros') throw e; u.illisible = 'abîmée'; }
    unites.push(u); lettres += u.paragraphes.reduce((t, p) => t + p.texte.length, 0); if (lettres > 3_000_000) avertissements.push(`présentation énorme : j’ai lu jusqu’à la diapo ${i + 1} sur ${liste.length}`);
  });
  if (graphiques) avertissements.push(`${graphiques} graphique${graphiques > 1 ? 's' : ''}`);
  return { format: 'diapos', total: unites.length, unites, images, avertissements };
}
