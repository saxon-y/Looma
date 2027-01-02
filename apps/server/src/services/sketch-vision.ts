import {
  AI_NODE_KINDS,
  aiKindPromptLines,
  diagramTypeOrDefault,
  looksLikeMermaidFlowchart,
  mermaidLayoutDirection,
  normalizeGeneratedFlowchart,
  normalizeVlmFlowchart,
  parseMermaidFlowchart,
  rawGeneratedFlowchartSchema,
  rawVlmFlowchartSchema,
  type AiModelProvider,
  type AppLocale,
  type DiagramType,
  type NormalizedSketchResult,
  type RawGeneratedFlowchart,
  DEFAULT_LOCALE,
} from '@looma/shared';
import { outboundFetch } from '../net/outbound-proxy.js';
import {
  loadActiveAiModels,
  type AiModelSecret,
} from './ai-models.js';

export class SketchVisionError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface SketchRecognitionInput {
  imageDataUrl: string;
  hint?: string;
  detailLevel?: 'auto' | 'high';
  locale?: AppLocale;
  diagramType?: DiagramType;
}

export interface SketchRecognitionOutput extends NormalizedSketchResult {
  model: string;
}

export interface TextGenerationInput {
  content: string;
  hint?: string;
  locale?: AppLocale;
  diagramType?: DiagramType;
}

const TYPE_GUIDE: Record<DiagramType, string> = {
  flowchart: '标准流程图：开始/结束、步骤、判断、输入输出、子流程和阶段分组。',
  whiteboard: '白板：便签、矩形、椭圆、菱形、说明文字和分组，适合讨论整理。',
  swimlane: '泳道图：用 pool 表示泳池、lane 表示泳道，步骤放进对应泳道。',
  mindmap: '思维导图：全部主题用 topic，用连线表示父子关系，从中心向外展开。',
  orgchart: '组织结构图：岗位用 orgPerson，用连线表示上下级，自上而下。',
  uml: 'UML：类、参与者、用例、包、注释和组件。',
  er: 'ER 图：实体、属性和关系。',
  bpmn: 'BPMN：开始、任务、网关、结束事件，可用泳池和泳道。',
  gantt: '甘特图：一个时间轴 ganttAxis，任务用 ganttTask，里程碑用 ganttMilestone。不要画普通流程图节点。',
};

function vlmSystemPrompt(diagramType: DiagramType): string {
  return `你是一位专业的图示视觉解析引擎。当前目标类型是 ${diagramType}。${TYPE_GUIDE[diagramType]}
把用户上传的草图、截图或手绘，还原为该类型的结构化矢量数据。

严格遵守以下规则：
1. 完整识别图中可见图形与文字，保留原语言，不要编造图中不存在的内容。
2. 节点 type 只能使用下面这些值：
${aiKindPromptLines(diagramType)}
3. 坐标系采用归一化 [0, 1000]：左上角 (0, 0)，右下角 (1000, 1000)。还原相对位置和大致宽高。
4. 如果节点位于容器内部，parentFrameId 设为该容器 id，否则为 null。容器包括 frame、pool、lane、umlPackage、ganttAxis。
5. color 只能是 "white" | "gray" | "blue" | "green" | "yellow" | "pink"。
6. 连线填写 source、target 和 label。思维导图与组织结构图的连线表示层级。甘特图可以没有连线。
7. 如果图中没有可还原内容，返回空 nodes 与 edges，并在 summary 说明原因。`;
}

function textSystemPrompt(diagramType: DiagramType): string {
  return `你是一位专业的图示结构化生成引擎。当前目标类型是 ${diagramType}。${TYPE_GUIDE[diagramType]}
把用户的文字、Markdown 或说明转换成该类型的可编辑矢量数据。

严格遵守以下规则：
1. 只提取原文已有的内容，不要编造关键业务对象。保留原文语言。
2. 节点 type 只能使用下面这些值：
${aiKindPromptLines(diagramType)}
3. 每个节点的 text 必须写成具体内容，不能只写类型名。
4. 判断、审批或关系上的条件写入连线 label。
5. 属于容器的节点设置 parentFrameId，否则为 null。
6. 坐标可省略，布局由后续排版完成。思维导图和组织结构图用连线表达父子关系。甘特图按任务顺序列出，并包含一个时间轴。
7. 如果无法抽出任何图元，返回空 nodes 与 edges，并在 summary 说明原因。`;
}

