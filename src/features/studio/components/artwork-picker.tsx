import { useRef, useState } from 'react';
import { Input } from '@/components/ui/input';

type Artwork = { id: string; recipe: string; seed?: string };
type Props = {
  id: string;
  artworks: Artwork[];
  defaultValue?: string;
  name?: string;
  optional?: boolean;
  loading?: boolean;
  onChange?: (id: string) => void;
};

export function ArtworkPicker({
  id,
  artworks,
  defaultValue,
  name = 'rollId',
  optional,
  loading,
  onChange
}: Props) {
  const group = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState(defaultValue);
  const selected = artworks.find((item) => item.id === choice) ?? (optional ? undefined : artworks[0]);
  const search = query.trim().toLowerCase();
  const results = artworks.filter((item) =>
    [item.recipe, item.seed].some((value) => value?.toLowerCase().includes(search))
  );
  function choose(value: string) {
    setChoice(value);
    onChange?.(value);
  }
  return (
    <div className="grid min-w-0 gap-2">
      {/* Keep the submitted value when filtering unmounts the checked radio. */}
      {(selected ? !results.includes(selected) : Boolean(search)) && (
        <input type="hidden" name={name} value={selected?.id ?? ''} />
      )}
      <Input
        id={id}
        type="search"
        density="touch"
        placeholder="Search by name or seed"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            if (results[0]) {
              choose(results[0].id);
              setQuery('');
            }
          }
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            group.current?.querySelector<HTMLInputElement>('input')?.focus();
          }
        }}
      />
      <p aria-live="polite" className="text-sm text-muted-foreground wrap-anywhere">
        {loading ? 'Loading artwork… ' : results.length === 0 ? 'No matching artwork. ' : null}
        {selected
          ? `Selected: ${selected.recipe}${selected.seed ? ` · ${selected.seed}` : ''}`
          : 'None selected'}
      </p>
      <div ref={group} role="radiogroup" aria-label="Artwork choices" className="max-h-48 overflow-y-auto">
        {optional && !search && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 px-2 text-sm">
            <input type="radio" name={name} checked={!selected} value="" onChange={() => choose('')} />
            None
          </label>
        )}
        {results.map((item) => (
          <label
            key={item.id}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md p-2 text-sm hover:bg-muted has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name={name}
              value={item.id}
              checked={selected?.id === item.id}
              onChange={() => choose(item.id)}
            />
            <img
              alt=""
              loading="lazy"
              width={48}
              height={48}
              className="size-12 shrink-0 object-contain"
              src={`/api/rolls/${encodeURIComponent(item.id)}.thumb.webp?w=160`}
            />
            <span className="min-w-0 wrap-anywhere">
              {item.recipe}
              <span className="block text-muted-foreground">{item.seed}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
