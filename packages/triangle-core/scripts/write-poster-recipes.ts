import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const poster = readFileSync(
  join(here, '..', '..', '..', 'sketches', 'assets', 'example-image-mosaic', 'poster.png')
);
const uri = `data:image/png;base64,${poster.toString('base64')}`;
const image = { source: { type: 'data-uri', uri }, fit: 'cover' };

const shared = {
  schemaVersion: 1,
  canvas: { width: 1080, height: 1080, background: '#101014' }
};

const grid = {
  ...shared,
  name: 'poster-mosaic-grid',
  description: 'Pixel-sampled poster mosaic on a square grid (cover fit, engine 1.4.0).',
  layers: [
    {
      designs: {
        layout: { style: 'grid', rows: 32, columns: 18 },
        size: { min: 4.2, max: 4.2, format: 'percent', basis: 'canvas-width' },
        palette: ['#000000'],
        fill: { basis: 'pixel' },
        rotate: { basis: 'random', min: -18, max: 18 },
        image
      }
    }
  ]
};

const scattered = {
  ...shared,
  name: 'poster-mosaic-random',
  description: 'Pixel-sampled poster mosaic with a random layout (cover fit, engine 1.4.0).',
  layers: [
    {
      designs: {
        layout: { style: 'random', count: 720 },
        size: { min: 2.5, max: 5.5, format: 'percent', basis: 'canvas-width' },
        palette: ['#000000'],
        fill: { basis: 'pixel' },
        rotate: { basis: 'random' },
        image
      }
    }
  ]
};

const outDir = join(here, '..', 'fixtures', 'recipes', 'v1');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'poster-mosaic-grid.json'), `${JSON.stringify(grid, null, 2)}\n`);
writeFileSync(join(outDir, 'poster-mosaic-random.json'), `${JSON.stringify(scattered, null, 2)}\n`);
console.log(`wrote poster mosaics; data URI ${uri.length} chars`);
