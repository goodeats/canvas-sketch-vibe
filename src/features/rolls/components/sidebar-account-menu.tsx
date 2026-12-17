import { usePostHog } from '@posthog/react';
import { CircleUserRound, LogOut } from 'lucide-react';
import { ModeToggle } from '@/components/mode-toggle';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';

export function SidebarAccountMenu() {
  const posthog = usePostHog();

  return (
    <SidebarMenuItem>
      <Popover>
        <PopoverTrigger asChild>
          <SidebarMenuButton
            type="button"
            tooltip="Account"
            aria-label="Account"
            className="min-h-11 min-w-11 group-data-[collapsible=icon]:[&>span]:sr-only"
          >
            <CircleUserRound />
            <span>Account</span>
          </SidebarMenuButton>
        </PopoverTrigger>
        <PopoverContent side="top" align="start" aria-label="Account" className="w-56">
          <div className="flex min-h-11 items-center justify-between gap-2 px-2">
            <span className="text-sm">Theme</span>
            <ModeToggle />
          </div>
          <form method="post" action="/logout" onSubmit={() => posthog.reset()}>
            <Button type="submit" variant="ghost" className="min-h-11 w-full justify-start gap-2 px-2">
              <LogOut />
              <span>Sign out</span>
            </Button>
          </form>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
