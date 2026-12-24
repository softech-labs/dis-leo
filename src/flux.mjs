// Réponses « vivantes » (séance Léo collègue, étape 2) : le texte s'écrit au fil de l'eau et Léo dit ce qu'il fait.
// Ce module ne parle à aucun réseau. Il contient :
//   - lecteurSSE()   : lit le flux « data: {json} » d'un cerveau compatible OpenAI (Ollama, OpenRouter, Groq…) ;
//   - tamis()        : ne laisse partir vers la page que des phrases entières, nettoyées (clés masquées,
//                      lignes d'outils CHOIX/ACTION… retirées, réflexion <think> cachée, liens retirés) ;
//   - avecFlux() / etape() / fluxEnCours() : le « fil » de la demande en cours (AsyncLocalStorage), pour que
//                      la recherche, la réflexion et le cerveau puissent prévenir la page sans changer leurs arguments.
// Sans fil (appel normal de /api/discuter, tests, MCP…), etape() et le tamis ne font rien : rien ne change.
import { AsyncLocalStorage } from 'node:async_hooks';
import { masquer } from './memoire.mjs';

// ---------- Lecteur du flux d'un cerveau ----------
// Un paquet réseau peut couper une ligne (ou une lettre accentuée) au milieu : on garde le bout incomplet
// jusqu'au paquet suivant. Lignes « : … » = commentaires (OpenRouter envoie « : OPENROUTER PROCESSING ») : ignorées.
// Chaque événement rendu : { texte } (un bout de réponse), { fait: true } ([DONE]) ou { erreur } (erreur en plein flux).
// La réflexion (delta.reasoning, delta.reasoning_content, delta.thinking) n'est jamais rendue comme texte.
export function lecteurSSE() {
  const decodeur = new TextDecoder('utf-8');
  let reste = '', donnees = [];
  const evenement = () => {
    if (!donnees.length) return null;
    const brut = donnees.join('\n'); donnees = [];
    if (brut.trim() === '[DONE]') return { fait: true };
    let o; try { o = JSON.parse(brut); } catch { return null; } // ligne illisible : ignorée
    if (o && o.error) return { erreur: String(o.error.message || o.error.code || o.error || 'erreur du cerveau').slice(0, 200) };
    const texte = o?.choices?.[0]?.delta?.content;
    return typeof texte === 'string' && texte ? { texte } : null;
  };
  const lignes = texte => {
    const out = [];
    reste += texte;
    const parties = reste.split(/\r\n|\r|\n/);
    reste = parties.pop(); // bout de ligne incomplet : gardé pour le paquet suivant
    for (const l of parties) {
      if (l === '') { const e = evenement(); if (e) out.push(e); continue; } // ligne vide = fin d'un événement
      if (l.startsWith(':')) continue; // commentaire
      const m = /^([^:]*)(?::\s?(.*))?$/.exec(l);
      if (m[1] === 'data') donnees.push(m[2] ?? '');
      // « event: », « id: », « retry: » : rien à en faire ici
    }
    return out;
  };
  return {
    // paquet : Uint8Array (octets reçus) ou texte.
    lire(paquet) { return lignes(typeof paquet === 'string' ? paquet : decodeur.decode(paquet, { stream: true })); },
    // Fin du flux : la dernière ligne et le dernier événement, même sans ligne vide finale.
    finir() { const out = lignes(decodeur.decode() + '\n'); const e = evenement(); if (e) out.push(e); return out; },
  };
}

