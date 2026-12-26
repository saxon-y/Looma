import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  normalizeVlmFlowchart,
  serializeDiagramToSvg,
  type RawVlmFlowchart,
} from '@looma/shared';
import { createApp } from '../src/app.js';
import { registerByEmail, sessionCookie } from './auth-helper.js';
import {
  extractJsonFromLlmText,
  recognizeSketchToFlowchart,
  SketchVisionError,
  type SketchModelTarget,
} from '../src/services/sketch-vision.js';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const TEST_PRIMARY: SketchModelTarget = {
  provider: 'gemini',
  apiBaseUrl: 'https://mock-gemini.local',
  apiKey: 'mock-secret-key',
  modelId: 'gemini-3.8-flash',
};

const TEST_BACKUP: SketchModelTarget = {
  provider: 'deepseek',
  apiBaseUrl: 'https://mock-deepseek.local',
  apiKey: 'backup-secret-key',
  modelId: 'deepseek-flash',
};

const TEST_MODELS = { primary: TEST_PRIMARY, backup: null };

describe('AI Sketch Geometry Normalizer (packages/shared)', () => {
  it('scales normalized 0..1000 graph, separates overlapping nodes, wraps frames with relative child coordinates, and chooses smart handles', () => {
    const raw: RawVlmFlowchart = {
      title: '请假审批流程',
      summary: '包含发起、主管审批判断与结果通知',
      nodes: [
        {
          id: 'f1',
          type: 'frame',
          text: '审批阶段',
          x: 150,
          y: 200,
          width: 700,
          height: 450,
          color: 'blue',
          parentFrameId: null,
        },
        {
          id: 'n1',
          type: 'startEnd',
          text: '提交请假申请',
          x: 420,
          y: 40,
          width: 160,
          height: 60,
          color: 'white',
          parentFrameId: null,
        },
        // Deliberately placed almost on top of n3 to verify de-collision
        {
          id: 'n2',
          type: 'decision',
          text: '请假天数是否大于三天',
          x: 410,
          y: 280,
          width: 160,
          height: 100,
          color: 'yellow',
          parentFrameId: 'f1',
        },
        {
          id: 'n3',
          type: 'process',
          text: '直属主管审批',
          x: 415,
          y: 295,
          width: 160,
          height: 70,
          color: 'blue',
          parentFrameId: 'f1',
        },
        {
          id: 'n4',
          type: 'startEnd',
          text: '审批完成并归档',
          x: 420,
          y: 760,
          width: 160,
          height: 60,
          color: 'green',
          parentFrameId: null,
        },
      ],
      edges: [
        {
          source: 'n1',
          target: 'n2',
          label: '',
          lineStyle: 'solid',
          routeType: 'smoothstep',
          startArrow: 'none',
          endArrow: 'arrowClosed',
        },
        {
          source: 'n2',
          target: 'n3',
          label: '否',
          lineStyle: 'solid',
          routeType: 'smoothstep',
          startArrow: 'none',
          endArrow: 'arrowClosed',
        },
        {
          source: 'n3',
          target: 'n4',
          label: '通过',
          lineStyle: 'solid',
          routeType: 'smoothstep',
          startArrow: 'none',
          endArrow: 'arrowClosed',
        },
        // Dangling and self-loop edges should be dropped cleanly
        {
          source: 'n2',
          target: 'non-existent',
          label: '无效',
          lineStyle: 'solid',
          routeType: 'smoothstep',
          startArrow: 'none',
          endArrow: 'arrowClosed',
        },
        {
          source: 'n2',
          target: 'n2',
          label: '自环',
          lineStyle: 'solid',
          routeType: 'smoothstep',
          startArrow: 'none',
          endArrow: 'arrowClosed',
        },
      ],
    };

    const result = normalizeVlmFlowchart(raw);
    expect(result.title).toBe('请假审批流程');
    expect(result.stats).toEqual({
      nodeCount: 4,
      edgeCount: 3,
      frameCount: 1,
    });

    const frame = result.nodes.find((n) => n.type === 'frame');
    expect(frame).toBeDefined();
    expect(frame?.zIndex).toBe(0);

    const children = result.nodes.filter((n) => n.parentId === frame?.id);
    expect(children.length).toBe(2);
    // Child coordinates must be parent-relative inside the frame
    for (const c of children) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(20);
      expect(c.x + c.width).toBeLessThanOrEqual(frame!.width + 4);
      expect(c.y + c.height).toBeLessThanOrEqual(frame!.height + 4);
    }

    // Verify de-collision: the two originally overlapping nodes do not overlap anymore
    const [c1, c2] = children;
    const sepX = Math.abs(c1.x + c1.width / 2 - (c2.x + c2.width / 2));
    const sepY = Math.abs(c1.y + c1.height / 2 - (c2.y + c2.height / 2));
    const noOverlap =
      sepX >= (c1.width + c2.width) / 2 || sepY >= (c1.height + c2.height) / 2;
    expect(noOverlap).toBe(true);

    // Verify SVG serialization succeeds cleanly on normalized output
    const svgOut = serializeDiagramToSvg(result.nodes, result.edges, {
      scope: 'all',
      background: 'white',
    });
    expect(svgOut.svg).toContain('<svg ');
    expect(svgOut.svg).toContain('提交请假申请');
    expect(svgOut.svg).toContain('通过');
  });
});

