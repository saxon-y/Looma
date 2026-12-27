# Looma 可配置识图模型与设置页规格

## 1. 目标

识图不再写死 `gemini-3.8-flash`，也不再走 Manus / Forge 网关。站点管理员在产品内配置自己的多模态模型；只有至少启用一个模型后，AI 识图才可用。

设置页做成可扩展壳层：左侧子菜单先落地「AI 模型」，并预留后续设置项入口。

## 2. 范围

### 2.1 纳入

- 去掉识图对 `MANUS_API_URL` / `MANUS_API_KEY` / `BUILT_IN_FORGE_*` 的依赖
- 模型名、接口地址、密钥均可配置，支持 Gemini、DeepSeek 与 OpenAI 兼容接口
- 可保存多个模型配置，以卡片列表展示
- 卡片上直接用 Switch 启用 / 停用
- 同时最多启用两个模型：一个主要、一个备用，角色可改
- 主要模型失败或超时后，后端自动降级到备用模型；两个都失败才向用户报错
- 未配置或未启用任何模型时，AI 能力不可用
- 新增设置菜单与设置页，左侧子菜单可继续追加

### 2.2 排除

- 按用户各自保存一套模型（本期为站点级配置）
- 独立的站点管理员角色（本期凡已登录注册用户均可管理设置）
- 文本对话等其他 AI 能力（文本生成流程图已纳入 AI 建图）
- 把语言写入产品路径

## 3. 设置信息架构

### 3.1 入口

- 工作台顶栏：已登录用户可见「设置」
- 画布顶栏：已登录用户可见「设置」
- 访客与未登录用户不展示设置入口

路径：

- `/settings` 重定向到 `/settings/models`
- `/settings/models` 为 AI 模型设置

`/settings` 属于产品路径，语言不进 URL。

### 3.2 子菜单

设置页左侧为子菜单，右侧为当前设置项内容。子菜单由注册表驱动，新增设置项时只追加登记，不改页面骨架。

本期登记：

| id | 路径 | 状态 |
| --- | --- | --- |
| `models` | `/settings/models` | 已实现 |
| `general` | `/settings/general` | 预留，展示「即将推出」 |

后续设置项按同样方式追加 `id`、路径和文案 key。

未登录访问设置页时跳转 `/login?returnTo=...`。

## 4. 模型配置交互

### 4.1 列表

「AI 模型」页以卡片列表展示已保存配置。空状态提示先添加模型。

每张卡片展示：

- 显示名称
- 厂商与模型 ID
- 接口地址
- 密钥掩码（永不回传完整密钥）
- 角色标记：主要 / 备用 / 未启用
- Switch：启用或停用
- 操作：编辑、删除；已启用的备用模型可「设为主要」

### 4.2 弹出框

新增与编辑都通过弹出框完成，字段：

| 字段 | 规则 |
| --- | --- |
| 显示名称 | 必填，最长 80 字 |
| 厂商 | `gemini` / `deepseek` / `openai` / `custom` |
| 接口地址 | 必填。选择厂商时填入默认值，允许改 |
| 模型 ID | 必填。选择厂商时填入默认值，允许改 |
| API Key | 新建必填；编辑时留空表示保持原密钥 |

厂商默认值：

| 厂商 | 默认接口地址 | 默认模型 ID |
| --- | --- | --- |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-3.8-flash` |
| DeepSeek | `https://api.deepseek.com` | `deepseek-flash` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1` |
| 自定义 | 空 | 空 |

接口地址保存为 Chat Completions 的前缀，实际请求 `{apiBaseUrl}/chat/completions`。若用户填入的地址已以 `/chat/completions` 结尾，保存时去掉该后缀。

### 4.3 启用规则

- Switch 打开：启用该模型
- 当前已启用 0 个：新启用的成为主要
- 当前已启用 1 个：新启用的成为备用
- 当前已启用 2 个：拒绝再启用，提示最多两个
- Switch 关闭主要且仍有备用：备用自动升为主要
- Switch 关闭备用：主要保持不变
- 「设为主要」：原主要降为备用
- 删除已启用模型时，按关闭 Switch 的规则重排角色
- 停用模型不参与调用

## 5. 后端调用

### 5.1 可用性

