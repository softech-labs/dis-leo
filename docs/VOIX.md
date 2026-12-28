# Léo avec ta voix

> Optionnel. Sans VoiceStudio, Léo parle avec sa propre voix si tu l'as ajoutée (bouton « Ajouter la voix » sous une animation), sinon avec celle de ton navigateur.

Léo peut lire ses réponses avec **ta** voix. Pour ça, il passe par VoiceStudio, une appli gratuite qui tourne sur ton PC.

Léo n'installe rien tout seul. Il peut te proposer VoiceStudio sur une carte. Si tu dis oui, il ouvre seulement la page officielle. C'est toi qui installes.

## 1. Installer VoiceStudio

VoiceStudio marche sous **Windows 10 ou 11 (64 bits)**. Avec une carte graphique NVIDIA, c'est rapide. AMD est en essai. Sans carte graphique, ça marche aussi, mais plus lentement.

Choisis une seule voie :

- le **Microsoft Store** (cherche « VoiceStudio ») ;
- ou le fichier `.exe` de la dernière version, sur la page **Releases** du dépôt officiel : https://github.com/debpalash/VoiceStudio

Le dépôt montre aussi une commande PowerShell à coller (`irm … | iex`). **Ne l'utilise pas** : on ne colle pas dans PowerShell le script d'un outil tiers. Prends le Store ou le `.exe`.

Pas besoin de compte. VoiceStudio te demande avant de télécharger un modèle de voix.

## 2. Créer ta voix

1. Ouvre VoiceStudio.
2. Enregistre-toi quelques secondes, en suivant ses consignes.
3. Donne un nom à ta voix.

Clone **seulement ta propre voix**, ou celle d'une personne qui est d'accord.

## 3. Brancher Léo

1. Laisse VoiceStudio **ouvert**.
2. Dans Léo : **Paramètres → « Ma voix » → coche « Activer ma voix »**.
3. Choisis ta voix dans la liste, puis clique sur **Essayer**.
4. Allume le haut-parleur **« Lire les réponses à voix haute »**, à côté de la zone de saisie. Sans lui, Léo ne parle pas à voix haute.

## Ce qui reste sur ton PC

**Tout.**

- Léo parle à VoiceStudio sur `127.0.0.1` seulement (ton propre PC). Rien ne part sur internet.
- Les sons lus par Léo sont gardés dans `~/.disleo/pieces/voix` : **20 au plus**, les plus anciens partent.
- Léo ne touche jamais aux enregistrements de ta voix : ils restent dans VoiceStudio.

## La limite à connaître

VoiceStudio est sous licence AGPL-3.0. Mais les modèles, les voix et les sons créés ont **leurs propres licences**.

Le modèle par défaut (OmniVoice) est sous licence **CC-BY-NC** : **pas d'usage commercial**. Pour une pub, une vidéo payée ou un client, choisis dans VoiceStudio un modèle dont la licence le permet.

## Si ça ne marche pas

- **VoiceStudio est fermé ?** Léo reprend sa propre voix si elle est ajoutée, sinon celle du navigateur. Rouvre VoiceStudio, puis clique sur **Essayer**.
- **Ta voix n'est pas dans la liste ?** Vérifie que tu l'as bien créée et nommée dans VoiceStudio.
- **C'est lent ?** Sans carte graphique, c'est normal. Fais des réponses plus courtes.
- **Léo ne trouve pas VoiceStudio ?** Léo le cherche sur `127.0.0.1`, port `3900` par défaut. Si tu as changé le port dans VoiceStudio, dis-le à Léo : il n'y a pas encore d'écran pour ça.
