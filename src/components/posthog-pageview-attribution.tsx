import { usePostHog } from '@posthog/react';
import { PAGEVIEW_ATTRIBUTION_KEYS, pageviewAttributionFromSearchParams } from '@shared/posthog/funnel';
import { useEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * Keep PostHog super properties in sync with campaign-style query params so
 * autocaptured `$pageview` events (including SPA navigations) break down by
 * publication / offer / referral / UTM. Clears keys when they leave the URL.
 */
export function PostHogPageviewAttribution() {
  const posthog = usePostHog();
  const location = useLocation();

  useEffect(() => {
    if (!posthog) return;
    const attribution = pageviewAttributionFromSearchParams(new URLSearchParams(location.search));
    for (const key of PAGEVIEW_ATTRIBUTION_KEYS) {
      if (!(key in attribution)) {
        posthog.unregister(key);
      }
    }
    if (Object.keys(attribution).length > 0) {
      posthog.register(attribution);
    }
  }, [posthog, location.search]);

  return null;
}
