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

少なくとも `DATABASE_URL` を記入し、次を実行します。

```bash
pnpm db:migrate
pnpm dev
```

開発時も本番時も、同じプロセスが `3000` 番ポートで待ち受けます。HTTP API、WebSocket（`/ws`）、フロントエンドは 1 つの入口を共有します。

## よく使うスクリプト

| コマンド | 説明 |
| --- | --- |
| `pnpm dev` | 開発サーバーを起動 |
| `pnpm build` | shared、web、server をビルド |
| `pnpm start` | ビルド済みサービスを本番モードで起動 |
| `pnpm typecheck` | リポジトリ全体の TypeScript 検査 |
| `pnpm test` | Vitest テストを実行 |

## ドキュメントと言語

- 製品画面の文言：`apps/web/src/i18n/locales/`
- 紹介ページとドキュメントの言語：既定言語は接頭辞なし、その他は `/en`、`/ja`、`/fr`
- 製品ドキュメントの原稿：`docs/{locale}/`
- 技術仕様：`requirements.md`、`architecture.md`、`i18n.md`、`ai-settings.md`

言語を追加するときは、先に `packages/shared/src/locale-registry.ts` へ登録し、画面 JSON、システム文言、紹介ページ文言、`docs/{locale}/` を揃えます。
