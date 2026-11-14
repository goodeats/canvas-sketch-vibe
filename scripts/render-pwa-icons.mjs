import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'public', 'icons');
mkdirSync(dir, { recursive: true });

const light = '#fbfaf8';
const brand = '#137738';

function svg(size, { inset, background }) {
  const pad = (inset / 48) * size;
  const mark = size - pad * 2;
  const x = pad;
  const y = pad;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${background}"/>
  <g transform="translate(${x} ${y}) scale(${mark / 48})">
    <path d="M24 6 44 42H4Z" fill="${brand}"/>
    <path d="M24 18 34 38H14Z" fill="${background}" opacity="0.55"/>
  </g>
</svg>`;
}

function render(name, size, options) {
  const image = new Resvg(svg(size, options), { fitTo: { mode: 'width', value: size } }).render();
  writeFileSync(path.join(dir, name), image.asPng());
}

render('icon-192.png', 192, { inset: 6, background: light });
render('icon-512.png', 512, { inset: 6, background: light });
render('icon-maskable-512.png', 512, { inset: 14, background: light });
render('apple-touch-icon.png', 180, { inset: 6, background: light });