// ---------- Le tamis : ce qui a le droit de partir vers la page ----------
// Les lignes d'outils que le cerveau écrit pour Léo (même règle que lireOutils dans reflexion.mjs).
const OUTIL = /^\s*(?:[-*•]\s+)?[`*]*\s*(CHOIX|MONTRER|CHERCHER|FICHE|ACTION)\s*[`*]*\s*:/;
const MOTS_OUTILS = ['CHOIX', 'MONTRER', 'CHERCHER', 'FICHE', 'ACTION'];
// Une ligne pas encore finie qui POURRAIT devenir une ligne d'outil : on l'attend.
function peutDevenirOutil(ligne) {
  const r = ligne.replace(/^\s*(?:[-*•]\s+)?[`*]*\s*/, '');
  if (/^\s*[-*•]?\s*[`*]*\s*$/.test(ligne)) return true; // ligne vide ou seulement une puce : on ne sait pas encore
  const tete = /^[A-Z]*/.exec(r)[0];
  if (tete === r) return MOTS_OUTILS.some(k => k.startsWith(tete)); // « CHO » → peut-être « CHOIX: »
  return MOTS_OUTILS.includes(tete) && /^[`*]*\s*(?::.*)?$/.test(r.slice(tete.length));
}
const LIEN = /\b(?:https?:\/\/|www\.)[^\s<>()\[\]"'«»]+/gi;
// Ce qui part : clés et secrets masqués (même règle que la mémoire), liens retirés (un lien n'est montré qu'à la fin,
// une fois vérifié par sources.mjs).
export const nettoyerMorceau = t => masquer(String(t || '').replace(LIEN, ''));
// Au-delà, une ligne sans fin de phrase part quand même, coupée après un espace qui suit une minuscule
// (jamais au milieu d'une clé, d'un IBAN ou d'un numéro de carte, qui n'ont pas de minuscule suivie d'un espace).
const LONGUEUR_MAX = 1500;

// envoyer(texte) reçoit seulement du texte déjà nettoyé. Rien n'est envoyé au milieu d'un mot.
export function tamis(envoyer) {
  let attente = '';
  let ecrit = false;
  const sortir = t => { const n = nettoyerMorceau(t); if (n) { ecrit = true; envoyer(n); } };
  // Retire la réflexion cachée. Renvoie [ce qu'on peut regarder, ce qu'on garde pour plus tard].
  const sansReflexion = (t, fin) => {
    t = t.replace(/<think>[\s\S]*?<\/think>/gi, '');
    const ouvert = t.search(/<think>/i);
    if (ouvert >= 0) return fin ? [t.slice(0, ouvert), ''] : [t.slice(0, ouvert), t.slice(ouvert)];
    if (!fin) { const bout = /<[a-z]{0,5}$/i.exec(t); if (bout && '<think>'.startsWith(bout[0].toLowerCase())) return [t.slice(0, bout.index), bout[0]]; }
    return [t, ''];
  };
  const traiter = fin => {
    const [visible, garde] = sansReflexion(attente, fin);
    let sortie = '';
    const lignes = visible.split('\n');
    let derniere = lignes.pop(); // la ligne pas encore finie
    for (const l of lignes) if (!OUTIL.test(l)) sortie += l + '\n'; // une ligne d'outil finie : retirée
    if (fin) { if (!OUTIL.test(derniere)) sortie += derniere; derniere = ''; }
    else if (!peutDevenirOutil(derniere)) {
      // Jusqu'à la dernière fin de phrase suivie d'un espace (« 3.5 » ou « 3f2a….AbCd » ne coupent pas).
      let coupe = -1;
      for (const m of derniere.matchAll(/[.!?…](?=\s)/g)) coupe = m.index + 1;
      if (coupe < 0 && derniere.length > LONGUEUR_MAX) for (const m of derniere.matchAll(/\p{Ll}[,;:]?(?=\s)/gu)) coupe = m.index + m[0].length;
      if (coupe > 0) { sortie += derniere.slice(0, coupe); derniere = derniere.slice(coupe); }
    }
    attente = derniere + garde;
    if (sortie) sortir(sortie);
  };
  return {
    ajouter(t) { attente += String(t || ''); traiter(false); },
    finir() { traiter(true); attente = ''; },
    get ecrit() { return ecrit; },
  };
}

// ---------- Le fil de la demande en cours ----------
const FIL = new AsyncLocalStorage();

// rappels : { surEtape({ id, texte, etat }), surMorceau(texte), surEfface(), signal }
// Tout ce qui tourne dans fn (même les imports dynamiques et les await) voit ce fil.
export function avecFlux(rappels, fn) {
  let tam = null, ecrit = false, ferme = false;
  const sur = (nom, ...a) => { if (ferme) return; try { rappels?.[nom]?.(...a); } catch { /* la page est partie : rien à faire */ } };
  const fil = {
    signal: rappels?.signal,
    // Un nouvel appel au cerveau commence : si du texte est déjà affiché (passe d'avant), la page l'efface.
    passe() { if (ecrit) sur('surEfface'); ecrit = false; tam = tamis(t => { ecrit = true; sur('surMorceau', t); }); },
    morceau(t) { if (!tam) fil.passe(); tam.ajouter(t); },
    finPasse() { tam?.finir(); },
    etape(id, texte, etat = 'en-cours') { sur('surEtape', { id: String(id), texte: masquer(String(texte)).slice(0, 160), etat: etat === 'fait' ? 'fait' : 'en-cours' }); },
    get ecrit() { return ecrit; },
    fermer() { ferme = true; },
    get ferme() { return ferme; },
  };
  return FIL.run(fil, () => fn(fil));
}
// Le fil en cours, ou null (appel normal : pas de flux).
export const fluxEnCours = () => { const f = FIL.getStore(); return f && !f.ferme ? f : null; };
// Prévenir la page d'une étape (« Je cherche sur le web… »). Sans fil : ne fait rien.
export function etape(id, texte, etat) { fluxEnCours()?.etape(id, texte, etat); }
