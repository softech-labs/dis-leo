#!/usr/bin/env node
// Ancien nom de la commande (le produit s'appelait « Mandat »).
// Gardé pour ne rien casser : connecteurs MCP déjà inscrits (…\bin\mandat.mjs mcp), ancien démarrage automatique.
// Tout le travail est fait par bin/leo.mjs, qui lit process.argv comme d'habitude.
import './leo.mjs';
