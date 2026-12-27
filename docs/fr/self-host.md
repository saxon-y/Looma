# Auto-hébergement

## Docker Compose

La configuration recommandée démarre ensemble l’application, MySQL et Redis :

```bash
cp .env.example .env
docker compose up --build -d
```

Ouvrez [http://localhost:3000](http://localhost:3000). Le conteneur de l’application exécute les migrations au démarrage. Utilisez `GET /api/health` pour vérifier le service, la base et Redis.

Commandes utiles :

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` conserve le volume MySQL. Pour effacer les données, utilisez `docker compose down -v`.

## Réglages requis

En production, définissez des valeurs fortes pour `MANUS_JWT_SECRET`, `AUTH_PEPPER`, `MYSQL_ROOT_PASSWORD` et `MYSQL_PASSWORD`, et configurez SMTP. Pour activer la connexion Gmail, renseignez le client Google OAuth et définissez l’URL de rappel sur `https://votre-domaine/api/oauth/google/callback`.

Le port hôte peut être changé avec `LOOMA_PORT`. Les modèles de schéma se configurent après connexion dans **Réglages → Modèles IA**, pas via des variables d’environnement.

Un site auto-hébergé n’active pas le paiement en ligne par défaut, et n’applique pas les plafonds de documents ou d’IA du site hébergé. Voir [Offres et quotas](billing.md) pour le découpage des offres.

## Utiliser une image publiée

Après la publication d’une version, GitHub construit l’image applicative. Tant que la première publication n’est pas terminée, continuez avec la construction locale ci-dessus.

```bash
docker pull ghcr.io/saxon-y/looma:0.0.1
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  ghcr.io/saxon-y/looma:0.0.1
```

Une publication stable met aussi à jour `ghcr.io/saxon-y/looma:latest`. Remplacez l’étiquette par la version voulue.

## Image de l’application seule

Si la base est fournie séparément, vous pouvez aussi construire l’image en local :

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

Voir le [README](https://github.com/saxon-y/Looma) du dépôt pour la liste complète des variables.
