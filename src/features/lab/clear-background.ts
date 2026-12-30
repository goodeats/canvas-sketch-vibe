// Four-connected fill against the original sample. Cleared alpha doubles as a visited flag.
export function clearBackground(pixels: Uint8ClampedArray, width: number, seed: number, tolerance: number) {
  const data = pixels.slice();
  const queue = new Uint32Array(data.length / 4);
  let end = 0;
  function visit(i: number) {
    const p = i * 4;
    if (!data[p + 3]) return;
    for (let channel = 0; channel < 3; channel++) {
      if (Math.abs(data[p + channel] - pixels[seed * 4 + channel]) > tolerance) return;
    }
    data[p + 3] = 0;
    queue[end++] = i;
  }
  visit(seed);
  if (!end) throw new Error('Tap a visible background color.');
  for (let head = 0; head < end; head++) {
    const i = queue[head];
    if (i % width) visit(i - 1);
    if ((i + 1) % width) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i + width < queue.length) visit(i + width);
  }
  for (let p = 3; p < data.length; p += 4) if (data[p]) return data;
  throw new Error('This would erase the entire photo. Lower the tolerance or choose another area.');
}
