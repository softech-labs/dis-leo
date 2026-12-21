# gstack : des outils en plus pour l'équipe qui code Dis Léo

> gstack est **optionnel**. Sans gstack, le circuit qualité marche comme avant.
> gstack sert à l'équipe qui code ce dépôt (Claude Code, Codex). Il n'est pas dans Léo, et Léo ne l'installe pas.

## À quoi ça sert

gstack est un paquet gratuit de « skills » (des commandes toutes prêtes) pour Claude Code et Codex CLI.

- Licence : MIT (libre et gratuite).
- Source officielle : https://github.com/garrytan/gstack
- Pas de compte gstack.

Les commandes utiles pour nous :

| Commande | Ce qu'elle fait |
| --- | --- |
| `/review` | Relit un diff et cherche les problèmes. |
| `/qa` | Teste, trouve les bugs et propose des corrections. |
| `/careful` | Garde-fou : demande avant une commande qui détruit (suppression, `git reset --hard`…). |
| `/freeze`, `/unfreeze` | Posent et retirent un garde-fou du même genre (voir la doc de gstack). |
| `/gstack-ship` | Tests + plusieurs relectures + pull request. Chez nous, la fusion reste au mainteneur. |
| `/office-hours`, `/autoplan`, `/plan-eng-review` | Aident à réfléchir et à planifier avant de coder. |
| `/gstack-upgrade` | Met gstack à jour. |

Il existe aussi des packs en option (`/guard`, `/retro`…). On ne s'en sert pas encore.

## L'installer sous Windows

Il te faut d'abord : Claude Code, Git, et Node.js. gstack demande aussi **Bun 1.4.2 ou plus** : le setup peut l'installer pour toi, mais seulement si tu dis oui.

gstack s'installe **dans ton dossier utilisateur**, pas dans le dépôt. Rien n'entre dans `dis-leo`.

### Voie 1 (conseillée) : par les plugins de Claude Code

1. Ouvre Claude Code.
2. Tape `/plugin marketplace add garrytan/gstack`
3. Tape `/plugin install gstack@gstack`
4. Tape `/gstack:gstack-setup` et réponds aux questions.

### Voie 2 : à la main

1. Clone le dépôt officiel dans `~/.claude/skills/gstack` (sous Windows : `C:\Users\<toi>\.claude\skills\gstack`).
2. Dans ce dossier, lance `./setup` (pour Codex : `./setup --host codex`).

Ne colle jamais dans ton terminal un script trouvé ailleurs que sur la page officielle.

## Vie privée : les réglages conseillés

Chaque point se coupe par un réglage. Le détail est dans `docs/privacy.md` du dépôt gstack.

- **Télémétrie** : coupée tant que tu ne l'actives pas. Laisse-la coupée.
- **Vérification de mise à jour** : allumée par défaut. Coupe-la si tu préfères que gstack ne contacte rien tout seul.
- **Second avis d'un autre modèle** (« second-model reviews ») : allumé par défaut. Il envoie le code à Codex ou à Claude Code, avec **ton** compte.
  - Sur Dis Léo, c'est acceptable : le dépôt est public.
  - Sur un dépôt **privé** ou **d'un client** : coupe-le.

## Où gstack se place dans le circuit qualité

Le circuit reste celui de [AGENTS.md](../AGENTS.md). gstack ajoute des étapes **si** il est installé :

1. **dev** écrit le code et le test.
2. **testeur** lance `npm test`, puis `/qa` si gstack est là.
3. **securite** si fichiers, réseau, clés ou commandes. Pendant une tâche qui supprime ou touche aux commandes, active `/careful`.
4. `/review` de gstack, puis **relecteur**.
5. **avis-exterieur** : Codex, sinon Gemini. S'ils manquent, le second avis de gstack peut servir. L'avis dit **toujours quel modèle a jugé**.
6. Le mainteneur dit oui, puis fusion.

Si gstack n'est pas installé, on saute ses étapes. Rien d'autre ne change.
