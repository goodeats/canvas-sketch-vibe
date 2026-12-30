import { z } from 'zod';
import { styleApply, styleInput } from '../../../../server/persistence/saved-design-store.js';
import { type RegisterTools, result } from '../server-helpers.js';

function library(ctx: Parameters<RegisterTools>[1]) {
  const store = ctx.db().savedDesigns;
  if (!store?.listStyles) throw new Error('Saved styles are unavailable in this store.');
  return store;
}
export const readStyles: RegisterTools = (server, ctx) => {
  const annotations = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };
  server.registerTool(
    'list_styles',
    {
      title: 'List styles',
      description: 'List private saved surface styles.',
      annotations,
      inputSchema: z.strictObject({})
    },
    () => result({ styles: library(ctx).listStyles() })
  );
  server.registerTool(
    'get_style',
    {
      title: 'Get style',
      description: 'Read a private style by name or id.',
      annotations,
      inputSchema: z.strictObject({ name: z.string().trim().min(1) })
    },
    ({ name }) => result(library(ctx).getStyle(name))
  );
};
export const editStyles: RegisterTools = (server, ctx) => {
  const annotations = {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false
  };
  server.registerTool(
    'save_style',
    {
      title: 'Save style',
      description:
        'Save ordered surface passes and an optional palette name or id. Explicit overwrite updates linked recipes.',
      annotations,
      inputSchema: styleInput
    },
    (input) => result(library(ctx).saveStyle(input))
  );
  server.registerTool(
    'apply_style',
    {
      title: 'Apply style',
      description:
        'Snapshot a style into a stored recipe, applying any palette to layer zero. Link to receive future edits.',
      annotations,
      inputSchema: styleApply
    },
    (input) => result(library(ctx).applyStyle(input))
  );
};
