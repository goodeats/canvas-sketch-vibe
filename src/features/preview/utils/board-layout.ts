export function resolveBoardGridColumns(sketchCount: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(sketchCount)));
}
