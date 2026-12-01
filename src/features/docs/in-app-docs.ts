/**
 * The allowlist of Markdown that may render in the app.
 *
 * Vite inlines each `?raw` import at build time, so the page never reads files
 * from disk in the browser. Guide articles come from `docs/guides/` so the app
 * and their golden-image test read the same source. Operator docs (`docs/plans`,
 * `docs/agent-*`, `docs/ops-*`, `docs/shipping.md`, `docs/tech-decisions.md`)
 * deliberately stay outside these files and can never be requested as an in-app
 * route.
 */

import guideConnectMcp from '../../../docs/guides/connect-mcp/README.md?raw';
import guideExportAndPrint from '../../../docs/guides/export-and-print/README.md?raw';
import guideFirstImage from '../../../docs/guides/first-image/README.md?raw';
import docsGettingStarted from '../../../docs/web/getting-started.md?raw';
import docsGlossary from '../../../docs/web/glossary.md?raw';
import guidesIndex from '../../../docs/web/guides.md?raw';
import docsIndex from '../../../docs/web/index.md?raw';
import docsLab from '../../../docs/web/lab.md?raw';
import docsLabEngines from '../../../docs/web/lab-engines.md?raw';
import docsLabFields from '../../../docs/web/lab-fields.md?raw';
import docsLabImages from '../../../docs/web/lab-images.md?raw';
import docsLabPlacement from '../../../docs/web/lab-placement.md?raw';
import docsLabTone from '../../../docs/web/lab-tone.md?raw';
import docsMcp from '../../../docs/web/mcp.md?raw';
import docsPresets from '../../../docs/web/presets.md?raw';
import docsRecipes from '../../../docs/web/recipes.md?raw';
import docsReleases from '../../../docs/web/releases.md?raw';
import docsRolls from '../../../docs/web/rolls.md?raw';
import docsSketchEditor from '../../../docs/web/sketch-editor.md?raw';
import docsTechStack from '../../../docs/web/tech-stack.md?raw';
import { guideImages } from './guide-images';

export type InAppDoc = {
  title: string;
  source: string;
  images?: Record<string, string>;
};

const IN_APP_DOC_SOURCES = {
  docs: {
    title: 'Docs',
    source: docsIndex
  },
  gettingStarted: {
    title: 'Getting started',
    source: docsGettingStarted
  },
  lab: {
    title: 'Lab',
    source: docsLab
  },
  labEngines: {
    title: 'Engine pins',
    source: docsLabEngines
  },
  labImages: {
    title: 'Images and pixel fill',
    source: docsLabImages
  },
  labTone: {
    title: 'Tone',
    source: docsLabTone
  },
  rolls: {
    title: 'Rolls',
    source: docsRolls
  },
  recipes: {
    title: 'Recipes',
    source: docsRecipes
  },
  presets: {
    title: 'Presets',
    source: docsPresets
  },
  mcp: {
    title: 'MCP',
    source: docsMcp
  },
  sketchEditor: {
    title: 'Sketch editor',
    source: docsSketchEditor
  },
  techStack: {
    title: 'Tech stack',
    source: docsTechStack
  },
  releases: {
    title: 'Releases',
    source: docsReleases
  },
  labPlacement: {
    title: 'Placement',
    source: docsLabPlacement
  },
  labFields: {
    title: 'Fields',
    source: docsLabFields
  },
  glossary: {
    title: 'Glossary',
    source: docsGlossary
  },
  guides: {
    title: 'Guides',
    source: guidesIndex
  },
  guideFirstImage: {
    title: 'Your first image',
    source: guideFirstImage,
    images: guideImages('first-image')
  },
  guideConnectMcp: {
    title: 'Connect MCP',
    source: guideConnectMcp
  },
  guideExportAndPrint: {
    title: 'Export and print',
    source: guideExportAndPrint
  }
};

export type InAppDocKey = keyof typeof IN_APP_DOC_SOURCES;

export const IN_APP_DOCS: Record<InAppDocKey, InAppDoc> = IN_APP_DOC_SOURCES;
