import type { ComponentProps } from 'react';

import { AppPanels } from '@/components/layout/app-panels';

/**
 * Signed-in desktop and phone shell: one navigation edge, an optional controls
 * edge, the unified header, and the phone tab bar.
 *
 * `RollsShell` fills this with the wordmark, destination list, and tabs.
 * The registry item `lab-sidebar` is the older name for that same shell.
 * Do not add a third shell.
 */
export function AppShell(props: ComponentProps<typeof AppPanels>) {
  return <AppPanels {...props} />;
}
