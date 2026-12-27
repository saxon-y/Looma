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

export type FlowNodeType =
  | 'startEnd'
  | 'process'
  | 'decision'
  | 'io'
  | 'subprocess'
  | 'text'
  | 'frame'
  | 'ellipse'
  | 'sticky'
  | 'image'
  | 'embed'
  | 'freedraw'
  | 'line';

export const FLOW_NODE_TYPES: FlowNodeType[] = [
  'startEnd',
  'process',
  'decision',
  'io',
  'subprocess',
  'text',
  'frame',
  'ellipse',
  'sticky',
  'image',
  'embed',
  'freedraw',
  'line',
];

export const PLACEABLE_NODE_TYPES: FlowNodeType[] = [
  'startEnd',
  'process',
  'decision',
  'io',
  'subprocess',
  'text',
  'frame',
  'ellipse',
  'sticky',
];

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

export const NODE_DEFAULTS: Record<FlowNodeType, NodeDefaultSpec> = {
  startEnd: {
    type: 'startEnd',
    label: '开始/结束',
    defaultText: '开始',
    width: 148,
    height: 46,
    fill: '#FFFFFF',
    stroke: '#1F2937',
    textColor: '#1F2937',
    lineStyle: 'solid',
  },
  process: {
    type: 'process',
    label: '流程步骤',
    defaultText: '流程步骤',
    width: 168,
    height: 54,
    fill: '#FFFFFF',
    stroke: '#1F2937',
    textColor: '#1F2937',
    lineStyle: 'solid',
  },
  decision: {
    type: 'decision',
    label: '条件判断',
    defaultText: '条件判断',
    width: 156,
    height: 96,
    fill: '#FEFCE8',
    stroke: '#CA8A04',
    textColor: '#713F12',
    lineStyle: 'solid',
  },
  io: {
    type: 'io',
    label: '输入/输出',
    defaultText: '输入数据',
    width: 168,
    height: 54,
    fill: '#EFF6FF',
    stroke: '#3B82F6',
    textColor: '#1E3A8A',
    lineStyle: 'solid',
  },
  subprocess: {
    type: 'subprocess',
    label: '子流程',
    defaultText: '子流程模块',
    width: 176,
    height: 56,
    fill: '#F3F4F6',
    stroke: '#4B5563',
    textColor: '#1F2937',
    lineStyle: 'solid',
  },
  text: {
    type: 'text',
    label: '纯文本',
    defaultText: '说明文本',
    width: 140,
    height: 36,
    fill: 'transparent',
    stroke: 'transparent',
    textColor: '#374151',
    lineStyle: 'solid',
  },
  frame: {
    type: 'frame',
    label: '分组容器',
    defaultText: '阶段分组',
    width: 420,
    height: 280,
    fill: 'rgba(255,255,255,0.45)',
    stroke: '#CBD5E1',
    textColor: '#64748B',
    lineStyle: 'dashed',
  },
  ellipse: {
    type: 'ellipse',
    label: '椭圆',
    defaultText: '椭圆',
    width: 148,
    height: 88,
    fill: '#FFFFFF',
    stroke: '#1F2937',
    textColor: '#1F2937',
    lineStyle: 'solid',
  },
  sticky: {
    type: 'sticky',
    label: '便签',
    defaultText: '便签',
    width: 180,
    height: 180,
    fill: '#FEFCE8',
    stroke: '#CA8A04',
    textColor: '#713F12',
    lineStyle: 'solid',
  },
  image: {
    type: 'image',
    label: '图片',
    defaultText: '',
    width: 280,
    height: 180,
    fill: '#F3F4F6',
    stroke: '#CBD5E1',
    textColor: '#4B5563',
    lineStyle: 'solid',
  },
  embed: {
    type: 'embed',
    label: '网页嵌入',
    defaultText: '',
    width: 360,
    height: 220,
    fill: '#FFFFFF',
    stroke: '#CBD5E1',
    textColor: '#4B5563',
    lineStyle: 'solid',
  },
  freedraw: {
    type: 'freedraw',
    label: '手绘',
    defaultText: '',
    width: 40,
    height: 40,
    fill: 'transparent',
    stroke: '#1F2937',
    textColor: '#1F2937',
    lineStyle: 'solid',
  },
  line: {
    type: 'line',
    label: '直线',
    defaultText: '',
    width: 120,
    height: 24,
    fill: 'transparent',
    stroke: '#1F2937',
    textColor: '#1F2937',
    lineStyle: 'solid',
  },
};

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
