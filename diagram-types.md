# 多类型画布规格（Diagram Types Spec）

本文是工程规格，供实现前对齐范围、交互和代码结构。它不是使用者文档。落地时同步改 `requirements.md`、`architecture.md`、四语产品文档与界面文案。

## 1. 目标

Looma 要从「工作台只能直接新建流程图」升级为「新建时先选类型，不同类型走同一套画布底座，但默认内容、左侧快捷工具和可用图元按类型区分」。

本期必须交付：

1. 文档带稳定类型字段。历史文档一律视为流程图。
2. 工作台新建时让用户选择类型。选择器由类型注册表驱动，后续加类型不再改死按钮。
3. 新增白板类型。
4. 按同一注册表启用泳道图、思维导图、组织结构图、UML、ER 图、BPMN、甘特图。
5. 每种类型有自己的默认标题、空白画布约定、公共图形库和连线习惯。
6. 左侧工具条按该类型的优先级露出快捷按钮，其余进「更多」。
7. 图元、工具、渲染、默认值、导出全部按类型注册，所有新建节点走同一套初始化。
8. 清掉各处按图元类型手写的 `switch` / `Set` / 工具栏数组。

本期不做：电路图、原型组件库、音视频白板、多画布分页、ProcessOn 式模板商城。思维导图和组织结构图提供键盘建树与基础树布局；UML / BPMN / 甘特提供可用图元和默认连线，不追求专业建模器的全部符号。

## 2. 现状

产品文案仍写「新建空白流程图」，但实现已经超出标准流程图。

当前已有图元：`startEnd`、`process`、`decision`、`io`、`subprocess`、`text`、`frame`、`ellipse`、`sticky`、`image`、`embed`、`freedraw`、`line`。

当前已有工具：选择、平移、连线、套索、直线、手绘、橡皮、激光笔、填充、图片、网页嵌入、图形库、评论。

问题集中在这几处：

| 位置 | 现状 |
| --- | --- |
| `documents` 表 | 没有类型字段。默认标题是「未命名流程图」。 |
| `POST /api/documents` | `template` 只有 `blank` / `registration-demo`。新建后直接进画布。 |
| 工作台 | 「新建空白流程图」直接创建，不选类型。 |
| `LeftToolbar.tsx` | 主栏写死流程图五类图元；便签、椭圆、手绘等全部塞进「更多」。 |
| `FlowNodes.tsx`、`ShapeCreateLayer.tsx`、`svg-serializer.ts` | 按 `type` 手写分支渲染。 |
| `NODE_DEFAULTS`、`PLACEABLE_NODE_TYPES`、`FlowCanvas` 的 `NODE_TOOL_SET`、快捷键处理 | 同一份图元清单复制了多份。 |
| 节点创建 | `addNode`、`insertNode`、粘贴图片、嵌入网页、快捷延伸、AI 落盘各自拼默认宽高、层级、文字和对齐。 |
| 图形库 | 公共库同时放流程图组合和便签、椭圆，没有按文档类型过滤。 |
| AI 建图 | 按文档类型产出对应图元和布局。 |

结论：能力已经接近「流程图画布 + 白板工具混用」。缺的是文档类型、创建入口、按类型的工具优先级，以及统一注册。

## 3. 对照 ProcessOn

ProcessOn 把文件分成几条产品线，而不是把全部图形塞进同一工具条。

| 产品线 | ProcessOn 覆盖 | 对 Looma 的含义 |
| --- | --- | --- |
| 流程图编辑器 | 基础流程图、泳道图、UML、BPMN、ER、架构图、网络拓扑、原型、韦恩图、数据流图等 | 仍是同一类「图元 + 连线」画布，差别在图库、默认连线和布局。 |
| 思维导图编辑器 | 思维导图、组织结构图、鱼骨图、时间轴、树形图、矩阵图 | 需要主题节点、自动布局、折叠和键盘建树，不能只靠现有自由摆放。 |
| 协作白板 | 便利贴、形状、手绘、图片、头脑风暴；ProcessOn 团队版内置白板，另有子产品小画桌 | 与 Looma 已有便签、手绘、图片、嵌入高度重合，适合作为第一种新类型。 |
| 其他编辑器 | Mermaid、Markdown、LaTeX、公式、信息图 | 偏离当前「协同画布 + 评论评审」定位，本期不纳入文档类型。 |

