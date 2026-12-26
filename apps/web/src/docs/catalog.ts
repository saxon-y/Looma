export const DOC_SLUGS = [
  'index',
  'getting-started',
  'drawing',
  'collaboration',
  'comments',
  'sharing',
  'export-versions',
  'sketch-ai',
  'self-host',
  'development',
] as const;

export type DocSlug = (typeof DOC_SLUGS)[number];

export function isDocSlug(value: string): value is DocSlug {
  return (DOC_SLUGS as readonly string[]).includes(value);
}

export const DOC_NAV_KEYS: Record<DocSlug, string> = {
  index: 'docs.nav.index',
  'getting-started': 'docs.nav.gettingStarted',
  drawing: 'docs.nav.drawing',
  collaboration: 'docs.nav.collaboration',
  comments: 'docs.nav.comments',
  sharing: 'docs.nav.sharing',
  'export-versions': 'docs.nav.exportVersions',
  'sketch-ai': 'docs.nav.sketchAi',
  'self-host': 'docs.nav.selfHost',
  development: 'docs.nav.development',
};
