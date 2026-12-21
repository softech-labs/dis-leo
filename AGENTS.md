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
