-- Séance 20 : la base de la vitrine (Cloudflare D1). Une seule ligne : le dernier résumé reçu du PC.
-- resume = le résumé validé (JSON, listes fermées seulement) ; recu = l'heure de réception côté serveur (ms).
CREATE TABLE IF NOT EXISTS vitrine (id INTEGER PRIMARY KEY CHECK (id = 1), resume TEXT NOT NULL, recu INTEGER NOT NULL);
