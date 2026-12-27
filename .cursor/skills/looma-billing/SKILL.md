---
name: looma-billing
description: Change Looma plans, organizations, workspaces, seats, invites, or quota accounting. Use when the user mentions 套餐, 配额, 企业空间, 席位, billing, organization, or workspace switching.
---

# Looma 套餐与空间

先读 `docs/zh-CN/billing.md` 和 `.cursor/rules/billing-workspace.mdc`。

## 不变量

- 身份是个人用户，不自动建空组织。
- 个人套餐只管 `/app`，企业套餐只管对应 `/app/o/:orgId`。
- 用量跟当前空间走。
- 席位不等于文档协作权限。
- 支付和硬上限未要求上线时，继续记账，`limit` 保持 `null`。

## 改动时一起看

- `packages/shared/src/billing.ts`、`schemas.ts`、`site-path.ts`
- `apps/server/src/db/schema.ts`、`services/billing.ts`、`services/organizations.ts`、`services/permissions.ts`
- `apps/server/src/routes/organizations.ts`、`documents.ts`、`ai.ts`
- `apps/web/src/components/WorkspaceSwitcher.tsx`、`pages/OrganizationPage.tsx`、`pages/WorkspacePage.tsx`
- 四语文案、`docs/*/billing.md`、`requirements.md`
- `apps/server/tests/organizations.test.ts`、`test-database.ts`

改完执行 shared build、typecheck、organizations 相关测试，并在浏览器切换个人 / 企业空间。
