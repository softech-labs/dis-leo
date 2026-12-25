# Règles de l'équipe d'agents (Claude Code, Codex, Gemini, Léo)

Ces règles valent pour tous les agents qui travaillent sur ce dépôt, avec ou sans Claude.

## 1. Un worktree par tâche
- Ne jamais travailler directement sur `main`.
- Créer son espace : `git worktree add ../mandat-travaux/<agent>-<tache> -b agent/<agent>/<tache>`
- Une tâche = une branche = un worktree. On supprime le worktree après fusion : `git worktree remove ../mandat-travaux/<agent>-<tache>`.

## 2. Le circuit qualité (obligatoire avant fusion)
1. **dev** écrit le code ET le test.
2. **testeur** lance `npm test` et teste les cas limites (+ `/qa` si gstack est installé) → PRÊT ou À CORRIGER.
3. **securite** si la tâche touche aux fichiers, au réseau, aux clés ou aux commandes.
4. **relecteur** relit le diff (avant lui, `/review` de gstack si installé).
5. Seulement alors : fusion dans `main` (`git merge --no-ff agent/...`), puis push par l'humain ou sur sa demande.
6. Avant d'ouvrir ou de mettre à jour une PR : `npm run verifier` doit dire « Prêt pour la PR » (voir section 6).

gstack est **optionnel** ([docs/GSTACK.md](docs/GSTACK.md)) : sans lui, ce circuit marche comme avant. Pendant une tâche qui supprime ou touche aux commandes, active `/careful`.

## 3. Règles du produit Dis Léo
- Node.js ESM, zéro dépendance ; tout reste sur le PC de l'utilisateur.
- L'utilisateur décide toujours : Léo ne publie, n'envoie, ne supprime et ne paie rien sans son oui.
- Aucune clé, aucun mot de passe dans le code, les logs ou les commits.
- Textes en français simple ; style : blanc, gris clair, vert naturel ; jamais de violet ni de jaune vif.
- 100 % des tests doivent passer (`npm test`).

## 4. Communication
- Chaque agent termine par : fait / pas fait / ce qui m'a manqué / prochaine action.
- On pose une question plutôt que d'inventer. On ne dit jamais « c'est fait » sans l'avoir vérifié.

## 5. Comment Claude dirige l'équipe (le chef, c'est Leonel)
**Leonel décide** : le but, la fusion dans `main`, le push. Claude propose, découpe, coordonne et rend compte.

**Petite modif → Claude seul.** Un fichier, moins de ~30 lignes, pas de clé/réseau/suppression en jeu : il fait, lance `npm test`, rend compte. Pas de cérémonie.

**Tâche moyenne ou grosse → l'équipe :**
1. **explorateur** (haiku) repère les fichiers utiles → Claude ne lit que ce qu'il faut.
2. **architecte** (opus) propose 2 options si un choix de conception existe → Leonel tranche.
3. Claude **découpe** en tâches indépendantes, une par worktree ; les tâches sans lien partent en parallèle.
4. **dev-moteur / dev-interface** (sonnet) codent chacun dans leur worktree.
5. **testeur** (sonnet, + `/qa` de gstack si installé), puis **securite** (opus) si fichiers/réseau/clés/commandes, puis `/review` de gstack si installé, puis **relecteur** (sonnet).
6. **avis-exterieur** (GPT via Codex, sinon Gemini, sinon le second avis de gstack) relit le diff : un autre modèle voit ce que Claude ne voit pas. Il dit toujours quel modèle a jugé. Ses désaccords sont montrés à Leonel, pas effacés.
7. Claude présente : ce qui change, résultats des tests, avis extérieur, risques → **Leonel dit oui** → fusion.

**Un modèle par tâche :** haiku = chercher, résumer, relayer · sonnet = coder, tester, relire · opus = architecture et sécurité · GPT/Gemini = regard extérieur.

## 6. Pour que les erreurs de PR ne se répètent plus
Bilan des PR 1 à 19 : chaque règle ci-dessous répond à une erreur déjà vécue.

**Avant d'ouvrir ou de mettre à jour une PR**, lancer `npm run verifier`. Il bloque si :
- la branche est en retard sur `main` → `git merge origin/main`, puis relancer ;
- un test échoue ;
- la branche est en conflit avec une autre PR ouverte (vérifié avec `gh` s'il est installé).
Il avertit si une autre PR ouverte touche les mêmes fichiers, ou si un test écrit un chemin « à la Linux » (`'/tmp/…'`, `'/home/…'`).

**Windows** (la CI le teste, pas les sessions cloud qui tournent sous Linux) :
- dans les `.ps1`, `.cmd`, `.bat` : jamais de guillemets ni d'apostrophes typographiques (’ ‘ “ ”), PowerShell les lit comme des guillemets (PR n° 11) ; un `.ps1` avec accents est enregistré avec BOM. Un test le vérifie dans tout le dépôt ;
- dans les tests, les chemins se construisent avec `path.join`, `os.tmpdir()` ou `mkdtemp`, et un test sur les chemins pense aussi à `C:\` (PR n° 5).

**Séances en parallèle** (PR n° 18 et 19 touchent les mêmes fichiers) :
- on fusionne **une PR à la fois**, et on attend que les tests de `main` soient verts avant la suivante (les PR n° 16 et 17 fusionnées à 19 secondes d'écart ont mis `main` au rouge) ;
- après chaque fusion, la PR suivante qui touche les mêmes fichiers est remise à jour avec `main` et retestée avant d'être fusionnée.

**macOS** : les Mac « arm64 » de GitHub manquent souvent, et la PR passait au rouge pour rien. Le test macOS tourne donc sur un Mac Intel (`macos-15-intel`, gardé par GitHub jusqu'en août 2027), et seulement sur une PR qui touche à l'installation (`install.sh`, `bin/`, `package.json`, `.github/workflows/macos.yml`), ou à la main. S'il est quand même annulé faute de Mac (« not acquired by Runner »), ce n'est pas le code : on le relance une fois, puis on le note dans la PR.

**Tests de vitesse** : une machine de GitHub se fige parfois une seconde (PR n° 24 et 36), ou rame dix fois plus que d'habitude (24 déc. 2026). Un test « ce calcul ne bloque pas » passe par `dansLeTemps` (`test/aide-vitesse.mjs`) : même limite sur une machine normale, plusieurs essais, et une limite qui s'allonge quand toute la machine est lente. Un test refuse les limites courtes mesurées une seule fois.

**Une croix rouge ne reste pas sans explication** : avant de dire « prête à fusionner », on lit les résultats GitHub du **dernier** commit. S'il reste une croix, on ouvre son journal : vraie erreur → on corrige ; machine de GitHub → on relance ce test, et on attend le vert.

**Le rapport de PR** dit toujours : tests lancés et résultat, ce qui n'a pas été essayé en vrai (Windows, macOS, vrai service), et les PR ouvertes qui touchent les mêmes fichiers.
