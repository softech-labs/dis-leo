# Sécurité de Dis Léo

> **In English, in short.** Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and click **Report a vulnerability**. Do not open a public issue and do not send an email. (Private reporting must be enabled on the repository; until it is, open an issue that only asks for a contact, with no detail about the vulnerability.) In scope: the local server (`127.0.0.1:4747`), the MCP entry point, the browser extension and the Windows installer. This is a small project maintained in spare time: we aim to acknowledge within 7 days and to share a plan within 30 days, without guarantees. Note: the session token protects the board against web pages, not against other programs running on the same PC (a local program can read it from `GET /`); that case is out of scope.

## Signaler une faille

1. Va dans l'onglet **Security** du dépôt sur GitHub.
2. Clique sur **Report a vulnerability** (signalement privé).
3. Décris la faille, comment la reproduire, et ce qu'elle permet de faire.

**N'ouvre pas d'issue publique** et n'envoie pas d'email : le signalement privé de GitHub est le seul canal.

(Le signalement privé doit être activé sur le dépôt ; tant qu'il ne l'est pas, ouvre une issue qui demande seulement un contact, sans détail de la faille.)

N'ajoute aucune vraie donnée personnelle (mails, clés, mots de passe, chemins de ton PC). Si une preuve en contient, masque-la.

## Ce qui est dans le périmètre

- **Le serveur local** : le tableau sur `127.0.0.1:4747`, son jeton de session et l'API `/api/*` (qui ne doit répondre qu'au PC lui-même, jamais à travers un tunnel).
- **La porte MCP** : `leo mcp` et la route `/mcp`, la clé MCP, les « espaces » autorisés, et la règle « aucune action sans carte et sans oui ».
- **L'extension de navigateur** (`extension/`) : l'appairage par code et son jeton limité aux routes `/api/ext/*`.
- **L'installateur Windows** (`installateur/`).

Hors périmètre :

- les services tiers eux-mêmes (Gmail, LinkedIn, Postiz, Zapier, cerveaux en ligne) ;
- une attaque qui demande déjà le contrôle total du PC de l'utilisateur ;
- **un autre programme qui tourne sur le même PC.** Le jeton de session protège le tableau contre les pages web, pas contre les programmes locaux : la page `GET /` le donne à tout client qui la demande depuis `127.0.0.1`. Un programme local peut donc agir comme le tableau. C'est une limite connue, pas une faille à signaler.

## Délais indicatifs

Dis Léo est un petit projet. Nous essayons de :

- accuser réception sous **7 jours** ;
- proposer un plan de correction sous **30 jours**.

Ce ne sont pas des promesses. Merci de nous laisser le temps de corriger avant de publier les détails.
