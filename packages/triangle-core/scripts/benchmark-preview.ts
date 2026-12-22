import { readFileSync } from 'node:fs';
import { generate, parseRecipe, renderSvg } from '@canvas-sketch-vibe/triangle-core';

const recipe = parseRecipe(
  JSON.parse(readFileSync('packages/triangle-core/fixtures/recipes/v1/green-field.json', 'utf8'))
);
function preview() {
  return renderSvg(generate(recipe, 'pat-346', '2.17.0'));
}
for (let i = 0; i < 10; i++) preview();
const samples = Array.from({ length: 20 }, () => {
  const start = performance.now();
  const svg = preview();
  const elapsed = performance.now() - start;
  if (!svg.includes('<svg')) throw new Error('Missing preview');
  return elapsed;
});
const mean = samples.reduce((sum, x) => sum + x, 0) / samples.length;
const variance = samples.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (samples.length - 1);
console.log('ms', samples.map((x) => x.toFixed(2)).join(' '), { mean, variance, sd: Math.sqrt(variance) });
