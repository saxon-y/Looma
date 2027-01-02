import {
  createDefaultNodeStyle,
  mergeStyleForNewNode,
  type ArrowType,
  type EdgeRouteType,
  type FlowEdgeModel,
  type FlowNodeStyle,
  type FlowNodeType,
  type LineStyle,
  type Roughness,
} from '@looma/shared';

export interface CurrentEdgeStyle {
  routeType: EdgeRouteType;
  lineStyle: LineStyle;
  stroke: string;
  strokeWidth: 1 | 1.5 | 2;
  startArrow: ArrowType;
  endArrow: ArrowType;
  opacity: number;
  roughness: Roughness;
}

export const DEFAULT_CURRENT_NODE_STYLE: FlowNodeStyle = createDefaultNodeStyle('process');

export const DEFAULT_CURRENT_EDGE_STYLE: CurrentEdgeStyle = {
  routeType: 'smoothstep',
  lineStyle: 'solid',
  stroke: '#4B5563',
  strokeWidth: 1.5,
  startArrow: 'none',
  endArrow: 'arrowClosed',
  opacity: 1,
  roughness: 0,
};

export function styleForNewNode(
  type: FlowNodeType,
  current: FlowNodeStyle,
): FlowNodeStyle {
  return mergeStyleForNewNode(type, current);
}

export function styleForNewEdge(
  current: CurrentEdgeStyle,
): Omit<FlowEdgeModel, 'id' | 'source' | 'sourceHandle' | 'target' | 'targetHandle' | 'label'> {
  return {
    routeType: current.routeType,
    lineStyle: current.lineStyle,
    stroke: current.stroke,
    strokeWidth: current.strokeWidth,
    startArrow: current.startArrow,
    endArrow: current.endArrow,
    opacity: current.opacity,
    roughness: current.roughness,
  };
}
