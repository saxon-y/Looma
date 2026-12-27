---
name: looma-i18n
description: Add or change Looma UI strings, error codes, and system copy across zh-CN, en, ja, and fr. Use when editing locale JSON, user-facing labels, API error codes, or default document titles.
---

# Looma 界面多语言

## 步骤

1. 确认语言清单来自 `packages/shared/src/locale-registry.ts`。
2. 界面 key 写入四份 `apps/web/src/i18n/locales/*.json`。
3. 新 API `code` 同步四语 `errors.{code}`。
4. 系统默认标题、副本后缀、示例图文案改 `packages/shared/src/locale.ts`。
5. 组件里用 `t('...')`，错误用 `translateCaughtError`。
6. 用户内容字段不要做翻译。

## 检查

- 四份 JSON 都能 `JSON.parse`
- 切换语言后新文案出现
- 产品路径仍无语言前缀
