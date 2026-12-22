# Contribuer à Dis Léo

> **In English, in short.** One task = one branch (never work on `main`). Write the code *and* its test; `npm test` must be 100 % green on Linux and Windows (Node 22 and 24). No dependency, no key or password in code, logs or commits, no external script or font. Léo never posts, sends, deletes or pays without the user's yes. Never edit an eval case to make it pass. UI text is in plain French, using "tu". By submitting a contribution, you agree that it is licensed under AGPL-3.0-or-later. Security issues: see [SECURITY.md](SECURITY.md), not a public issue.

Merci de vouloir aider. Ces règles valent pour tout le monde : humains et agents (Claude Code, Codex, Gemini, Léo). Le mainteneur décide de ce qui entre dans `main`.

## 1. Une branche par tâche

- Ne travaille jamais directement sur `main`.
- Une tâche = une branche. Si tu utilises les worktrees de git :
  `git worktree add ../mandat-travaux/<agent>-<tache> -b agent/<agent>/<tache>`
- Après la fusion, on supprime le worktree : `git worktree remove ../mandat-travaux/<agent>-<tache>`.
- Depuis un fork, une branche par pull request suffit.

## 2. Le circuit qualité (avant toute fusion)

1. **Code et test ensemble.** Chaque changement arrive avec un test dans `test/` (`node:test`, sans dépendance).
2. **Tests.** `npm test` passe à 100 %, et on essaie les cas limites.
3. **Sécurité.** Une relecture sécurité est demandée si le changement touche aux fichiers, au réseau, aux clés ou aux commandes.
4. **Relecture** du diff.
5. Seulement alors, le mainteneur fusionne (`git merge --no-ff`) et pousse.

En option, si tu utilises [gstack](docs/GSTACK.md) : `/qa` avec les tests, `/review` avant la relecture, `/careful` pendant une tâche qui supprime ou touche aux commandes. Sans gstack, rien ne change. Un avis d'un autre modèle dit toujours quel modèle a jugé.

La CI ([`.github/workflows/tests.yml`](.github/workflows/tests.yml)) doit être verte **sous Linux et sous Windows**, avec **Node 22 et 24**. Un test qui ne marche que sur ta machine n'est pas fini.

Avant d'ouvrir ta PR, lance `npm run verifier` : il vérifie que ta branche est à jour avec `main`, que tous les tests passent et qu'aucune autre PR ouverte n'entre en conflit avec la tienne. Les pièges Windows et macOS déjà rencontrés sont listés dans [AGENTS.md](AGENTS.md), section 6.

## 3. Les règles du produit

- **Node.js ESM, zéro dépendance.** Pas de `npm install` pour faire tourner Léo. Tout reste sur le PC de l'utilisateur.
- **L'utilisateur décide toujours.** Léo ne publie, n'envoie, ne supprime et ne paie rien sans son oui.
- **Aucun secret.** Aucune clé, aucun mot de passe dans le code, les logs ou les commits. Aucun nom ni réglage personnel écrit en dur (un test vérifie quelques noms connus, pas tout : relis-toi).
- **L'interface** est `public/tableau.html` (HTML, CSS, JavaScript sans framework), avec quelques fichiers servis par Léo lui-même depuis `public/`. Elle est servie avec une CSP : aucun script, aucune police, aucune feuille de style venant d'un autre site.
- **Le style** : blanc, gris clair, vert naturel. Jamais de violet ni de jaune vif.
- **100 % des tests passent** (`npm test`).

### Fins de ligne

Le fichier [`.gitattributes`](.gitattributes) garde des fins de ligne LF dans le dépôt, sauf pour les scripts Windows (`.ps1`, `.cmd`, `.bat`) en CRLF. Ne le contourne pas. Sous Windows, laisse git faire la conversion.

### L'éval

`npm run eval` note Léo sur 30 demandes types + 8 échanges à plusieurs tours (`eval/cas.json` ; un cas peut avoir `avant` et `cartes`, voir l’en-tête de `eval/noter.mjs`). C'est une note, pas un test. **On ne modifie jamais un cas pour le faire passer** : on améliore Léo.

### La voix de Léo

Voir [PRODUCT.md](PRODUCT.md).

- Tutoiement, phrases courtes, mots simples, en français.
- Chaleureux et honnête : de vrais prix, de vraies limites.
- Jamais de faux témoignages, de faux chiffres d'utilisateurs ou de fausse presse.

## 4. Communication

- Termine ta pull request ou ton compte rendu par : **fait / pas fait / ce qui m'a manqué / prochaine action**.
- Pose une question plutôt que d'inventer.
- Ne dis jamais « c'est fait » sans l'avoir vérifié.

## Signaler un bug ou une faille

- Bug : ouvre une issue avec le modèle « Bug ». N'y mets aucune donnée personnelle (mails, chemins, clés).
- Faille de sécurité : **pas d'issue publique**. Suis [SECURITY.md](SECURITY.md).

## Licence des contributions

Dis Léo est sous licence [AGPL-3.0-or-later](LICENSE). En soumettant une contribution, tu acceptes qu'elle soit publiée sous cette même licence.
