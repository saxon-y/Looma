# Contribuer

Merci d’aider à améliorer Looma. Avant de commencer, lisez [Développement local](development.md), le [périmètre produit](https://github.com/saxon-y/Looma/blob/main/requirements.md) et les [règles visuelles](https://github.com/saxon-y/Looma/blob/main/architecture.md).

Dépôt : [saxon-y/Looma](https://github.com/saxon-y/Looma). La racine contient aussi [CONTRIBUTING.md](https://github.com/saxon-y/Looma/blob/main/CONTRIBUTING.md).

## Façons de participer

- Signaler un défaut ou proposer une amélioration
- Corriger la documentation, les traductions et les exemples
- Envoyer du code, des tests ou des notes de déploiement

Ouvrez d’abord une issue pour décrire le problème et le périmètre, puis envoyez une pull request. Une petite correction peut aller directement en pull request. À l’ouverture d’une issue, choisissez le modèle défaut, fonctionnalité ou documentation.

## Signaler un problème

Indiquez :

- le comportement attendu et le comportement réel
- les étapes de reproduction
- le navigateur, le mode de déploiement et la configuration utile
- des captures ou réponses d’API, sans secrets, codes ni données personnelles

Ne publiez pas les détails d’exploitation d’un problème de sécurité. Contactez d’abord les mainteneurs via le dépôt.

## Préparation locale

Suivez [Développement local](development.md) pour installer les dépendances, migrer la base et lancer `pnpm dev`. L’adresse par défaut est `http://localhost:3000`.

Avant d’envoyer, lancez au moins :

```bash
pnpm check:compliance
pnpm typecheck
pnpm test
```

Une pull request relance les mêmes contrôles de conformité, de types et de tests dans GitHub Actions. La fusion dans `main` doit exiger que ce contrôle réussisse.

Si vous modifiez `packages/shared/src`, lancez d’abord `pnpm --filter @looma/shared build`. Pour un changement d’interface, parcourez le parcours principal dans le navigateur.

## Envoyer un changement

1. Partez de la dernière `main`
2. Une pull request, un seul changement
3. Dites ce qui a changé, pourquoi, et comment vous l’avez vérifié
4. Ne committez pas `.env`, secrets, codes ou données personnelles

Rédigez les messages de commit en phrases complètes qui disent le but. Par exemple : `Fix guest share links so signed-out visitors can only view.`

## Mettre à jour avec le changement

| Changement | À mettre à jour aussi |
| --- | --- |
| Textes d’interface ou codes d’erreur | `zh-CN`, `en`, `ja` et `fr` dans `apps/web/src/i18n/locales/` |
| Documentation produit | Les quatre pages `docs/{locale}/` ; une nouvelle page demande aussi `apps/web/src/docs/catalog.ts` |
| Types ou chemins partagés | `packages/shared`, puis reconstruire |
| Schéma de base | `apps/server/src/db/schema.ts` et une migration `drizzle/` |
| Comportement d’API | Les tests correspondants ; ajouter les nouvelles tables à la liste de nettoyage |

Le texte des nœuds, les commentaires et les titres écrits par les utilisateurs restent dans la langue de l’auteur.

## Périmètre

Looma reste un canevas sobre pour les organigrammes standard, les schémas d’architecture légers et les commentaires de revue. N’ajoutez pas de décoration lourde, de système de pinceau libre, ni de module hors sujet qui contredit [requirements.md](https://github.com/saxon-y/Looma/blob/main/requirements.md).

Les onglets utilisent un soulignement. Les panneaux secondaires restent fermés par défaut. Les chemins produit restent `/app`, `/login` et `/canvas/:id?shareToken=`.

Les règles d’offre et d’espace sont dans [Offres et quotas](billing.md). Le paiement en ligne et les plafonds stricts ne sont pas documentés comme fonctions déjà en service.

## Conduite

Gardez les échanges précis et respectueux. Les mainteneurs peuvent refuser un changement hors périmètre, non vérifié ou difficile à maintenir.

En contribuant, vous acceptez de fournir votre travail sous [licence MIT](https://github.com/saxon-y/Looma/blob/main/LICENSE).

## Publier une version

Les mainteneurs règlent d’abord la version de `package.json` sur le `X.Y.Z` à publier et la commitent sur `main`, puis créent et poussent l’étiquette `vX.Y.Z`. Le push de l’étiquette fait lancer les contrôles et les tests, écrire les notes sur [Releases](https://github.com/saxon-y/Looma/releases), construire l’image applicative, la pousser vers `ghcr.io/saxon-y/looma`, puis déployer le site hébergé. Une publication stable reçoit le numéro de version et `latest`. Une prépublication ne reçoit que le numéro de version.

```bash
git tag v0.0.1
git push origin v0.0.1
```

Voir [Auto-hébergement](self-host.md) pour l’usage de l’image.
