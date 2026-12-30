import { type ReactNode, useRef } from 'react';
import { PanZoomCanvas } from '@/components/canvas/pan-zoom-canvas';

export function RollCanvas({ count, children }: { count: number; children: ReactNode }) {
  const start = useRef({ x: 0, y: 0 });
  const dragged = useRef(false);
  return (
    <PanZoomCanvas
      label="Rolls canvas"
      className="h-[65dvh] rounded-lg bg-muted"
      limitToBounds={false}
      contentPadding={64}
    >
      <ul
        className="grid select-none items-center gap-3"
        style={{ gridTemplateColumns: `repeat(${Math.ceil(Math.sqrt(count))}, 240px)` }}
        onDragStart={(event) => event.preventDefault()}
        onPointerDownCapture={(event) => {
          start.current = { x: event.clientX, y: event.clientY };
          dragged.current = !event.isPrimary;
        }}
        onPointerMoveCapture={(event) => {
          if (
            event.buttons &&
            Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) > 5
          )
            dragged.current = true;
        }}
        onClickCapture={(event) => {
          if (event.detail && dragged.current) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        {children}
      </ul>
    </PanZoomCanvas>
  );
}
