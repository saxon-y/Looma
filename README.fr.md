# Looma

[中文](./README.md) | [English](./README.en.md) | [日本語](./README.ja.md) | Français

Un canevas open source de collaboration en temps réel pour les équipes produit, ingénierie, QA et opérations. Dessinez ensemble des organigrammes, des tableaux blancs et d’autres schémas standard, puis relisez les nœuds avec des commentaires. Essayez-le en ligne, ou hébergez-le vous-même.

[Essayer en ligne](https://43-130-52-92.sslip.io/fr) · [Documentation](https://43-130-52-92.sslip.io/fr/docs) · [Auto-hébergement](./docs/fr/self-host.md)

[![Release](https://img.shields.io/github/v/release/saxon-y/Looma?display_name=tag)](https://github.com/saxon-y/Looma/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

![Canevas Looma avec un organigramme et un commentaire de nœud](./docs/assets/canvas.png)

## Pourquoi Looma

- **Revue en direct** : modifiez le même schéma ensemble, voyez les curseurs et sélections distants, et épinglez des commentaires sur les nœuds avec réponses, `@mentions` et suivi ouvert / résolu
- **Types de schémas standard** : organigramme, tableau blanc, couloirs, carte mentale, organigramme hiérarchique, UML, ER, BPMN et Gantt
- **Auto-hébergeable** : démarrez l’application, MySQL et Redis avec Docker Compose, et gardez les données dans votre environnement

L’interface reste sobre, et les panneaux secondaires restent fermés pour laisser le canevas au centre. Dépôt : [saxon-y/Looma](https://github.com/saxon-y/Looma).

## Fonctionnalités

- **Espace de travail** : choisir un type de schéma à la création, rechercher par titre, et basculer entre tous les documents / créés par moi / partagés avec moi / corbeille
- **Dessin sur le canevas** : organigramme, tableau blanc, couloirs, carte mentale, organigramme hiérarchique, UML, ER, BPMN et Gantt ; la barre de gauche suit le type, avec liaisons orthogonales, droites ou courbes
- **Collaboration en direct** : synchronisation CRDT avec Yjs + Hocuspocus, membres en ligne, curseurs et sélections distants, pointeur laser, pile d’annulation locale
- **Commentaires de revue** : punaises sur un nœud ou une coordonnée du canevas, avec réponses, `@mentions`, et suivi ouvert / résolu
- **Partage et droits** : lecture / commentaire / édition, partage par lien et invitations nominatives ; les invités non connectés peuvent seulement lire
- **Export et versions** : import/export SVG / PNG / PDF / PPTX / `.looma.json`, instantanés automatiques et versions nommées
- **Schéma IA** : téléverser un croquis ou une capture, ou coller du Markdown / Mermaid / une description, pour générer un schéma vectoriel éditable du type choisi

Voir [requirements.md](./requirements.md) pour le périmètre produit et [architecture.md](./architecture.md) pour l’architecture et les règles visuelles. La documentation utilisateur est dans [docs/fr](./docs/fr/index.md). Pour contribuer, lisez [CONTRIBUTING.fr.md](./CONTRIBUTING.fr.md).

## Stack

| Couche | Choix |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, React Flow, Tailwind CSS, Radix UI, Zustand |
| Collaboration | Yjs, `@hocuspocus/provider`, `y-indexeddb` |
| Backend | Fastify 5, Hocuspocus, Drizzle ORM, MySQL |
| Outillage | pnpm workspace, Vitest, Docker |

Le développement et la production écoutent tous deux le port `3000`. L’API HTTP, le WebSocket (`/ws`) et le frontend partagent une seule entrée.

## Organisation

```text
looma/
├── apps/
│   ├── web/                 # Frontend React
│   └── server/              # Backend Fastify + Hocuspocus
├── packages/
│   └── shared/              # Types partagés, validation, droits, sérialisation SVG
├── docs/                    # Documentation produit multilingue
├── drizzle/                 # Migrations de base
├── architecture.md
├── requirements.md
├── i18n.md
├── AGENTS.md                # Point d’entrée des règles et skills agent
├── CONTRIBUTING.md          # Guide de contribution
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## Prérequis

- Node.js 22+
- pnpm 11 (le dépôt déclare `packageManager` : `pnpm@11.25.0`)
- MySQL 8 ou une base compatible

Activer pnpm :

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
```

## Démarrage rapide

1. Installer les dépendances

```bash
pnpm install
```

2. Configurer les variables d’environnement

```bash
cp .env.example .env
```

Renseignez au moins `DATABASE_URL`. En développement local, vous pouvez utiliser :

```bash
DATABASE_URL=mysql://root:password@127.0.0.1:3306/looma
```

3. Exécuter les migrations

```bash
pnpm db:migrate
```

4. Démarrer le serveur de développement

```bash
pnpm dev
```

Ouvrez [http://localhost:3000](http://localhost:3000) pour la présentation, [http://localhost:3000/app](http://localhost:3000/app) pour l’espace, et [http://localhost:3000/fr/docs](http://localhost:3000/fr/docs) pour la documentation française. Inscrivez-vous ou connectez-vous avec un code e-mail ; l’autorisation Gmail fonctionne après configuration de Google OAuth. Les invités d’un lien de partage peuvent seulement lire. Si SMTP n’est pas configuré en local, l’API renvoie un code de développement.

## Variables d’environnement

| Variable | Obligatoire | Description |
| --- | --- | --- |
| `DATABASE_URL` | Oui | Chaîne de connexion MySQL |
| `PORT` | Non | Port du service, défaut `3000` |
| `HOST` | Non | Adresse d’écoute, défaut `0.0.0.0` |
| `MANUS_JWT_SECRET` | Recommandé en production | JWT invité et secret de développement local ; une valeur de développement est utilisée en local si absent |
| `AUTH_PEPPER` | Recommandé en production | Poivre des codes et des hashes de session ; repli sur `MANUS_JWT_SECRET` si absent |
| `GOOGLE_CLIENT_ID` | Non | ID client Google OAuth, requis pour l’autorisation Gmail |
| `GOOGLE_CLIENT_SECRET` | Non | Secret client Google OAuth, requis pour l’autorisation Gmail |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | Recommandé en production | Envoi des codes de vérification |
| `SMTP_PROXY` | Non | Proxy sortant. À renseigner si la machine n’atteint pas Gmail / Google directement alors qu’un proxy système fonctionne, par exemple `http://127.0.0.1:7897`. La production ne lit pas automatiquement le proxy système local |
| `LOOMA_DEV_OTP` | Non | Hors production, `1` renvoie un code de développement |
| `OWNER_NAME` | Non | Nom d’affichage par défaut à la première synchronisation d’un utilisateur |
| `REDIS_URL` | Non | URL Redis ; active le cache de session, la limitation distribuée et les files BullMQ pour le courrier / la reconnaissance |

Les modèles de reconnaissance se configurent dans Réglages → Modèles IA après connexion. Ils ne passent plus par les variables d’environnement de la passerelle Manus.

## Scripts

| Commande | Description |
| --- | --- |
| `pnpm dev` | Démarrer le serveur de développement (API + HMR frontend) |
| `pnpm build` | Construire shared, web et server |
| `pnpm start` | Démarrer les services construits en mode production |
| `pnpm typecheck` | Vérifier TypeScript sur tout le dépôt |
| `pnpm test` | Lancer les tests Vitest |
| `pnpm check:compliance` | Vérifier que textes, pages de documentation et migrations sont complets |
| `pnpm db:generate` | Générer les migrations depuis le schéma |
| `pnpm db:migrate` | Appliquer les migrations |

Les tests d’intégration nécessitent un `DATABASE_URL` utilisable.

## Production

La configuration recommandée démarre l’application, MySQL et Redis avec Docker Compose :

```bash
cp .env.example .env
docker compose up --build -d
```

Ouvrez [http://localhost:3000](http://localhost:3000). Le conteneur de l’application exécute les migrations au démarrage. Utilisez `GET /api/health` pour vérifier le service, la base et Redis. Avec Redis, les e-mails de vérification et la reconnaissance IA passent par BullMQ.

Commandes utiles :

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` conserve le volume MySQL. Pour effacer les données, utilisez `docker compose down -v`.

En production, définissez des valeurs fortes pour `MANUS_JWT_SECRET`, `AUTH_PEPPER`, `MYSQL_ROOT_PASSWORD` et `MYSQL_PASSWORD` dans `.env`, et configurez SMTP. Pour activer la connexion Gmail, renseignez le client Google OAuth et définissez l’URL de rappel sur `https://votre-domaine/api/oauth/google/callback`. Le port hôte peut être modifié avec `LOOMA_PORT`.

Construire et démarrer en local (MySQL requis) :

```bash
pnpm build
pnpm db:migrate
pnpm start
```

Après la publication d’une version, vous pouvez récupérer l’image construite par GitHub. Tant que la première publication n’est pas terminée, continuez à construire en local.

```bash
docker pull ghcr.io/saxon-y/looma:0.0.1
```

Construire seulement l’image applicative et se connecter à une base externe :

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

## Licence

Ce projet est publié sous [licence MIT](./LICENSE). Voir [CONTRIBUTING.fr.md](./CONTRIBUTING.fr.md) pour contribuer.
