# Looma 系统架构与视觉设计规范（Architecture）

## 1. 视觉设计系统（Visual Design）

沿用用户明确确认的“画风朴素，简约大方”产品设计方向：

- **Design Movement**：瑞士功能主义与现代极简工具美学（Swiss Functional Minimalism），强调高信噪比、克制留白与几何秩序。
- **Core Principles**：
  1. **画布优先**：有效绘图区域占视口 85% 以上，所有辅助面板默认收起、按需浮现。
  2. **低视觉噪音**：使用暖白底色与单像素细描边替代重投影与大面积色块，长时间阅图不累眼。
  3. **状态可见但不抢戏**：在线光标 10 秒静止自动淡出，评论以 24px 编号图钉收敛，仅聚焦时展开浮窗。
  4. **统一几何语言**：节点、连线、控件统一 1.5px 描边与 6px–8px 克制圆角，零渐变、零 3D 拟物。
- **Color Philosophy**：以 `#FAFAFA` 暖白底色与 `#FFFFFF` 纯白浮层拉开微弱层次，用 `#1F2937` 深炭灰取代纯黑保证字迹柔和清晰；6 组节点预置色板全部控制在极低饱和度浅底配中等饱和边框，避免多人协作画布花哨失控；仅在激活工具、选框、主 CTA 与聚焦评论时克制使用 `#2563EB`。
- **Layout Paradigm**：工作台采用顶部轻操作栏 + 左侧极简筛选标签 + 自适应 SVG 缩略图卡片网格；编辑页采用无边框无限画布基底，四周悬浮 52px 顶栏、46px 窄工具条、36px 左下视图控制条及 300px 右侧按需抽屉。
- **Signature Elements**：20px 细点阵无限背景、带 `1px solid #E5E7EB` 细线的白底悬浮控件条、节点右上角圆形编号评论图钉与四向悬浮 `+` 延伸柄。
- **Interaction Philosophy**：点击即画、双击即写、悬停即连；常用操作全部配有直观单键快捷键（`V/H/L/T/C`、`Shift+1`、`Shift+C`、`Ctrl/Cmd+Z`）。
- **Animation**：极简微动效，面板展开与画布定位采用 `150ms–350ms ease-out`，评论定位使用一次 1.5s 柔和蓝色外环脉冲，节点拖拽与平移零延迟跟手。
- **Typography System**：无衬线系统字体栈 `"Inter", "PingFang SC", "Noto Sans CJK SC", -apple-system, sans-serif`；文档标题 15px/600，节点正文 14px/500，连线标签 12.5px/400，工具与徽标 12px/500。
- **Brand Essence**：为团队提供打开即画、清爽无干扰的在线多人实时协同画布与评论评审。核心气质：**素净、克制、利落**。
- **Brand Voice**：简短直白、工具导向、去修饰化。示例文案：“新建”、“点击节点或空白处添加评论，输入 @ 提及协作者”。
- **Wordmark & Logo**：几何线条构成的“简流节点”方形图标（两个以正交折线相连的圆角矩形与一个小圆点锚标，深炭灰 `#1F2937` 与点睛蓝 `#2563EB`）搭配清晰无衬线字标「Looma」。
- **Signature Brand Color**：沉稳钴蓝 `#2563EB`（搭配浅雾蓝 `#EFF6FF` 激活态衬底）。

## 2. 技术栈与平台适配说明

严格落实 Spec 锁定栈并适配 Manus 托管运行环境：