Looma 继续保持朴素画布、评论评审和实时协同。类型扩展优先复用现有节点/连线模型，避免为每种图单独做编辑器。

### 3.1 建议的类型路线

| 优先级 | 类型 | 标识 | 理由 | 本期 |
| --- | --- | --- | --- | --- |
| P0 | 流程图 | `flowchart` | 现有主路径，含标准流程图与轻量架构图。 | 保留并类型化 |
| P0 | 白板 | `whiteboard` | 用户明确要求；现有便签/手绘/图片可直接复用。 | 新增 |
| P1 | 泳道图 | `swimlane` | 仍是流程图，但分组从虚线 Frame 升级为泳池/泳道。 | 启用 |
| P1 | 思维导图 | `mindmap` | ProcessOn 的第二主路径，团队梳理需求常用。 | 启用 |
| P1 | 组织结构图 | `orgchart` | 可从思维导图的向下树结构长出来。 | 启用 |
| P2 | UML | `uml` | 类图、用例图可复用流程图画布；时序图需要生命线。 | 启用类/用例主路径 |
| P2 | ER 图 | `er` | 实体框 + 关系连线，适合研发团队。 | 启用 |
| P2 | 网络拓扑 | `network` | 依赖设备图元库。 | 只预留注册位 |
| P2 | BPMN | `bpmn` | 开始、任务、网关、结束事件可复用同一画布。 | 启用 |
| P2 | 甘特图 | `gantt` | 任务条、里程碑和时间轴。 | 启用 |
| 暂缓 | 鱼骨图、时间轴、电路图、原型图、统计图表、平面图 | — | 专业符号或布局成本高，或偏离当前用户。 | 不注册 |

创建选择器展示已启用类型。未启用类型不要做成灰色占位卡片。

## 4. 产品行为

### 4.1 新建流程

1. 用户在个人空间或企业空间点击「新建」。
2. 打开类型选择面板。选项卡带名称和一句说明，样式遵守现有朴素按钮/选项卡，不用胶囊 Tab。
3. 选择面板竖向排列，白板在最前。默认选中该浏览器上次使用的类型；没有记录时选白板。
4. 用户确认后创建空白文档，并进入 `/canvas/:id`。
5. 「从示例模板创建」仍只生成流程图示例「用户注册与验证流程」。
6. 「AI 建图」先选类型，再按该类型生成文档。画布页按当前文档类型生成。

选择面板只负责选类型，不在这一步改标题。标题用该类型的系统默认名，进入画布后再改。

### 4.2 文档类型的稳定性

- 类型在创建时写入，之后不能在编辑页切换。需要另一种图时，新建对应类型文档。
- 复制文档时继承原类型。
- 导入 `.looma.json` 到当前画布时，文件类型必须与当前文档类型一致；不一致返回稳定错误码 `DIAGRAM_TYPE_MISMATCH`。
- 工作台用 AI 新建文档时，类型由用户在建图弹窗中选定，缺省与新建选择器一致。
- 列表卡片展示类型名称。检索仍按标题，本期不加类型筛选。

### 4.3 共用能力

所有已启用类型继续共用：无限画布、网格、吸附、协同光标、评论、分享权限、版本快照、SVG/PNG/JSON 导出、图形库、撤销栈。

评论仍可钉在节点或空白处。白板便利贴、图片同样可评论。

### 4.4 类型差异

