# Looma Agent 指南

改代码前先读本文件。细则在 `.cursor/rules/`，多步骤流程在 `.cursor/skills/`。

## 事实来源

| 内容 | 文件 |
| --- | --- |
| 产品边界 | `requirements.md` |
| 架构与视觉 | `architecture.md` |
| 多语言 | `i18n.md` |
| AI 模型设置 | `ai-settings.md` |
| 使用者文档 | `docs/zh-CN/`，运行时 `/docs` |
| 套餐与配额 | `docs/zh-CN/billing.md` |
| 贡献流程 | `CONTRIBUTING.md`、`docs/zh-CN/contributing.md` |
| 版本发布 | `.github/workflows/release.yml`、`CHANGELOG.md`。推送 `vX.Y.Z` 标签后自动发版、构建 `ghcr.io/saxon-y/looma` 并部署托管站点 |

产品文档给人看。Agent 以本文件、规则和 skill 为准，不要只改 README。

## 规则

- `project.mdc`：仓库结构、共享包、验证
- `i18n.mdc`：四语文案与路径
- `product-docs.mdc`：文档页、目录、四语正文
- `ui-visual.mdc`：朴素视觉
- `ui-tabs.mdc`：Tab 用下划线
- `api-errors.mdc`：稳定错误码
- `billing-workspace.mdc`：个人 / 企业空间与配额
- `tests.mdc`：测试库与表清理

## Skills

- 改产品文档：`looma-product-docs`
- 补界面文案：`looma-i18n`
- 改套餐、组织、空间：`looma-billing`
- 改 `@looma/shared`：`looma-shared-change`
- 收尾验证：`looma-verify`

## 常用命令

```bash
pnpm --filter @looma/shared build
pnpm check:compliance
pnpm typecheck
pnpm test
pnpm db:migrate
pnpm dev
```

开发与生产都走 `3000`。介绍页 `/`，工作台 `/app`，企业空间 `/app/o/:orgId`，文档 `/docs`。
