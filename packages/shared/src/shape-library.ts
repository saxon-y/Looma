import type { FlowNodeType } from './constants.js';
import type { FlowEdgeModel, FlowNodeModel } from './types.js';
import { createDefaultNodeStyle } from './diagram-normalize.js';

export interface LibraryItem {
  id: string;
  name: string;
  nodes: FlowNodeModel[];
  edges: FlowEdgeModel[];
}

function node(
  id: string,
  type: FlowNodeType,
  x: number,
  y: number,
  text: string,
  width: number,
  height: number,
): FlowNodeModel {
  return {
    id,
    type,
    x,
    y,
    width,
    height,
    text,
    style: createDefaultNodeStyle(type),
    parentId: null,
    groupId: null,
    zIndex: 10,
  };
}

function edge(id: string, source: string, target: string): FlowEdgeModel {
  return {
    id,
    source,
    sourceHandle: 'bottom',
    target,
    targetHandle: 'top',
    routeType: 'smoothstep',
    lineStyle: 'solid',
    stroke: '#4B5563',
    strokeWidth: 1.5,
    startArrow: 'none',
    endArrow: 'arrowClosed',
    label: '',
  };
}

export const PUBLIC_LIBRARY_ITEMS: LibraryItem[] = [
  {
    id: 'lib-start-end',
    name: '开始 / 结束',
    nodes: [node('a', 'startEnd', 0, 0, '开始', 148, 46)],
    edges: [],
  },
  {
    id: 'lib-decision',
    name: '判断分支',
    nodes: [
      node('d', 'decision', 40, 0, '是否通过?', 156, 96),
      node('y', 'process', 0, 150, '通过', 120, 48),
      node('n', 'process', 160, 150, '驳回', 120, 48),
    ],
    edges: [
      { ...edge('e1', 'd', 'y'), sourceHandle: 'bottom', targetHandle: 'top', label: '是' },
      { ...edge('e2', 'd', 'n'), sourceHandle: 'bottom', targetHandle: 'top', label: '否' },
    ],
  },
  {
    id: 'lib-sticky',
    name: '便签',
    nodes: [node('s', 'sticky', 0, 0, '备注', 180, 180)],
    edges: [],
  },
  {
    id: 'lib-ellipse',
    name: '椭圆',
    nodes: [node('o', 'ellipse', 0, 0, '说明', 148, 88)],
    edges: [],
  },
];
