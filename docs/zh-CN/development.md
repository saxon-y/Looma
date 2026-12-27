# 本地开发

## 环境要求

- Node.js 22+
- pnpm 11（仓库声明 `pnpm@11.25.0`）
- MySQL 8 或兼容数据库

```bash
corepack enable
corepack prepare pnpm@11.25.0 --activate
pnpm install
cp .env.example .env
```

至少填写 `DATABASE_URL`，然后执行：

```bash
pnpm db:migrate
pnpm dev
```

开发态与生产态都由同一进程监听 `3000` 端口。HTTP API、WebSocket（`/ws`）和前端页面共用一个入口。介绍页是 `/`，工作台是 `/app`，文档是 `/docs`。

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动开发服务 |
| `pnpm build` | 构建 shared、web、server |
| `pnpm start` | 以生产模式启动已构建服务 |
| `pnpm typecheck` | 全仓 TypeScript 检查 |
| `pnpm test` | 运行 Vitest 测试 |
| `pnpm check:compliance` | 检查四语文案、文档页和迁移文件是否齐全 |

## 文档与多语言

- 产品界面文案：`apps/web/src/i18n/locales/`
- 官网与文档路径语言：默认语言无前缀，其他语言使用 `/en`、`/ja`、`/fr`
- 产品文档源文件：`docs/{locale}/`
- 工程规格：`requirements.md`、`architecture.md`、`i18n.md`、`ai-settings.md`
- Agent 规则与 skill：`AGENTS.md`、`.cursor/rules/`、`.cursor/skills/`

新增语言时，先在 `packages/shared/src/locale-registry.ts` 登记，再补齐界面 JSON、系统文案、官网文案和 `docs/{locale}/`。新增文档页时，同步更新 `apps/web/src/docs/catalog.ts`。

提交变更前请阅读 [参与贡献](contributing.md)。
