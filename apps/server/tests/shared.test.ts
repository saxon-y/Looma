import { describe, expect, it } from 'vitest';
import { resolveTestDatabaseUrl } from './database-url.js';
import * as Y from 'yjs';
import {
  NODE_DEFAULTS,
  autoSnapshotLabel,
  duplicateDocumentTitle,
  localizedNodeDefaultText,
  resolveDocumentRole,
  LOCALE_REGISTRY,
  SUPPORTED_LOCALES,
  localeNativeName,
  resolveLocale,
  parseSitePath,
  withSiteLocale,
  docsSlugFromPath,
  canvasPath,
  canvasDocIdFromPath,
  serializeDiagramToSvg,
  freedrawSvgPath,
  prepareFreedrawPoints,
  untitledDocumentTitle,
  createNodeModel,
  createSeedDiagram,
  getDiagramTypeSpec,
  publicLibraryItemsFor,
  layoutTreeDiagram,
  type FlowEdgeModel,
  type FlowNodeModel,
} from '@looma/shared';

describe('Permission resolution matrix', () => {
  const baseDoc = {
    ownerId: 'u_owner',
    linkToken: 'tok_secret',
    linkPermission: 'viewer' as const,
    allowGuest: true,
    deletedAt: null,
  };

  it('grants owner role regardless of shareToken', () => {
    const role = resolveDocumentRole(
      baseDoc,
      { type: 'user', id: 'u_owner', name: 'Owner', color: '#2563EB' },
      null,
      null,
    );
    expect(role).toBe('owner');
  });

  it('grants highest of explicit member role and valid linkPermission', () => {
    const role = resolveDocumentRole(
      { ...baseDoc, linkPermission: 'commenter' },
      { type: 'user', id: 'u_member', name: 'Member', color: '#059669' },
      'viewer',
      'tok_secret',
    );
    expect(role).toBe('commenter');

    const memberHigher = resolveDocumentRole(
      { ...baseDoc, linkPermission: 'viewer' },
      { type: 'user', id: 'u_member', name: 'Member', color: '#059669' },
      'editor',
      'tok_secret',
    );
    expect(memberHigher).toBe('editor');
  });

  it('denies guest access when allowGuest is false even with valid shareToken', () => {
    const role = resolveDocumentRole(
      { ...baseDoc, linkPermission: 'editor', allowGuest: false },
      { type: 'guest', id: 'guest:g1', name: 'Guest', color: '#D97706' },
      null,
      'tok_secret',
    );
    expect(role).toBe('none');
  });

  it('caps guests and anonymous visitors at viewer even when the link grants edit', () => {
    const guestRole = resolveDocumentRole(
      { ...baseDoc, linkPermission: 'editor', allowGuest: true },
      { type: 'guest', id: 'guest:g1', name: 'Guest', color: '#D97706' },
      null,
      'tok_secret',
    );
    expect(guestRole).toBe('viewer');

    const anonymousRole = resolveDocumentRole(
      { ...baseDoc, linkPermission: 'commenter', allowGuest: true },
      null,
      null,
      'tok_secret',
    );
    expect(anonymousRole).toBe('viewer');
  });

  it('denies access when shareToken mismatches and user is not member', () => {
    const role = resolveDocumentRole(
      { ...baseDoc, linkPermission: 'editor', allowGuest: true },
      { type: 'guest', id: 'guest:g1', name: 'Guest', color: '#D97706' },
      null,
      'wrong_token',
    );
    expect(role).toBe('none');
  });
});

