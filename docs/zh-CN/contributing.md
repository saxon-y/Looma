# 参与贡献

欢迎改进 Looma。提交前先阅读 [本地开发](development.md)、[产品边界](https://github.com/saxon-y/Looma/blob/main/requirements.md) 和 [视觉规范](https://github.com/saxon-y/Looma/blob/main/architecture.md)。

仓库地址：[saxon-y/Looma](https://github.com/saxon-y/Looma)。根目录也有 [CONTRIBUTING.md](https://github.com/saxon-y/Looma/blob/main/CONTRIBUTING.md)。

## 可以参与的方式

- 报告缺陷或提出改进
- 修正文档、翻译和示例
- 提交代码、测试或部署说明

先开 Issue 说明问题和范围，再提交 Pull Request。小修正可以直接提 PR。新建 Issue 时请选择缺陷报告、功能建议或文档模板。

## 报告问题

Issue 里请写清：

- 期望行为和实际行为
- 复现步骤
- 浏览器、部署方式和相关配置
- 截图或接口返回（去掉密钥、验证码和个人数据）

安全问题不要公开贴出利用细节，先通过仓库联系维护者。

## 本地准备

按 [本地开发](development.md) 安装依赖、迁移数据库并启动 `pnpm dev`。默认地址是 `http://localhost:3000`。

提交前至少执行：

```bash
pnpm check:compliance
pnpm typecheck
pnpm test
```

Pull Request 会由 GitHub Actions 再跑一遍合规检查、类型检查和测试。`main` 合并前应要求该检查通过。

改了 `packages/shared/src` 时，先执行 `pnpm --filter @looma/shared build`。界面改动请在浏览器里走通主路径。

## 提交变更

1. 从最新 `main` 拉出分支
2. 一次 PR 只做一件事
3. 说明改了什么、为什么改、如何验证
4. 不要提交 `.env`、密钥、验证码或个人数据

提交说明用完整句子，写清目的。例如：`Fix guest share links so signed-out visitors can only view.`

## 改动时一起更新

| 改动 | 同时更新 |
| --- | --- |
| 界面文案或错误码 | `apps/web/src/i18n/locales/` 的 `zh-CN`、`en`、`ja`、`fr` |
| 产品文档 | `docs/{locale}/` 四语正文；新页面还要改 `apps/web/src/docs/catalog.ts` |
| 共享类型或路径 | `packages/shared`，并重新 build |
| 数据库结构 | `apps/server/src/db/schema.ts` 与 `drizzle/` 迁移 |
| 接口行为 | 对应测试；新表加入测试清理列表 |

用户写入的节点文字、评论和标题保持原文，不要做成随界面语言改写。

## 产品边界

Looma 保持朴素画布：标准流程图、轻量架构图和评论评审。不要引入与 [requirements.md](https://github.com/saxon-y/Looma/blob/main/requirements.md) 冲突的重装饰、自由笔刷体系或无关模块。

Tab 菜单使用下划线高亮。辅助面板默认收起。产品应用路径保持 `/app`、`/login`、`/canvas/:id?shareToken=`。

套餐与空间规则见 [套餐与配额](billing.md)。在线支付和硬上限尚未作为已上线能力写入文档。

## 行为约定

讨论问题和代码时保持具体、尊重对方。维护者可以拒绝超出当前范围、缺少验证或无法维护的改动。

参与本项目即表示你同意以 [MIT License](https://github.com/saxon-y/Looma/blob/main/LICENSE) 提供贡献。

## 发布版本

维护者先把 `package.json` 版本改成要发布的 `X.Y.Z` 并提交到 `main`，再打 `vX.Y.Z` 标签并推送。推送标签后，GitHub 会自动跑检查和测试，在 [Releases](https://github.com/saxon-y/Looma/releases) 写出说明，构建应用镜像并推到 `ghcr.io/saxon-y/looma`，然后部署到托管站点。正式发布会带上版本号和 `latest`；预发布只带版本号。

```bash
git tag v0.0.1
git push origin v0.0.1
```

镜像用法见 [自托管部署](self-host.md)。
