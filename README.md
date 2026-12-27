# Looma

中文 | [English](./README.en.md) | [日本語](./README.ja.md) | [Français](./README.fr.md)

Looma 是一款 Web 端多人实时协同画布，面向产品、研发、测试和运营团队。可以一起画标准流程图、补便签和草图，并在节点上评论评审。界面保持朴素、简约，默认收起非必要面板，让画布成为工作重心。

仓库地址：[saxon-y/Looma](https://github.com/saxon-y/Looma)

[![Release](https://img.shields.io/github/v/release/saxon-y/Looma?display_name=tag)](https://github.com/saxon-y/Looma/releases)

站点介绍页在 `/`，工作台在 `/app`。产品文档见 [`docs/zh-CN`](./docs/zh-CN/index.md)，部署后也可打开 `/docs`。

## 功能概览

- **工作台**：新建空白流程图、标题检索，以及全部文档 / 我创建的 / 与我共享 / 回收站视图
- **画布绘制**：标准流程图图元，以及椭圆、便签、直线、手绘、图片、网页嵌入和图形库；支持正交折线、直线与曲线连线
- **实时协同**：基于 Yjs + Hocuspocus 的 CRDT 同步，显示在线成员、远端光标与选区，激光笔讲解，并提供仅作用于本端的撤销栈
- **评论评审**：节点锚定或画布坐标图钉，支持回复、`@提及`、待处理 / 已解决流转
- **分享权限**：仅查看 / 可评论 / 可编辑，支持链接分享、指定成员邀请；免登录访客只能查看
- **导出与版本**：SVG / PNG / PDF / PPTX / `.looma.json` 导入导出，自动快照与手动命名版本
- **AI 建图**：上传草图或截图，或粘贴 Markdown / Mermaid / 文字描述，生成可编辑矢量流程图

更完整的产品边界见 [requirements.md](./requirements.md)，架构与视觉规范见 [architecture.md](./architecture.md)。使用者文档见 [docs/zh-CN](./docs/zh-CN/index.md)。参与改进见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 技术栈

| 层级 | 选型 |
| --- | --- |
| 前端 | React 19、TypeScript、Vite 6、React Flow、Tailwind CSS、Radix UI、Zustand |
| 协同 | Yjs、`@hocuspocus/provider`、`y-indexeddb` |
| 后端 | Fastify 5、Hocuspocus、Drizzle ORM、MySQL |
| 工程 | pnpm workspace、Vitest、Docker |

开发态与生产态都由同一进程监听 `3000` 端口：HTTP API、WebSocket（`/ws`）和前端页面共用一个入口。

## 目录结构

```text
looma/
├── apps/
│   ├── web/                 # React 前端
│   └── server/              # Fastify + Hocuspocus 后端
├── packages/
│   └── shared/              # 共享类型、校验、权限与 SVG 序列化
├── drizzle/                 # 数据库迁移
├── docs/                    # 多语言产品文档
├── architecture.md
├── requirements.md
├── i18n.md
├── AGENTS.md                # Agent 规则与 skill 入口
├── CONTRIBUTING.md          # 贡献者参与说明
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## 环境要求

- Node.js 22+
- pnpm 11（仓库已声明 `packageManager`: `pnpm@11.25.0`）
- MySQL 8 或兼容数据库

启用 pnpm：

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
```

## 快速开始

1. 安装依赖

```bash
pnpm install
```

2. 配置环境变量

```bash
cp .env.example .env
```

至少填写 `DATABASE_URL`。本地开发可使用：

```bash
DATABASE_URL=mysql://root:password@127.0.0.1:3306/looma
```

3. 执行数据库迁移

```bash
pnpm db:migrate
```

4. 启动开发服务

```bash
pnpm dev
```

浏览器打开 [http://localhost:3000](http://localhost:3000) 查看介绍页，工作台地址是 [http://localhost:3000/app](http://localhost:3000/app)，文档地址是 [http://localhost:3000/docs](http://localhost:3000/docs)。使用邮箱验证码注册或登录；配置 Google OAuth 后也可直接用 Gmail 授权。分享链接上的访客只能查看。本地未配置 SMTP 时，接口会返回开发验证码。

## 环境变量

| 变量 | 必需 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | MySQL 连接串 |
| `PORT` | 否 | 服务端口，默认 `3000` |
| `HOST` | 否 | 监听地址，默认 `0.0.0.0` |
| `MANUS_JWT_SECRET` | 生产建议 | 访客 JWT 与本地开发密钥；本地未设置时使用开发默认值 |
| `AUTH_PEPPER` | 生产建议 | 验证码与会话哈希胡椒；未设置时回退到 `MANUS_JWT_SECRET` |
| `GOOGLE_CLIENT_ID` | 否 | Google OAuth 客户端 ID，Gmail 授权需要 |
| `GOOGLE_CLIENT_SECRET` | 否 | Google OAuth 客户端密钥，Gmail 授权需要 |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `MAIL_FROM` | 生产建议 | 发送邮箱验证码 |
| `SMTP_PROXY` | 否 | 出站代理。本机直连 Gmail / Google 超时、但系统代理可用时填写，例如 `http://127.0.0.1:7897`。生产环境不会自动读取本机系统代理 |
| `LOOMA_DEV_OTP` | 否 | 非生产环境设为 `1` 时直接返回开发验证码 |
| `OWNER_NAME` | 否 | 首次同步用户时的默认显示名 |
| `REDIS_URL` | 否 | Redis 地址；配置后启用会话缓存、分布式限流，以及邮件/识图 BullMQ 队列 |

识图模型在登录后的「设置 → AI 模型」中配置，不再通过环境变量接入 Manus 网关。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动开发服务（API + 前端热更新） |
| `pnpm build` | 构建 shared、web、server |
| `pnpm start` | 以生产模式启动已构建服务 |
| `pnpm typecheck` | 全仓 TypeScript 检查 |
| `pnpm test` | 运行 Vitest 测试 |
| `pnpm check:compliance` | 检查四语文案、文档页和迁移文件是否齐全 |
| `pnpm db:generate` | 根据 schema 生成迁移 |
| `pnpm db:migrate` | 应用数据库迁移 |

集成测试需要可用的 MySQL。`pnpm test` 会把连接改到同主机上的 `looma_test`，并在每个测试文件结束后清空该库。开发库 `looma` 不会被测试写入。创建测试库需要 `MYSQL_ROOT_PASSWORD`，未设置时使用 Docker Compose 默认值。

## 生产部署

推荐使用 Docker Compose 同时启动应用、MySQL 与 Redis：

```bash
cp .env.example .env
docker compose up --build -d
```

浏览器打开 [http://localhost:3000](http://localhost:3000)。应用容器启动时会自动执行数据库迁移。可通过 `GET /api/health` 检查服务、数据库与 Redis 状态。配置 Redis 后，验证码邮件和 AI 识图会进入 BullMQ 队列异步处理。

常用命令：

```bash
docker compose logs -f app
docker compose down
```

`docker compose down` 会保留 MySQL 数据卷。如需清空数据，使用 `docker compose down -v`。

生产环境请在 `.env` 中设置足够强度的 `MANUS_JWT_SECRET`、`AUTH_PEPPER`、`MYSQL_ROOT_PASSWORD` 与 `MYSQL_PASSWORD`，并配置 SMTP。若要启用 Gmail 授权，还需填写 Google OAuth 客户端，并把回调地址设为 `https://你的域名/api/oauth/google/callback`。宿主机端口可通过 `LOOMA_PORT` 调整。

本地构建并启动（需自备 MySQL）：

```bash
pnpm build
pnpm db:migrate
pnpm start
```

版本发布后，可拉取 GitHub 构建的镜像。第一次发布完成前，请继续本地构建。

```bash
docker pull ghcr.io/saxon-y/looma:0.0.1
```

仅构建应用镜像、连接外部数据库时：

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

## 许可证

本项目基于 [MIT License](./LICENSE) 开源。参与方式见 [CONTRIBUTING.md](./CONTRIBUTING.md)。