| 行为 | 流程图 | 白板 |
| --- | --- | --- |
| 默认标题 | 未命名流程图 | 未命名白板 |
| 空白文档 | 空画布 | 空画布 |
| 标准图元 | 开始/结束、流程、判断、输入/输出、子流程 | 矩形、椭圆、菱形、便签 |
| 通用图元 | 文本、分组、椭圆、便签、图片、嵌入、手绘、直线 | 文本、分组、图片、嵌入、手绘、直线 |
| 快捷延伸 `+` | 选中可连线图元时可用 | 关闭。白板靠手摆和连线。 |
| 默认连线 | 正交折线，终点实心箭头 | 直线，终点实心箭头 |
| 默认网格 | 开 | 开 |
| 图形库公共项 | 开始/结束、判断分支 | 便签、矩形说明 |
| AI 建图 | 可用 | 可用 |
| 示例模板 | 可用 | 无 |

流程图文档继续允许插入便签、手绘、图片，这是当前已上线能力，类型化后放进「更多」，不再和标准图元抢主栏。

白板允许放入菱形，便于临时标判断；开始/结束、输入/输出、子流程不出现在白板工具条和图形库。已有节点若因导入出现，仍按原图元渲染，不强制转换。

## 5. 左侧快捷工具

工具条宽度、位置、图标按钮形态保持现状。变化只在「露出哪些、按什么顺序」。

规则：

1. 选择工具始终第一。
2. 其后按该类型 `primaryTools` 顺序排列。
3. `moreTools` 进入「更多」，组内顺序也来自注册表。
4. 未列入该类型 `allowedTools` 的工具不渲染，快捷键也不生效。
5. 查看者仍只看到选择、平移、激光笔。评论者在此基础上可用评论。
6. 「更多」里当前工具处于激活态时，更多按钮保持高亮。

### 5.1 流程图主栏

顺序：

1. 选择 `V`
2. 连线 `L`
3. 开始 / 结束 `O`
4. 流程 `R`
5. 判断 `D`
6. 文本 `T`
7. 分组 `F`

「更多」：

- 选择：套索 `Shift+V`、平移 `H`
- 绘制：直线 `Shift+L`、手绘 `P`、橡皮 `E`、填充 `B`
- 图元：输入/输出、子流程、椭圆 `Shift+O`、便签 `N`
- 插入：图片 `I`、网页嵌入、图形库
- 协作：激光笔 `K`

这与当前流程图主路径一致，只是把已经混进主路径的白板工具降到「更多」。

### 5.2 白板主栏

顺序：

1. 选择 `V`
2. 便签 `N`
3. 矩形 `R`
4. 椭圆 `O`
5. 文本 `T`
6. 手绘 `P`
7. 连线 `L`
8. 图片 `I`

「更多」：

- 选择：套索 `Shift+V`、平移 `H`
- 绘制：直线 `Shift+L`、橡皮 `E`、填充 `B`、激光笔 `K`
- 图元：菱形 `D`、分组 `F`
- 插入：网页嵌入、图形库

白板把 `R` 映射到通用矩形，把 `O` 映射到椭圆。流程图里 `O` 仍是开始/结束，`Shift+O` 才是椭圆。快捷键映射写在类型注册表，画布只查表，不写死 `if (whiteboard)`。

### 5.3 工具与图元的关系

工具不等于图元。`select`、`connector`、`eraser`、`bucket`、`image`、`library` 是工具；`process`、`sticky`、`rect` 是图元。点击图元工具后，仍走现有「单击或拖拽创建」层。

## 6. 统一注册表

所有类型与图元的事实来源放在 `@looma/shared`。前端渲染器、后端校验、导出、默认值都读同一份注册表，禁止再维护平行清单。

### 6.1 文档类型

```ts
export type DiagramType =
  | 'flowchart'
  | 'whiteboard'
  | 'swimlane'
  | 'mindmap'
  | 'orgchart'
  | 'uml'
  | 'er'
  | 'bpmn'
  | 'gantt';

export interface DiagramTypeSpec {
  id: DiagramType;
  enabled: boolean;
  untitledTitleKey: 'untitledFlowchart' | 'untitledWhiteboard';
  defaultEdge: Pick<FlowEdgeModel, 'routeType' | 'endArrow' | 'startArrow' | 'lineStyle'>;
  primaryTools: CanvasToolId[];
  moreTools: Array<{ id: CanvasToolId; group: 'select' | 'draw' | 'shape' | 'insert' | 'collab' }>;
  allowedNodeKinds: NodeKind[];
  allowedTools: CanvasToolId[];
  shortcuts: Partial<Record<string, CanvasToolId>>;
  libraryItemIds: string[];
  features: {
    quickExtend: boolean;
    aiDiagram: boolean;
    sampleTemplate: boolean;
  };
}
```

