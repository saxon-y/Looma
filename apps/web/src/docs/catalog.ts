export const DOC_SLUGS = [
  'index',
  'getting-started',
  'workspace',
  'billing',
  'drawing',
  'styles',
  'library',
  'shortcuts',
  'collaboration',
  'comments',
  'sharing',
  'export-versions',
  'sketch-ai',
  'self-host',
  'development',
  'contributing',
  'faq',
] as const;

export type DocSlug = (typeof DOC_SLUGS)[number];

export function isDocSlug(value: string): value is DocSlug {
  return (DOC_SLUGS as readonly string[]).includes(value);
}

export const DOC_NAV_KEYS: Record<DocSlug, string> = {
  index: 'docs.nav.index',
  'getting-started': 'docs.nav.gettingStarted',
  workspace: 'docs.nav.workspace',
  billing: 'docs.nav.billing',
  drawing: 'docs.nav.drawing',
  styles: 'docs.nav.styles',
  library: 'docs.nav.library',
  shortcuts: 'docs.nav.shortcuts',
  collaboration: 'docs.nav.collaboration',
  comments: 'docs.nav.comments',
  sharing: 'docs.nav.sharing',
  'export-versions': 'docs.nav.exportVersions',
  'sketch-ai': 'docs.nav.sketchAi',
  'self-host': 'docs.nav.selfHost',
  development: 'docs.nav.development',
  contributing: 'docs.nav.contributing',
  faq: 'docs.nav.faq',
};

export const DOC_NAV_GROUPS: Array<{
  id: string;
  labelKey: string;
  slugs: DocSlug[];
}> = [
  {
    id: 'start',
    labelKey: 'docs.group.start',
    slugs: ['index', 'getting-started', 'workspace', 'billing'],
  },
  {
    id: 'draw',
    labelKey: 'docs.group.draw',
    slugs: ['drawing', 'styles', 'library', 'shortcuts'],
  },
  {
    id: 'collab',
    labelKey: 'docs.group.collab',
    slugs: ['collaboration', 'comments', 'sharing'],
  },
  {
    id: 'output',
    labelKey: 'docs.group.output',
    slugs: ['export-versions', 'sketch-ai'],
  },
  {
    id: 'ops',
    labelKey: 'docs.group.ops',
    slugs: ['self-host', 'development', 'contributing', 'faq'],
  },
];

export function adjacentDocSlugs(slug: DocSlug): {
  prev: DocSlug | null;
  next: DocSlug | null;
} {
  const index = DOC_SLUGS.indexOf(slug);
  return {
    prev: index > 0 ? DOC_SLUGS[index - 1] : null,
    next: index >= 0 && index < DOC_SLUGS.length - 1 ? DOC_SLUGS[index + 1] : null,
  };
}
