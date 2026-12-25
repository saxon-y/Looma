# Looma

Looma 是一款 Web 端多人实时协同流程图与评论评审工具，面向产品、研发、测试和运营团队。界面保持朴素、简约，默认收起非必要面板，让画布成为工作重心。

仓库地址：[saxon-y/Looma](https://github.com/saxon-y/Looma)

## 功能概览

- **工作台**：新建空白流程图、标题检索，以及全部文档 / 我创建的 / 与我共享 / 回收站视图
- **流程图绘制**：开始/结束、流程、判断、输入输出、子流程、文本、分组容器等标准图元，支持正交折线、直线与曲线连线
- **实时协同**：基于 Yjs + Hocuspocus 的 CRDT 同步，显示在线成员、远端光标与选区，并提供仅作用于本端的撤销栈
- **评论评审**：节点锚定或画布坐标图钉，支持回复、`@提及`、待处理 / 已解决流转
- **分享权限**：仅查看 / 可评论 / 可编辑，支持链接分享、指定成员邀请与免登录访客协作
- **导出与版本**：SVG / PNG / `.looma.json` 导入导出，自动快照与手动命名版本
- **识图建图**：上传草图或截图，由多模态模型还原为可编辑矢量流程图

更完整的产品边界见 [requirements.md](./requirements.md)，架构与视觉规范见 [architecture.md](./architecture.md)。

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
├── architecture.md
├── requirements.md
├── Dockerfile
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

浏览器打开 [http://localhost:3000](http://localhost:3000)。未配置 Manus OAuth 时，可通过访客昵称进入工作台。

## 环境变量

| 变量 | 必需 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 是 | MySQL 连接串 |
| `PORT` | 否 | 服务端口，默认 `3000` |
| `HOST` | 否 | 监听地址，默认 `0.0.0.0` |
| `MANUS_JWT_SECRET` | 生产建议 | 会话 JWT 密钥；本地未设置时使用开发默认值 |
| `MANUS_PROJECT_ID` | 否 | Manus 项目 ID，登录流程需要 |
| `MANUS_OAUTH_PORTAL_URL` | 否 | Manus OAuth 门户地址 |
| `MANUS_OAUTH_API_URL` | 否 | Manus OAuth API 地址 |
| `MANUS_API_URL` | 否 | 多模态识图接口地址 |
| `MANUS_API_KEY` | 否 | 多模态识图接口密钥 |
| `OWNER_NAME` | 否 | 首次同步用户时的默认显示名 |

`BUILT_IN_FORGE_API_URL` / `BUILT_IN_FORGE_API_KEY` 可作为识图接口的备用配置。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动开发服务（API + 前端热更新） |
| `pnpm build` | 构建 shared、web、server |
| `pnpm start` | 以生产模式启动已构建服务 |
| `pnpm typecheck` | 全仓 TypeScript 检查 |
| `pnpm test` | 运行 Vitest 测试 |
| `pnpm db:generate` | 根据 schema 生成迁移 |
| `pnpm db:migrate` | 应用数据库迁移 |

集成测试需要可用的 `DATABASE_URL`。

## 生产部署

本地构建并启动：

```bash
pnpm build
pnpm db:migrate
pnpm start
```

使用 Docker：

```bash
docker build -t looma .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='mysql://user:password@host:3306/looma' \
  -e MANUS_JWT_SECRET='replace-with-a-long-random-secret' \
  looma
```

容器启动后可通过 `GET /api/health` 检查服务与数据库状态。生产环境请设置足够强度的 `MANUS_JWT_SECRET`，并按需配置 OAuth 与识图相关变量。

## 许可证

本项目基于 [MIT License](./LICENSE) 开源。