function nodeTypeSchema() {
  return {
    type: 'string',
    enum: [...AI_NODE_KINDS],
  };
}

const VLM_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: '简洁准确的流程图中文或原语言标题（不超过 30 字）',
    },
    summary: {
      type: 'string',
      description: '一句话概括识别结果与关键流程节点',
    },
    nodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: nodeTypeSchema(),
          text: { type: 'string' },
          x: { type: 'number' },
          y: { type: 'number' },
          width: { type: 'number' },
          height: { type: 'number' },
          color: {
            type: 'string',
            enum: ['white', 'gray', 'blue', 'green', 'yellow', 'pink'],
          },
          parentFrameId: {
            anyOf: [{ type: 'string' }, { type: 'null' }],
          },
        },
        required: [
          'id',
          'type',
          'text',
          'x',
          'y',
          'width',
          'height',
          'color',
          'parentFrameId',
        ],
        additionalProperties: false,
      },
    },
    edges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          source: { type: 'string' },
          target: { type: 'string' },
          label: { type: 'string' },
          lineStyle: { type: 'string', enum: ['solid', 'dashed'] },
          routeType: {
            type: 'string',
            enum: ['smoothstep', 'straight', 'bezier'],
          },
          startArrow: {
            type: 'string',
            enum: ['none', 'arrowClosed', 'arrowOpen'],
          },
          endArrow: {
            type: 'string',
            enum: ['none', 'arrowClosed', 'arrowOpen'],
          },
        },
        required: [
          'source',
          'target',
          'label',
          'lineStyle',
          'routeType',
          'startArrow',
          'endArrow',
        ],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'summary', 'nodes', 'edges'],
  additionalProperties: false,
} as const;

const TEXT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: '简洁准确的流程图标题（不超过 30 字）',
    },
    summary: {
      type: 'string',
      description: '一句话概括生成结果与关键流程节点',
    },
    nodes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: nodeTypeSchema(),
          text: { type: 'string' },
          color: {
            type: 'string',
            enum: ['white', 'gray', 'blue', 'green', 'yellow', 'pink'],
          },
          parentFrameId: {
            anyOf: [{ type: 'string' }, { type: 'null' }],
          },
        },
        required: ['id', 'type', 'text', 'color', 'parentFrameId'],
        additionalProperties: false,
      },
    },
    edges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          source: { type: 'string' },
          target: { type: 'string' },
          label: { type: 'string' },
          lineStyle: { type: 'string', enum: ['solid', 'dashed'] },
          routeType: {
            type: 'string',
            enum: ['smoothstep', 'straight', 'bezier'],
          },
          startArrow: {
            type: 'string',
            enum: ['none', 'arrowClosed', 'arrowOpen'],
          },
          endArrow: {
            type: 'string',
            enum: ['none', 'arrowClosed', 'arrowOpen'],
          },
        },
        required: [
          'source',
          'target',
          'label',
          'lineStyle',
          'routeType',
          'startArrow',
          'endArrow',
        ],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'summary', 'nodes', 'edges'],
  additionalProperties: false,
} as const;

export interface SketchModelTarget {
  provider: AiModelProvider;
  apiBaseUrl: string;
  apiKey: string;
  modelId: string;
}

function chatCompletionsUrl(apiBaseUrl: string): string {
  return `${apiBaseUrl.replace(/\/+$/, '')}/chat/completions`;
}

function shouldFallback(error: SketchVisionError): boolean {
  return (
    error.code !== 'NO_FLOWCHART_DETECTED' &&
    error.code !== 'IMAGE_TOO_LARGE' &&
    error.code !== 'TEXT_TOO_SHORT' &&
    error.code !== 'TEXT_TOO_LONG'
  );
}

export function extractJsonFromLlmText(rawText: string): unknown {
  let cleaned = rawText.trim();
  // Strip markdown ```json ... ``` fences if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(cleaned);
  } catch {
    // Fallback: extract outermost JSON object
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('模型返回内容不是有效的 JSON 结构');
  }
}

