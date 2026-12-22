import { usePostHog } from '@posthog/react';
import { CircleUserRound, LogOut, Palette } from 'lucide-react';
import { useCallback, useState } from 'react';
import { ModeToggle } from '@/components/mode-toggle';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';

export function SidebarAccountMenu() {
  const posthog = usePostHog();

  const [open, setOpen] = useState(false);

  // Radix's modal Theme menu shields the parent popover from outside presses.
  // Keep presses inside either portal local and leave keyboard dismissal to Radix.
  const panel = useCallback((content: HTMLDivElement | null) => {
    if (!content) return;
    const doc = content.ownerDocument;
    const dismissBoth = (event: PointerEvent) => {
      const trigger = content.querySelector('[aria-haspopup="menu"][aria-expanded="true"]');
      const menuId = trigger?.getAttribute('aria-controls');
      if (!menuId || !(event.target instanceof Node)) return;
      if (content.contains(event.target) || doc.getElementById(menuId)?.contains(event.target)) return;
      setOpen(false);
    };
    doc.addEventListener('pointerdown', dismissBoth, true);
    return () => doc.removeEventListener('pointerdown', dismissBoth, true);
  }, []);

  return (
    <SidebarMenuItem>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <SidebarMenuButton
            type="button"
            tooltip="Account"
            aria-label="Account"
            aria-expanded={open}
            className="min-h-11 min-w-11 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:[&>span]:sr-only data-[state=open]:bg-sidebar-accent"
          >
            <CircleUserRound />
            <span>Account</span>
          </SidebarMenuButton>
        </PopoverTrigger>
        <PopoverContent
          ref={panel}
          side="top"
          align="start"
          aria-label="Account"
          className="w-(--radix-popover-trigger-width) min-w-56 gap-1 p-1"
        >
          <div className="flex min-h-11 items-center gap-2 rounded-lg border-x border-transparent px-2 hover:bg-accent hover:text-accent-foreground">
            <Palette className="size-4" aria-hidden="true" />
            <span className="flex-1 text-sm font-medium">Theme</span>
            <ModeToggle />
          </div>
          <div className="h-px bg-border" />
          <form method="post" action="/logout" onSubmit={() => posthog.reset()}>
            <Button
              type="submit"
              variant="ghost"
              className="min-h-11 w-full justify-start gap-2 px-2 hover:bg-accent hover:text-accent-foreground"
            >
              <LogOut />
              <span>Sign out</span>
            </Button>
          </form>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