describe('Pure vector SVG serializer', () => {
  const sampleNodes: FlowNodeModel[] = [
    {
      id: 'n1',
      type: 'startEnd',
      x: 100,
      y: 40,
      width: 148,
      height: 46,
      text: '开始',
      style: {
        fill: '#FFFFFF',
        stroke: '#1F2937',
        textColor: '#1F2937',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: null,
      groupId: null,
      zIndex: 10,
    },
    {
      id: 'n2',
      type: 'decision',
      x: 96,
      y: 140,
      width: 156,
      height: 96,
      text: '条件 <验证 & 通过>?',
      style: {
        fill: '#FEFCE8',
        stroke: '#CA8A04',
        textColor: '#713F12',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: null,
      groupId: null,
      zIndex: 11,
    },
  ];

  const sampleEdges: FlowEdgeModel[] = [
    {
      id: 'e1',
      source: 'n1',
      sourceHandle: 'bottom',
      target: 'n2',
      targetHandle: 'top',
      routeType: 'smoothstep',
      lineStyle: 'solid',
      stroke: '#4B5563',
      strokeWidth: 1.5,
      startArrow: 'none',
      endArrow: 'arrowClosed',
      label: '校验',
    },
  ];

  it('serializes ellipse, dotted strokes, opacity and hyperlinks', () => {
    const nodes: FlowNodeModel[] = [
      {
        ...sampleNodes[0],
        id: 'ell',
        type: 'ellipse',
        text: '圆',
        hyperlink: 'https://example.com',
        style: {
          ...sampleNodes[0].style,
          lineStyle: 'dotted',
          opacity: 0.6,
          fillStyle: 'hachure',
        },
      },
    ];
    const out = serializeDiagramToSvg(nodes, [], {
      scope: 'all',
      background: 'white',
    });
    expect(out.svg).toContain('stroke-dasharray="2 3"');
    expect(out.svg).toContain('opacity="0.6"');
    expect(out.svg).toContain('https://example.com');
    expect(out.svg).toContain('<pattern');
    expect(out.svg).not.toContain('font-family=""');
    expect(out.svg).toContain('font-family="&apos;Inter&apos;');
  });

  it('produces valid XML SVG containing nodes, escaped text, edges and labels', () => {
    const out = serializeDiagramToSvg(sampleNodes, sampleEdges, {
      scope: 'all',
      background: 'white',
      padding: 24,
    });
    expect(out.svg).toContain('<svg ');
    expect(out.svg).toContain('<polygon');
    expect(out.svg).toContain('&lt;验证 &amp;');
    expect(out.svg).toContain('通过&gt;?');
    expect(out.svg).toContain('校验');
    expect(out.width).toBeGreaterThan(150);
    expect(out.height).toBeGreaterThan(180);
  });

  it('renders freedraw as a smoothed filled outline', () => {
    const d = freedrawSvgPath(
      [
        { x: 0, y: 0 },
        { x: 12, y: 8 },
        { x: 28, y: 4 },
        { x: 40, y: 18 },
      ],
      1.5,
    );
    expect(d.startsWith('M ')).toBe(true);
    expect(d).toContain(' Q ');
    expect(d.endsWith(' Z')).toBe(true);

    const noisy = Array.from({ length: 49 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      return {
        x: 80 + Math.cos(angle) * 60 + Math.sin(i * 12.9898) * 1.6,
        y: 80 + Math.sin(angle) * 60 + Math.cos(i * 7.13) * 1.6,
      };
    });
    const radialStd = (pts: Array<{ x: number; y: number }>) => {
      const cx = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
      const cy = pts.reduce((sum, p) => sum + p.y, 0) / pts.length;
      const radii = pts.map((p) => Math.hypot(p.x - cx, p.y - cy));
      const mean = radii.reduce((sum, r) => sum + r, 0) / radii.length;
      return Math.sqrt(radii.reduce((sum, r) => sum + (r - mean) ** 2, 0) / radii.length);
    };
    const prepared = prepareFreedrawPoints(noisy);
    expect(radialStd(prepared)).toBeLessThan(radialStd(noisy));

    const node: FlowNodeModel = {
      id: 'draw1',
      type: 'freedraw',
      x: 10,
      y: 10,
      width: 80,
      height: 40,
      text: '',
      style: {
        fill: 'transparent',
        stroke: '#1F2937',
        textColor: '#1F2937',
        strokeWidth: 1.5,
        lineStyle: 'solid',
        textAlign: 'center',
      },
      parentId: null,
      groupId: null,
      zIndex: 1,
      points: [
        { x: 8, y: 12 },
        { x: 24, y: 20 },
        { x: 48, y: 10 },
      ],
    };
    const out = serializeDiagramToSvg([node], [], {
      scope: 'all',
      background: 'white',
    });
    expect(out.svg).toContain('fill="#1F2937"');
    expect(out.svg).toContain(' Q ');
  });

  it('supports selection-only export scope', () => {
    const out = serializeDiagramToSvg(sampleNodes, sampleEdges, {
      scope: 'selection',
      selectedNodeIds: ['n1'],
      background: 'transparent',
    });
    expect(out.svg).toContain('开始');
    expect(out.svg).not.toContain('校验');
  });
});

describe('Yjs CRDT concurrent editing & personal UndoManager isolation', () => {
  it('merges concurrent edits from two collaborators and isolates Undo per user', () => {
    const LOCAL_A = 'local-a';
    const LOCAL_B = 'local-b';

    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const nodesA = docA.getMap<Y.Map<unknown>>('nodes');
    const nodesB = docB.getMap<Y.Map<unknown>>('nodes');

    const undoA = new Y.UndoManager([nodesA], {
      trackedOrigins: new Set([LOCAL_A]),
    });

    // Sync helper
    const sync = () => {
      Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
      Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));
    };

    // User A creates node 1
    docA.transact(() => {
      const m = new Y.Map<unknown>();
      m.set('id', 'n1');
      m.set('type', 'process');
      m.set('width', NODE_DEFAULTS.process.width);
      nodesA.set('n1', m);
    }, LOCAL_A);
    undoA.stopCapturing();

    // User B concurrently creates node 2
    docB.transact(() => {
      const m = new Y.Map<unknown>();
      m.set('id', 'n2');
      m.set('type', 'decision');
      m.set('width', NODE_DEFAULTS.decision.width);
      nodesB.set('n2', m);
    }, LOCAL_B);

    sync();
    expect(nodesA.has('n1')).toBe(true);
    expect(nodesA.has('n2')).toBe(true);
    expect(nodesB.has('n1')).toBe(true);
    expect(nodesB.has('n2')).toBe(true);

    // User A presses Undo -> only n1 is undone, User B's n2 stays untouched!
    undoA.undo();
    sync();

    expect(nodesA.has('n1')).toBe(false);
    expect(nodesA.has('n2')).toBe(true);
    expect(nodesB.has('n1')).toBe(false);
    expect(nodesB.has('n2')).toBe(true);

    undoA.destroy();
    docA.destroy();
    docB.destroy();
  });
});

