# Sécurité de Dis Léo

> **In English, in short.** Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and click **Report a vulnerability**. Do not open a public issue and do not send an email. In scope: the local server (`127.0.0.1:4747`), the MCP entry point, the browser extension and the Windows installer. This is a small project maintained in spare time: we aim to acknowledge within 7 days and to share a plan within 30 days, without guarantees.

## Signaler une faille

1. Va dans l'onglet **Security** du dépôt sur GitHub.
2. Clique sur **Report a vulnerability** (signalement privé).
3. Décris la faille, comment la reproduire, et ce qu'elle permet de faire.

**N'ouvre pas d'issue publique** et n'envoie pas d'email : le signalement privé de GitHub est le seul canal.

N'ajoute aucune vraie donnée personnelle (mails, clés, mots de passe, chemins de ton PC). Si une preuve en contient, masque-la.

## Ce qui est dans le périmètre

- **Le serveur local** : le tableau sur `127.0.0.1:4747`, son jeton de session et l'API `/api/*` (qui ne doit répondre qu'au PC lui-même, jamais à travers un tunnel).
- **La porte MCP** : `leo mcp` et la route `/mcp`, la clé MCP, les « espaces » autorisés, et la règle « aucune action sans carte et sans oui ».
- **L'extension de navigateur** (`extension/`) : l'appairage par code et son jeton limité aux routes `/api/ext/*`.
- **L'installateur Windows** (`installateur/`).

Hors périmètre : les services tiers eux-mêmes (Gmail, LinkedIn, Postiz, Zapier, cerveaux en ligne), et une attaque qui demande déjà le contrôle total du PC de l'utilisateur.

## Délais indicatifs

Dis Léo est un petit projet. Nous essayons de :

- accuser réception sous **7 jours** ;
- proposer un plan de correction sous **30 jours**.

Ce ne sont pas des promesses. Merci de nous laisser le temps de corriger avant de publier les détails.