function classifyUpstreamError(
  status: number,
  body: Record<string, unknown>,
): { error: SketchVisionError; retryable: boolean } {
  const errObj =
    typeof body.error === 'object' && body.error !== null
      ? (body.error as { code?: string; message?: string; type?: string })
      : null;
  const code = String(errObj?.code || errObj?.type || '');
  const msg = String(errObj?.message || '');

  if (status === 403 && code.includes('user_account_blocked')) {
    return {
      error: new SketchVisionError(
        403,
        'AI_ACCOUNT_BLOCKED',
        '当前项目 AI 服务受限，暂时无法使用识图功能',
      ),
      retryable: false,
    };
  }
  if (status === 412 || msg.toLowerCase().includes('usage exhausted')) {
    return {
      error: new SketchVisionError(
        412,
        'AI_QUOTA_EXHAUSTED',
        '当前项目 AI 额度已用尽，请站点管理员检查额度或余额后再试',
      ),
      retryable: false,
    };
  }
  if (status === 429 || status >= 500) {
    return {
      error: new SketchVisionError(
        503,
        'AI_TEMP_UNAVAILABLE',
        'AI 视觉识别服务当前繁忙，请稍后重试',
      ),
      retryable: true,
    };
  }

  return {
    error: new SketchVisionError(
      502,
      'AI_RECOGNITION_FAILED',
      'AI 生成请求失败，请稍后重试',
    ),
    retryable: false,
  };
}