describe('Locale helpers', () => {
  it('resolves Accept-Language and browser tags', () => {
    expect(resolveLocale('en-US,en;q=0.9')).toBe('en');
    expect(resolveLocale('zh-TW')).toBe('zh-CN');
    expect(resolveLocale('ja-JP')).toBe('ja');
    expect(resolveLocale('fr-FR')).toBe('fr');
    expect(resolveLocale('de-DE')).toBe('zh-CN');
    expect(resolveLocale(null)).toBe('zh-CN');
    expect(SUPPORTED_LOCALES).toEqual(LOCALE_REGISTRY.map((item) => item.id));
    expect(localeNativeName('ja')).toBe('日本語');
    expect(localeNativeName('fr')).toBe('Français');
  });

  it('parses marketing and docs locale prefixes', () => {
    expect(parseSitePath('/')).toEqual({
      locale: null,
      explicitDefaultLocale: false,
      pathname: '/',
    });
    expect(parseSitePath('/en/docs/drawing')).toEqual({
      locale: 'en',
      explicitDefaultLocale: false,
      pathname: '/docs/drawing',
    });
    expect(parseSitePath('/zh-CN/docs')).toEqual({
      locale: 'zh-CN',
      explicitDefaultLocale: true,
      pathname: '/docs',
    });
    expect(withSiteLocale('zh-CN', '/docs')).toBe('/docs');
    expect(withSiteLocale('en', '/')).toBe('/en');
    expect(withSiteLocale('ja', '/docs/drawing')).toBe('/ja/docs/drawing');
    expect(docsSlugFromPath('/docs')).toBe('index');
    expect(docsSlugFromPath('/docs/sharing')).toBe('sharing');
    expect(docsSlugFromPath('/docs/shortcuts')).toBe('shortcuts');
    expect(docsSlugFromPath('/docs/faq')).toBe('faq');
    expect(canvasPath('abc')).toBe('/canvas/abc');
    expect(canvasDocIdFromPath('/canvas/abc')).toBe('abc');
    expect(canvasDocIdFromPath('/doc/abc')).toBe('abc');
  });

  it('localizes system-generated titles and node defaults', () => {
    expect(untitledDocumentTitle('en')).toBe('Untitled flowchart');
    expect(untitledDocumentTitle('zh-CN', 'whiteboard')).toBe('未命名白板');
    expect(untitledDocumentTitle('en', 'gantt')).toBe('Untitled Gantt chart');
    expect(untitledDocumentTitle('ja')).toBe('無題のフローチャート');
    expect(untitledDocumentTitle('fr')).toBe('Organigramme sans titre');
    expect(duplicateDocumentTitle('Flow', 'en')).toBe('Flow (copy)');
    expect(duplicateDocumentTitle('流程', 'zh-CN')).toBe('流程（副本）');
    expect(duplicateDocumentTitle('フロー', 'ja')).toBe('フロー（コピー）');
    expect(duplicateDocumentTitle('Flux', 'fr')).toBe('Flux (copie)');
    expect(localizedNodeDefaultText('en', 'decision')).toBe('Decision');
    expect(localizedNodeDefaultText('ja', 'decision')).toBe('条件分岐');
    expect(localizedNodeDefaultText('fr', 'decision')).toBe('Décision');
    expect(autoSnapshotLabel('en', new Date('2026-01-02T03:04:00'))).toMatch(
      /^Auto snapshot /,
    );
  });

  it('creates nodes from the registry and seeds typed diagrams', () => {
    const rect = createNodeModel({
      kind: 'rect',
      locale: 'en',
      x: 10,
      y: 20,
    });
    expect(rect.type).toBe('rect');
    expect(rect.text).toBe('Rectangle');
    expect(rect.width).toBe(168);
    expect(getDiagramTypeSpec('whiteboard').primaryTools[0]).toBe('sticky');
    expect(getDiagramTypeSpec('flowchart').primaryTools).toContain('process');
    expect(publicLibraryItemsFor('whiteboard').map((item) => item.id)).toEqual([
      'lib-sticky',
      'lib-rect',
    ]);
    const mindmap = createSeedDiagram('mindmap', 'zh-CN');
    expect(mindmap.nodes).toHaveLength(1);
    expect(mindmap.nodes[0]?.type).toBe('topic');
    const laidOut = layoutTreeDiagram(
      [
        { ...mindmap.nodes[0]!, id: 'root', x: 0, y: 0 },
        { ...mindmap.nodes[0]!, id: 'child', x: 0, y: 0, text: 'child' },
      ],
      [
        {
          id: 'e1',
          source: 'root',
          sourceHandle: 'right',
          target: 'child',
          targetHandle: 'left',
          routeType: 'bezier',
          lineStyle: 'solid',
          stroke: '#4B5563',
          strokeWidth: 1.5,
          startArrow: 'none',
          endArrow: 'none',
          label: '',
        },
      ],
      'right',
    );
    expect(laidOut.find((node) => node.id === 'child')!.x).toBeGreaterThan(
      laidOut.find((node) => node.id === 'root')!.x,
    );
  });
});

describe('Test database URL', () => {
  it('rewrites the development database to looma_test', () => {
    const rewritten = resolveTestDatabaseUrl(
      'mysql://looma:looma@127.0.0.1:3306/looma',
    );
    expect(new URL(rewritten).pathname).toBe('/looma_test');
  });

  it('keeps an existing looma_test URL', () => {
    const rewritten = resolveTestDatabaseUrl(
      'mysql://looma:looma@127.0.0.1:3306/looma_test',
    );
    expect(new URL(rewritten).pathname).toBe('/looma_test');
  });

  it('rejects any other database name', () => {
    expect(() =>
      resolveTestDatabaseUrl('mysql://looma:looma@127.0.0.1:3306/production'),
    ).toThrow(/looma_test/);
  });
});
