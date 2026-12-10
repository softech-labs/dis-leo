# Règles de l'équipe d'agents (Claude Code, Codex, Gemini, Léo)

Ces règles valent pour tous les agents qui travaillent sur ce dépôt, avec ou sans Claude.

## 1. Un worktree par tâche
- Ne jamais travailler directement sur `main`.
- Créer son espace : `git worktree add ../mandat-travaux/<agent>-<tache> -b agent/<agent>/<tache>`
- Une tâche = une branche = un worktree. On supprime le worktree après fusion : `git worktree remove ../mandat-travaux/<agent>-<tache>`.

## 2. Le circuit qualité (obligatoire avant fusion)
1. **dev** écrit le code ET le test.
2. **testeur** lance `npm test` et teste les cas limites → PRÊT ou À CORRIGER.
3. **securite** si la tâche touche aux fichiers, au réseau, aux clés ou aux commandes.
4. **relecteur** relit le diff.
5. Seulement alors : fusion dans `main` (`git merge --no-ff agent/...`), puis push par l'humain ou sur sa demande.

## 3. Règles du produit Dis Léo
- Node.js ESM, zéro dépendance ; tout reste sur le PC de l'utilisateur.
- L'utilisateur décide toujours : Léo ne publie, n'envoie, ne supprime et ne paie rien sans son oui.
- Aucune clé, aucun mot de passe dans le code, les logs ou les commits.
- Textes en français simple ; style : blanc, gris clair, vert naturel ; jamais de violet ni de jaune vif.
- 100 % des tests doivent passer (`npm test`).

## 4. Communication
- Chaque agent termine par : fait / pas fait / ce qui m'a manqué / prochaine action.
- On pose une question plutôt que d'inventer. On ne dit jamais « c'est fait » sans l'avoir vérifié.