`DIAGRAM_TYPE_SPECS` 是唯一类型清单。`enabled: false` 的类型不出现在创建面板，接口也拒绝创建。

### 6.2 图元

把现有 `FlowNodeType` 收成 `NodeKind`。为白板补一个通用矩形 `rect`，避免白板矩形继续借用流程图的 `process`。

```ts
export type NodeKind =
  | 'startEnd'
  | 'process'
  | 'decision'
  | 'io'
  | 'subprocess'
  | 'text'
  | 'frame'
  | 'rect'
  | 'ellipse'
  | 'sticky'
  | 'image'
  | 'embed'
  | 'freedraw'
  | 'line';

export interface NodeKindSpec {
  kind: NodeKind;
  category: 'flowchart' | 'shape' | 'annotation' | 'media' | 'draw';
  defaults: {
    width: number;
    height: number;
    minWidth: number;
    minHeight: number;
    text: boolean;
    fill: string;
    stroke: string;
    textColor: string;
    lineStyle: 'solid' | 'dashed';
    textAlign: TextAlign;
    fontSize: number;
    zIndexBase: number;
  };
  interaction: {
    placeable: boolean;
    connectable: boolean;
    resizable: boolean;
    quickExtend: boolean;
    autoGrowText: boolean;
    keepAspectOnShift: boolean;
  };
  render: 'capsule' | 'rect' | 'diamond' | 'parallelogram' | 'subprocess' | 'ellipse' | 'sticky' | 'text' | 'frame' | 'image' | 'embed' | 'freedraw' | 'line';
}
```

`rect` 的几何与当前 `process` 相同：默认 `168×54`、圆角矩形、可连线、可写字。流程图继续用 `process`；白板主栏用 `rect`。导出、缩略图、属性面板按 `render` 字段选择画法，不再按业务类型名分支。

### 6.3 工具

```ts
export type CanvasToolId =
  | 'select'
  | 'pan'
  | 'connector'
  | 'comment'
  | 'lasso'
  | 'line'
  | 'freedraw'
  | 'eraser'
  | 'laser'
  | 'bucket'
  | 'image'
  | 'embed'
  | 'library'
  | NodeKind;
```

工具注册表记录：是否需要编辑权限、是否需要评论权限、对应图元、是否走放置层、默认快捷键。左侧工具条、快捷键、放置层都读这份表。

### 6.4 统一初始化

所有新建、粘贴、延伸、导入、AI 落盘、示例模板，都调用同一个工厂：

```ts
export function createNodeModel(input: {
  kind: NodeKind;
  locale: AppLocale;
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  style?: Partial<FlowNodeStyle>;
  parentId?: string | null;
  extras?: Partial<Pick<FlowNodeModel, 'points' | 'imageSrc' | 'crop' | 'embedUrl' | 'arrowEnd' | 'hyperlink'>>;
}): FlowNodeModel;
```

工厂负责：

1. 读取 `NodeKindSpec.defaults`。
2. 未传入文字时写入 `localizedNodeDefaultText(locale, kind)`。用户已写文字保持原文。
3. 合并当前画笔样式，但图元自己的默认填色、描边、虚线优先于「上一次用过的颜色」，避免白板便签被流程图灰线污染。当前 `styleForNewNode` 的行为要收进这里，并补测试。
4. `frame` 的 `zIndexBase` 为 `0`，其余为 `10`；真正写入时再按现有规则取最大层级 + 1。
5. 未知 `kind` 直接失败，不再静默落成 `process`。导入旧文件遇到未知类型时，记录并跳过该节点，避免整份文档打不开。

连线同样提供 `createEdgeModel(diagramType, partial)`，默认路由和箭头来自类型注册表。

