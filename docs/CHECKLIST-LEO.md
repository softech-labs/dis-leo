# Léo : où il en est, et ce qui lui manque pour être au niveau d'un assistant comme Claude

État au 10 décembre 2026. ✅ = en place et testé · 🟡 = en place mais limité ou pas encore testé en vrai · ❌ = manque.

## 1. Comprendre et raisonner
- 🟡 **La qualité de son cerveau.** C'est l'écart le plus important. Léo pense avec les modèles gratuits qu'on lui branche (NVIDIA Nemotron Lightning, Gemma via OpenRouter) : rapides, mais nettement moins bons qu'un modèle de pointe pour raisonner, écrire long ou coder juste.
  → Brancher au moins un cerveau fort pour les tâches difficiles (Nemotron Ultra ou Kimi chez NVIDIA quand ils ne sont pas saturés, DeepSeek à quelques centimes, ou Claude Code et Codex via ton abonnement), et laisser Léo choisir le cerveau selon la difficulté de la tâche.
- ✅ Comprend les expressions familières et répond avec ce qu'il sait de toi.
- 🟡 **Choisir le cerveau selon la difficulté** (séance 30, 28 décembre 2026). Ce que Léo reconnaît à coup sûr part tout de suite, sans cerveau. Le reste va au cerveau du PC. Pour une demande difficile (code, plan d'affaires, analyse), il répond, puis propose un bouton « Demande à mon cerveau en ligne » : rien ne part sans ton clic.
- 🟡 **Répondre vite avec le cerveau du PC** (séance 30). Il ne relit que ce qui est nouveau dans la discussion, il se prépare dès que tu ouvres Léo ou que tu commences à écrire, et rien d'autre ne l'occupe pendant que tu attends. Un message trop long n'est plus coupé en silence. Temps mesurés sous Windows : voir la PR de la séance 30.
- 🟡 **Apprendre de tes corrections** (séances 29 et 30). « Bonne réponse » ou « Pas bon » avec la bonne réponse : les exemples que tu acceptes un par un entraînent le cerveau gratuitement (Google Colab), et le nouveau n'est gardé que s'il fait mieux que l'ancien au même examen. Pas encore fait en vrai de bout en bout avec tes exemples.
- ❌ **Réflexion en plusieurs étapes avec outils.** Claude enchaîne : chercher → lire → calculer → vérifier → répondre, en décidant lui-même de l'étape suivante. Léo suit surtout des chemins écrits à l'avance (intentions) et ne fait qu'un appel au cerveau pour le reste.

## 2. Agir pour de vrai
- ✅ Ranger, retrouver, renommer et mettre à la corbeille des fichiers, toujours annulable.
- ✅ Projets avec dossier structuré, plan et instructions relues à chaque discussion.
- ✅ Montage vidéo (express FFmpeg, animé Remotion) et présentations animées.
- ✅ **Expliquer en dessin animé** (26 décembre 2026) : scénario à valider, personnages, voix française et vidéo, sur le PC et sans Remotion. 🟡 Pas encore de voix sous macOS.
- 🟡 Brouillons de mails avec pièces jointes : écrit, mais pas encore testé avec ta boîte.
- 🟡 Publications programmées (Postiz) : écrit, mais pas encore testé avec un compte.
- ✅ **Exécuter et tester le code** (séance 31) : l'équipe écrit dans une copie du projet, Léo lance les vrais tests après ton oui (2 minutes au plus, 5 pour Java, Go, Rust et .NET), montre la vraie sortie et renvoie les échecs, 3 fois au plus. Sans test, il dit qu'il ne sait pas. 🟡 Ce n'est pas une prison : un code qui veut aller sur internet ou toucher à tes fichiers demande un deuxième oui.
- ✅ **Lire les documents en profondeur** (séance 29) : PDF, pages scannées, Word, Excel, CSV, PowerPoint et photos de papiers, sur le PC, avec la page, la case ou la diapo où il a trouvé.
- 🟡 **Voir les images** : le texte d'une image est lu sur le PC. Pour décrire une photo, il faut un cerveau qui voit (Léo propose Qwen3.5 4B, gratuit, dans Ollama).
- ❌ **Piloter un navigateur** pour remplir un formulaire ou récupérer une info derrière une connexion (Browser Use existe dans le catalogue, mais n'est pas encore branché).

## 3. Travail d'équipe des agents
- ✅ Découpe des missions, choix de l'agent par compétence, schéma et bureau animés.
- ✅ **Relecture croisée.** Un collègue vérifie chaque travail (la testeuse pour le code et les calculs, un autre cerveau pour le reste) ; l'auteur corrige, jusqu'à 2 tours.
- ✅ Chaque agent dit ce qui lui a manqué, et Léo en déduit les agents à recruter.
- ✅ Étapes de test et de sécurité ajoutées automatiquement aux missions.
- ✅ **Plus rapide** (séance 31) : les étapes sans lien partent ensemble (3 au plus), et le cerveau du PC ne repasse plus derrière lui-même à chaque étape : Léo contrôle le résultat à la fin (relecture par le cerveau en réflexion approfondie).
- ✅ **Une carte par projet de code** (séance 31) : Graphify, sur le PC, pour ouvrir les bons morceaux au lieu de tout lire.
- 🟡 Codex fonctionne, mais échoue parfois sur les longues consignes : le relais par un cerveau est signalé.
- ❌ Claude Code n'est pas connecté : la connexion dans la fenêtre de terminal n'a pas été terminée.
- ❌ Sellbird n'est pas encore installé (il faut d'abord Python 3.11+ et Claude Code connecté).

## 4. Mémoire et continuité
- ✅ Discussions par session, résumés, leçons, « retiens ceci », relecture des anciennes discussions du même sujet.
- 🟡 **Recherche par le sens.** Léo retrouve les anciennes discussions par mots communs, pas par sens : « mon site » ne retrouve pas « portfolio ». Il faudrait des embeddings locaux.
- ❌ **Sauvegarde et restauration** chiffrées de la mémoire (changement de PC).

## 5. Fiabilité et confiance
- ✅ Il n'invente plus d'actions, masque les clés, ne publie, n'envoie et ne paie rien sans ton oui.
- ✅ **Sources vérifiables.** Un lien n'est montré que s'il répond vraiment ; un lien inventé est retiré, et sans source vérifiée Léo le dit au lieu de deviner.
- ✅ **Recherche approfondie.** Plusieurs tours, sites officiels, dossier rangé avec cartes à image cliquable, comparé à ton profil sur le PC. Cinq moteurs sans clé se relaient ; essayé en vrai sous Windows avec Ollama (`scripts/essai-reel.mjs`).
- ✅ 112 tests automatiques passent.
- ❌ **Évaluation régulière.** Il faudrait une série de 30 demandes types avec leurs bonnes réponses, rejouée après chaque changement, pour mesurer si Léo progresse ou régresse.
- ❌ **Journal des erreurs** visible dans les Paramètres (ce qui a échoué, pourquoi, combien de fois).

## Priorités conseillées (dans l'ordre)
1. Connecter Claude Code et brancher un cerveau fort pour les tâches dures, avec routage automatique selon la difficulté.
2. ~~Le labo d'exécution du code.~~ Fait en séance 31.
3. ~~Les étapes de mission en parallèle.~~ Fait en séance 31.
4. ~~La lecture des PDF, Word et Excel, et la vision des images.~~ Fait en séance 29.
5. L'évaluation automatique (30 cas types) pour mesurer les progrès.
6. Le navigateur piloté (Browser Use) et l'installation guidée de Sellbird.
