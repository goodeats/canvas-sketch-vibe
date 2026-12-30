import { expect, test } from '@playwright/test';

test('sketch encodings preserve projected fills, strokes and gradient', async ({ page }) => {
  await page.goto('/');
  const results = await page.evaluate(async () => {
    const load = (path: string) => import(path);
    const { mergeSketchParams, createDefaultLayerOverrides } = await load('/shared/sketch/index.ts');
    const { mountSketch } = await load('/src/features/preview/runtime/triangle-scene.ts');
    const { exportSketchBlob } = await load('/src/features/preview/export/canvas2d-export.ts');
    const results = [];
    for (const landscape of [false, true]) {
      const [width, height] = landscape ? [560, 320] : [320, 560];
      const sketch = {
        id: 'projection',
        type: 'triangleField',
        editorMode: 'form',
        params: mergeSketchParams('triangleField', {
          canvasWidth: width,
          canvasHeight: height,
          backgroundTop: '#eeeeee',
          backgroundBottom: '#222222',
          driftSpeed: 0,
          depthMin: 0,
          depthMax: 0,
          ambientLight: 3,
          layoutStyle: 'grid',
          layoutRows: 1,
          layoutColumns: 1,
          sizeFormat: 'pixel',
          sizeMin: 90,
          sizeMax: 90,
          tiltRange: 0,
          opacityMin: 1,
          opacityMax: 1,
          lineFormat: 'pixel',
          lineWidth: 15,
          strokeBasis: 'defined',
          strokeColor: '#0000ff'
        }),
        layers: ['#ff0000', '#00ff00'].map((color, i) => ({
          id: color,
          name: color,
          visible: true,
          frameX: landscape ? 26 + i * 8 : 10 + i * 40,
          frameY: landscape ? 25 + i * 10 : 5 + i * 50,
          frameWidth: 40,
          frameHeight: 40,
          overrides: { ...createDefaultLayerOverrides(false), rotate: true, palette: true, fill: true },
          params: {
            rotateBasis: 'defined',
            rotationValue: i ? -27 : 36,
            fillBasis: 'paletteSelected',
            opacityMin: 1,
            opacityMax: 1,
            palette: [{ id: color, color, visible: true }]
          }
        }))
      };
      const host = document.createElement('div');
      host.style.cssText = `width:${width}px;height:${height}px`;
      document.body.append(host);
      const cleanup = mountSketch(host, sketch);
      function pixels(source: CanvasImageSource) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(source, 0, 0, width, height);
        return ctx.getImageData(0, 0, width, height).data;
      }
      const preview = pixels(host.querySelector('canvas')!);
      cleanup();
      host.remove();
      for (const encoding of ['image/png', 'image/jpeg', 'image/webp']) {
        const blob = await exportSketchBlob(sketch, {
          encoding,
          encodingQuality: 1,
          ...(landscape
            ? {
                dimensionMode: 'preset',
                preset: 'business-card',
                orientation: 'landscape',
                pixelsPerInch: 320,
                bleed: 0.125
              }
            : { dimensionMode: 'frame' })
        });
        const bitmap = await createImageBitmap(blob);
        const actual = pixels(landscape ? await createImageBitmap(bitmap, 40, 40, 1120, 640) : bitmap);
        // Compare dominant channel masks to ignore lighting and edge antialiasing.
        const overlap = [0, 1, 2].map((channel) => {
          function matches(data: Uint8ClampedArray, i: number) {
            return (
              data[i + channel] > Math.max(data[i + ((channel + 1) % 3)], data[i + ((channel + 2) % 3)]) + 80
            );
          }
          let union = 0,
            both = 0;
          for (let i = 0; i < actual.length; i += 4) {
            const a = matches(preview, i),
              b = matches(actual, i);
            if (a || b) union++;
            if (a && b) both++;
          }
          return both / union;
        });
        results.push({ encoding, type: blob.type, overlap, top: actual[0], bottom: actual.at(-4)! });
      }
    }
    return results;
  });
  for (const result of results) {
    expect(result.type).toBe(result.encoding);
    expect(result.top).toBeGreaterThan(225);
    expect(result.bottom).toBeLessThan(45);
    for (const score of result.overlap) expect(score, JSON.stringify(result)).toBeGreaterThan(0.9);
  }
});
