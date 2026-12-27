# コントリビューション

Looma の改善に協力いただきありがとうございます。始める前に [ローカル開発](development.md)、[製品範囲](https://github.com/saxon-y/Looma/blob/main/requirements.md)、[ビジュアル方針](https://github.com/saxon-y/Looma/blob/main/architecture.md) を読んでください。

リポジトリ：[saxon-y/Looma](https://github.com/saxon-y/Looma)。ルートにも [CONTRIBUTING.md](https://github.com/saxon-y/Looma/blob/main/CONTRIBUTING.md) があります。

## 参加のしかた

- 不具合の報告や改善提案
- ドキュメント、翻訳、サンプルの修正
- コード、テスト、デプロイ説明の追加

先に Issue で問題と範囲を書き、そのあと Pull Request を送ります。小さな修正は直接 PR でも構いません。Issue を作るときは、不具合、機能、ドキュメントのテンプレートを選んでください。

## 問題を報告する

Issue には次を書いてください。

- 期待する動作と実際の動作
- 再現手順
- ブラウザ、デプロイ方法、関係する設定
- スクリーンショットや API 応答。秘密情報、確認コード、個人データは除く

セキュリティ問題の悪用手順は公開しないでください。先にリポジトリ経由でメンテナへ連絡してください。

## ローカル準備

[ローカル開発](development.md) に従い、依存関係の導入、データベース移行、`pnpm dev` を行います。既定のアドレスは `http://localhost:3000` です。

提出前に、少なくとも次を実行します。

```bash
pnpm check:compliance
pnpm typecheck
pnpm test
```

Pull Request では GitHub Actions が同じ準拠確認、型検査、テストを再実行します。`main` へのマージでは、この検査の成功を必須にしてください。

`packages/shared/src` を変えた場合は、先に `pnpm --filter @looma/shared build` を実行します。画面を変えた場合は、ブラウザで主要な流れを確認してください。

## 変更を出す

1. 最新の `main` からブランチを切る
2. 1 つの PR では 1 つの変更だけを扱う
3. 何を、なぜ変え、どう確認したかを書く
4. `.env`、秘密情報、確認コード、個人データをコミットしない

コミットメッセージは目的が分かる完全な文にします。例：`Fix guest share links so signed-out visitors can only view.`

## 変更と一緒に更新するもの

| 変更 | 一緒に更新するもの |
| --- | --- |
| UI 文言やエラーコード | `apps/web/src/i18n/locales/` の `zh-CN`、`en`、`ja`、`fr` |
| 製品ドキュメント | `docs/{locale}/` の 4 言語。新しいページは `apps/web/src/docs/catalog.ts` も更新 |
| 共有型やパス | `packages/shared` を直し、再ビルド |
| データベース構造 | `apps/server/src/db/schema.ts` と `drizzle/` の移行 |
| API の動作 | 対応するテスト。新しい表はテストの掃除対象へ追加 |

ユーザーが書いたノード文字、コメント、タイトルは作者の言語のまま残します。

## 製品範囲

Looma は標準フローチャート、軽い構成図、コメントレビューのための簡素なキャンバスです。[requirements.md](https://github.com/saxon-y/Looma/blob/main/requirements.md) と衝突する重い装飾、自由描画ブラシ、無関係なモジュールは入れないでください。

タブは下線で強調します。補助パネルは既定で閉じます。製品パスは `/app`、`/login`、`/canvas/:id?shareToken=` のままです。

プランとスペースの規則は [プランと利用枠](billing.md) を見てください。オンライン決済と硬い上限は、稼働中の機能としては書いていません。

## 行動について

議論は具体的に、相手を尊重して行ってください。現在の範囲を外れる変更、確認不足の変更、保守しにくい変更は、メンテナが受け取らないことがあります。

参加することで、貢献内容を [MIT License](https://github.com/saxon-y/Looma/blob/main/LICENSE) で提供することに同意したものとします。

## バージョンを公開する

メンテナは先に `package.json` のバージョンを公開する `X.Y.Z` に合わせて `main` へコミットし、そのあと `vX.Y.Z` タグを付けて push します。タグを push すると、GitHub が検査とテストを実行し、[Releases](https://github.com/saxon-y/Looma/releases) に説明を書き、アプリイメージをビルドして `ghcr.io/saxon-y/looma` へ送り、ホスト中のサイトへ配備します。正式公開はバージョン番号と `latest` を付け、プレリリースはバージョン番号だけを付けます。

```bash
git tag v0.0.1
git push origin v0.0.1
```

イメージの使い方は [セルフホスト](self-host.md) を見てください。
