import { Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { type FrameNeighbours, frameImageSrc } from './thread-frames';

export function OnionSkinToggle({ pressed, onToggle }: { pressed: boolean; onToggle: () => void }) {
  return (
    <Button
      type="button"
      variant={pressed ? 'default' : 'outline'}
      className="min-h-11"
      aria-pressed={pressed}
      onClick={onToggle}
    >
      <Layers />
      Onion skin
    </Button>
  );
}

export function OnionSkin({
  neighbours,
  imageSrc = frameImageSrc
}: {
  neighbours: FrameNeighbours;
  imageSrc?: typeof frameImageSrc;
}) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 select-none">
      {neighbours.previous ? (
        <img
          data-onion-skin="previous"
          alt=""
          src={imageSrc(neighbours.previous)}
          className="absolute inset-0 size-full object-contain opacity-20"
        />
      ) : null}
      {neighbours.next ? (
        <img
          data-onion-skin="next"
          alt=""
          src={imageSrc(neighbours.next)}
          className="absolute inset-0 size-full object-contain opacity-10"
        />
      ) : null}
    </div>
  );
}
