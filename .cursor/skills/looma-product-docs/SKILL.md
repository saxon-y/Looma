---
name: looma-product-docs
description: Write or update Looma product docs in zh-CN, en, ja, and fr, and register pages in the docs catalog. Use when the user asks for 产品文档, docs pages, FAQ, billing docs, or changes under docs/.
---

# Looma 产品文档

## 步骤

1. 读现有同主题页面，保持短句和现有标题层级。
2. 同步写四份正文：`docs/zh-CN`、`docs/en`、`docs/ja`、`docs/fr`。
3. 新页面时更新 `apps/web/src/docs/catalog.ts`：`DOC_SLUGS`、`DOC_NAV_KEYS`、`DOC_NAV_GROUPS`。
4. 四语 JSON 补 `docs.nav.{key}`，并在各语言 `index.md` 加链接。
5. 相关页面互相链接，例如工作台、FAQ、分享、自托管。
6. 未上线能力写进「当前状态」，不要写成已经可用。
7. 打开 `/docs/{slug}` 以及 `/en/docs/{slug}`、`/ja/docs/{slug}`、`/fr/docs/{slug}`，确认目录、正文和页间跳转。

## 不要做

- 只改中文、漏掉其他语言
- 新增 slug 却不改 catalog
- 把工程规格 `requirements.md` 当成使用者文档的唯一落点
