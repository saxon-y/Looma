# Local development

## Requirements

- Node.js 22+
- pnpm 11 (the repo declares `pnpm@11.25.0`)
- MySQL 8 or a compatible database

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install
cp .env.example .env
```

Fill in at least `DATABASE_URL`, then run:

```bash
pnpm db:migrate
pnpm dev
```

Development and production both listen on port `3000`. HTTP API, WebSocket (`/ws`), and the frontend share one entry. The introduction page is `/`, the workspace is `/app`, and the docs are `/docs`.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm build` | Build shared, web, and server |
| `pnpm start` | Start the built services in production mode |
| `pnpm typecheck` | Type-check the whole repo |
| `pnpm test` | Run Vitest tests |
| `pnpm check:compliance` | Check that locale strings, docs pages, and migrations are complete |

## Docs and languages

- Product UI copy: `apps/web/src/i18n/locales/`
- Marketing and docs locales: default language has no prefix; other languages use `/en`, `/ja`, and `/fr`
- Product docs source: `docs/{locale}/`
- Engineering specs: `requirements.md`, `architecture.md`, `i18n.md`, `ai-settings.md`
- Agent rules and skills: `AGENTS.md`, `.cursor/rules/`, `.cursor/skills/`

To add a language, register it in `packages/shared/src/locale-registry.ts`, then add UI JSON, system strings, marketing copy, and `docs/{locale}/`. When you add a docs page, also update `apps/web/src/docs/catalog.ts`.

Read [Contributing](contributing.md) before you submit a change.
