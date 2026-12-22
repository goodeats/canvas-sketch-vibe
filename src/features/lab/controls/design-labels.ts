const labels: Record<string, string> = {
  'palette-selected': 'First palette color',
  'palette-random': 'Random from palette',
  'palette-loop': 'Cycle palette',
  'palette-loop-reverse': 'Cycle palette (reverse)',
  'values-random': 'Random from list',
  'values-loop': 'Cycle list',
  'values-loop-reverse': 'Cycle list (reverse)',
  pixel: 'Pixel from image',
  range: 'Color range',
  defined: 'Fixed color',
  random: 'Random color'
};
export function designLabel(value: string, rotate = false) {
  if (rotate && value === 'defined') return 'Fixed angle';
  if (rotate && value === 'random') return 'Random range';
  return labels[value] ?? readable(value);
}
export function readable(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('-', ' ');
}
