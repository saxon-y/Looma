import {
  looksLikeMermaidFlowchart,
  mermaidLayoutDirection,
  normalizeGeneratedFlowchart,
  normalizeVlmFlowchart,
  parseMermaidFlowchart,
  rawGeneratedFlowchartSchema,
  rawVlmFlowchartSchema,
  type AiModelProvider,
  type AppLocale,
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
}

export interface SketchRecognitionOutput extends NormalizedSketchResult {
  model: string;
}

export interface TextGenerationInput {
  content: string;
  hint?: string;
  locale?: AppLocale;
}

const VLM_SYSTEM_PROMPT = `你是一位专业的流程图与架构图视觉解析引擎，专门负责把用户上传的白板手绘草图、纸笔草图或静态流程图截图，精准还原为结构化的矢量流程图数据。

严格遵守以下识别与映射规则：
1. 完整识别图中所有可见图形与文字（中英文均保留原意，修正明显笔误或模糊涂改，不要编造图中不存在的步骤）。
2. 节点类型（type）必须精确映射到以下 7 种之一：
   - "startEnd": 椭圆、胶囊、圆角起止框（如“开始”、“结束”、“Start”、“End”）
   - "process": 普通矩形、流程操作框、系统处理步骤
   - "decision": 菱形、条件判断/审批分叉节点
   - "io": 平行四边形、数据输入/输出/表单/文档框
   - "subprocess": 双竖线矩形、独立子流程或外部服务模块
   - "text": 没有外框的独立说明文字、标题或注释
   - "frame": 包裹多个节点的虚线框、泳道、阶段分组区域
3. 坐标系采用归一化 [0, 1000] 空间：
   - 图片左上角为 (0, 0)，右下角为 (1000, 1000)。
   - 请忠实还原每个节点在原图中的相对空间位置 (x, y) 与大致宽高 (width, height)，保持原图的从上到下或从左到右流向。
4. 分组归属：如果某个节点位于一个 "frame" 分组容器内部，将其 parentFrameId 设为该 frame 的 id，否则设为 null。
5. 语义低饱和色板（color，可选）：根据原图颜色或语义映射为 "white" | "gray" | "blue" | "green" | "yellow" | "pink" 之一（判断节点常用 yellow，起止或成功可用 green，异常/拒绝可用 pink，普通步骤用 white 或 blue）。
6. 连线（edges）：
   - 识别所有箭头或连接线段，准确填写 source（起点节点 id）和 target（终点节点 id）。
   - 若箭头旁写有分支条件文字（如“是”、“否”、“通过”、“驳回”、“超时”等），填入 label；无标签则为空字符串 ""。
   - 虚线连接设为 lineStyle: "dashed"，实线为 "solid"；普通流程图默认 routeType: "smoothstep"。
   - 双向箭头设 startArrow: "arrowClosed", endArrow: "arrowClosed"；无箭头连线两者均为 "none"；常规单向箭头为 startArrow: "none", endArrow: "arrowClosed"。
7. 如果图片中完全不包含任何流程图/框图/节点，请返回空数组 nodes: [] 与 edges: []，并在 summary 中简短说明原因。`;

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
          type: {
            type: 'string',
            enum: [
              'startEnd',
              'process',
              'decision',
              'io',
              'subprocess',
              'text',
              'frame',
            ],
          },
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

const TEXT_SYSTEM_PROMPT = `你是一位专业的流程图结构化生成引擎，负责把用户提供的文字描述、Markdown 步骤或流程说明，转换成可编辑的矢量流程图数据。

严格遵守以下规则：
1. 只根据用户给出的内容提取步骤、判断、输入输出、子流程和分组，不要编造原文没有的关键业务步骤。若原文缺少明确起点或终点，可以补充“开始”“结束”。
2. 节点类型（type）必须精确映射到以下 7 种之一：
   - "startEnd": 开始、结束、起点、终点
   - "process": 普通处理步骤
   - "decision": 条件判断、审批分叉
   - "io": 输入、输出、表单、文档
   - "subprocess": 独立子流程或外部服务
   - "text": 说明文字或注释
   - "frame": 阶段、角色、系统边界或泳道分组
3. 保留原文语言，不要翻译节点文字。每个节点的 text 必须写成原文中的具体步骤或判断内容，不能留空，也不能只写“流程步骤”“条件判断”“输入数据”“开始/结束”这类类型名；起点和终点除外。
4. 判断节点的分支条件写入对应连线的 label，例如“是”“否”“通过”“驳回”。
5. 如果某个节点属于某个 frame，将其 parentFrameId 设为该 frame 的 id，否则设为 null。
6. 坐标可省略。布局由后续排版引擎完成。
7. 如果内容无法抽出任何流程步骤，返回空数组 nodes: [] 与 edges: []，并在 summary 中简短说明原因。`;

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
          type: {
            type: 'string',
            enum: [
              'startEnd',
              'process',
              'decision',
              'io',
              'subprocess',
              'text',
              'frame',
            ],
          },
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
  },
  fetchImpl: typeof fetch,
): Promise<string> {
  const userTextParts = [
    '请仔细识别这张白板手绘草图或流程图截图中的所有图形节点、文字内容、分组容器与有向连线，并输出结构化 JSON。',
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
      { role: 'system', content: VLM_SYSTEM_PROMPT },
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

  let rawContent = await callVisionCompletion(
    {
      target,
      imageDataUrl: input.imageDataUrl,
      hint: input.hint,
      detailLevel,
      useJsonSchema: true,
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
  );
  if (normalized.nodes.length === 0) {
    throw new SketchVisionError(
      422,
      'NO_FLOWCHART_DETECTED',
      normalized.summary ||
        '未在图片中检测到可还原的流程图节点，请上传包含清晰图形和文字的草图或截图',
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
  },
  fetchImpl: typeof fetch,
): Promise<string> {
  const userTextParts = [
    '请把下面的文字描述、Markdown 步骤或流程说明转换成结构化流程图 JSON。',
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
      { role: 'system', content: TEXT_SYSTEM_PROMPT },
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
  let rawContent = await callTextCompletion(
    {
      target,
      content: input.content,
      hint: input.hint,
      useJsonSchema: true,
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
  );
  if (normalized.nodes.length === 0) {
    throw new SketchVisionError(
      422,
      'NO_FLOWCHART_DETECTED',
      normalized.summary ||
        '未从文本中识别到可生成的流程图节点，请补充更具体的步骤或判断条件',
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
): SketchRecognitionOutput | null {
  if (!looksLikeMermaidFlowchart(content)) return null;
  const parsed = parseMermaidFlowchart(content);
  if (!parsed || parsed.nodes.length === 0) return null;
  const normalized = normalizeGeneratedFlowchart(
    parsed,
    locale,
    mermaidLayoutDirection(content),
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
  const mermaid = tryNormalizeMermaid(input.content, locale);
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

export function canGenerateTextWithoutModel(content: string): boolean {
  return tryNormalizeMermaid(content, DEFAULT_LOCALE) !== null;
}
