# Développement local

## Prérequis

- Node.js 22+
- pnpm 11 (le dépôt déclare `pnpm@11.25.0`)
- MySQL 8 ou une base compatible

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install
cp .env.example .env
```

Renseignez au moins `DATABASE_URL`, puis lancez :

```bash
pnpm db:migrate
pnpm dev
```

Le développement et la production écoutent tous deux le port `3000`. L’API HTTP, le WebSocket (`/ws`) et le frontend partagent une seule entrée. La page de présentation est `/`, l’espace est `/app`, et la documentation est `/docs`.

## Scripts

| Commande | Rôle |
| --- | --- |
| `pnpm dev` | Démarrer le serveur de développement |
| `pnpm build` | Construire shared, web et server |
| `pnpm start` | Démarrer les services construits en mode production |
| `pnpm typecheck` | Vérifier TypeScript sur tout le dépôt |
| `pnpm test` | Lancer les tests Vitest |
| `pnpm check:compliance` | Vérifier que textes, pages de documentation et migrations sont complets |

## Documentation et langues

- Textes de l’interface : `apps/web/src/i18n/locales/`
- Langues de la présentation et de la documentation : la langue par défaut n’a pas de préfixe ; les autres utilisent `/en`, `/ja` et `/fr`
- Sources de la documentation produit : `docs/{locale}/`
- Spécifications d’ingénierie : `requirements.md`, `architecture.md`, `i18n.md`, `ai-settings.md`
- Règles et skills agent : `AGENTS.md`, `.cursor/rules/`, `.cursor/skills/`

Pour ajouter une langue, enregistrez-la dans `packages/shared/src/locale-registry.ts`, puis ajoutez le JSON d’interface, les chaînes système, les textes de présentation et `docs/{locale}/`. Quand vous ajoutez une page de documentation, mettez aussi à jour `apps/web/src/docs/catalog.ts`.

Lisez [Contribuer](contributing.md) avant d’envoyer un changement.
