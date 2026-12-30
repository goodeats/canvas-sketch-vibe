import type { Command } from 'commander';
import { validateRecipe } from '../index.js';
import { positiveInt, print, readJson } from './helpers.js';

async function generate(name: 'draft_recipe' | 'tweak_recipe', args: Record<string, unknown>) {
  const server = process.env.CSV_SERVER_URL?.trim();
  const token = process.env.CSV_MCP_TOKEN?.trim();
  if (!server || !token) throw new Error('Set CSV_SERVER_URL and CSV_MCP_TOKEN for hosted generation.');
  const response = await fetch(new URL('/mcp', server), {
    method: 'POST',
    redirect: 'error',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream'
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  });
  const body = await response.text();
  if (!response.ok) throw new Error(body || `HTTP ${response.status}`);
  // The stateless hosted route closes its event stream after the tool response.
  const rpc = response.headers.get('content-type')?.includes('text/event-stream')
    ? body
        .split(/\r?\n\r?\n/)
        .flatMap((event) => {
          const data = event
            .split(/\r?\n/)
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5))
            .join('\n');
          return data.trim() ? [JSON.parse(data)] : [];
        })
        .find((message) => message.id === 1)
    : JSON.parse(body);
  if (rpc?.error) throw new Error(JSON.stringify(rpc.error));
  const result = rpc?.result;
  const output = result?.structuredContent;
  if (result?.isError || output?.error)
    throw new Error(output ? JSON.stringify(output) : (result.content?.[0]?.text ?? 'MCP tool failed'));
  if (!output?.recipe) throw new Error('Missing recipe in MCP response');
  const { recipe } = validateRecipe(output.recipe);
  if (output.summary) console.error(output.summary);
  if (output.warnings?.length) console.error(JSON.stringify(output.warnings));
  print(recipe);
}

export function registerDraftCommands(program: Command): void {
  program
    .command('draft')
    .description('draft a recipe via hosted MCP')
    .requiredOption('--prompt <text>', 'art prompt')
    .requiredOption('--width <n>', 'width in pixels', positiveInt)
    .requiredOption('--height <n>', 'height in pixels', positiveInt)
    .option('--palette <colors...>', 'space-separated #RRGGBB colors')
    .option('--reference-roll <id>', 'hosted reference roll')
    .action(({ prompt, width, height, palette, referenceRoll }) =>
      generate('draft_recipe', { prompt, width, height, palette, referenceRollId: referenceRoll })
    );

  program
    .command('tweak')
    .description('edit a recipe via hosted MCP')
    .requiredOption('--instruction <text>', 'requested change')
    .option('--roll <id>', 'hosted roll')
    .option('--recipe <file>', 'local recipe JSON')
    .action(({ instruction, roll, recipe }) => {
      if ((roll === undefined) === (recipe === undefined))
        throw new Error('Provide exactly one of --roll or --recipe');
      return generate('tweak_recipe', {
        instruction,
        rollId: roll,
        recipe: recipe === undefined ? undefined : validateRecipe(readJson(recipe)).recipe
      });
    });
}
