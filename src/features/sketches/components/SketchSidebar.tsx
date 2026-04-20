import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { SketchDocument } from '@shared/sketch';
import { isSeededSketchId } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

interface SketchSidebarProps {
  sketches: SketchDocument[];
  selectedSketchId?: string;
  isLoading: boolean;
  onCreateNew: () => void;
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

  const renderSketchLink = (sketch: SketchDocument) => {
    const isActive = sketch.id === selectedSketchId;

    return (
      <Link key={sketch.id} to={`/sketches/${sketch.id}`}>
        <Card
          className={cn(
            'border-border/70 bg-card/80 transition hover:-translate-y-0.5 hover:bg-accent/40',
            isActive && 'border-primary/40 bg-primary/8 ring-1 ring-primary/20'
          )}
        >
          <CardContent className="space-y-2 pt-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium leading-snug">{sketch.name}</p>
                <p className="truncate text-xs text-muted-foreground">{sketch.id}.json</p>
              </div>
              <Badge className="shrink-0" variant={isActive ? 'default' : 'outline'}>
                {sketch.type}
              </Badge>
            </div>
            <p className="line-clamp-2 text-sm text-muted-foreground">
              {sketch.description || 'No description yet.'}
            </p>
          </CardContent>
        </Card>
      </Link>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="shrink-0 space-y-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Canvas Sketch Vibe</h1>
          <p className="text-sm text-muted-foreground">React, TypeScript, Three.js, and file-backed sketch CRUD.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge variant="outline">{sketches.length} sketches</Badge>
          <Button size="sm" onClick={onCreateNew}>New Sketch</Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="space-y-3 pr-2">
          {isLoading ? (
            <Card className="border-dashed border-border/70 bg-muted/30">
              <CardContent className="pt-4 text-sm text-muted-foreground">Loading sketches...</CardContent>
            </Card>
          ) : null}

          {!isLoading && sketches.length === 0 ? (
            <Card className="border-dashed border-border/70 bg-muted/30">
              <CardContent className="space-y-3 pt-4">
                <p className="text-sm text-muted-foreground">No sketches yet. Create one to start iterating.</p>
                <Button onClick={onCreateNew}>Create your first sketch</Button>
              </CardContent>
            </Card>
          ) : null}

          {!isLoading && starterSketches.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Starter sketches
              </p>
              <div className="space-y-3">{starterSketches.map(renderSketchLink)}</div>
            </div>
          ) : null}

          {!isLoading && starterSketches.length > 0 && userSketches.length > 0 ? (
            <Separator className="bg-border/80" />
          ) : null}

          {!isLoading && userSketches.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Your sketches
              </p>
              <div className="space-y-3">{userSketches.map(renderSketchLink)}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