`GET /api/ai/status` 返回 `{ configured: boolean }`。`configured` 为 true 当且仅当至少有一个已启用且密钥完整的模型。

识图接口在 `configured === false` 时返回 `503 AI_NOT_CONFIGURED`。

前端在未配置时仍可看到识图入口，点击后提示先到设置中配置模型，并提供前往设置的入口。

### 5.2 主备降级

1. 只调用当前主要模型
2. 主要模型出现失败或超时，且存在备用模型时，再调用备用模型
3. 主要成功则不调用备用
4. 两个都失败，才把最终错误返回给前端

会触发降级的情况：网络失败、超时、上游 4xx/5xx、空输出、非法 JSON、结构校验失败。

不触发降级的情况：

- 图片本身不合法或超过体积限制
- 模型已成功返回，但图中没有可还原的流程图（`NO_FLOWCHART_DETECTED`）

每个模型各自保留一次「结构化输出为空则去掉 `response_format` 再试」的内部重试。该重试仍算同一次模型调用，不算主备切换。

单模型超时 75 秒。主备都超时时，前端等待时间覆盖两次调用。

### 5.3 厂商适配

统一走 OpenAI 兼容 Chat Completions，按厂商调整差异：

| 厂商 | 路径 | 结构化输出 | 其他 |
| --- | --- | --- | --- |
| Gemini | `{base}/chat/completions` | 先 `json_schema`，空结果再降级 | 发送 `reasoning_effort: low` |
| DeepSeek | `{base}/chat/completions` | `json_object` | 不发送 Gemini / Manus 专用字段 |
| OpenAI / 自定义 | `{base}/chat/completions` | 先 `json_schema`，空结果再降级 | 不发送 Manus 专用 `reasoning` 对象 |

识图出站请求复用现有 `outboundFetch`，以便走 `SMTP_PROXY` / 系统代理。

成功结果中的 `model` 字段返回实际产出结果的模型 ID。

### 5.4 密钥

- 密钥用 AES-256-GCM 加密后写入 MySQL
- 加密密钥由 `AUTH_PEPPER`（否则 `MANUS_JWT_SECRET`）派生
- 列表与详情只返回掩码，例如 `sk-****abcd`
- 日志不打印完整密钥

## 6. 数据与接口

### 6.1 表 `ai_models`

| 列 | 说明 |
| --- | --- |
| `id` | UUID |
| `name` | 显示名称 |
| `provider` | `gemini` / `deepseek` / `openai` / `custom` |
| `api_base_url` | 规范化后的接口前缀 |
| `api_key_encrypted` | 密文 |
| `model_id` | 上游模型名 |
| `enabled` | 是否启用 |
| `role` | `primary` / `backup` / `none` |
| `created_at` / `updated_at` | 时间戳 |

约束：

- `enabled = false` 时 `role = none`
- 最多一条 `role = primary`
- 最多一条 `role = backup`
- 有启用模型时必须恰有一条 primary

### 6.2 设置接口

均要求已登录注册用户。

- `GET /api/settings/ai-models`
- `POST /api/settings/ai-models`
- `PATCH /api/settings/ai-models/:id`
- `DELETE /api/settings/ai-models/:id`
- `POST /api/settings/ai-models/:id/enable`
- `POST /api/settings/ai-models/:id/disable`
- `POST /api/settings/ai-models/:id/primary`

错误码：

- `AI_MODEL_LIMIT`：已启用两个模型，不能再启用
- `AI_MODEL_NOT_FOUND`
- `VALIDATION_ERROR`

## 7. 界面与文案

- 设置页视觉跟随现有工作台：白底、灰边、克制蓝
- 四语补齐：`zh-CN` / `en` / `ja` / `fr`
- 新增错误码进入 `errors.*`
- 文档更新识图配置说明，README 去掉 Manus 识图环境变量

## 8. 验收标准

- 未配置模型时，识图接口返回 `AI_NOT_CONFIGURED`，界面引导去设置
- 可新增多份模型，卡片列表展示，Switch 可切换启用
- 第三个模型无法启用
- 可把备用模型设为主要
- 主要失败或超时后自动改用备用；备用成功则用户看到成功结果
- 主备都失败才展示失败
- 设置页有子菜单，预留项可进入占位页
- 接口响应不含完整 API Key
- 不再读取 Manus 识图环境变量
