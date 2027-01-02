import type { LabPresetOption } from '@shared/rolls/lab';
import { CircleHelp, Ellipsis, LayoutGrid, Play, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { IconButton } from '@/components/ui/icon-button';
import { LabComposerTrigger } from './lab-composer';
import { LabHistoryControls } from './lab-history-controls';
import { LabPresetDialog } from './lab-preset-gallery';

/**
 * Lab top-bar actions. Phone keeps Undo/Redo + a More menu so the wordmark
 * never collides with New/Presets/Help; md+ shows the full desktop row.
 */
export function LabHeaderActions({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenComposer,
  onNew,
  newAsLink,
  pending,
  presets,
  hasThread,
  onPlayThread
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenComposer: () => void;
  onNew: () => void;
  newAsLink: boolean;
  pending: boolean;
  presets: LabPresetOption[];
  hasThread: boolean;
  onPlayThread: () => void;
}) {
  const [presetsOpen, setPresetsOpen] = useState(false);

  return (
    <>
      <LabHistoryControls canUndo={canUndo} canRedo={canRedo} onUndo={onUndo} onRedo={onRedo} />

      <div className="hidden items-center gap-1 md:contents">
        <LabComposerTrigger onOpen={onOpenComposer} />
        {newAsLink ? (
          <Button asChild variant="outline" size="comfortable">
            <Link to="/lab">New</Link>
          </Button>
        ) : (
          <Button type="button" variant="outline" size="comfortable" disabled={pending} onClick={onNew}>
            New
          </Button>
        )}
        <IconButton
          type="button"
          variant="outline"
          className="min-h-11 min-w-11"
          label="Presets"
          onClick={() => setPresetsOpen(true)}
        >
          <LayoutGrid aria-hidden="true" />
          <span className="hidden sm:inline">Presets</span>
        </IconButton>
        <Button asChild variant="ghost" size="comfortable" className="bg-background">
          <Link to="/guides">Help</Link>
        </Button>
        {hasThread ? (
          <IconButton
            type="button"
            variant="outline"
            className="min-h-11 min-w-11 shrink-0"
            label="Flipbook"
            onClick={onPlayThread}
          >
            <Play />
            <span className="sr-only sm:not-sr-only">Flipbook</span>
          </IconButton>
        ) : null}
      </div>

      {hasThread ? (
        <IconButton
          type="button"
          variant="outline"
          className="min-h-11 min-w-11 shrink-0 md:hidden"
          label="Flipbook"
          data-lab-flipbook=""
          onClick={onPlayThread}
        >
          <Play />
          <span className="sr-only">Flipbook</span>
        </IconButton>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            type="button"
            variant="outline"
            className="min-h-11 min-w-11 shrink-0 md:hidden"
            label="More Lab actions"
            data-lab-more=""
          >
            <Ellipsis />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuItem className="min-h-11" onSelect={onOpenComposer}>
            <Search />
            Find a control
          </DropdownMenuItem>
          {newAsLink ? (
            <DropdownMenuItem asChild className="min-h-11">
              <Link to="/lab">
                <Plus />
                New
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem className="min-h-11" disabled={pending} onSelect={onNew}>
              <Plus />
              New
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className="min-h-11" onSelect={() => setPresetsOpen(true)}>
            <LayoutGrid />
            Presets
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="min-h-11">
            <Link to="/guides">
              <CircleHelp />
              Help
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <LabPresetDialog presets={presets} open={presetsOpen} onOpenChange={setPresetsOpen} />
    </>
  );
}
