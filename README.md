# Nihongo N4 Master — PWA & Serveur Docker

Application complète d'apprentissage des kanji et du vocabulaire japonais extraits de votre cours **N4文法**, avec répétition espacée (SRS), atelier d'écriture manuscrite, mode hors ligne complet et synchronisation multi-appareils.

## Structure du projet
- `docker-compose.yml` & `Dockerfile` : Déploiement conteneurisé avec persistance SQLite dans `./data`.
- `server.js` : API REST de synchronisation différentielle avec résolution de conflits sans perte (`WAL` + fusion des logs SRS) et hébergement de la PWA.
- `public/index.html` : Interface PWA complète (Accueil, Apprentissage, Révisions adaptatives, Écriture manuscrite, Bibliothèque, Statistiques, Paramètres).
- `public/manifest.json` & `public/sw.js` : Configuration PWA installable et cache hors ligne.

## Déploiement rapide avec Docker
```bash
docker compose up -d --build
```
L'application est ensuite accessible sur `http://<IP_DE_VOTRE_SERVEUR>:3000`.