前端 `useYjsDocument.addNode` / `insertNode`、`ShapeCreateLayer`、`CanvasTools`、粘贴图片、插入嵌入页、`quickExtendNode`、服务端 `createDiagramState`、示例图、AI 规范化，全部改为调用工厂。删除各文件里手写的 `def.width`、`type === 'frame' ? 0 : 10`、`type === 'sticky' ? 'left'`。

## 7. 数据、接口与兼容

### 7.1 表结构

`documents` 增加：

```ts
diagramType: varchar('diagram_type', { length: 24 }).notNull().default('flowchart')
```

用 `pnpm db:generate` 生成迁移，不手改旧迁移。历史行靠默认值变成 `flowchart`。标题列默认值可继续留在库里，真正写入以 `locale.ts` 的按类型未命名标题为准。

### 7.2 接口

`createDocumentSchema` 增加：

```ts
diagramType: z.enum(['flowchart', 'whiteboard', 'swimlane', 'mindmap', 'orgchart', 'uml', 'er', 'bpmn', 'gantt']).optional()
```

缺省 `flowchart`，保证旧客户端和测试不改也能建图。传入未启用或未知类型时返回 `VALIDATION_ERROR`。

`DocumentSummaryDTO` / `DocumentDetailDTO` 增加 `diagramType`。

`POST /api/documents` 行为：

- `template: 'registration-demo'` 只允许 `flowchart`。白板带这个模板时返回 `VALIDATION_ERROR`。
- `initialDiagram` 若带节点，节点 `kind` 必须属于该类型的 `allowedNodeKinds`，否则 `VALIDATION_ERROR`。
- 未命名标题按 `diagramType` + 请求语言生成。

复制、回收站、分享、配额仍按文档计，不按类型拆额度。

### 7.3 JSON

`.looma.json` 升到 `schemaVersion: 3`，增加 `diagramType`。

- 读入 `1`、`2`：视为 `flowchart`，节点类型按现有集合识别。
- 读入 `3`：校验 `diagramType` 与节点种类。
- 写出：当前文档类型 + 版本 `3`。

### 7.4 协同

Yjs 文档根部增加 `meta.diagramType`。打开文档时以数据库字段为准；若 CRDT 缺失该字段，用数据库值补上。类型创建后不提供修改入口。

## 8. 代码规整

### 8.1 共享包

新增并导出：

- `packages/shared/src/diagram-types.ts`：类型注册表与查询函数
- `packages/shared/src/node-kinds.ts`：图元注册表、工具注册表
- `packages/shared/src/create-model.ts`：`createNodeModel`、`createEdgeModel`

调整：

- `constants.ts` 保留色板、角色、字体；`FlowNodeType`、`FLOW_NODE_TYPES`、`PLACEABLE_NODE_TYPES`、`NODE_DEFAULTS` 改为从注册表派生的兼容导出，避免一次改爆所有调用方。新代码直接用注册表。
- `schemas.ts` 的节点 `type` 枚举从注册表生成。
- `diagram-normalize.ts` 的默认样式、未知类型回退改为读注册表。
- `locale.ts` 增加白板未命名标题，以及 `rect` 默认文字。四语一起补。
- `shape-library.ts` 的公共库按类型拆分，名称不再写死中文，改由前端 i18n 显示。
- `svg-serializer.ts` 按 `render` 字段输出，补上 `rect`。

改完后执行 `pnpm --filter @looma/shared build`。

### 8.2 前端

- 新增 `CreateDiagramDialog`。工作台「新建」先打开它。个人空间和企业空间走同一套 `WorkspacePage`。
- `LeftToolbar` 删除 `PRIMARY_SHAPES` 和 `moreItems` 常量，改为 `getDiagramTypeSpec(diagramType)`。
- `FlowCanvas` 的快捷键、`NODE_TOOL_SET`、`DRAW_TOOL_SET` 改为查工具注册表和当前类型快捷键表。
- `FlowNodes.tsx` 按 `render` 选择外形。`FLOW_NODE_TYPES` 由 `NodeKind` 列表生成，全部指向现有 `BaseFlowNode`。
- `ShapeCreateLayer` 的可放置集合、最小尺寸、拖拽预览改读注册表。
- 编辑页把 `diagramType` 写入 editor store，供工具条、AI 入口、快捷延伸读取。
- 白板隐藏顶栏「AI 建图」。
- 工作台卡片显示类型。
- 文案写入四语 JSON：创建面板、类型名、类型说明、未命名白板、类型不匹配错误。

