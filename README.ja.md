# Looma

[中文](./README.md) | [English](./README.en.md) | 日本語 | [Français](./README.fr.md)

プロダクト、開発、テスト、運用チーム向けの、オープンソースのリアルタイム共同編集キャンバスです。フローチャート、ホワイトボード、各種の標準図を一緒に描き、ノードにコメントしてレビューできます。オンラインで試し、自分たちでホストすることもできます。

[オンラインで試す](https://43-130-52-92.sslip.io/ja) · [ドキュメント](https://43-130-52-92.sslip.io/ja/docs) · [セルフホスト](./docs/ja/self-host.md)

[![Release](https://img.shields.io/github/v/release/saxon-y/Looma?display_name=tag)](https://github.com/saxon-y/Looma/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

![フローチャートとノードコメントがある Looma キャンバス](./docs/assets/canvas.png)

## Looma を選ぶ理由

- **リアルタイムの共同レビュー**：同じ図を同時に編集し、相手のカーソルと選択範囲が見えます。コメントはノードに留め、返信、`@メンション`、未対応 / 解決済みの切り替えができます
- **複数の標準図**：フローチャート、ホワイトボード、スイムレーン図、マインドマップ、組織図、UML、ER 図、BPMN、ガントチャート
- **セルフホスト可能**：Docker Compose でアプリ、MySQL、Redis を起動し、データを自分たちの環境に置けます

画面は簡素に保ち、不要なパネルは閉じたまま、キャンバスを作業の中心にします。リポジトリ：[saxon-y/Looma](https://github.com/saxon-y/Looma)。

## 機能概要

- **ワークスペース**：作成時に図の種類を選択、タイトル検索、「すべて / 自分が作成 / 共有された / ゴミ箱」ビュー
- **キャンバス作図**：フローチャート、ホワイトボード、スイムレーン図、マインドマップ、組織図、UML、ER 図、BPMN、ガントチャート。左ツールバーは種類ごとに並び、直交折れ線、直線、曲線の接続に対応
- **リアルタイム共同編集**：Yjs + Hocuspocus による CRDT 同期。オンラインメンバー、リモートカーソルと選択範囲、レーザーポインター、自分だけの取り消し履歴
- **コメントレビュー**：ノードまたはキャンバス座標へのピン。返信、`@メンション`、未対応 / 解決済みの切り替え
- **共有と権限**：閲覧のみ / コメント可 / 編集可。リンク共有と指定メンバー招待。未ログインのゲストは閲覧のみ
- **書き出しとバージョン**：SVG / PNG / PDF / PPTX / `.looma.json` の読み込みと書き出し、自動スナップショット、名前付きバージョン
- **AI 作図**：スケッチやスクリーンショットをアップロードするか、Markdown / Mermaid / 文章を貼り付けて、選んだ種類の編集可能なベクター図を生成

製品範囲は [requirements.md](./requirements.md)、構成と見た目の規範は [architecture.md](./architecture.md) を参照してください。利用者向け文書は [docs/ja](./docs/ja/index.md) です。参加方法は [CONTRIBUTING.ja.md](./CONTRIBUTING.ja.md) を見てください。

## 技術スタック

| 層 | 選定 |
| --- | --- |
| フロントエンド | React 19、TypeScript、Vite 6、React Flow、Tailwind CSS、Radix UI、Zustand |
| 共同編集 | Yjs、`@hocuspocus/provider`、`y-indexeddb` |
| バックエンド | Fastify 5、Hocuspocus、Drizzle ORM、MySQL |
| 開発基盤 | pnpm workspace、Vitest、Docker |

開発時も本番時も、同じプロセスが `3000` 番ポートで待ち受けます。HTTP API、WebSocket（`/ws`）、フロントエンドは 1 つの入口を共有します。

## ディレクトリ構成

```text
looma/
├── apps/
│   ├── web/                 # React フロントエンド
│   └── server/              # Fastify + Hocuspocus バックエンド
├── packages/
│   └── shared/              # 共有型、検証、権限、SVG 直列化
├── docs/                    # 多言語の製品ドキュメント
├── drizzle/                 # データベース移行
├── architecture.md
├── requirements.md
├── i18n.md
├── AGENTS.md                # Agent 規則と skill の入口
├── CONTRIBUTING.md          # 貢献者向け案内
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## 必要な環境

- Node.js 22+
- pnpm 11（リポジトリは `packageManager`: `pnpm@11.25.0` を宣言）
- MySQL 8 または互換データベース

pnpm を有効化：

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
```

## クイックスタート

1. 依存関係を入れる

```bash
pnpm install
```

2. 環境変数を設定する

```bash
cp .env.example .env
```

少なくとも `DATABASE_URL` を記入します。ローカル開発では次を使えます。

```bash
DATABASE_URL=mysql://root:password@127.0.0.1:3306/looma
```

3. データベース移行を実行する

```bash
pnpm db:migrate
```

4. 開発サーバーを起動する

```bash
pnpm dev
```

紹介ページは [http://localhost:3000](http://localhost:3000)、ワークスペースは [http://localhost:3000/app](http://localhost:3000/app)、日本語ドキュメントは [http://localhost:3000/ja/docs](http://localhost:3000/ja/docs) です。メールの確認コードで登録またはログインできます。Google OAuth を設定すると Gmail 認可も使えます。共有リンクのゲストは閲覧のみです。ローカルで SMTP が未設定の場合、API は開発用コードを返します。

## 環境変数

| 変数 | 必須 | 説明 |
| --- | --- | --- |
| `DATABASE_URL` | はい | MySQL 接続文字列 |
| `PORT` | いいえ | サービスポート。既定は `3000` |
| `HOST` | いいえ | 待ち受けアドレス。既定は `0.0.0.0` |
| `MANUS_JWT_SECRET` | 本番推奨 | ゲスト JWT とローカル開発用秘密鍵。未設定時は開発用既定値 |
| `AUTH_PEPPER` | 本番推奨 | 確認コードとセッションハッシュのペッパー。未設定時は `MANUS_JWT_SECRET` にフォールバック |
| `GOOGLE_CLIENT_ID` | いいえ | Google OAuth クライアント ID。Gmail 認可に必要 |
| `GOOGLE_CLIENT_SECRET` | いいえ | Google OAuth クライアントシークレット。Gmail 認可に必要 |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | 本番推奨 | メール確認コードの送信 |
| `SMTP_PROXY` | いいえ | 送信プロキシ。本機から Gmail / Google へ直接届かず、システムプロキシが使える場合に記入。例：`http://127.0.0.1:7897`。本番は本機のシステムプロキシを自動では読みません |
| `LOOMA_DEV_OTP` | いいえ | 非本番で `1` にすると開発用コードを返す |
| `OWNER_NAME` | いいえ | ユーザー初回同期時の既定表示名 |
| `REDIS_URL` | いいえ | Redis URL。設定するとセッションキャッシュ、分散レート制限、メール / 画像認識の BullMQ キューが有効になる |

画像認識モデルはログイン後の「設定 → AI モデル」で構成します。Manus ゲートウェイの環境変数は使いません。

## よく使うスクリプト

| コマンド | 説明 |
| --- | --- |
| `pnpm dev` | 開発サーバーを起動（API + フロントエンド HMR） |
| `pnpm build` | shared、web、server をビルド |
| `pnpm start` | ビルド済みサービスを本番モードで起動 |
| `pnpm typecheck` | リポジトリ全体の TypeScript 検査 |
| `pnpm test` | Vitest テストを実行 |
| `pnpm check:compliance` | 4 言語の文言、文書ページ、移行ファイルが揃っているか確認 |
| `pnpm db:generate` | schema から移行を生成 |
| `pnpm db:migrate` | データベース移行を適用 |

結合テストには利用可能な `DATABASE_URL` が必要です。

## 本番デプロイ

アプリ、MySQL、Redis を Docker Compose で同時に起動する方法を推奨します。

```bash
cp .env.example .env
docker compose up --build -d
```

[http://localhost:3000](http://localhost:3000) を開きます。アプリコンテナは起動時にデータベース移行を実行します。`GET /api/health` でサービス、データベース、Redis の状態を確認できます。Redis を設定すると、確認メールと AI 画像認識は BullMQ キューで非同期処理されます。

よく使うコマンド：

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` は MySQL のボリュームを残します。データを消す場合は `docker compose down -v` を使います。

本番では `.env` に十分強い `MANUS_JWT_SECRET`、`AUTH_PEPPER`、`MYSQL_ROOT_PASSWORD`、`MYSQL_PASSWORD` を設定し、SMTP も構成してください。Gmail 認可を使う場合は Google OAuth クライアントを記入し、コールバック URL を `https://あなたのドメイン/api/oauth/google/callback` にします。ホスト側ポートは `LOOMA_PORT` で変更できます。

ローカルでビルドして起動する場合（MySQL が必要）：

```bash
pnpm build
pnpm db:migrate
pnpm start
```

バージョン公開後は、GitHub がビルドしたイメージを取得できます。最初の公開が終わるまでは、ローカルビルドを使ってください。

```bash
docker pull ghcr.io/saxon-y/looma:0.0.1
```

アプリイメージだけをビルドし、外部データベースへ接続する場合：

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

## ライセンス

このプロジェクトは [MIT License](./LICENSE) で公開しています。参加方法は [CONTRIBUTING.ja.md](./CONTRIBUTING.ja.md) を見てください。
