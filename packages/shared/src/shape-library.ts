import type { FlowNodeType } from './constants.js';
import type { FlowEdgeModel, FlowNodeModel } from './types.js';
import { createDefaultNodeStyle } from './diagram-normalize.js';
import { getDiagramTypeSpec, type DiagramType } from './diagram-types.js';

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
    name: 'lib-start-end',
    nodes: [node('a', 'startEnd', 0, 0, '开始', 148, 46)],
    edges: [],
  },
  {
    id: 'lib-decision',
    name: 'lib-decision',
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
    name: 'lib-sticky',
    nodes: [node('s', 'sticky', 0, 0, '备注', 180, 180)],
    edges: [],
  },
  {
    id: 'lib-ellipse',
    name: 'lib-ellipse',
    nodes: [node('o', 'ellipse', 0, 0, '说明', 148, 88)],
    edges: [],
  },
  {
    id: 'lib-rect',
    name: 'lib-rect',
    nodes: [node('r', 'rect', 0, 0, '说明', 168, 54)],
    edges: [],
  },
  {
    id: 'lib-swimlane',
    name: 'lib-swimlane',
    nodes: [
      node('p', 'pool', 0, 0, '泳池', 520, 240),
      { ...node('l1', 'lane', 28, 28, '泳道 A', 480, 96), parentId: 'p' },
      { ...node('l2', 'lane', 28, 132, '泳道 B', 480, 96), parentId: 'p' },
    ],
    edges: [],
  },
  {
    id: 'lib-topic',
    name: 'lib-topic',
    nodes: [node('t', 'topic', 0, 0, '主题', 148, 44)],
    edges: [],
  },
  {
    id: 'lib-org-person',
    name: 'lib-org-person',
    nodes: [node('o', 'orgPerson', 0, 0, '岗位', 168, 72)],
    edges: [],
  },
  {
    id: 'lib-uml-class',
    name: 'lib-uml-class',
    nodes: [node('c', 'umlClass', 0, 0, 'ClassName', 188, 120)],
    edges: [],
  },
  {
    id: 'lib-uml-usecase',
    name: 'lib-uml-usecase',
    nodes: [
      node('a', 'umlActor', 0, 20, 'Actor', 72, 112),
      node('u', 'umlUseCase', 140, 40, 'Use case', 168, 72),
    ],
    edges: [{ ...edge('e1', 'a', 'u'), sourceHandle: 'right', targetHandle: 'left', endArrow: 'none' }],
  },
  {
    id: 'lib-er-entity',
    name: 'lib-er-entity',
    nodes: [
      node('e', 'erEntity', 80, 40, 'Entity', 168, 64),
      node('a', 'erAttribute', 0, 0, 'id', 132, 56),
    ],
    edges: [{ ...edge('e1', 'e', 'a'), sourceHandle: 'top', targetHandle: 'bottom', endArrow: 'none' }],
  },
  {
    id: 'lib-bpmn-task',
    name: 'lib-bpmn-task',
    nodes: [
      node('s', 'bpmnStart', 0, 16, '', 56, 56),
      node('t', 'bpmnTask', 100, 12, 'Task', 168, 64),
      node('e', 'bpmnEnd', 312, 16, '', 56, 56),
    ],
    edges: [
      { ...edge('e1', 's', 't'), sourceHandle: 'right', targetHandle: 'left' },
      { ...edge('e2', 't', 'e'), sourceHandle: 'right', targetHandle: 'left' },
    ],
  },
  {
    id: 'lib-gantt-task',
    name: 'lib-gantt-task',
    nodes: [node('g', 'ganttTask', 0, 0, 'Task', 240, 36)],
    edges: [],
  },
];

export function publicLibraryItemsFor(diagramType: DiagramType): LibraryItem[] {
  const ids = new Set(getDiagramTypeSpec(diagramType).libraryItemIds);
  return PUBLIC_LIBRARY_ITEMS.filter((item) => ids.has(item.id));
}
