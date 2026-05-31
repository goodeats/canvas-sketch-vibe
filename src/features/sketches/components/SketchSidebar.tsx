import { useMemo, type ReactNode } from 'react';
import type { SketchDocument } from '@shared/sketch';
import { isSeededSketchId } from '@shared/sketch';
import { TabbedSidebar, TabbedSidebarPanel } from '@/components/layout/TabbedSidebar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SketchSidebarItem } from './SketchSidebarItem';

interface SketchSidebarProps {
  sketches: SketchDocument[];
  selectedSketchId?: string;
  isLoading: boolean;
  onCreateNew: () => void;
}

const MY_SKETCHES_TAB = 'my-sketches';
const STARTER_SKETCHES_TAB = 'starter-sketches';

function SketchList({
  sketches,
  selectedSketchId,
  emptyMessage,
  emptyAction
}: {
  sketches: SketchDocument[];
  selectedSketchId?: string;
  emptyMessage: string;
  emptyAction?: ReactNode;
}) {
  if (sketches.length === 0) {
    return (
      <Card className="border-dashed border-border/70 bg-muted/20">
        <CardContent className="space-y-3 px-4 py-5">
          <p className="text-sm leading-relaxed text-muted-foreground">{emptyMessage}</p>
          {emptyAction}
        </CardContent>
      </Card>
    );
  }

  return (
    <ul className="space-y-2">
      {sketches.map((sketch) => (
        <SketchSidebarItem
          key={sketch.id}
          sketch={sketch}
          isActive={sketch.id === selectedSketchId}
        />
      ))}
    </ul>
  );
}

export function SketchSidebar({
  sketches,
  selectedSketchId,
  isLoading,
  onCreateNew
}: SketchSidebarProps) {
  const { starterSketches, userSketches } = useMemo(() => {
    const starter: SketchDocument[] = [];
    const user: SketchDocument[] = [];
    for (const sketch of sketches) {
      if (isSeededSketchId(sketch.id)) {
        starter.push(sketch);
      } else {
        user.push(sketch);
      }
    }
    return { starterSketches: starter, userSketches: user };
  }, [sketches]);

  const header = (
    <div className="shrink-0 space-y-3">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">Canvas Sketch Vibe</h1>
        <p className="text-sm text-muted-foreground">
          React, TypeScript, Three.js, and file-backed sketch CRUD.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Badge variant="outline">{sketches.length} sketches</Badge>
        <Button size="sm" onClick={onCreateNew}>
          New Sketch
        </Button>
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4">
        {header}
        <Card className="border-dashed border-border/70 bg-muted/20">
          <CardContent className="px-4 py-5 text-sm text-muted-foreground">Loading sketches...</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <TabbedSidebar
      defaultValue={MY_SKETCHES_TAB}
      header={header}
      tabs={[
        { value: MY_SKETCHES_TAB, label: 'My Sketches', count: userSketches.length },
        { value: STARTER_SKETCHES_TAB, label: 'Starter Sketches', count: starterSketches.length }
      ]}
    >
      <TabbedSidebarPanel value={MY_SKETCHES_TAB}>
        <SketchList
          sketches={userSketches}
          selectedSketchId={selectedSketchId}
          emptyMessage="No sketches yet. Create one to start iterating."
          emptyAction={<Button onClick={onCreateNew}>Create your first sketch</Button>}
        />
      </TabbedSidebarPanel>

      <TabbedSidebarPanel value={STARTER_SKETCHES_TAB}>
        <SketchList
          sketches={starterSketches}
          selectedSketchId={selectedSketchId}
          emptyMessage="No starter sketches are bundled with this project."
        />
      </TabbedSidebarPanel>
    </TabbedSidebar>
  );
}
