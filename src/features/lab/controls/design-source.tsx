import { paletteEntryColors } from '@canvas-sketch-vibe/triangle-core';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { DesignStackKind } from '../lab-design-stacks';
import type { LayerDraft, RecipeDraft } from '../lab-draft';
import { blankLayer } from '../lab-draft';
import { canLink, changeSource, slots, target } from '../lab-shared';
import { controlClass } from './field-helpers';
import { layerTitle } from './layer-row';

export function DesignSource({
  recipe,
  views,
  index,
  kind,
  onChange,
  children
}: {
  recipe: RecipeDraft;
  views: LayerDraft[];
  index: number;
  kind: DesignStackKind;
  onChange: (next: LayerDraft) => void;
  children: React.ReactNode;
}) {
  const key = kind.slice(0, -1);
  const overall = index < 0;
  const layer = overall ? { designs: (recipe.designs ?? {}) as LayerDraft['designs'] } : recipe.layers[index];
  const local = slots(layer);
  const shared = recipe.designs && (key in recipe.designs || kind in recipe.designs);
  const linked = target(recipe, local[kind]) ?? target(recipe, local[key]);
  const custom = key in local || kind in local;
  const inherited = !custom && shared;
  const external = linked !== undefined || inherited;
  const options = views.flatMap((view, i) =>
    (slots(view)[key] !== undefined || slots(view)[kind] !== undefined) && canLink(recipe, index, i, kind)
      ? [i]
      : []
  );
  const required = key in blankLayer().designs;
  const inUse =
    overall &&
    custom &&
    required &&
    recipe.layers.some((item) => !(key in slots(item)) && !(kind in slots(item)));
  const reset = () => onChange(changeSource(layer, kind));
  if (overall)
    return (
      <>
        {!custom && required && (
          <Button
            type="button"
            variant="outline"
            onClick={() => onChange(changeSource(layer, kind, blankLayer()))}
          >
            Set default
          </Button>
        )}
        {inUse && (
          <span className="text-muted-foreground text-xs">
            Override this design on each layer before removing it.
          </span>
        )}
        {custom && !inUse && (
          <Button type="button" variant="ghost" onClick={reset}>
            Remove default
          </Button>
        )}
        {children}
      </>
    );
  const effective = views[index].designs;
  const image = effective.image?.source?.uri;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {external && kind === 'images' && image?.startsWith('data:image/png;base64,') && (
          <img src={image} alt="" className="size-7 rounded object-cover" />
        )}
        {external && kind === 'palettes' && (
          <span aria-hidden="true" className="flex h-4 w-12 overflow-hidden rounded-sm border">
            {[...new Set(paletteEntryColors(effective.palette))].slice(0, 6).map((color) => (
              <span key={color} className="flex-1" style={{ backgroundColor: color }} />
            ))}
          </span>
        )}
        <Badge variant={external ? 'muted' : 'ghost'} className="min-w-0 shrink">
          <span className="truncate">
            {linked !== undefined
              ? views[linked]
                ? `Linked to ${layerTitle(views[linked], linked)}`
                : 'Missing layer'
              : inherited
                ? 'Inherited from Overall'
                : custom
                  ? 'Custom'
                  : 'Default'}
          </span>
        </Badge>
        {external && (
          <Button
            type="button"
            variant="outline"
            onClick={() => onChange(changeSource(layer, kind, views[index]))}
          >
            Override
          </Button>
        )}
        {shared && custom && (
          <Button type="button" variant="ghost" onClick={reset}>
            Reset to Overall
          </Button>
        )}
      </div>
      {options.length > 0 && (
        <select
          aria-label={`Link ${key} to layer`}
          className={controlClass}
          value=""
          onChange={(event) => {
            const to = Number(event.target.value);
            onChange(changeSource(layer, kind, views[to], to));
          }}
        >
          <option disabled value="">
            Link to layer…
          </option>
          {options.map((i) => (
            <option key={i} value={i}>
              {i + 1} · {layerTitle(views[i], i)}
            </option>
          ))}
        </select>
      )}
      {!external && children}
    </>
  );
}
