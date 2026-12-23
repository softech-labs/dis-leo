# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- Anyone, including people with no computer knowledge: Dis Léo must feel as simple as WhatsApp.
- Power users and developers (the founder first), who want density, shortcuts and visible technical detail on demand.
- People on small budgets: modest PCs, weak or unstable connections, small phone screens.
- Global audience. French first today, but nothing in the design may be tied to one region; the product aims to be known worldwide.

## Product Purpose
Dis Léo is a personal agent that removes repetitive chores (mails, job search, PC cleanup, files, messages, LinkedIn, routines, configuring tools). Léo prepares the work, the user decides with one tap, Léo executes. Success: the user trusts Léo, understands each decision in seconds, and comes back every day.

## Positioning
Léo never acts without a "yes": every action is a card the user accepts, refuses or postpones. Runs locally on the user's machine (works offline, adapts to connection quality), uses free online AI brains by default, and other AIs (ChatGPT, Claude, Qwen…) can ask Léo to act on the machine through MCP. Saves the user's AI tokens.

## Operating Context
- Le « tableau » : une page web sur ton PC (127.0.0.1). La discussion avec Léo est au centre, toujours là. À gauche, le menu :
  - **Nouvelle discussion** : une page blanche pour parler à Léo (questions, guides pas à pas avec images, tâches à programmer en parlant).
  - **Tâches** : trois onglets. **Planifiées** (ce que Léo fera plus tard, à l'heure dite), **En cours** (ce qui tourne maintenant), **À valider** (les cartes qui attendent ton oui ou ton non).
  - **Projets** : tes projets et leurs fichiers.
  - **Studio** : le Bureau Softech, ton équipe d'agents au travail.
  - **Paramètres** : **Réglages**, **Équipement** (outils, cerveaux d'IA, prix dans ta monnaie) et **Claude**.
- Installable on the phone home screen (PWA manifest). PC and phone matter equally; phone is the reference for touch and one-column layout.
- A browser extension shows Léo's head on any web page.

## Capabilities and Constraints
- Single self-contained file public/tableau.html (HTML, CSS, vanilla JS), served with a CSP: no external fonts or scripts (default-src 'self'; images may load over https).
- Must stay light for modest PCs and slow connections; animations must respect prefers-reduced-motion.
- Money: Léo never pays; prices are shown, the user pays providers directly.

## Brand Commitments
- Name: « Dis Léo ». Tagline: « Il prépare. Tu décides. Il fait. »
- Mascot: Léo, a small lion whose mane is a white cloud; alive and expressive (moods: joie, explique, réfléchit, désolé, content). Léo stays at the center of the experience.
- Voice: tutoiement, short plain sentences a 5-year-old understands, warm and honest.
- The design must be attractive and alive, never bland or generic, never recognisable as AI-generated.

## Evidence on Hand
- Mascot artwork drawn in SVG inside public/tableau.html; icons public/icone*.png, public/icone.svg.
- No testimonials, user counts or press exist: never invent them.

## Product Principles
1. Léo prepares, the human decides: the decision must always be the clearest thing on screen.
2. Understandable by anyone in seconds; depth available for experts, never forced.
3. Alive, not noisy: motion explains and delights, it never slows down a decision.
4. Light and robust: works on a cheap phone with a weak connection, and offline.
5. Honest: real prices, real limits, no fake claims.

## Accessibility & Inclusion
Readable by non-technical users: large tap targets, plain language, strong contrast, reduced-motion respected, keyboard usable.
