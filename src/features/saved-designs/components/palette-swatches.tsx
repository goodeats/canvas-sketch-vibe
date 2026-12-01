/** Horizontal strip of palette colors for list and detail cards. */
export function PaletteSwatches({
  colors,
  name,
  size = 'md'
}: {
  colors: string[];
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const height = size === 'sm' ? 'h-6' : size === 'lg' ? 'h-12' : 'h-8';
  return (
    <div
      className={`flex w-full min-w-0 shrink-0 overflow-hidden rounded-md border border-input ${height}`}
      aria-hidden
      title={name}
    >
      {colors.map((color, index) => (
        <span
          key={`${color}-${index}`}
          className={`min-w-0 flex-1 basis-0 ${height}`}
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}