- **前端底座**：React 19 + TypeScript + Vite 6 + `@xyflow/react`（React Flow）+ Tailwind CSS + Radix UI + Zustand + `yjs` + `@hocuspocus/provider` + `y-indexeddb`。
- **后端与实时协同**：Fastify 5 + `@hocuspocus/server` + `@hocuspocus/extension-database` + Drizzle ORM。配置 `REDIS_URL` 后，会话缓存与接口限流走 Redis，验证码邮件和 AI 建图进入 BullMQ 队列，Worker 与 API 同进程运行，生成并发上限为 2。
- **数据库适配**：使用 Manus 托管 MySQL 兼容数据库（`$DATABASE_URL`），对应 Drizzle `drizzle-orm/mysql-core` + `mysql2/promise` 连接池（`connectionLimit: 10`, `maxIdle: 5`, `idleTimeout: 240_000` 避开 340s 空闲断开限制，二进制 CRDT 状态存 `LONGBLOB`，`@mentions` 存 `JSON`）。
- **认证与访客双通道**：正式账号通过邮箱验证码、密码或 Google 授权注册/登录，会话令牌写入 `looma_session` HttpOnly Cookie，库内只保存哈希；免登录访客通过 `/api/auth/guest` 签发独立 `looma_guest_session` Cookie（`SameSite=None; Secure`）并同步返回 Bearer Token 以兼容跨站 iframe 第三方 Cookie 限制。访客只能凭分享链接查看，不能评论、编辑或进入个人工作台。
- **单端口同进程服务（Port 3000）**：
  - Fastify 监听 `0.0.0.0:${PORT || 3000}`。
  - Hocuspocus 通过 `WebSocketServer({ noServer: true })` 挂载于 Fastify 底层 `http.Server` 的 `upgrade` 事件，专门接管 `/ws` 路径的 WebSocket 握手。
  - 开发态通过 Vite `middlewareMode`（HMR 走独立路径 `/__vite_hmr`）由同一 3000 端口提供前端热更新；生产态由 `@fastify/static` 直接托管构建后的 `apps/web/dist` 并做 SPA Fallback，保证预览与发布均只需单端口、零跨域。

## 3. 项目目录规划

```text
looma/
├── README.md                       # 项目说明、本地启动与部署（默认中文）
├── README.en.md / README.ja.md / README.fr.md
├── docs/                           # 多语言产品文档，运行时由 /docs 提供
├── package.json                    # pnpm workspace 根配置与统一脚本
├── pnpm-workspace.yaml             # packages/*, apps/* 与 allowBuilds 策略
├── Dockerfile                      # 生产容器多阶段构建（含 /api/health 就绪检查）
├── docker-compose.yml              # 应用 + MySQL 一键部署
├── docker/entrypoint.sh            # 启动前自动执行数据库迁移
├── app.config.ts                   # 平台项目 Logo 声明
├── drizzle.config.ts               # Drizzle MySQL 迁移配置
├── drizzle/                        # 提交的 SQL 迁移文件与 journal
├── packages/
│   └── shared/                     # 共享类型、Zod Schema、色板常量、纯矢量 SVG 序列化器
├── apps/
│   ├── web/                        # React 19 + Vite + React Flow 前端
│   │   ├── public/
│   │   │   ├── manus-routes.json   # 路由清单：/、/app、/docs 与 /canvas/:id
│   │   │   └── logo.png            # Looma 极简图标
│   │   └── src/
│   └── server/                     # Fastify + Hocuspocus + Drizzle 后端
│       └── src/
└── tests/                          # Vitest 单元测试与集成测试
```
- **多类型画布**：`documents.diagram_type` 记录文档类型，缺省 `flowchart`。`@looma/shared` 的 `DIAGRAM_TYPE_SPECS` 与 `NODE_KIND_SPECS` 是工具条、快捷键、默认值、种子图和导出的事实来源。新建节点走 `createNodeModel` / `createEdgeModel`。示例模板仍只生成流程图。AI 建图按所选或当前文档类型生成。
- **AI 建图服务**：站点在设置页配置自己的模型（Gemini、DeepSeek 或 OpenAI 兼容接口）。图片走多模态识别，文本 / Markdown 走纯文本生成；规范 Mermaid 优先本地解析。服务端按主要 / 备用模型调用 `{apiBaseUrl}/chat/completions`，主要失败或超时后降级到备用；使用严格 JSON Schema（配合无 `response_format` 降级容错）提取拓扑。图片结果按 `[0, 1000]` 坐标归一化，文本结果由确定性自动布局排版，再转化为符合画布规范的 `FlowNodeModel[]` 与 `FlowEdgeModel[]`。API 凭据加密后仅存于服务端，且接口强制鉴权与编辑权限校验。
