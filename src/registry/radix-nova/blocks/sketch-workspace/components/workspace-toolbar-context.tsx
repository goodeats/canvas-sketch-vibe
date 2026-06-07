import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const WorkspaceToolbarActionsMountContext = createContext<
  ((element: HTMLElement | null) => void) | null
>(null);
const WorkspaceToolbarActionsSlotContext = createContext<HTMLElement | null>(null);

const WorkspaceInspectorMobileActionsMountContext = createContext<
  ((element: HTMLElement | null) => void) | null
>(null);
const WorkspaceInspectorMobileActionsSlotContext = createContext<HTMLElement | null>(null);

export function WorkspaceToolbarActionsProvider({ children }: { children: ReactNode }) {
  const [headerActionsSlot, setHeaderActionsSlot] = useState<HTMLElement | null>(null);
  const [inspectorMobileActionsSlot, setInspectorMobileActionsSlot] = useState<HTMLElement | null>(null);

  return (
    <WorkspaceToolbarActionsMountContext.Provider value={setHeaderActionsSlot}>
      <WorkspaceToolbarActionsSlotContext.Provider value={headerActionsSlot}>
        <WorkspaceInspectorMobileActionsMountContext.Provider value={setInspectorMobileActionsSlot}>
          <WorkspaceInspectorMobileActionsSlotContext.Provider value={inspectorMobileActionsSlot}>
            {children}
          </WorkspaceInspectorMobileActionsSlotContext.Provider>
        </WorkspaceInspectorMobileActionsMountContext.Provider>
      </WorkspaceToolbarActionsSlotContext.Provider>
    </WorkspaceToolbarActionsMountContext.Provider>
  );
}

export function useWorkspaceToolbarActionsMount() {
  return useContext(WorkspaceToolbarActionsMountContext);
}

export function useWorkspaceInspectorMobileActionsMount() {
  return useContext(WorkspaceInspectorMobileActionsMountContext);
}

function useMountedPortalSlot(slot: HTMLElement | null) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return mounted ? slot : null;
}

export function WorkspaceToolbarActionsSlot({ children }: { children: ReactNode }) {
  const slot = useMountedPortalSlot(useContext(WorkspaceToolbarActionsSlotContext));

  if (!slot) {
    return null;
  }

  return createPortal(children, slot);
}

export function WorkspaceInspectorMobileActionsSlot({ children }: { children: ReactNode }) {
  const slot = useMountedPortalSlot(useContext(WorkspaceInspectorMobileActionsSlotContext));

  if (!slot) {
    return null;
  }

  return createPortal(children, slot);
}