describe('Server VLM Sketch Vision Service (mocked fetch)', () => {

  it('extracts JSON from markdown fences and prose safely', () => {
    const fenced = '好的，识别结果如下：\n```json\n{"title":"测试","nodes":[]}\n```';
    expect(extractJsonFromLlmText(fenced)).toEqual({ title: '测试', nodes: [] });
  });

  it('sends max_tokens (not max_completion_tokens) to the configured model and normalizes structured output', async () => {
    const mockFetch = vi.fn(async (url: unknown, init?: RequestInit) => {
      expect(String(url)).toBe('https://mock-gemini.local/chat/completions');
      const sent = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      expect(sent.model).toBe(TEST_PRIMARY.modelId);
      expect(sent.max_tokens).toBe(8192);
      expect(sent.max_completion_tokens).toBeUndefined();
      expect(sent.reasoning_effort).toBe('low');
      expect(sent.response_format).toBeDefined();

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: '手绘下单流程',
                  summary: '2 节点 1 连线',
                  nodes: [
                    {
                      id: 'a',
                      type: 'startEnd',
                      text: '开始下单',
                      x: 100,
                      y: 100,
                      width: 150,
                      height: 60,
                      color: 'white',
                      parentFrameId: null,
                    },
                    {
                      id: 'b',
                      type: 'process',
                      text: '支付结算',
                      x: 100,
                      y: 350,
                      width: 160,
                      height: 70,
                      color: 'blue',
                      parentFrameId: null,
                    },
                  ],
                  edges: [
                    {
                      source: 'a',
                      target: 'b',
                      label: '提交',
                      lineStyle: 'solid',
                      routeType: 'smoothstep',
                      startArrow: 'none',
                      endArrow: 'arrowClosed',
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const out = await recognizeSketchToFlowchart(
      { imageDataUrl: TINY_PNG_DATA_URL, hint: '中文订单流' },
      mockFetch,
      TEST_MODELS,
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(out.model).toBe(TEST_PRIMARY.modelId);
    expect(out.nodes.length).toBe(2);
    expect(out.edges.length).toBe(1);
    expect(out.edges[0].label).toBe('提交');
  });

  it('retries once without response_format when primary structured call returns empty content', async () => {
    let callCount = 0;
    const mockFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      callCount += 1;
      const sent = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      if (callCount === 1) {
        expect(sent.response_format).toBeDefined();
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '' } }] }),
          { status: 200 },
        );
      }
      expect(sent.response_format).toBeUndefined();
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  '```json\n{"title":"降级解析成功","summary":"ok","nodes":[{"id":"n1","type":"process","text":"核心节点","x":200,"y":200,"width":150,"height":60,"color":"white","parentFrameId":null}],"edges":[]}\n```',
              },
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const out = await recognizeSketchToFlowchart(
      { imageDataUrl: TINY_PNG_DATA_URL },
      mockFetch,
      TEST_MODELS,
    );
    expect(callCount).toBe(2);
    expect(out.title).toBe('降级解析成功');
    expect(out.nodes.length).toBe(1);
  });

  it('stops without retrying on 403 user_account_blocked and 412 usage exhausted', async () => {
    const blockedFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ error: { code: 'user_account_blocked', message: 'blocked' } }),
        { status: 403 },
      ),
    ) as unknown as typeof fetch;

    await expect(
      recognizeSketchToFlowchart(
        { imageDataUrl: TINY_PNG_DATA_URL },
        blockedFetch,
        TEST_MODELS,
      ),
    ).rejects.toMatchObject({ status: 403, code: 'AI_ACCOUNT_BLOCKED' });
    expect(blockedFetch).toHaveBeenCalledTimes(1);

    const quotaFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ error: { message: 'usage exhausted' } }),
        { status: 412 },
      ),
    ) as unknown as typeof fetch;

    await expect(
      recognizeSketchToFlowchart(
        { imageDataUrl: TINY_PNG_DATA_URL },
        quotaFetch,
        TEST_MODELS,
      ),
    ).rejects.toBeInstanceOf(SketchVisionError);
    expect(quotaFetch).toHaveBeenCalledTimes(1);
  });

  it('falls back to the backup model when the primary model fails', async () => {
    const mockFetch = vi.fn(async (url: unknown) => {
      if (String(url).includes('mock-gemini.local')) {
        return new Response(
          JSON.stringify({ error: { message: 'upstream down' } }),
          { status: 503 },
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: '备用模型识别',
                  summary: 'ok',
                  nodes: [
                    {
                      id: 'n1',
                      type: 'process',
                      text: '备用节点',
                      x: 200,
                      y: 200,
                      width: 150,
                      height: 60,
                      color: 'white',
                      parentFrameId: null,
                    },
                  ],
                  edges: [],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const out = await recognizeSketchToFlowchart(
      { imageDataUrl: TINY_PNG_DATA_URL },
      mockFetch,
      { primary: TEST_PRIMARY, backup: TEST_BACKUP },
    );
    expect(out.model).toBe(TEST_BACKUP.modelId);
    expect(out.title).toBe('备用模型识别');
    expect(mockFetch.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

describe('AI Sketch Route Auth & Seeded Document Creation (isolated DB)', () => {
  let app: FastifyInstance;
  let ownerCookie = '';
  let viewerToken = '';
  let docId = '';
  let linkToken = '';

  beforeAll(async () => {
    app = await createApp({
      enableFrontend: false,
      enableWebSocket: false,
      logger: false,
    });
    await app.ready();

    const owner = await registerByEmail(app, `sketch-owner-${Date.now()}@example.com`);
    ownerCookie = owner.cookie;

    const r2 = await app.inject({
      method: 'POST',
      url: '/api/auth/guest',
      payload: { nickname: '只读访客' },
    });
    viewerToken = r2.json().data.token;

    const created = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: { title: '目标画布', template: 'blank' },
    });
    docId = created.json().data.id;
    linkToken = created.json().data.linkToken;

    await app.inject({
      method: 'PATCH',
      url: `/api/documents/${docId}/share`,
      cookies: sessionCookie(ownerCookie),
      payload: { linkPermission: 'viewer', allowGuest: true },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated requests, invalid image payloads, and viewer-only callers targeting a docId', async () => {
    const noAuth = await app.inject({
      method: 'POST',
      url: '/api/ai/sketch-to-flowchart',
      payload: { imageDataUrl: TINY_PNG_DATA_URL },
    });
    expect(noAuth.statusCode).toBe(401);

    const badImg = await app.inject({
      method: 'POST',
      url: '/api/ai/sketch-to-flowchart',
      cookies: sessionCookie(ownerCookie),
      payload: { imageDataUrl: 'https://example.com/not-data-url.png' },
    });
    expect(badImg.statusCode).toBe(400);

    const viewerBlocked = await app.inject({
      method: 'POST',
      url: '/api/ai/sketch-to-flowchart',
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: {
        imageDataUrl: TINY_PNG_DATA_URL,
        docId,
        shareToken: linkToken,
      },
    });
    expect(viewerBlocked.statusCode).toBe(403);

    const unconfigured = await app.inject({
      method: 'POST',
      url: '/api/ai/sketch-to-flowchart',
      cookies: sessionCookie(ownerCookie),
      payload: { imageDataUrl: TINY_PNG_DATA_URL },
    });
    expect(unconfigured.statusCode).toBe(503);
    expect(unconfigured.json().error.code).toBe('AI_NOT_CONFIGURED');
  });

  it('creates a new document seeded with AI-normalized initialDiagram and generates SVG thumbnail', async () => {
    const normalized = normalizeVlmFlowchart({
      title: '白板草图新建文档',
      summary: '2 节点',
      nodes: [
        { id: '1', type: 'startEnd', text: '草图起点', x: 100, y: 100, width: 140, height: 60 },
        { id: '2', type: 'process', text: '核心执行', x: 100, y: 320, width: 160, height: 70 },
      ],
      edges: [{ source: '1', target: '2', label: '下一步' }],
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: {
        title: normalized.title,
        initialDiagram: {
          nodes: normalized.nodes,
          edges: normalized.edges,
        },
      },
    });
    expect(res.statusCode).toBe(201);
    const newId = res.json().data.id;

    const detail = await app.inject({
      method: 'GET',
      url: `/api/documents/${newId}`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.title).toBe('白板草图新建文档');
    expect(detail.json().data.thumbnailSvg).toContain('<svg ');
    expect(detail.json().data.thumbnailSvg).toContain('草图起点');
  });
});
