# 自托管部署

## Docker Compose

推荐同时启动应用、MySQL 与 Redis：

```bash
cp .env.example .env
docker compose up --build -d
```

浏览器打开 [http://localhost:3000](http://localhost:3000)。容器启动时会自动执行数据库迁移。可用 `GET /api/health` 检查服务、数据库与 Redis 状态。

常用命令：

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` 会保留 MySQL 数据卷。如需清空数据，使用 `docker compose down -v`。

## 必要配置

生产环境请在 `.env` 中设置足够强度的 `MANUS_JWT_SECRET`、`AUTH_PEPPER`、`MYSQL_ROOT_PASSWORD` 与 `MYSQL_PASSWORD`，并配置 SMTP。若要启用 Gmail 授权，还需填写 Google OAuth 客户端，并把回调地址设为 `https://你的域名/api/oauth/google/callback`。

宿主机端口可通过 `LOOMA_PORT` 调整。识图模型在登录后的「设置 → AI 模型」中配置，不通过环境变量接入。

## 仅构建应用镜像

若数据库由外部提供：

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

完整变量说明见仓库根目录 [README](https://github.com/saxon-y/Looma)。
