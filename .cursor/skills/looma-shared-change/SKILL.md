---
name: looma-shared-change
description: Change @looma/shared types, schemas, billing DTOs, or site paths and rebuild dist before server tests. Use when editing packages/shared or when tests fail because a shared export is undefined.
---

# 修改共享包

`apps/server` 运行时读取 `packages/shared/dist`，不是 `src`。

## 步骤

1. 改 `packages/shared/src`，并从 `packages/shared/src/index.ts` 导出新符号。
2. 运行 `pnpm --filter @looma/shared build`。
3. 再改 web / server 调用方。
4. `pnpm typecheck`。若服务已在跑，确认新导出已进入 dist。
5. 需要时再 `pnpm test`。

若测试报某个 shared 导出 `undefined` 或 `is not iterable`，先重建 shared，再查业务代码。
