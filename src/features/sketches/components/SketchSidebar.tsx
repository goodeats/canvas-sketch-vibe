import { Link } from 'react-router-dom';
import type { SketchDocument } from '@shared/sketch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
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
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="space-y-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Canvas Sketch Vibe</h1>
          <p className="text-sm text-muted-foreground">React, TypeScript, Three.js, and file-backed sketch CRUD.</p>
        </div>
        <div className="flex items-center justify-between gap-3">
          <Badge variant="outline">{sketches.length} sketches</Badge>
          <Button size="sm" onClick={onCreateNew}>New Sketch</Button>
        </div>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-3 pr-3">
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

          {sketches.map((sketch) => {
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
                      <div className="space-y-1">
                        <p className="font-medium leading-snug">{sketch.name}</p>
                        <p className="text-xs text-muted-foreground">{sketch.id}.json</p>
                      </div>
                      <Badge variant={isActive ? 'default' : 'outline'}>{sketch.type}</Badge>
                    </div>
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {sketch.description || 'No description yet.'}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
