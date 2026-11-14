import { isInstallableHost } from '@shared/pwa/install-host';
import { useEffect } from 'react';
import { toast } from 'sonner';

/** Registers the shell worker on installable hosts and toasts after an update takes over. */
export function RegisterPwa({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled || !('serviceWorker' in navigator)) return;
    if (!isInstallableHost(window.location.hostname)) return;

    let cancelled = false;
    const onController = () => {
      if (sessionStorage.getItem('pwa-updated') !== '1') return;
      sessionStorage.removeItem('pwa-updated');
      toast('Updated');
    };
    navigator.serviceWorker.addEventListener('controllerchange', onController);

    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((registration) => {
      if (cancelled || !registration.waiting) return;
      if (navigator.serviceWorker.controller) sessionStorage.setItem('pwa-updated', '1');
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    });

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onController);
    };
  }, [enabled]);

  return null;
}