### 8.3 服务端

- `schema.ts`、创建/列表/详情/复制接口带上 `diagramType`。
- `crdt-helpers.ts` 创建节点时走 `createNodeModel`。
- 示例模板只服务流程图。
- 测试库无需新表，但文档相关用例要覆盖：默认类型、显式白板、非法类型、模板与类型冲突、列表返回类型。

### 8.4 明确删除的重复

实现完成后，下面这些手写清单不应再出现第二份：

- 可放置图元字符串数组
- 左侧主栏图元数组
- 快捷键到工具的 `if/else` 链中的图元分支
- SVG / 节点 / 拖拽预览三套互不一致的类型分支
- 各处 `NODE_DEFAULTS[type] ?? NODE_DEFAULTS.process`

渲染层可以保留少量按 `render` 的外形分支，因为胶囊、菱形、平行四边形的几何本来就不同；这些分支必须以注册表的 `render` 为开关。

## 9. 界面与文档

界面继续用暖白底、细描边、`#2563EB` 强调色。类型选择是带说明的选项，不是下划线 Tab。

实现阶段同步：

1. `requirements.md`：产品从「标准流程图」扩展为「流程图与白板协同画布」，写明新建选类型。
2. `architecture.md`：补类型注册表与文档字段。
3. 四语 `docs/*/workspace.md`、`drawing.md`、`shortcuts.md`、`library.md`、`getting-started.md`、`index.md`。
4. 官网与 README 里「只能新建流程图」的句子。
5. `CONTRIBUTING.md` 的产品边界：允许白板类型，仍不引入贴纸表情、复杂渐变和 3D 装饰。手绘沿用现有朴素笔迹。

## 10. 验证

- 改 shared 后先 build，再 `pnpm typecheck`、`pnpm test`。
- 浏览器走通：
  1. 工作台新建，选择流程图，主栏是流程图工具，能画出判断和连线。
  2. 工作台新建，选择白板，主栏是便签/矩形/椭圆/手绘，快捷延伸不出现。
  3. 刷新白板文档，类型和工具条保持白板。
  4. 打开一份迁移前的旧文档，类型为流程图，旧节点样式和位置不变。
  5. 企业空间新建同样先选类型。
  6. 流程图仍可从「更多」插入便签；白板「更多」里没有开始/结束。
  7. 导出再导入同类型 JSON 成功；把白板 JSON 导入流程图文档失败并提示。
  8. 中、英、日、法切换后，类型名、默认标题、默认节点文字正确。

## 11. 实施顺序

1. 注册表、工厂、`rect`、默认标题，不改界面。
2. 数据库字段、创建接口、DTO、JSON 版本。
3. 节点初始化全部改走工厂，并补测试。
4. 创建选择面板、工作台类型展示。
5. 工具条、快捷键、放置层、快捷延伸、AI 入口按类型切换。
6. 图形库按类型过滤。
7. 导出 SVG / JSON。
8. 四语文案、产品文档、需求与架构记录。
9. 按第 10 节验证。

## 12. 已锁定的默认决定

这些决定先按下面执行；若要改，只改规格后再动代码。

1. 本期启用类型只有流程图和白板。
2. 类型创建后不可改。
3. 旧文档全部视为流程图。
4. 新建选择器记住上次类型，首次默认流程图。
5. 白板空白起步，不预置便利贴。
6. 流程图保留现有白板类工具，但降到「更多」。
7. 白板主栏不放流程图专用图元。
8. 通用矩形用新种类 `rect`，不复用 `process`。
9. 示例模板本期只服务流程图。AI 建图按所选或当前文档类型生成。
10. 文档配额不按类型拆分。
