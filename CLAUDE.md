# Dis Léo — consignes pour Claude Code

Lis et respecte les règles de l’équipe : @AGENTS.md (surtout la section 5 : petite modif seul, sinon l'équipe ; Leonel décide).

Sous-agents dans `.claude/agents/` : explorateur, chef-de-projet, architecte, dev-moteur, dev-interface, testeur, securite, relecteur, avis-exterieur (GPT), documentaliste, entraineur (fait progresser Léo : `npm run foule`, `npm run entrainer`).
Léo utilise les mêmes définitions dans « Mon entreprise » (Claude Code si connecté, sinon gratuit ; avis-exterieur passe par Codex/Gemini).
gstack (optionnel, voir docs/GSTACK.md) : `/qa` pour le testeur, `/review` avant le relecteur, `/careful` si on supprime ou touche aux commandes ; sans gstack, rien ne change.
