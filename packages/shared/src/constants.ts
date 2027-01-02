import {
  NODE_KIND_SPECS,
  NODE_KINDS,
  type NodeKind,
} from './node-kinds.js';

export type FlowNodeType = NodeKind;
export { NODE_KINDS as FLOW_NODE_TYPES, PLACEABLE_NODE_KINDS as PLACEABLE_NODE_TYPES } from './node-kinds.js';

export interface PalettePreset {
  id: string;
  name: string;
  fill: string;
  stroke: string;
  textColor: string;
}

export const NODE_PALETTE: PalettePreset[] = [
  { id: 'white', name: '素白', fill: '#FFFFFF', stroke: '#1F2937', textColor: '#1F2937' },
  { id: 'gray', name: '浅灰', fill: '#F3F4F6', stroke: '#4B5563', textColor: '#1F2937' },
  { id: 'blue', name: '雾蓝', fill: '#EFF6FF', stroke: '#3B82F6', textColor: '#1E3A8A' },
  { id: 'green', name: '浅绿', fill: '#F0FDF4', stroke: '#16A34A', textColor: '#14532D' },
  { id: 'yellow', name: '暖黄', fill: '#FEFCE8', stroke: '#CA8A04', textColor: '#713F12' },
  { id: 'pink', name: '淡粉', fill: '#FEF2F2', stroke: '#DC2626', textColor: '#991B1B' },
];

export const COLLABORATOR_COLORS = [
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#0891B2',
  '#4F46E5',
  '#EA580C',
] as const;

export function pickColorForKey(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return COLLABORATOR_COLORS[hash % COLLABORATOR_COLORS.length];
}

export interface NodeDefaultSpec {
  type: FlowNodeType;
  label: string;
  defaultText: string;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  textColor: string;
  lineStyle: 'solid' | 'dashed';
}

export const NODE_DEFAULTS: Record<FlowNodeType, NodeDefaultSpec> = Object.fromEntries(
  NODE_KINDS.map((kind) => {
    const spec = NODE_KIND_SPECS[kind];
    return [
      kind,
      {
        type: kind,
        label: kind,
        defaultText: '',
        width: spec.defaults.width,
        height: spec.defaults.height,
        fill: spec.defaults.fill,
        stroke: spec.defaults.stroke,
        textColor: spec.defaults.textColor,
        lineStyle: spec.defaults.lineStyle,
      } satisfies NodeDefaultSpec,
    ];
  }),
) as Record<FlowNodeType, NodeDefaultSpec>;

export const FONT_STACKS: Record<'sans' | 'serif' | 'mono' | 'hand', string> = {
  sans: '"Inter", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
  serif: '"Source Serif 4", "Songti SC", "Noto Serif CJK SC", serif',
  mono: '"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace',
  hand: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive',
};

export const FONT_SIZES = [12, 14, 16, 20, 24, 32] as const;

export function lineDasharray(style: 'solid' | 'dashed' | 'dotted'): string | undefined {
  if (style === 'dashed') return '6 4';
  if (style === 'dotted') return '2 3';
  return undefined;
}

export type EffectiveRole = 'none' | 'viewer' | 'commenter' | 'editor' | 'owner';
export type MemberRole = 'viewer' | 'commenter' | 'editor';
export type LinkPermission = 'none' | 'viewer' | 'commenter' | 'editor';

export const ROLE_WEIGHT: Record<EffectiveRole, number> = {
  none: 0,
  viewer: 1,
  commenter: 2,
  editor: 3,
  owner: 4,
};
