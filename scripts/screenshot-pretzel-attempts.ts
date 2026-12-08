import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { flattenTemplatePathPoints } from '../shared/templates/execute-path.js';
import { buildPretzelProgressiveDrawSteps } from '../shared/templates/pretzel-path.js';

const outDir = '/tmp/pretzel-attempts';
mkdirSync(outDir, { recursive: true });

function toSvg(steps, attempt) {
  const pts = flattenTemplatePathPoints({
    size: 100,
    inset: 0.5,
    rotationDeg: 0,
    steps
  });
  const cx = 240;
  const cy = 240;
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${cx + p.x},${cy + p.y}`).join(' ');
  return `<!DOCTYPE html><html><body style="margin:0;background:#fff">
<h3 style="font-family:sans-serif;padding:8px">Attempt ${attempt} · ${steps.length} steps</h3>
<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">
<rect width="100%" height="100%" fill="white"/>
<path d="${d}" fill="none" stroke="#000" stroke-width="10" stroke-linejoin="round"/>
</svg></body></html>`;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 520, height: 540 } });

for (let attempt = 1; attempt <= 12; attempt++) {
  const steps = buildPretzelProgressiveDrawSteps(attempt);
  const html = toSvg(steps, attempt);
  const htmlPath = `${outDir}/attempt-${String(attempt).padStart(2, '0')}.html`;
  writeFileSync(htmlPath, html);
  await page.goto(`file://${htmlPath}`);
  const pngPath = `${outDir}/attempt-${String(attempt).padStart(2, '0')}.png`;
  await page.locator('svg').screenshot({ path: pngPath });
  console.log(attempt, steps.map((s) => s.type).join(' → '), pngPath);
}

await browser.close();
