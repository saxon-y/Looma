import type { FlowEdgeModel, FlowNodeModel } from './types.js';

interface TreeNode {
  id: string;
  children: string[];
}

function buildForest(
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
): { roots: string[]; tree: Map<string, TreeNode> } {
  const tree = new Map<string, TreeNode>();
  for (const node of nodes) {
    tree.set(node.id, { id: node.id, children: [] });
  }
  const incoming = new Set<string>();
  for (const edge of edges) {
    const parent = tree.get(edge.source);
    const child = tree.get(edge.target);
    if (!parent || !child) continue;
    if (!parent.children.includes(edge.target)) parent.children.push(edge.target);
    incoming.add(edge.target);
  }
  const roots = nodes.filter((node) => !incoming.has(node.id)).map((node) => node.id);
  return { roots: roots.length ? roots : nodes.slice(0, 1).map((node) => node.id), tree };
}

function subtreeSize(id: string, tree: Map<string, TreeNode>, sizes: Map<string, number>): number {
  const cached = sizes.get(id);
  if (cached !== undefined) return cached;
  const node = tree.get(id);
  if (!node || node.children.length === 0) {
    sizes.set(id, 1);
    return 1;
  }
  const size = node.children.reduce((sum, child) => sum + subtreeSize(child, tree, sizes), 0);
  sizes.set(id, Math.max(1, size));
  return sizes.get(id)!;
}

export function layoutTreeDiagram(
  nodes: FlowNodeModel[],
  edges: FlowEdgeModel[],
  direction: 'right' | 'down',
): FlowNodeModel[] {
  if (nodes.length === 0) return nodes;
  const byId = new Map(nodes.map((node) => [node.id, { ...node }]));
  const { roots, tree } = buildForest(nodes, edges);
  const sizes = new Map<string, number>();
  const gapX = direction === 'right' ? 72 : 36;
  const gapY = direction === 'right' ? 18 : 72;

  const place = (id: string, originX: number, originY: number): { width: number; height: number } => {
    const node = byId.get(id);
    if (!node) return { width: 0, height: 0 };
    const children = tree.get(id)?.children ?? [];
    if (direction === 'right') {
      let cursorY = originY;
      let maxChildWidth = 0;
      let totalHeight = 0;
      for (const child of children) {
        const box = place(child, originX + node.width + gapX, cursorY);
        cursorY += box.height + gapY;
        totalHeight += box.height + gapY;
        maxChildWidth = Math.max(maxChildWidth, box.width);
      }
      if (children.length) totalHeight -= gapY;
      const height = Math.max(node.height, totalHeight || node.height);
      node.x = Math.round(originX);
      node.y = Math.round(originY + (height - node.height) / 2);
      return { width: node.width + (children.length ? gapX + maxChildWidth : 0), height };
    }

    let cursorX = originX;
    let maxChildHeight = 0;
    let totalWidth = 0;
    for (const child of children) {
      const box = place(child, cursorX, originY + node.height + gapY);
      cursorX += box.width + gapX;
      totalWidth += box.width + gapX;
      maxChildHeight = Math.max(maxChildHeight, box.height);
    }
    if (children.length) totalWidth -= gapX;
    const width = Math.max(node.width, totalWidth || node.width);
    node.x = Math.round(originX + (width - node.width) / 2);
    node.y = Math.round(originY);
    return { width, height: node.height + (children.length ? gapY + maxChildHeight : 0) };
  };

  let cursor = 80;
  for (const root of roots) {
    subtreeSize(root, tree, sizes);
    const box = place(root, direction === 'right' ? 80 : cursor, direction === 'right' ? cursor : 80);
    cursor += (direction === 'right' ? box.height : box.width) + 48;
  }

  return nodes.map((node) => byId.get(node.id) ?? node);
}
