import type { RawVlmNode } from './sketch-normalizer.js';
import type { FlowchartLayoutDirection } from './flowchart-layout.js';
import type { RawVlmEdge, RawVlmFlowchart } from './sketch-normalizer.js';

const HEADER_RE = /^(flowchart|graph)\s+(TD|TB|BT|LR|RL)\b/i;
const EDGE_SPLIT_RE =
  /\s*(<-->|<--|-->|---|-\.->|-\.-|==>|===|--\s+.+?\s+-->|-\.\s+.+?\s+\.->)\s*/;

interface ParsedNode {
  id: string;
  type: RawVlmNode['type'];
  text: string;
  parentFrameId: string | null;
}

function stripMermaidSource(raw: string): string {
  let text = raw.trim();
  const fence = text.match(/```(?:mermaid)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) text = fence[1].trim();
  return text
    .split('\n')
    .map((line) => line.replace(/%%.*$/, '').trimEnd())
    .join('\n')
    .trim();
}

export function looksLikeMermaidFlowchart(raw: string): boolean {
  const text = stripMermaidSource(raw);
  const first = text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  return Boolean(first && HEADER_RE.test(first));
}

export function mermaidLayoutDirection(raw: string): FlowchartLayoutDirection {
  const text = stripMermaidSource(raw);
  const first = text
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  const match = first?.match(HEADER_RE);
  const dir = match?.[2]?.toUpperCase();
  return dir === 'LR' || dir === 'RL' ? 'LR' : 'TB';
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseNodeToken(token: string): ParsedNode | null {
  const raw = token.trim().replace(/;+$/, '');
  if (!raw) return null;

  const patterns: Array<{ re: RegExp; type: RawVlmNode['type'] }> = [
    { re: /^([A-Za-z][\w-]*)\(\[(.+)\]\)$/s, type: 'startEnd' },
    { re: /^([A-Za-z][\w-]*)\(\((.+)\)\)$/s, type: 'startEnd' },
    { re: /^([A-Za-z][\w-]*)\[\[(.+)\]\]$/s, type: 'subprocess' },
    { re: /^([A-Za-z][\w-]*)\[\/(.+)\/\]$/s, type: 'io' },
    { re: /^([A-Za-z][\w-]*)\[\\(.+)\\\]$/s, type: 'io' },
    { re: /^([A-Za-z][\w-]*)\{(.+)\}$/s, type: 'decision' },
    { re: /^([A-Za-z][\w-]*)\((.+)\)$/s, type: 'startEnd' },
    { re: /^([A-Za-z][\w-]*)\[(.+)\]$/s, type: 'process' },
  ];

  for (const pattern of patterns) {
    const match = raw.match(pattern.re);
    if (match) {
      return {
        id: match[1],
        type: pattern.type,
        text: unquote(match[2]),
        parentFrameId: null,
      };
    }
  }

  if (/^[A-Za-z][\w-]*$/.test(raw)) {
    return { id: raw, type: 'process', text: raw, parentFrameId: null };
  }
  return null;
}

function inferTypeFromText(type: RawVlmNode['type'], text: string): RawVlmNode['type'] {
  if (type !== 'process') return type;
  const value = text.trim().toLowerCase();
  if (
    /^(开始|结束|start|end|开始流程|结束流程)$/i.test(text.trim()) ||
    value === 'yes' ||
    value === 'no'
  ) {
    if (/^(开始|结束|start|end|开始流程|结束流程)$/i.test(text.trim())) {
      return 'startEnd';
    }
  }
  return type;
}

function upsertNode(
  nodes: Map<string, ParsedNode>,
  parsed: ParsedNode,
  parentFrameId: string | null,
): void {
  const existing = nodes.get(parsed.id);
  const nextType = inferTypeFromText(parsed.type, parsed.text);
  if (!existing) {
    nodes.set(parsed.id, {
      ...parsed,
      type: nextType,
      parentFrameId,
    });
    return;
  }
  if (parsed.text && parsed.text !== parsed.id) existing.text = parsed.text;
  if (parsed.type !== 'process' || existing.type === 'process') {
    existing.type = inferTypeFromText(parsed.type === 'process' ? existing.type : parsed.type, existing.text);
  }
  if (parentFrameId && !existing.parentFrameId) existing.parentFrameId = parentFrameId;
}

function parseEdgeLine(
  line: string,
): { left: string; right: string; label: string; dashed: boolean } | null {
  const labeled = line.match(
    /^(.*?)\s*(<-->|-->|---|-\.->|==>)\s*\|([^|]+)\|\s*(.*)$/,
  );
  if (labeled) {
    return {
      left: labeled[1].trim(),
      right: labeled[4].trim(),
      label: labeled[3].trim(),
      dashed: labeled[2].includes('.'),
    };
  }

  const textLabeled = line.match(/^(.*?)\s*--\s+(.+?)\s+-->\s*(.*)$/);
  if (textLabeled) {
    return {
      left: textLabeled[1].trim(),
      right: textLabeled[3].trim(),
      label: textLabeled[2].trim(),
      dashed: false,
    };
  }

  const dottedLabeled = line.match(/^(.*?)\s*-\.\s+(.+?)\s+\.->\s*(.*)$/);
  if (dottedLabeled) {
    return {
      left: dottedLabeled[1].trim(),
      right: dottedLabeled[3].trim(),
      label: dottedLabeled[2].trim(),
      dashed: true,
    };
  }

  if (!EDGE_SPLIT_RE.test(line)) return null;
  const parts = line.split(EDGE_SPLIT_RE).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 3) return null;
  return {
    left: parts[0],
    right: parts[parts.length - 1],
    label: '',
    dashed: parts[1]?.includes('.') ?? false,
  };
}

export function parseMermaidFlowchart(raw: string): RawVlmFlowchart | null {
  if (!looksLikeMermaidFlowchart(raw)) return null;

  const text = stripMermaidSource(raw);
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const nodes = new Map<string, ParsedNode>();
  const edges: RawVlmEdge[] = [];
  const frames: ParsedNode[] = [];
  const frameStack: string[] = [];
  let title = '';

  for (const line of lines) {
    if (HEADER_RE.test(line) || line === 'end') {
      if (line === 'end') frameStack.pop();
      continue;
    }

    const subgraph = line.match(/^subgraph\s+(?:([A-Za-z][\w-]*)\s+)?(?:\[(.+)\]|(.+))$/i);
    if (subgraph) {
      const id = subgraph[1] || `frame_${frames.length + 1}`;
      const frameTitle = unquote(subgraph[2] || subgraph[3] || id);
      frames.push({
        id,
        type: 'frame',
        text: frameTitle,
        parentFrameId: frameStack[frameStack.length - 1] ?? null,
      });
      frameStack.push(id);
      if (!title) title = frameTitle;
      continue;
    }

    const parentFrameId = frameStack[frameStack.length - 1] ?? null;
    const edge = parseEdgeLine(line);
    if (edge) {
      const left = parseNodeToken(edge.left);
      const right = parseNodeToken(edge.right);
      if (!left || !right) continue;
      upsertNode(nodes, left, parentFrameId);
      upsertNode(nodes, right, parentFrameId);
      edges.push({
        source: left.id,
        target: right.id,
        label: edge.label,
        lineStyle: edge.dashed ? 'dashed' : 'solid',
        routeType: 'smoothstep',
        startArrow: 'none',
        endArrow: 'arrowClosed',
      });
      continue;
    }

    const node = parseNodeToken(line);
    if (node) upsertNode(nodes, node, parentFrameId);
  }

  if (nodes.size === 0) return null;

  const rawNodes: RawVlmNode[] = [
    ...frames.map((frame) => ({
      id: frame.id,
      type: 'frame' as const,
      text: frame.text,
      x: 0,
      y: 0,
      color: 'blue' as const,
      parentFrameId: frame.parentFrameId,
    })),
    ...[...nodes.values()].map((node) => ({
      id: node.id,
      type: node.type,
      text: node.text,
      x: 0,
      y: 0,
      color:
        node.type === 'decision'
          ? ('yellow' as const)
          : node.type === 'startEnd'
            ? ('green' as const)
            : ('white' as const),
      parentFrameId: node.parentFrameId,
    })),
  ];

  return {
    title: title || 'Mermaid flowchart',
    summary: '',
    nodes: rawNodes,
    edges,
  };
}