async function callVisionCompletion(
  params: {
    target: SketchModelTarget;
    imageDataUrl: string;
    hint?: string;
    detailLevel: 'auto' | 'high';
    useJsonSchema: boolean;
    diagramType: DiagramType;
  },
  fetchImpl: typeof fetch,
): Promise<string> {
  const userTextParts = [
    `请按 ${params.diagramType} 识别这张图中的节点、文字、分组和连线，并输出结构化 JSON。`,
  ];
  if (params.hint && params.hint.trim()) {
    userTextParts.push(`用户补充说明：${params.hint.trim()}`);
  }
  if (!params.useJsonSchema) {
    userTextParts.push(
      '仅返回合法 JSON 对象，字段包含 title, summary, nodes (id, type, text, x, y, width, height, color, parentFrameId), edges (source, target, label, lineStyle, routeType, startArrow, endArrow)，不要输出多余解释。',
    );
  }

  const requestBody: Record<string, unknown> = {
    model: params.target.modelId,
    max_tokens: 8192,
    messages: [
      { role: 'system', content: vlmSystemPrompt(params.diagramType) },
      {
        role: 'user',
        content: [
          { type: 'text', text: userTextParts.join('\n') },
          {
            type: 'image_url',
            image_url: {
              url: params.imageDataUrl,
              detail: params.detailLevel,
            },
          },
        ],
      },
    ],
  };

  if (params.target.provider === 'gemini') {
    requestBody.reasoning_effort = 'low';
  }

  if (params.useJsonSchema) {
    if (params.target.provider === 'deepseek') {
      requestBody.response_format = { type: 'json_object' };
    } else {
      requestBody.response_format = {
        type: 'json_schema',
        json_schema: {
          name: 'looma_sketch_flowchart',
          strict: true,
          schema: VLM_JSON_SCHEMA,
        },
      };
    }
  }

  const endpoint = chatCompletionsUrl(params.target.apiBaseUrl);
  let lastError: SketchVisionError | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 75_000);

    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.target.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      const body = (await res.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;

      // Always inspect error field before indexing choices
      if (!res.ok || body.error) {
        const { error, retryable } = classifyUpstreamError(
          res.ok ? 502 : res.status,
          body,
        );
        lastError = error;
        if (retryable && attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        throw error;
      }

      const choices = Array.isArray(body.choices)
        ? (body.choices as Array<{
            message?: { content?: string | null };
          }>)
        : [];
      const content = choices[0]?.message?.content;
      return typeof content === 'string' ? content.trim() : '';
    } catch (err) {
      if (err instanceof SketchVisionError) {
        throw err;
      }
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' || err.message.includes('aborted'));
      lastError = new SketchVisionError(
        504,
        'AI_TIMEOUT',
        isAbort
          ? '图片识别超时，请尝试上传更清晰的局部截图'
          : '连接 AI 视觉识别服务失败，请稍后重试',
      );
      if (!isAbort && attempt === 0) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw (
    lastError ??
    new SketchVisionError(502, 'AI_RECOGNITION_FAILED', '图片识别失败')
  );
}

async function recognizeWithModel(
  input: SketchRecognitionInput,
  target: SketchModelTarget,
  fetchImpl: typeof fetch,
): Promise<SketchRecognitionOutput> {
  const detailLevel = input.detailLevel ?? 'high';
  const diagramType = diagramTypeOrDefault(input.diagramType);

  let rawContent = await callVisionCompletion(
    {
      target,
      imageDataUrl: input.imageDataUrl,
      hint: input.hint,
      detailLevel,
      useJsonSchema: true,
      diagramType,
    },
    fetchImpl,
  );

  if (!rawContent) {
    rawContent = await callVisionCompletion(
      {
        target,
        imageDataUrl: input.imageDataUrl,
        hint: input.hint,
        detailLevel,
        useJsonSchema: false,
        diagramType,
      },
      fetchImpl,
    );
  }

  if (!rawContent) {
    throw new SketchVisionError(
      502,
      'AI_EMPTY_OUTPUT',
      '视觉模型未返回识别结果，请换一张对比度更高的图片重试',
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = extractJsonFromLlmText(rawContent);
  } catch {
    throw new SketchVisionError(
      502,
      'AI_INVALID_JSON',
      'AI 识别结果格式异常，请重新尝试识别',
    );
  }

  const validated = rawVlmFlowchartSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new SketchVisionError(
      502,
      'AI_SCHEMA_MISMATCH',
      'AI 识别出的图形结构不完整，请尝试补充说明或上传更清晰的图片',
    );
  }

  const normalized = normalizeVlmFlowchart(
    validated.data,
    input.locale ?? DEFAULT_LOCALE,
    diagramType,
  );
  if (normalized.nodes.length === 0) {
    throw new SketchVisionError(
      422,
      'NO_FLOWCHART_DETECTED',
      normalized.summary ||
        '未在图片中检测到可还原的图元，请上传包含清晰图形和文字的草图或截图',
    );
  }

  return {
    ...normalized,
    model: target.modelId,
  };
}

function toTarget(model: AiModelSecret | SketchModelTarget): SketchModelTarget {
  return {
    provider: model.provider,
    apiBaseUrl: model.apiBaseUrl,
    apiKey: model.apiKey,
    modelId: model.modelId,
  };
}

export async function recognizeSketchToFlowchart(
  input: SketchRecognitionInput,
  fetchImpl: typeof fetch = outboundFetch as typeof fetch,
  models?: { primary: SketchModelTarget | null; backup: SketchModelTarget | null },
): Promise<SketchRecognitionOutput> {
  const base64Part = input.imageDataUrl.split(',')[1] ?? '';
  const estimatedBytes = Math.floor((base64Part.length * 3) / 4);
  if (estimatedBytes > 4 * 1024 * 1024) {
    throw new SketchVisionError(
      400,
      'IMAGE_TOO_LARGE',
      '图片解码体积超过 4MB，请裁切或压缩后再上传',
    );
  }

  const active = models ?? (await loadActiveAiModels());
  const primary = active.primary ? toTarget(active.primary) : null;
  const backup = active.backup ? toTarget(active.backup) : null;
  if (!primary) {
    throw new SketchVisionError(
      503,
      'AI_NOT_CONFIGURED',
      '尚未配置可用的识图模型，请先在设置中添加并启用模型',
    );
  }

  try {
    return await recognizeWithModel(input, primary, fetchImpl);
  } catch (err) {
    if (!(err instanceof SketchVisionError) || !backup || !shouldFallback(err)) {
      throw err;
    }
    try {
      return await recognizeWithModel(input, backup, fetchImpl);
    } catch (backupErr) {
      if (backupErr instanceof SketchVisionError) {
        throw backupErr;
      }
      throw new SketchVisionError(
        502,
        'AI_RECOGNITION_FAILED',
        '主要模型与备用模型均识别失败，请稍后重试',
      );
    }
  }
}

async function callTextCompletion(
  params: {
    target: SketchModelTarget;
    content: string;
    hint?: string;
    useJsonSchema: boolean;
    diagramType: DiagramType;
  },
  fetchImpl: typeof fetch,
): Promise<string> {
  const userTextParts = [
    `请把下面的内容转换成 ${params.diagramType} 的结构化 JSON。`,
    params.content.trim(),
  ];
  if (params.hint && params.hint.trim()) {
    userTextParts.push(`用户补充说明：${params.hint.trim()}`);
  }
  if (!params.useJsonSchema) {
    userTextParts.push(
      '仅返回合法 JSON 对象，字段包含 title, summary, nodes (id, type, text, color, parentFrameId), edges (source, target, label, lineStyle, routeType, startArrow, endArrow)，不要输出多余解释。',
    );
  }

  const requestBody: Record<string, unknown> = {
    model: params.target.modelId,
    max_tokens: 8192,
    messages: [
      { role: 'system', content: textSystemPrompt(params.diagramType) },
      { role: 'user', content: userTextParts.join('\n\n') },
    ],
  };

  if (params.target.provider === 'gemini') {
    requestBody.reasoning_effort = 'low';
  }

  if (params.useJsonSchema) {
    if (params.target.provider === 'deepseek') {
      requestBody.response_format = { type: 'json_object' };
    } else {
      requestBody.response_format = {
        type: 'json_schema',
        json_schema: {
          name: 'looma_text_flowchart',
          strict: true,
          schema: TEXT_JSON_SCHEMA,
        },
      };
    }
  }

  const endpoint = chatCompletionsUrl(params.target.apiBaseUrl);
  let lastError: SketchVisionError | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 75_000);

    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.target.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      const body = (await res.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;

      if (!res.ok || body.error) {
        const { error, retryable } = classifyUpstreamError(
          res.ok ? 502 : res.status,
          body,
        );
        lastError = error;
        if (retryable && attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        throw error;
      }

      const choices = Array.isArray(body.choices)
        ? (body.choices as Array<{
            message?: { content?: string | null };
          }>)
        : [];
      const content = choices[0]?.message?.content;
      return typeof content === 'string' ? content.trim() : '';
    } catch (err) {
      if (err instanceof SketchVisionError) {
        throw err;
      }
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' || err.message.includes('aborted'));
      lastError = new SketchVisionError(
        504,
        'AI_TIMEOUT',
        isAbort
          ? '流程图生成超时，请缩短内容后重试'
          : '连接 AI 生成服务失败，请稍后重试',
      );
      if (!isAbort && attempt === 0) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw (
    lastError ??
    new SketchVisionError(502, 'AI_RECOGNITION_FAILED', '流程图生成失败')
  );
}

function generatedNodesLackLabels(
  nodes: Array<{ type: string; text: string }>,
): boolean {
  const labeled = nodes.filter((node) => node.type !== 'frame');
  if (labeled.length === 0) return false;
  const blank = labeled.filter((node) => !node.text.trim()).length;
  return blank > 0 && blank >= Math.ceil(labeled.length / 2);
}

function parseGeneratedFlowchart(rawContent: string): RawGeneratedFlowchart {
  let parsedJson: unknown;
  try {
    parsedJson = extractJsonFromLlmText(rawContent);
  } catch {
    throw new SketchVisionError(
      502,
      'AI_INVALID_JSON',
      'AI 生成结果格式异常，请重新尝试',
    );
  }

  const validated = rawGeneratedFlowchartSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new SketchVisionError(
      502,
      'AI_SCHEMA_MISMATCH',
      'AI 生成的图形结构不完整，请尝试补充说明后重试',
    );
  }
  if (generatedNodesLackLabels(validated.data.nodes)) {
    throw new SketchVisionError(
      502,
      'AI_SCHEMA_MISMATCH',
      'AI 生成的节点缺少具体步骤文字，请重新尝试',
    );
  }
  return validated.data;
}

async function generateTextWithModel(
  input: TextGenerationInput,
  target: SketchModelTarget,
  fetchImpl: typeof fetch,
): Promise<SketchRecognitionOutput> {
  const diagramType = diagramTypeOrDefault(input.diagramType);
  let rawContent = await callTextCompletion(
    {
      target,
      content: input.content,
      hint: input.hint,
      useJsonSchema: true,
      diagramType,
    },
    fetchImpl,
  );

  let parsed: RawGeneratedFlowchart | null = null;
  let lastParseError: SketchVisionError | null = null;
  if (rawContent) {
    try {
      parsed = parseGeneratedFlowchart(rawContent);
    } catch (err) {
      if (err instanceof SketchVisionError) lastParseError = err;
      else throw err;
    }
  }

  if (!parsed) {
    rawContent = await callTextCompletion(
      {
        target,
        content: input.content,
        hint: input.hint,
        useJsonSchema: false,
        diagramType,
      },
      fetchImpl,
    );
    if (!rawContent) {
      throw (
        lastParseError ??
        new SketchVisionError(
          502,
          'AI_EMPTY_OUTPUT',
          '模型未返回生成结果，请补充更具体的流程步骤后重试',
        )
      );
    }
    parsed = parseGeneratedFlowchart(rawContent);
  }

  const normalized = normalizeGeneratedFlowchart(
    parsed,
    input.locale ?? DEFAULT_LOCALE,
    'TB',
    diagramType,
  );
  if (normalized.nodes.length === 0) {
    throw new SketchVisionError(
      422,
      'NO_FLOWCHART_DETECTED',
      normalized.summary ||
        '未从文本中识别到可生成的图元，请补充更具体的内容后重试',
    );
  }

  return {
    ...normalized,
    model: target.modelId,
  };
}

function tryNormalizeMermaid(
  content: string,
  locale: AppLocale,
  diagramType: DiagramType,
): SketchRecognitionOutput | null {
  if (diagramType !== 'flowchart' || !looksLikeMermaidFlowchart(content)) return null;
  const parsed = parseMermaidFlowchart(content);
  if (!parsed || parsed.nodes.length === 0) return null;
  const normalized = normalizeGeneratedFlowchart(
    parsed,
    locale,
    mermaidLayoutDirection(content),
    diagramType,
  );
  if (normalized.nodes.length === 0) return null;
  return {
    ...normalized,
    title: normalized.title === 'Mermaid flowchart' ? parsed.title : normalized.title,
    model: 'mermaid',
  };
}

export async function generateFlowchartFromText(
  input: TextGenerationInput,
  fetchImpl: typeof fetch = outboundFetch as typeof fetch,
  models?: { primary: SketchModelTarget | null; backup: SketchModelTarget | null },
): Promise<SketchRecognitionOutput> {
  const locale = input.locale ?? DEFAULT_LOCALE;
  const diagramType = diagramTypeOrDefault(input.diagramType);
  const mermaid = tryNormalizeMermaid(input.content, locale, diagramType);
  if (mermaid) return mermaid;

  const active = models ?? (await loadActiveAiModels());
  const primary = active.primary ? toTarget(active.primary) : null;
  const backup = active.backup ? toTarget(active.backup) : null;
  if (!primary) {
    throw new SketchVisionError(
      503,
      'AI_NOT_CONFIGURED',
      '尚未配置可用的 AI 模型，请先在设置中添加并启用模型',
    );
  }

  try {
    return await generateTextWithModel(input, primary, fetchImpl);
  } catch (err) {
    if (!(err instanceof SketchVisionError) || !backup || !shouldFallback(err)) {
      throw err;
    }
    try {
      return await generateTextWithModel(input, backup, fetchImpl);
    } catch (backupErr) {
      if (backupErr instanceof SketchVisionError) {
        throw backupErr;
      }
      throw new SketchVisionError(
        502,
        'AI_RECOGNITION_FAILED',
        '主要模型与备用模型均生成失败，请稍后重试',
      );
    }
  }
}

export function canGenerateTextWithoutModel(
  content: string,
  diagramType: DiagramType = 'flowchart',
): boolean {
  return tryNormalizeMermaid(content, DEFAULT_LOCALE, diagramTypeOrDefault(diagramType)) !== null;
}
