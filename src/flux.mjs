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
// Les lignes d'outils que le cerveau écrit pour Léo. Une seule liste, partagée avec lireOutils (reflexion.mjs).
// Un petit cerveau traduit parfois « CHOIX: a | b » en « CHOICE: a | b ». Pas les autres mots : « SEARCH: », « CARD: » se lisent dans une leçon
// d'anglais ou du code. Et il faut le « | » : « CHOICE: choix » reste du vocabulaire.
export const OUTILS_TRADUITS = Object.freeze({ CHOICES: 'CHOIX', CHOICE: 'CHOIX' });
export const MOTS_OUTILS = Object.freeze(['CHOIX', 'MONTRER', 'CHERCHER', 'VALABLE', 'FICHE', 'ACTION', ...Object.keys(OUTILS_TRADUITS)]);
const OUTIL = new RegExp(String.raw`^\s*(?:[-*•]\s+)?[\x60*]*\s*(?:(?:CHOICES?)\s*[\x60*]*\s*:.*\||(?!CHOICE)(?:${MOTS_OUTILS.join('|')})\s*[\x60*]*\s*:)`);
// Une ligne pas encore finie qui POURRAIT devenir une ligne d'outil : on l'attend.
function peutDevenirOutil(ligne) {
  const r = ligne.replace(/^\s*(?:[-*•]\s+)?[`*]*\s*/, '');
  if (/^\s*[-*•]?\s*[`*]*\s*$/.test(ligne)) return true; // ligne vide ou seulement une puce : on ne sait pas encore
  const tete = /^[A-Z]*/.exec(r)[0];
  if (tete === r) return MOTS_OUTILS.some(k => k.startsWith(tete)); // « CHO » → peut-être « CHOIX: »
  return MOTS_OUTILS.includes(tete) && /^[`*]*\s*(?::.*)?$/.test(r.slice(tete.length));
}
const LIEN = /\b(?:https?:\/\/|www\.)[^\s<>()\[\]"'«»]+/gi;
// « [texte](https://…) » : seul « texte » reste (sinon il resterait « [texte]() »).
const LIEN_MD = /\[([^\]\n]{1,300})\]\(\s*(?:(?:https?:\/\/|www\.)[^\s)]*)?\s*\)/gi;
const sansLiens = t => String(t || '').replace(LIEN_MD, '$1').replace(LIEN, '');
// Ce qui part : clés et secrets masqués (même règle que la mémoire), liens retirés (un lien n'est montré qu'à la fin,
// une fois vérifié par sources.mjs).
export const nettoyerMorceau = t => masquer(sansLiens(t));
// La réflexion cachée d'un cerveau (qwen3, deepseek-r1…), pour le texte FINAL : les blocs <think>…</think>,
// un « </think> » seul (le <think> était dans la consigne du modèle : tout ce qui précède est de la réflexion),
// et un <think> jamais fermé (tout ce qui suit est de la réflexion).
export function sansPensee(t) {
  t = String(t ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '');
  const seul = t.toLowerCase().lastIndexOf('</think>');
  if (seul >= 0) t = t.slice(seul + 8);
  const ouvert = t.search(/<think>/i);
  return ouvert >= 0 ? t.slice(0, ouvert) : t;
}
// Au-delà, une ligne sans fin de phrase part quand même, coupée après un espace qui suit une minuscule
// (jamais au milieu d'une clé, d'un IBAN ou d'un numéro de carte, qui n'ont pas de minuscule suivie d'un espace).
const LONGUEUR_MAX = 1500;
// D'une ligne trop longue, on garde toujours la fin en attente : un mot de passe qui suivrait reste avec son libellé.
const GARDE_FIN = 120;
// Ce qui est déjà parti (brut) : relu avec le morceau suivant pour masquer un secret dont le libellé est déjà parti.
const CONTEXTE = 200;
// Un libellé de secret en fin de texte (« mon mot de passe : », « IBAN », « code PIN ») : on ne coupe jamais juste après.
const LIBELLE = /(?:(?<![\p{L}\p{N}_])(?:mots?[ -]de[ -]passe|mdp|password|passwd|pwd|iban|rib|code(?:[ \t]+(?:pin|secret|d['’]acc[eè]s|de[ \t]+(?:(?:ma|la)[ \t]+)?carte))?|pin|cvv|cvc|cl[ée](?:[ \t]+(?:api|secr[eè]te))?|token|secret)[ \t]*[:=]?|[:=])[ \t]*$/iu;
const finitParLibelle = t => LIBELLE.test(t);

// envoyer(texte) reçoit seulement du texte déjà nettoyé. Rien n'est envoyé au milieu d'un mot.
// effacer() : un « </think> » seul vient d'arriver après du texte déjà envoyé (c'était de la réflexion) : la page l'efface.
export function tamis(envoyer, { effacer = () => {} } = {}) {
  let attente = '';
  let ecrit = false;
  let contexte = '', blancs = '';
  const sortir = t => {
    const brut = sansLiens(t);
    // Masquage sur (contexte + ce qui part) : « mot de passe: » parti avant, « Hunter2 » maintenant → masqué quand même.
    const avant = masquer(contexte), tout = masquer(contexte + brut);
    const n = tout.startsWith(avant) ? tout.slice(avant.length) : masquer(brut);
    contexte = (contexte + brut).slice(-CONTEXTE);
    // Jamais de morceau vide ou fait seulement d'espaces : ils partent avec le morceau suivant (ou pas du tout à la fin).
    if (!n.trim()) { blancs += n; return; }
    ecrit = true; envoyer(blancs + n); blancs = '';
  };
  // Retire la réflexion cachée. Renvoie [ce qu'on peut regarder, ce qu'on garde pour plus tard].
  const sansReflexion = (t, fin) => {
    t = t.replace(/<think>[\s\S]*?<\/think>/gi, '');
    // « </think> » sans « <think> » avant : tout ce qui précède était de la réflexion, même ce qui est déjà parti.
    for (;;) {
      const ferme = t.search(/<\/think>/i), ouvre = t.search(/<think>/i);
      if (ferme < 0 || (ouvre >= 0 && ouvre < ferme)) break;
      t = t.slice(ferme + 8);
      if (ecrit) { ecrit = false; contexte = ''; blancs = ''; try { effacer(); } catch { /* page partie */ } }
    }
    const ouvert = t.search(/<think>/i);
    if (ouvert >= 0) return fin ? [t.slice(0, ouvert), ''] : [t.slice(0, ouvert), t.slice(ouvert)];
    if (!fin) { const bout = /<\/?[a-z]{0,5}$/i.exec(t); if (bout && ('<think>'.startsWith(bout[0].toLowerCase()) || '</think>'.startsWith(bout[0].toLowerCase()))) return [t.slice(0, bout.index), bout[0]]; }
    return [t, ''];
  };
  const traiter = fin => {
    const [visible, garde] = sansReflexion(attente, fin);
    let sortie = '';
    const lignes = visible.split('\n');
    let derniere = lignes.pop(); // la ligne pas encore finie
    // La dernière ligne finie se termine par un libellé (« mot de passe : ») : elle attend la ligne qui suit.
    let retenue = null;
    if (!fin && lignes.length && finitParLibelle(lignes.at(-1)) && !OUTIL.test(lignes.at(-1))) retenue = lignes.pop();
    for (const l of lignes) if (!OUTIL.test(l)) sortie += l + '\n'; // une ligne d'outil finie : retirée
    if (fin) { if (!OUTIL.test(derniere)) sortie += derniere; derniere = ''; }
    else if (!peutDevenirOutil(derniere)) {
      // Jusqu'à la dernière fin de phrase suivie d'un espace (« 3.5 » ou « 3f2a….AbCd » ne coupent pas),
      // jamais juste après un libellé de secret.
      let coupe = -1;
      for (const m of derniere.matchAll(/[.!?…](?=\s)/g)) if (!finitParLibelle(derniere.slice(0, m.index + 1))) coupe = m.index + 1;
      if (coupe < 0 && derniere.length > LONGUEUR_MAX) {
        for (const m of derniere.matchAll(/\p{Ll}[,;]?(?=\s)/gu)) {
          const c = m.index + m[0].length;
          if (c <= derniere.length - GARDE_FIN && !finitParLibelle(derniere.slice(0, c))) coupe = c;
        }
      }
      if (coupe > 0) {
        if (retenue !== null) { sortie += retenue + '\n'; retenue = null; } // le libellé part avec la suite
        sortie += derniere.slice(0, coupe); derniere = derniere.slice(coupe);
      }
    }
    attente = (retenue !== null ? retenue + '\n' : '') + derniere + garde;
    if (sortie) sortir(sortie);
  };
  return {
    ajouter(t) { attente += String(t || ''); traiter(false); },
    finir() { traiter(true); attente = ''; },
    // Un texte entier d'un coup (réessai sans flux) : un seul envoi, nettoyé pareil.
    tout(t) { attente += String(t || ''); traiter(true); attente = ''; },
    get ecrit() { return ecrit; },
  };
}

// ---------- Le fil de la demande en cours ----------
const FIL = new AsyncLocalStorage();

// rappels : { surEtape({ id, texte, etat }), surMorceau(texte), surEfface(), signal }
// Tout ce qui tourne dans fn (même les imports dynamiques et les await) voit ce fil.
// signal annulé (« Arrêter », page fermée) : le fil se ferme, plus rien ne part vers la page.
export function avecFlux(rappels, fn) {
  let tam = null, ecrit = false, ferme = false;
  const sur = (nom, ...a) => { if (ferme) return; try { rappels?.[nom]?.(...a); } catch { /* la page est partie : rien à faire */ } };
  const efface = () => { if (ecrit) sur('surEfface'); ecrit = false; };
  const fil = {
    signal: rappels?.signal,
    // Un nouvel appel au cerveau commence : si du texte est déjà affiché (passe d'avant), la page l'efface.
    passe() { efface(); tam = tamis(t => { ecrit = true; sur('surMorceau', fil.retouche ? fil.retouche(t) : t); }, { effacer: efface }); if (fil.entete) { ecrit = true; sur('surMorceau', masquer(fil.entete)); } },
    // Documents : la fiche écrite par le code, montrée avant le premier mot du cerveau ; et « [2] » → « (page 3) » pendant qu'il écrit.
    entete: '', retouche: null,
    morceau(t) { if (!tam) fil.passe(); tam.ajouter(t); },
    finPasse() { tam?.finir(); },
    // Le texte entier en un seul morceau (réessai sans flux), après effacement de ce qui était affiché.
    toutDunCoup(t) { fil.passe(); tam.tout(t); },
    // Le cerveau a échoué en plein flux et on le réessaie sans flux : ce qui était affiché est effacé.
    effacer: efface,
    // Un document gardé sur le PC : un petit cerveau peut mettre longtemps, la page l'attend plus de 5 minutes (serveur.mjs).
    patienter() { sur('surPatience'); },
    etape(id, texte, etat = 'en-cours') { sur('surEtape', { id: String(id), texte: masquer(String(texte)).slice(0, 160), etat: etat === 'fait' ? 'fait' : 'en-cours' }); },
    // Recherche approfondie : le dossier (objet déjà nettoyé, liens lus par Léo) part vers la page à chaque enrichissement.
    dossier(d) { fil.dernierDossier = d; sur('surDossier', d); },
    dernierDossier: null,
    get ecrit() { return ecrit; },
    fermer() { ferme = true; },
    get ferme() { return ferme; },
  };
  const s = rappels?.signal;
  if (s?.aborted) fil.fermer(); else s?.addEventListener?.('abort', () => fil.fermer(), { once: true });
  return FIL.run(fil, () => fn(fil));
}
// Le fil en cours, ou null (appel normal : pas de flux, ou flux arrêté).
export const fluxEnCours = () => { const f = FIL.getStore(); return f && !f.ferme ? f : null; };
// Prévenir la page d'une étape (« Je cherche sur le web… »). Sans fil : ne fait rien.
export function etape(id, texte, etat) { fluxEnCours()?.etape(id, texte, etat); }

export function envoyerDossier(d) { const f = fluxEnCours(); if (f && d) f.dossier(d); }
// Le dernier dossier montré, même si la réponse vient d'être arrêtée (la discussion le garde).
export const dernierDossier = () => FIL.getStore()?.dernierDossier || null;

// ---------- « Arrêter » ----------
// La demande en cours a été arrêtée (bouton « Arrêter » ou page fermée) : une AbortError que repondre laisse remonter
// AVANT toute règle ou action (rien n'est inventé, aucune carte n'est créée).
export function erreurArret(raison) {
  const e = new Error('Réponse arrêtée'); e.name = 'AbortError'; e.arret = true;
  if (raison !== undefined) e.cause = raison;
  return e;
}
// Le signal de la demande en cours (même si le fil est fermé), ou null.
export const signalEnCours = () => FIL.getStore()?.signal || null;
export const estArretee = () => !!signalEnCours()?.aborted;
// Une erreur à laisser remonter : l'arrêt lui-même, ou n'importe quelle erreur levée pendant que la demande est arrêtée.
export const estArret = e => e?.arret === true || estArretee();
// À appeler avant une étape qui coûte (cerveau, recherche, action) : lève l'arrêt si la demande est arrêtée.
export function verifierArret() { if (estArretee()) throw erreurArret(signalEnCours().reason); }
