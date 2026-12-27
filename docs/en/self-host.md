# Self-hosting

## Docker Compose

The recommended setup starts the app, MySQL, and Redis together:

```bash
cp .env.example .env
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000). The app container runs database migrations on start. Use `GET /api/health` to check the service, database, and Redis.

Useful commands:

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` keeps the MySQL volume. To wipe data, use `docker compose down -v`.

## Required settings

In production, set strong values for `MANUS_JWT_SECRET`, `AUTH_PEPPER`, `MYSQL_ROOT_PASSWORD`, and `MYSQL_PASSWORD`, and configure SMTP. To enable Gmail sign-in, fill in the Google OAuth client and set the callback URL to `https://your-domain/api/oauth/google/callback`.

The host port can be changed with `LOOMA_PORT`. Diagram models are configured after sign-in in **Settings → AI models**, not through environment variables.

A self-hosted site does not enable online checkout by default, and does not enforce the hosted document or AI limits. See [Plans and quotas](billing.md) for the plan split.

## Use a published image

After a version is published, GitHub builds the app image. Until the first release finishes, keep using the local build above.

```bash
docker pull ghcr.io/saxon-y/looma:0.0.1
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  ghcr.io/saxon-y/looma:0.0.1
```

A stable release also updates `ghcr.io/saxon-y/looma:latest`. Replace the tag with the version you want.

## App image only

If the database is provided separately, you can also build locally:

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

See the repository [README](https://github.com/saxon-y/Looma) for the full variable list.
