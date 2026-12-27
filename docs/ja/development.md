# ローカル開発

## 必要な環境

- Node.js 22+
- pnpm 11（リポジトリは `pnpm@11.25.0` を宣言）
- MySQL 8 または互換データベース

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install
cp .env.example .env
```

少なくとも `DATABASE_URL` を記入してから、次を実行します。

```bash
pnpm db:migrate
pnpm dev
```

開発時も本番時も、同じプロセスが `3000` 番ポートで待ち受けます。HTTP API、WebSocket（`/ws`）、フロントエンドは同じ入口を使います。紹介ページは `/`、ワークスペースは `/app`、ドキュメントは `/docs` です。

## よく使うスクリプト

| コマンド | 説明 |
| --- | --- |
| `pnpm dev` | 開発サーバーを起動 |
| `pnpm build` | shared、web、server をビルド |
| `pnpm start` | ビルド済みサービスを本番モードで起動 |
| `pnpm typecheck` | リポジトリ全体の TypeScript 検査 |
| `pnpm test` | Vitest テストを実行 |
| `pnpm check:compliance` | 4 言語の文言、文書ページ、移行ファイルが揃っているか確認 |

## ドキュメントと多言語

- 製品 UI 文言：`apps/web/src/i18n/locales/`
- 紹介ページとドキュメントの言語：既定言語は接頭辞なし。ほかの言語は `/en`、`/ja`、`/fr`
- 製品ドキュメントのソース：`docs/{locale}/`
- エンジニアリング仕様：`requirements.md`、`architecture.md`、`i18n.md`、`ai-settings.md`
- Agent 規則と skill：`AGENTS.md`、`.cursor/rules/`、`.cursor/skills/`

言語を追加するときは、先に `packages/shared/src/locale-registry.ts` へ登録し、UI JSON、システム文言、紹介ページ文言、`docs/{locale}/` を揃えます。ドキュメントページを増やすときは `apps/web/src/docs/catalog.ts` も更新します。

変更を出す前に [コントリビューション](contributing.md) を読んでください。
