# セルフホスト

## Docker Compose

アプリ、MySQL、Redis をまとめて起動するのが推奨です。

```bash
cp .env.example .env
docker compose up --build -d
```

[http://localhost:3000](http://localhost:3000) を開きます。アプリコンテナは起動時にデータベース移行を実行します。`GET /api/health` でサービス、データベース、Redis の状態を確認できます。

よく使うコマンド：

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` は MySQL のボリュームを残します。データを消す場合は `docker compose down -v` を使います。

## 必要な設定

本番では `.env` に十分強い `MANUS_JWT_SECRET`、`AUTH_PEPPER`、`MYSQL_ROOT_PASSWORD`、`MYSQL_PASSWORD` を設定し、SMTP も構成してください。Gmail ログインを使う場合は Google OAuth クライアントを記入し、コールバック URL を `https://あなたのドメイン/api/oauth/google/callback` にします。

ホスト側ポートは `LOOMA_PORT` で変えられます。作図モデルはログイン後の「設定 → AI モデル」で登録し、環境変数では接続しません。

## アプリイメージだけを使う

データベースを別に用意する場合：

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

変数の一覧はリポジトリの [README](https://github.com/saxon-y/Looma) を参照してください。
