/**
 * Single allowlist of the how-it-works Markdown that may render in the app and
 * be served as MCP resources.
 *
 * Every entry is an in-app page under `docs/web/` or an article under
 * `docs/guides/`. Operator docs (`docs/plans`, `docs/agent-*`, `docs/ops-*`,
 * `docs/shipping.md`, `docs/tech-decisions.md`) deliberately stay outside this
 * list and can never be requested as an in-app route or MCP resource.
 *
 * The app reads the rendered Markdown from `in-app-doc-markdown.json` (generated
 * from these files by `npm run sync:doc-markdown`), and the MCP server serves
 * the same snapshot so a hosted instance needs no `docs/` tree at runtime.
 */

export type InAppDocFile = {
  /** Stable MCP resource slug: `triangle://docs/<slug>`. */
  slug: string;
  title: string;
  /** Repo-relative Markdown path. */
  file: string;
  /** App route that renders the same Markdown. */
  route: string;
};

export const IN_APP_DOC_FILES = {
  docs: { slug: 'index', title: 'Docs', file: 'docs/web/index.md', route: '/docs' },
  gettingStarted: {
    slug: 'getting-started',
    title: 'Getting started',
    file: 'docs/web/getting-started.md',
    route: '/docs/getting-started'
  },
  techStack: {
    slug: 'tech-stack',
    title: 'Tech stack',
    file: 'docs/web/tech-stack.md',
    route: '/docs/tech-stack'
  },
  releases: {
    slug: 'releases',
    title: 'Releases',
    file: 'docs/web/releases.md',
    route: '/docs/releases'
  },
  glossary: {
    slug: 'glossary',
    title: 'Glossary',
    file: 'docs/web/glossary.md',
    route: '/docs/glossary'
  },
  guides: { slug: 'guides', title: 'Guides', file: 'docs/web/guides.md', route: '/guides' },
  guideFirstImage: {
    slug: 'first-image',
    title: 'Your first image',
    file: 'docs/guides/first-image/README.md',
    route: '/guides/first-image'
  },
  guideConnectMcp: {
    slug: 'connect-mcp',
    title: 'Connect MCP',
    file: 'docs/guides/connect-mcp/README.md',
    route: '/guides/connect-mcp'
  },
  guideExportAndPrint: {
    slug: 'export-and-print',
    title: 'Export and print',
    file: 'docs/guides/export-and-print/README.md',
    route: '/guides/export-and-print'
  },
  lab: { slug: 'lab', title: 'Lab', file: 'docs/web/lab.md', route: '/docs/lab' },
  labEngines: {
    slug: 'lab-engines',
    title: 'Engine pins',
    file: 'docs/web/lab-engines.md',
    route: '/docs/lab/engines'
  },
  labImages: {
    slug: 'lab-images',
    title: 'Images and pixel fill',
    file: 'docs/web/lab-images.md',
    route: '/docs/lab/images'
  },
  labTone: { slug: 'lab-tone', title: 'Tone', file: 'docs/web/lab-tone.md', route: '/docs/lab/tone' },
  labPlacement: {
    slug: 'lab-placement',
    title: 'Placement',
    file: 'docs/web/lab-placement.md',
    route: '/docs/lab/placement'
  },
  labFields: {
    slug: 'lab-fields',
    title: 'Fields',
    file: 'docs/web/lab-fields.md',
    route: '/docs/lab/fields'
  },
  rolls: { slug: 'rolls', title: 'Rolls', file: 'docs/web/rolls.md', route: '/docs/rolls' },
  recipes: {
    slug: 'recipes',
    title: 'Recipes',
    file: 'docs/web/recipes.md',
    route: '/docs/recipes'
  },
  presets: {
    slug: 'presets',
    title: 'Presets',
    file: 'docs/web/presets.md',
    route: '/docs/presets'
  },
  mcp: { slug: 'mcp', title: 'MCP', file: 'docs/web/mcp.md', route: '/docs/mcp' },
  sketchEditor: {
    slug: 'sketch-editor',
    title: 'Sketch editor',
    file: 'docs/web/sketch-editor.md',
    route: '/docs/sketch-editor'
  }
} as const satisfies Record<string, InAppDocFile>;

export type InAppDocKey = keyof typeof IN_APP_DOC_FILES;
