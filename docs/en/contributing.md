# Contributing

Thanks for helping improve Looma. Before you start, read [Local development](development.md), the [product scope](https://github.com/saxon-y/Looma/blob/main/requirements.md), and the [visual guidelines](https://github.com/saxon-y/Looma/blob/main/architecture.md).

Repository: [saxon-y/Looma](https://github.com/saxon-y/Looma). The root also has [CONTRIBUTING.md](https://github.com/saxon-y/Looma/blob/main/CONTRIBUTING.md).

## Ways to help

- Report bugs or suggest improvements
- Fix docs, translations, and examples
- Submit code, tests, or deployment notes

Open an issue first to describe the problem and scope, then send a pull request. Small fixes can go straight to a pull request. When opening an issue, choose the bug, feature, or docs template.

## Report an issue

Please include:

- Expected and actual behavior
- Steps to reproduce
- Browser, deployment method, and relevant config
- Screenshots or API responses, with secrets, codes, and personal data removed

Do not post exploit details for security issues. Contact the maintainers through the repository first.

## Local setup

Follow [Local development](development.md) to install dependencies, migrate the database, and start `pnpm dev`. The default address is `http://localhost:3000`.

Before you submit, run at least:

```bash
pnpm check:compliance
pnpm typecheck
pnpm test
```

A pull request runs the same compliance, typecheck, and test jobs in GitHub Actions. Merging into `main` should require that check to pass.

If you change `packages/shared/src`, run `pnpm --filter @looma/shared build` first. For UI changes, walk the main path in the browser.

## Submit a change

1. Branch from the latest `main`
2. Keep one pull request to one change
3. Say what changed, why, and how you verified it
4. Do not commit `.env`, secrets, codes, or personal data

Write commit messages as complete sentences that state the purpose. For example: `Fix guest share links so signed-out visitors can only view.`

## Update these with your change

| Change | Also update |
| --- | --- |
| UI copy or error codes | `zh-CN`, `en`, `ja`, and `fr` in `apps/web/src/i18n/locales/` |
| Product docs | All four `docs/{locale}/` pages; new pages also need `apps/web/src/docs/catalog.ts` |
| Shared types or paths | `packages/shared`, then rebuild |
| Database schema | `apps/server/src/db/schema.ts` and a `drizzle/` migration |
| API behavior | Matching tests; add new tables to the test cleanup list |

Node text, comments, and titles written by users stay in the author’s language.

## Product scope

Looma stays a plain canvas for standard flowcharts, light architecture diagrams, and review comments. Do not add heavy decoration, a freehand brush system, or unrelated modules that conflict with [requirements.md](https://github.com/saxon-y/Looma/blob/main/requirements.md).

Tab menus use an underline highlight. Extra panels stay closed by default. Product paths stay `/app`, `/login`, and `/canvas/:id?shareToken=`.

Plan and workspace rules are in [Plans and quotas](billing.md). Online checkout and hard limits are not documented as live features.

## Conduct

Keep discussion specific and respectful. Maintainers may decline changes that leave the current scope, skip verification, or are hard to maintain.

By contributing, you agree to provide your work under the [MIT License](https://github.com/saxon-y/Looma/blob/main/LICENSE).

## Publish a version

Maintainers first set the `package.json` version to the `X.Y.Z` they want to publish and commit that to `main`, then create and push the `vX.Y.Z` tag. Pushing the tag makes GitHub run the checks and tests, write the notes on [Releases](https://github.com/saxon-y/Looma/releases), build the app image, push it to `ghcr.io/saxon-y/looma`, and deploy the hosted site. A stable release gets the version tag and `latest`. A prerelease gets only the version tag.

```bash
git tag v0.0.1
git push origin v0.0.1
```

See [Self-hosting](self-host.md) for image usage.
