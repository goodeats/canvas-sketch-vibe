import { CircleUserRound } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';

export function SidebarAccountMenu() {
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
          {/* Empty in step 1. Step 2 moves the theme toggle and Sign out here. */}
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  );
}
