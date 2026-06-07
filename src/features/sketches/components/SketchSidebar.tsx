import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SparklesIcon } from 'lucide-react';
import type { SketchListItem } from '@shared/sketch';
import { isExampleSketch, sortSketchesByUpdatedAt } from '@shared/sketch';
import { TabbedSidebar, TabbedSidebarPanel } from '@/components/layout/TabbedSidebar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SidebarMenu } from '@/components/ui/sidebar';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SketchSidebarItem } from './SketchSidebarItem';

interface SketchSidebarProps {
  sketches: SketchListItem[];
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
  sketches: SketchListItem[];
  selectedSketchId?: string;
  emptyMessage: string;
  emptyAction?: ReactNode;
}) {
  if (sketches.length === 0) {
    return (
      <Card className="border-dashed border-border/70 bg-muted/15">
        <CardContent className="space-y-3 px-3 py-5">
          <p className="text-sm leading-relaxed text-muted-foreground">{emptyMessage}</p>
          {emptyAction}
        </CardContent>
      </Card>
    );
  }

  return (
    <TooltipProvider delayDuration={500}>
      <SidebarMenu>
        {sketches.map((sketch) => (
          <SketchSidebarItem
            key={sketch.id}
            sketch={sketch}
            isActive={sketch.id === selectedSketchId}
          />
        ))}
      </SidebarMenu>
    </TooltipProvider>
  );
}

export function SketchSidebar({
  sketches,
  selectedSketchId,
  isLoading,
  onCreateNew
}: SketchSidebarProps) {
  const { starterSketches, userSketches } = useMemo(() => {
    const starter: SketchListItem[] = [];
    const user: SketchListItem[] = [];
    for (const sketch of sortSketchesByUpdatedAt(sketches)) {
      if (isExampleSketch(sketch)) {
        starter.push(sketch);
      } else {
        user.push(sketch);
      }
    }
    return { starterSketches: starter, userSketches: user };
  }, [sketches]);

  const header = (
    <div className="shrink-0 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h1 className="text-lg font-semibold tracking-tight">Sketches</h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            {userSketches.length} mine · {starterSketches.length} starters
          </p>
        </div>
        <Button size="sm" className="shrink-0" onClick={onCreateNew}>
          New
        </Button>
      </div>
      <Button variant="outline" size="sm" className="w-full justify-start" asChild>
        <Link to="/generate">
          <SparklesIcon data-icon="inline-start" />
          Generate image
        </Link>
      </Button>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-4">
        {header}
        <Card className="border-dashed border-border/70 bg-muted/15">
          <CardContent className="px-3 py-5 text-sm text-muted-foreground">Loading sketches…</CardContent>
        </Card>
      </div>
    );
  }

  return (
    <TabbedSidebar
      defaultValue={MY_SKETCHES_TAB}
      header={header}
      className="gap-3"
      tabs={[
        { value: MY_SKETCHES_TAB, label: 'Mine', count: userSketches.length },
        { value: STARTER_SKETCHES_TAB, label: 'Starters', count: starterSketches.length }
      ]}
    >
      <TabbedSidebarPanel value={MY_SKETCHES_TAB}>
        <SketchList
          sketches={userSketches}
          selectedSketchId={selectedSketchId}
          emptyMessage="No sketches yet. Create one to start iterating."
          emptyAction={
            <Button size="sm" variant="outline" onClick={onCreateNew}>
              Create sketch
            </Button>
          }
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
