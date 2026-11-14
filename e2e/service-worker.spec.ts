import { expect, test } from '@playwright/test';

test('service worker never serves /api or login from cache', async ({ page }) => {
  await page.goto('/rolls');
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js');
    const worker = registration.installing || registration.waiting;
    if (worker && worker.state !== 'activated') {
      await new Promise<void>((resolve) => {
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' || worker.state === 'activated') resolve();
        });
      });
    }
    const waiting = registration.waiting || registration.installing;
    if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
      });
    }
  });

  const result = await page.evaluate(async () => {
    const cache = await caches.open('traingles-shell-v1');
    const poisoned = JSON.stringify({ poisoned: true });
    await cache.put(
      '/api/rolls',
      new Response(poisoned, { headers: { 'content-type': 'application/json' } })
    );
    const rolls = await fetch('/api/rolls', { headers: { accept: 'application/json' } });
    const rollsBody = (await rolls.json()) as { rolls?: unknown; poisoned?: boolean };
    const again = await fetch('/api/rolls', { headers: { accept: 'application/json' } });
    const image = await fetch('/api/rolls/missing.png');
    const login = await fetch('/login', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'next=%2Frolls'
    });
    const urls: string[] = [];
    for (const name of await caches.keys()) {
      const bucket = await caches.open(name);
      for (const request of await bucket.keys()) urls.push(`${request.method} ${new URL(request.url).pathname}`);
    }
    const stored = await cache.match('/api/rolls');
    const storedBody = stored ? await stored.json() : null;
    return {
      rollsStatus: rolls.status,
      fromNetwork: Array.isArray(rollsBody.rolls) && rollsBody.poisoned !== true,
      againStatus: again.status,
      imageStatus: image.status,
      loginStatus: login.status,
      urls,
      storedBody
    };
  });

  expect(result.fromNetwork).toBe(true);
  expect(result.rollsStatus).toBe(200);
  expect(result.againStatus).toBe(200);
  expect(result.storedBody).toEqual({ poisoned: true });
  expect(result.urls.filter((entry) => entry.includes('/api') && entry !== 'GET /api/rolls')).toEqual([]);
  expect(result.urls.filter((entry) => entry.includes('/login') || entry.includes('/auth') || entry.includes('/mcp'))).toEqual(
    []
  );
  expect(result.loginStatus).toBeLessThan(500);
});
