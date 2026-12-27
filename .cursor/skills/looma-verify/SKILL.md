---
name: looma-verify
description: Verify Looma changes with shared build, typecheck, tests, and browser flows. Use when finishing a feature, fixing a bug, or after editing web UI, API routes, schema, or product docs.
---

# Looma 验证

按改动范围执行，不要省略已触及的层。

1. 若改了 `packages/shared/src`：`pnpm --filter @looma/shared build`
2. `pnpm check:compliance`
3. `pnpm typecheck`
4. 若改了接口、权限、库表、配额：`pnpm test`
5. 若改了页面、文档、文案：用浏览器打开对应路径，走主流程，并看相关页是否一起更新
6. 文档改动至少打开默认语言和另外一种语言的 `/docs` 页

本地已有 `3000` 服务时复用它。不要为了验证去停掉用户正在用的进程。测试库是 `looma_test`。
