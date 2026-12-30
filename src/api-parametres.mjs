// Routes de l'écran Paramètres, des Projets, des Artefacts, des Skills et des Connecteurs.
import { config, lireJson, ecrireJson } from './store.mjs';

// brut(code, entetes, texte) : une réponse qui n'est pas du JSON (téléchargement d'un artefact).
export async function router(req, u, json, corps, brut = null) {
  const p = u.pathname, m = req.method, morceaux = p.split('/').slice(2); // ['parametres'] …
  const [zone, id, action] = morceaux;
  try {
    // ---------- Vue d'ensemble ----------
    if (zone === 'parametres' && m === 'GET') {
      const M = await import('./memoire.mjs'), S = await import('./sessions.mjs'), I = await import('./ia.mjs'), K = await import('./skills.mjs'), C = await import('./connecteurs.mjs'), Cr = await import('./critique.mjs');
      const c = config();
      return json(200, {
        memoire: { lecons: M.lecons().slice(0, 100), sessions: S.liste().liste.length, echanges: M.conversations().length, relues: Cr.stats() },
        reflexion: { mode: c.ia?.reflexion || 'equilibree', autocritique: c.ia?.autocritique || 'auto', priorite: c.ia?.priorite || 'local', ouvrirOllama: (c.ia?.ouvrirOllama ?? c.ia?.priorite !== 'en-ligne') ? 'oui' : 'non', recherche: c.recherche?.cerveau || 'auto' },
        ia: await I.etatCerveaux(), skills: K.vue(), connecteurs: C.vue(), profil: { metiers: c.profil?.metiers || [], nom: c.profil?.nom || '' },
      });
    }
    if (zone === 'reglages' && m === 'POST') {
      const b = await corps(req), c = lireJson('config.json', {}); c.ia = c.ia || {};
      if (['rapide', 'equilibree', 'approfondie'].includes(b.reflexion)) c.ia.reflexion = b.reflexion;
      if (['auto', 'toujours', 'jamais'].includes(b.autocritique)) c.ia.autocritique = b.autocritique;
      if (['local', 'en-ligne'].includes(b.priorite)) c.ia.priorite = b.priorite;
      if (['oui', 'non'].includes(b.ouvrirOllama)) c.ia.ouvrirOllama = b.ouvrirOllama === 'oui';
      if (['auto', 'local', 'en-ligne'].includes(b.recherche)) { c.recherche = { ...(c.recherche || {}) }; if (b.recherche === 'auto') delete c.recherche.cerveau; else c.recherche.cerveau = b.recherche; }
      if (['auto', 'gratuit', 'claude'].includes(b.moteurAgents)) c.agents = { ...(c.agents || {}), moteur: b.moteurAgents };
      if (b.premier) { const I = await import('./ia.mjs'); I.mettreEnPremier(String(b.premier)); }
      // « Ma voix » (séance 22) : liste blanche { active, profil, port } ; tout autre champ est ignoré.
      if (b.voix !== undefined) { const V = await import('./voix.mjs'); c.voix = V.fusionnerReglage(c.voix, b.voix); }
      ecrireJson('config.json', c); return json(200, { ok: true, ia: c.ia, ...(c.voix ? { voix: c.voix } : {}) });
    }
    // ---------- Ollama : allumé ou éteint ? Il s'allume tout seul quand tu ouvres Léo (24 déc.) ----------
    if (zone === 'ollama' && !id) {
      const P = await import('./cerveau-pc.mjs');
      if (m === 'GET') return json(200, await P.etatDuPc());
      if (m === 'POST') {
        const b = await corps(req);
        // La page est ouverte, ou tu commences à écrire : Léo fait lire sa notice au cerveau du PC, pour répondre plus vite. Sans attendre.
        // Pas de discussion ouverte dans la page : la prochaine sera neuve (la même règle que argsDiscuter, serveur.mjs).
        if (b?.action === 'preparer') { (await import('./preparer.mjs')).preparer(typeof b.session === 'string' && /^[\w-]{6,40}$/.test(b.session) ? b.session : 'session' in b ? false : undefined); return json(200, { ok: true }); }
        return json(200, await P.etatDuPc({ ouvrir: b?.action === 'ouvrir' ? 'demande' : b?.action === 'bonjour' ? 'auto' : null }));
      }
    }
    // ---------- Ma voix (VoiceStudio sur ce PC, séance 22) ----------
    if (zone === 'voix') {
      const V = await import('./voix.mjs');
      if (!id && m === 'GET') return json(200, await V.etat());
      // Toujours 200 : en cas d'échec, la page reprend la voix du navigateur.
      if (id === 'lire' && !action && m === 'POST') {
        let b = {}; try { b = (await corps(req)) || {}; } catch { b = {}; }
        return json(200, await V.lire(b.texte));
      }
    }
    // ---------- Les dessins animés (« Explication animée détaillée ») : scénario, validation, voix, vidéo ----------
    if (zone === 'animations') return (await import('./animation/atelier.mjs')).router(req, u, json, corps, brut);
    // ---------- Journal des erreurs ----------
    if (zone === 'erreurs') {
      const J = await import('./journal.mjs');
      if (!id && m === 'GET') { const l = J.erreurs(); return json(200, { erreurs: l, total: l.length }); }
      // Vider seulement sur ce POST : l'interface demande d'abord le oui de l'utilisateur.
      if (id === 'vider' && !action && m === 'POST') return json(200, { retirees: J.viderErreurs() });
    }
    // ---------- Mémoire ----------
    if (zone === 'memoire') {
      const M = await import('./memoire.mjs');
      if (m === 'POST' && id === 'lecon') { const { texte } = await corps(req); return json(200, M.ajouterLecon(texte, { source: 'toi' })); }
      if (m === 'DELETE' && id === 'lecon') return json(200, M.oublierLecon(action) || { erreur: 'Introuvable' });
    }
    // ---------- L'entraîneur (entraineur/entraineur.mjs) : les pouces du chat et la page « Progrès de Léo » ----------
    if (zone === 'entraineur') {
      const E = await import('./entraineur/entraineur.mjs');
      if (!id && m === 'GET') { await E.rattraper(); return json(200, { ...E.etat(), cerveau: (await import('./entraineur/cerveau-appris.mjs')).etatCerveau() }); }
      if (m === 'POST') {
        const b = (await corps(req)) || {};
        if (id === 'avis') {
          // La réponse jugée est relue dans la discussion (jamais prise dans la page) : on sait si elle vient du web ou d'un document.
          let reponse = null;
          if ((b.note === 'bien' || b.bonneReponse) && b.session) { try { const l = (await import('./sessions.mjs')).lireSession(String(b.session)).messages, k = l.findLastIndex(x => x.qui === 'moi' && x.texte.trim() === String(b.question || '').replace(/\s+/g, ' ').trim()); if (k >= 0 && l[k + 1]?.qui === 'lion') reponse = l[k + 1];
            // Même question posée deux fois : si une seule des réponses était privée, ta correction n'en fait pas un exemple.
            if (reponse && b.bonneReponse) reponse = l.find((x, i) => x.qui === 'lion' && l[i - 1]?.qui === 'moi' && l[i - 1].texte === l[k].texte && E.horsExemple(x)) || reponse; } catch { /* discussion effacée */ } }
          return json(200, E.avis(b, { reponse }));
        }
        if (id === 'examen') { E.noterExamen('Examen repassé'); return json(200, { ...E.etat(), cerveau: (await import('./entraineur/cerveau-appris.mjs')).etatCerveau() }); }
        // L'atelier (cerveau-appris.mjs) : le fichier de tes exemples acceptés, puis l'essai du nouveau cerveau, en arrière-plan.
        const A = await import('./entraineur/cerveau-appris.mjs'), vue = () => ({ ...E.etat(), cerveau: A.etatCerveau() });
        if (id === 'fichier') return json(200, A.fichier());
        if (id === 'cerveau') { if (b.revenir) { A.revenir(); return json(200, vue()); } const p = A.essayer(); await Promise.race([p, new Promise(ok => setTimeout(ok, 1500))]); p.catch(() => {}); return json(200, vue()); }
        if (['erreur', 'lecon', 'exemple', 'pause'].includes(id)) { E.decider(id, b); return json(200, vue()); }
      }
    }
    // ---------- Skills ----------
    if (zone === 'skills') {
      const K = await import('./skills.mjs');
      if (!id && m === 'GET') return json(200, K.vue(u.searchParams.get('q') || ''));
      if (id === 'installer' && m === 'POST') { const b = await corps(req); return json(200, b.noms ? K.installerDuCatalogue(b.noms) : K.installer(b.cible)); }
      if (id && action === 'epingler' && m === 'POST') { const { oui } = await corps(req); return json(200, K.epingler(decodeURIComponent(id), oui)); }
      if (id && m === 'DELETE') { K.retirer(decodeURIComponent(id)); return json(200, { ok: true }); }
      if (id && m === 'GET') return json(200, { contenu: K.contenu(decodeURIComponent(id)) });
    }
    // ---------- Connecteurs ----------
    if (zone === 'connecteurs') {
      const C = await import('./connecteurs.mjs');
      if (!id && m === 'GET') return json(200, C.vue());
      if (id === 'postiz' && m === 'POST') { const b = await corps(req); return json(200, { canaux: await C.brancherPostiz(b.cle, b.url) }); }
      if (id === 'canaux' && m === 'GET') return json(200, await C.canaux());
      if (id === 'courriel' && m === 'POST') { const b = await corps(req); const M = await import('./courriel.mjs'); return json(200, await M.brancher(b.adresse, b.motDePasse, b.hote)); }
      if (id === 'courriel' && m === 'DELETE') { (await import('./courriel.mjs')).oublier(); return json(200, { ok: true }); }
      if (id === 'courriel' && m === 'GET') { const M = await import('./courriel.mjs'); return json(200, { ...M.etat(), fournisseurs: M.FOURNISSEURS }); }
    }
    // ---------- Projets ----------
    if (zone === 'projets') {
      const Pj = await import('./projets.mjs'), A = await import('./artefacts.mjs'), S = await import('./sessions.mjs');
      if (!id && m === 'GET') return json(200, Pj.liste());
      if (!id && m === 'POST') { const b = await corps(req); return json(200, Pj.creer(b)); }
      if (id && !action && m === 'GET') { const pr = Pj.lire(id); return json(200, { ...pr, typeNom: Pj.TYPES[pr.type]?.nom, arbre: Pj.arbre(pr.dossier), artefacts: A.liste({ projet: id }), sessions: S.liste().liste.filter(s => s.projet === id) }); }
      if (id && action === 'instructions') { const { instructions } = await corps(req); return json(200, Pj.changerInstructions(id, instructions)); }
      if (id && action === 'renommer') { const { nom } = await corps(req); return json(200, Pj.renommer(id, nom)); }
      if (id && action === 'organiser') { const pl = Pj.planOrganiser(id); return json(200, { ...pl, projet: undefined }); }
      // Ne déplace plus rien : prépare la carte « Organiser le projet », qui attend ton oui sur le tableau.
      if (id && action === 'appliquer') { const { proposer } = await import('./modules/projets.mjs'); const c = await proposer(id); return json(200, { carte: c?.id || null, message: c ? 'J’ai préparé une carte : dis oui sur le tableau pour organiser le projet.' : 'Le projet est déjà bien rangé.' }); }
      if (id && action === 'ouvrir') { const { ouvrir } = await import('./fichiers.mjs'); const pr = Pj.lire(id); const { execFile } = await import('node:child_process'); if (process.platform === 'win32') execFile('explorer.exe', [pr.dossier]); return json(200, { ok: true }); }
      if (id && m === 'DELETE') { Pj.oublier(id); return json(200, { ok: true }); }
    }
    // ---------- Agents ----------
    if (zone === 'agents') {
      const Ag = await import('./agents.mjs');
      if (!id && m === 'GET') return json(200, await Ag.vue());
      // envoi : 'oui' (envoi en ligne autorisé) ou 'local' (tout reste sur le PC) ; toute autre valeur = absent (Léo demande ton oui si besoin).
      if (id === 'mission' && !action && m === 'POST') { const b = (await corps(req)) || {}; const texte = b.texte; if (!String(texte || '').trim()) return json(400, { erreur: 'Décris la mission.' }); return json(200, await Ag.lancerMission(texte, { ...(Ag.envoiValide(b.envoi) ? { envoi: b.envoi } : {}), ...(typeof b.projet === 'string' && b.projet ? { projet: b.projet } : {}) })); }
      // Séance 31 : ton oui (ou ton non) pour lancer les vrais tests, puis ton clic pour mettre le code dans ton projet.
      if (id === 'mission' && action && ['essayer', 'appliquer'].includes(morceaux[3]) && m === 'POST') {
        try { const b = (await corps(req)) || {}, mi = decodeURIComponent(action); return json(200, morceaux[3] === 'essayer' ? await Ag.repondreEssais(mi, b.oui === true) : await Ag.appliquerCode(mi)); } catch (x) { return json(400, { erreur: x.message }); }
      }
      if (id === 'mission' && action && m === 'GET') return json(200, Ag.lireMission(action) || { erreur: 'Mission introuvable' });
      // Relancer une mission qui attend ton oui : corps { envoi: 'oui' | 'local' }. Le texte complet reste côté serveur.
      if (id === 'mission' && action && morceaux[3] === 'relancer' && m === 'POST') {
        try { const b = (await corps(req)) || {}; return json(200, await Ag.relancerMission(decodeURIComponent(action), b.envoi)); }
        catch (x) { const msg = String(x?.message || ''); return json(400, { erreur: ['Relance impossible : décris à nouveau la mission.', 'Cette mission travaille encore : attends qu’elle finisse.', 'Choisis : autoriser l’envoi ou tout garder sur ton PC.', 'Décris le travail.', 'Choisis un des candidats proposés.'].includes(msg) || msg.startsWith('Installe d’abord ') ? msg : 'Demande illisible.' }); }
      }
      if (id === 'responsable' && m === 'POST') { try { const b = (await corps(req)) || {}; if (b.id != null && typeof b.id !== 'string') throw new Error('Cet agent ne fait pas partie de ce service.'); return json(200, await Ag.choisirResponsable(String(b.service || ''), b.id || '')); } catch (x) { return json(400, { erreur: ['Service inconnu.', 'Cet agent ne fait pas partie de ce service.'].includes(x.message) ? x.message : 'Demande illisible.' }); } }
      if (id === 'perso' && m === 'POST') return json(200, Ag.enregistrerPerso(await corps(req)));
      if (id === 'perso' && action && m === 'DELETE') { Ag.supprimerPerso(action); return json(200, { ok: true }); }
      // Embauche par tâche : candidats → ton choix → fiche de poste (fermée à la fin de la mission).
      const erreurEmbauche = x => json(400, { erreur: ['Décris le travail.', 'Choisis un des candidats proposés.', 'Fiche introuvable.'].includes(x?.message) || String(x?.message || '').startsWith('Installe d’abord ') ? x.message : 'Demande illisible.' });
      if (id === 'candidats' && !action && m === 'POST') { try { const b = (await corps(req)) || {}; return json(200, await Ag.candidats(b.texte)); } catch (x) { return erreurEmbauche(x); } }
      if (id === 'embaucher' && !action && m === 'POST') { try { const b = (await corps(req)) || {}; return json(200, await Ag.embaucherPourTache({ texte: b.texte, agent: b.agent, envoi: Ag.envoiValide(b.envoi) || undefined })); } catch (x) { return erreurEmbauche(x); } }
      if (id === 'fiches' && !action && m === 'GET') return json(200, Ag.fiches());
      if (id === 'fiche' && action && morceaux[3] === 'fermer' && m === 'POST') { try { return json(200, Ag.fermerFiche(decodeURIComponent(action), 'fermee')); } catch (x) { return erreurEmbauche(x); } }
      // Réunions d'équipe (séance 17) : construites à partir des faits ; l'IA rédige le tour de table (garde-fou des données perso).
      if (id === 'reunions' && !action && m === 'GET') { const R = await import('./reunions.mjs'); return json(200, R.reunions()); }
      if (id === 'reunion' && !action && m === 'POST') {
        let b;
        try { b = (await corps(req)) || {}; } catch { return json(400, { erreur: 'Demande illisible.' }); }
        // Entrées bornées avant reunir() : un sujet et des points démesurés ne passent pas.
        const sujet = typeof b.sujet === 'string' ? b.sujet.slice(0, 500) : '';
        const points = typeof b.points === 'string' ? b.points.slice(0, 4000) : Array.isArray(b.points) ? b.points.slice(0, 50) : [];
        try { const R = await import('./reunions.mjs'); return json(200, await R.reunir({ sujet, points })); }
        catch { return json(500, { erreur: 'La réunion n’a pas pu se tenir.' }); }
      }
      if (id === 'reunion' && action && m === 'GET') {
        try { const R = await import('./reunions.mjs'); return json(200, R.lireReunion(decodeURIComponent(action))); }
        catch (x) { return json(400, { erreur: x?.message === 'Réunion introuvable.' ? x.message : 'Demande illisible.' }); }
      }
      // Outils proposés par un agent (séance 19) : seulement des outils gratuits du registre vérifié, en carte à valider.
      if (id === 'outils' && !action && m === 'GET') {
        const P = await import('./propositions.mjs'), { cartes } = await import('./store.mjs');
        return json(200, { registre: P.registre(), cartes: cartes().filter(c => c.module === P.MODULE) });
      }
      if (id === 'outils' && action === 'proposer' && m === 'POST') {
        let b; try { b = (await corps(req)) || {}; } catch { return json(400, { erreur: 'Demande illisible.' }); }
        const P = await import('./propositions.mjs');
        const outil = typeof b.outil === 'string' ? b.outil.slice(0, 80) : b.outil && typeof b.outil === 'object' ? { id: b.outil.id, nom: b.outil.nom } : null;
        const r = P.proposerOutil({ agent: typeof b.agent === 'string' ? b.agent : '', outil, pourquoi: typeof b.pourquoi === 'string' ? b.pourquoi.slice(0, 2000) : '' });
        return json(r.ok ? 200 : 400, r.ok ? { ok: true, carte: r.carte, outil: r.outil } : { ok: false, erreur: r.raison });
      }
      if (id && action === 'ajouter') { Ag.ajouter(id); return json(200, { ok: true }); }
      if (id && action === 'retirer') { Ag.retirer(id); return json(200, { ok: true }); }
    }
    // ---------- Claude (Claude Code + ses sous-agents) ----------
    if (zone === 'claude') {
      const C = await import('./claude-equipe.mjs');
      if (!id && m === 'GET') return json(200, await C.vue());
      if (id === 'etat' && m === 'POST') return json(200, await C.etat(true));
      if (id === 'former' && m === 'POST') return json(200, await C.former());
      if (id === 'formations' && m === 'GET') return json(200, C.formations());
      if (id === 'mission' && !action && m === 'POST') return json(200, await C.lancer(await corps(req)));
      if (id === 'mission' && action && m === 'GET') return json(200, C.lire(action) || { erreur: 'Mission introuvable' });
      const op = morceaux[3];
      if (id === 'mission' && action && m === 'POST' && ['fusionner', 'abandonner', 'arreter'].includes(op)) return json(200, await C[op](action));
    }
    // ---------- Artefacts ----------
    if (zone === 'artefacts') {
      const A = await import('./artefacts.mjs');
      // Étape 3 de « Léo collègue » : les fichiers d'une discussion, la recherche, la corbeille. Erreurs : textes fixes.
      const FIXES = ['Artefact inconnu.', 'Artefact introuvable.', 'Discussion inconnue.', 'Donne un titre.', 'Titre trop long : 80 caractères au plus.',
        'Projet introuvable.', 'Cet artefact n’est pas dans la corbeille.', 'Cet artefact est déjà revenu.', 'Donne un nom en texte.'];
      const erreur = x => json(400, { erreur: FIXES.includes(x?.message) ? x.message : 'Demande illisible.' });
      const lireCorps = async () => { try { const b = await corps(req); return b && typeof b === 'object' ? b : {}; } catch { throw new Error('Demande illisible.'); } };
      try {
        if (!id && m === 'GET') {
          const session = u.searchParams.get('session') || undefined, q = (u.searchParams.get('q') || '').slice(0, 200), projet = u.searchParams.get('projet') || undefined;
          // total : le nombre de fichiers SANS la recherche (le compteur du bouton Fichiers reste juste pendant une recherche).
          const fichiers = A.liste({ session, q, projet }), total = q.trim() ? A.liste({ session, projet }).length : fichiers.length;
          return json(200, { fichiers, compte: fichiers.length, total, corbeille: A.compteCorbeille({ session, projet }) });
        }
        // La corbeille (de cette discussion si ?session=…) : chaque fichier dit quand il partira pour de bon (partLe).
        if (id === 'corbeille' && !action && m === 'GET') { const fichiers = A.corbeille({ session: u.searchParams.get('session') || undefined }); return json(200, { fichiers, compte: fichiers.length, jours: A.CORBEILLE_JOURS }); }
        if (id && action === 'renommer' && m === 'POST') { const b = await lireCorps(); return json(200, A.renommer(id, b.titre)); }
        if (id && action === 'epingler' && m === 'POST') { const b = await lireCorps(); return json(200, A.epingler(id, b.epingle === true)); }
        if (id && action === 'projet' && m === 'POST') { const b = await lireCorps(); return json(200, A.mettreDansProjet(id, b.projet ?? null)); }
        if (id && action === 'supprimer' && m === 'POST') {
          const b = await lireCorps(); A.lire(id);
          if (b.confirme !== true) return json(400, { erreur: 'Confirme d’abord la suppression.' });
          return json(200, A.supprimer(id));
        }
        if (id && action === 'restaurer' && m === 'POST') return json(200, A.restaurer(id));
        // Téléchargement : toujours en pièce jointe, une page HTML n'est jamais affichée ici (text/plain + nosniff).
        if (id && action === 'telecharger' && m === 'GET') {
          const a = A.lire(id), v = u.searchParams.get('version');
          const n = v == null || v === '' ? a.versions.length : /^\d{1,4}$/.test(v) ? Number(v) : NaN;
          if (!(n >= 1 && n <= a.versions.length)) return json(400, { erreur: 'Version introuvable.' });
          // filename : lettres simples pour les vieux logiciels ; filename* : le vrai titre avec ses accents (« Résumé été.md »).
          const ascii = A.nomFichier(a).replace(/[^\x20-\x7e]|["\\;]/g, '_'), vrai = A.nomAffiche(a);
          const word = A.enWordAussi(a) ? (await import('./ecrire/word.mjs')).enWord(a.versions[n - 1].contenu) : null;
          const entetes = { 'Content-Type': word ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : a.type === 'html' ? 'text/plain; charset=utf-8' : 'text/markdown; charset=utf-8',
            'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(vrai).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`,
            'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'no-store' };
          if (!brut) return json(500, { erreur: 'Téléchargement impossible.' });
          return brut(200, entetes, word || a.versions[n - 1].contenu);
        }
        // Ce que la visionneuse affiche, sans aucun identifiant de discussion (ni session, ni sessions, ni versions[].session).
        if (id && !action && m === 'GET') {
          const { session: _s, sessions: _ss, versions, ...a } = A.lire(id);
          return json(200, { ...a, versions: versions.map(({ session: _v, ...v }) => v) });
        }
      } catch (x) { return erreur(x); }
      if (id && action === 'enregistrer' && m === 'POST') {
        const a = A.lire(id), b = await corps(req);
        const ecrit = a.versions[(b.version ?? a.versions.length) - 1]?.contenu ?? a.versions.at(-1).contenu, contenu = A.enWordAussi(a) ? (await import('./ecrire/word.mjs')).enWord(ecrit) : ecrit;
        if (a.projet) { const Pj = await import('./projets.mjs'); const f = Pj.enregistrer(a.projet, A.nomFichier(a), contenu); return json(200, { chemin: f }); }
        const { join } = await import('node:path'), { homedir } = await import('node:os'), { writeFileSync, mkdirSync } = await import('node:fs'), { nomLibre } = await import('./annuler.mjs');
        const d = join(homedir(), 'Documents', 'Léo Documents'); mkdirSync(d, { recursive: true });
        const f = nomLibre(join(d, A.nomFichier(a))); writeFileSync(f, contenu); return json(200, { chemin: f });
      }
    }
  } catch (e) { return json(400, { erreur: e.message }); }
  return false;
}
