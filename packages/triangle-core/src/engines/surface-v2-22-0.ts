import { Resvg } from '@resvg/resvg-js';
import { PNG } from 'pngjs';
import type { Scene } from '../scene.js';
import { hashSeed } from './rng-v2-22-0.js';

type Pass = NonNullable<Scene['surface']>[number];

function grain({ data, width, height }: PNG, pass: Extract<Pass, { type: 'grain' }>) {
  const seed = hashSeed(String(pass.seed));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      // Hash canvas cells independently so resizing the canvas preserves the overlap.
      let h =
        seed ^
        Math.imul(Math.floor(x / pass.size), 0x9e3779b1) ^
        Math.imul(Math.floor(y / pass.size), 0x85ebca77);
      h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
      h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
      const noise = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
      for (let i = (y * width + x) * 4, c = 0; c < 3; c++, i++) {
        const v = Number(data[i]) / 255;
        let blend = noise;
        switch (pass.blend) {
          case 'multiply':
            blend = v * noise;
            break;
          case 'screen':
            blend = 1 - (1 - v) * (1 - noise);
            break;
          case 'overlay':
            blend = v < 0.5 ? 2 * v * noise : 1 - 2 * (1 - v) * (1 - noise);
            break;
        }
        data[i] = Math.round(255 * (v + pass.amount * (blend - v)));
      }
    }
}

function ribbed(
  { data, width, height }: PNG,
  { ribWidth, strength, wave }: Extract<Pass, { type: 'ribbed' }>
) {
  const row = Buffer.alloc(width * 4);
  for (let y = 0; y < height; y++) {
    const start = y * width * 4;
    data.copy(row, 0, start, start + row.length);
    const offset = wave * Math.sin((Math.PI * y) / (4 * ribWidth)) * ribWidth;
    for (let x = 0; x < width; x++) {
      const phase = (x + offset) / ribWidth;
      const shift = strength * (2 * (phase - Math.floor(phase)) - 1);
      const source = Math.max(0, Math.min(width - 1, Math.round(x + shift)));
      data.writeUInt32LE(row.readUInt32LE(source * 4), start + x * 4);
    }
  }
}

// Expand the Bayer 2x2 quadrants three times, low coordinate bits first.
const thresholds = Array.from({ length: 64 }, (_, index) => {
  let rank = 0;
  for (let bit = 0; bit < 3; bit++) {
    const x = (index >> bit) & 1;
    const y = (index >> (bit + 3)) & 1;
    rank = rank * 4 + 2 * (x ^ y) + y;
  }
  return (rank + 0.5) / 64;
});

function dither({ data, width }: PNG, colors: string[]) {
  const palette = colors.map((hex) => {
    const rgb = Number.parseInt(hex.slice(1), 16);
    return { r: rgb >> 16, g: (rgb >> 8) & 255, b: rgb & 255 };
  });
  const first = palette[0];
  if (!first) throw new Error('Dither requires a recipe palette');
  for (let i = 0; i < data.length; i += 4) {
    const r = Number(data[i]),
      g = Number(data[i + 1]),
      b = Number(data[i + 2]);
    let a = first,
      best = Infinity,
      second = Infinity,
      next = first;
    for (const color of palette) {
      const distance = (r - color.r) ** 2 + (g - color.g) ** 2 + (b - color.b) ** 2;
      if (distance < best) {
        second = best;
        next = a;
        best = distance;
        a = color;
      } else if (distance < second) {
        second = distance;
        next = color;
      }
      if (best === 0) break;
    }
    if (best === 0) continue;
    // Project onto the segment between the two nearest palette colours.
    const dr = next.r - a.r,
      dg = next.g - a.g,
      db = next.b - a.b;
    const projection = (r - a.r) * dr + (g - a.g) * dg + (b - a.b) * db;
    const pixel = i / 4;
    const threshold = Number(thresholds[((pixel % width) & 7) + 8 * (Math.floor(pixel / width) & 7)]);
    const chosen = projection > threshold * (dr * dr + dg * dg + db * db) ? next : a;
    data[i] = chosen.r;
    data[i + 1] = chosen.g;
    data[i + 2] = chosen.b;
  }
}

export function renderSurface(svg: string, scene: Scene): string {
  const { width, height } = scene.canvas;
  const image = PNG.sync.read(new Resvg(svg, { font: { loadSystemFonts: false } }).render().asPng());
  for (const pass of scene.surface ?? []) {
    switch (pass.type) {
      case 'grain':
        grain(image, pass);
        break;
      case 'ribbed':
        ribbed(image, pass);
        break;
      case 'dither':
        dither(image, scene.surfacePalette ?? []);
        break;
    }
  }
  const png = PNG.sync.write(image).toString('base64');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<image xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" xlink:href="data:image/png;base64,${png}"/>
</svg>
`;
}
