# Looma

[中文](./README.md) | English | [日本語](./README.ja.md) | [Français](./README.fr.md)

An open-source real-time collaborative canvas for product, engineering, QA, and operations teams. Draw flowcharts, whiteboards, and other standard diagrams together, then review nodes with comments. Try it online, or self-host it.

[Live demo](https://43-130-52-92.sslip.io/en) · [Docs](https://43-130-52-92.sslip.io/en/docs) · [Self-host](./docs/en/self-host.md)

[![Release](https://img.shields.io/github/v/release/saxon-y/Looma?display_name=tag)](https://github.com/saxon-y/Looma/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

![Looma canvas with a flowchart and a node comment](./docs/assets/canvas.png)

## Why Looma

- **Live review**: edit the same diagram together, see remote cursors and selections, and pin comments on nodes with replies, `@mentions`, and open / resolved flow
- **Standard diagram types**: flowchart, whiteboard, swimlane, mind map, organization chart, UML, ER, BPMN, and Gantt
- **Self-hostable**: start the app, MySQL, and Redis with Docker Compose, and keep data in your own environment

The interface stays plain, and extra panels stay closed so the canvas remains the focus. Repository: [saxon-y/Looma](https://github.com/saxon-y/Looma).

## Features

- **Workspace**: choose a diagram type when creating, search by title, and switch among all documents / created by me / shared with me / trash
- **Canvas drawing**: flowchart, whiteboard, swimlane, mind map, organization chart, UML, ER, BPMN, and Gantt; the left toolbar follows the type, with orthogonal, straight, and curved connectors
- **Live collaboration**: CRDT sync with Yjs + Hocuspocus, online members, remote cursors and selections, a laser pointer, and a local-only undo stack
- **Review comments**: pins on a node or a canvas coordinate, with replies, `@mentions`, and open / resolved flow
- **Sharing and roles**: view / comment / edit, link sharing, and named invites; signed-out guests can only view
- **Export and versions**: SVG / PNG / PDF / PPTX / `.looma.json` import and export, automatic snapshots, and named versions
- **AI diagram**: upload a sketch or screenshot, or paste Markdown / Mermaid / a text description, to generate an editable vector diagram of the selected type

See [requirements.md](./requirements.md) for product scope and [architecture.md](./architecture.md) for architecture and visual rules. User docs are in [docs/en](./docs/en/index.md). To contribute, read [CONTRIBUTING.en.md](./CONTRIBUTING.en.md).

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 6, React Flow, Tailwind CSS, Radix UI, Zustand |
| Collaboration | Yjs, `@hocuspocus/provider`, `y-indexeddb` |
| Backend | Fastify 5, Hocuspocus, Drizzle ORM, MySQL |
| Tooling | pnpm workspace, Vitest, Docker |

Development and production both listen on port `3000`. HTTP API, WebSocket (`/ws`), and the frontend share one entry.

## Layout

```text
looma/
├── apps/
│   ├── web/                 # React frontend
│   └── server/              # Fastify + Hocuspocus backend
├── packages/
│   └── shared/              # Shared types, validation, permissions, SVG serialization
├── docs/                    # Multilingual product docs
├── drizzle/                 # Database migrations
├── architecture.md
├── requirements.md
├── i18n.md
├── AGENTS.md                # Agent rules and skills entry
├── CONTRIBUTING.md          # Contributor guide
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## Requirements

- Node.js 22+
- pnpm 11 (the repo declares `packageManager`: `pnpm@11.25.0`)
- MySQL 8 or a compatible database

Enable pnpm:

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
```

## Quick start

1. Install dependencies

```bash
pnpm install
```

2. Configure environment variables

```bash
cp .env.example .env
```

Fill in at least `DATABASE_URL`. For local development you can use:

```bash
DATABASE_URL=mysql://root:password@127.0.0.1:3306/looma
```

3. Run database migrations

```bash
pnpm db:migrate
```

4. Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) for the introduction page, [http://localhost:3000/app](http://localhost:3000/app) for the workspace, and [http://localhost:3000/en/docs](http://localhost:3000/en/docs) for English docs. Sign up or sign in with an email code; Gmail authorization works after Google OAuth is configured. Guests on a share link can only view. If SMTP is not configured locally, the API returns a development code.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | MySQL connection string |
| `PORT` | No | Service port, default `3000` |
| `HOST` | No | Listen address, default `0.0.0.0` |
| `MANUS_JWT_SECRET` | Recommended in production | Guest JWT and local development secret; a development default is used locally if unset |
| `AUTH_PEPPER` | Recommended in production | Pepper for verification codes and session hashes; falls back to `MANUS_JWT_SECRET` if unset |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID, required for Gmail authorization |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret, required for Gmail authorization |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | Recommended in production | Send email verification codes |
| `SMTP_PROXY` | No | Outbound proxy. Use this when the machine cannot reach Gmail / Google directly but a system proxy works, for example `http://127.0.0.1:7897`. Production does not read the local system proxy automatically |
| `LOOMA_DEV_OTP` | No | Set to `1` outside production to return a development code |
| `OWNER_NAME` | No | Default display name when a user is first synced |
| `REDIS_URL` | No | Redis URL; enables session cache, distributed rate limits, and BullMQ queues for mail / sketch jobs |

Sketch models are configured in Settings → AI models after sign-in. They are no longer provided through Manus gateway environment variables.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the development server (API + frontend HMR) |
| `pnpm build` | Build shared, web, and server |
| `pnpm start` | Start the built services in production mode |
| `pnpm typecheck` | Type-check the whole repo |
| `pnpm test` | Run Vitest tests |
| `pnpm check:compliance` | Check that locale strings, docs pages, and migrations are complete |
| `pnpm db:generate` | Generate migrations from the schema |
| `pnpm db:migrate` | Apply database migrations |

Integration tests need a working `DATABASE_URL`.

## Production

The recommended setup starts the app, MySQL, and Redis with Docker Compose:

```bash
cp .env.example .env
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000). The app container runs database migrations on start. Use `GET /api/health` to check the service, database, and Redis. With Redis configured, verification mail and AI sketch jobs go through BullMQ.

Useful commands:

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` keeps the MySQL volume. To wipe data, use `docker compose down -v`.

In production, set strong values for `MANUS_JWT_SECRET`, `AUTH_PEPPER`, `MYSQL_ROOT_PASSWORD`, and `MYSQL_PASSWORD` in `.env`, and configure SMTP. To enable Gmail sign-in, fill in the Google OAuth client and set the callback URL to `https://your-domain/api/oauth/google/callback`. The host port can be changed with `LOOMA_PORT`.

Build and start locally (MySQL required):

```bash
pnpm build
pnpm db:migrate
pnpm start
```

After a version is published, you can pull the image built by GitHub. Until the first release finishes, keep building locally.

```bash
docker pull ghcr.io/saxon-y/looma:0.0.1
```

Build only the app image and connect to an external database:

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

## License

This project is open source under the [MIT License](./LICENSE). See [CONTRIBUTING.en.md](./CONTRIBUTING.en.md) to contribute.
