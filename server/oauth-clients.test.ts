import { expect, it, vi } from 'vitest';
import { metadataResolver, registration } from './oauth-clients.js';

const redirect = 'https://client.example/cb';
const id = 'https://1.1.1.1/client.json';
const data = {
  client_id: id,
  client_name: 'Studio',
  redirect_uris: [redirect],
  token_endpoint_auth_method: 'none'
};
it('checks public registration and restricts insecure callbacks to loopback', () => {
  expect(registration.safeParse({ ...data, redirect_uris: ['http://[::1]:999/cb', redirect] }).success).toBe(
    true
  );
  for (const uri of ['http://client.example', 'https://client.example/#frag', 'http://localhost.example/']) {
    expect(registration.safeParse({ ...data, redirect_uris: [uri] }).success).toBe(false);
  }
  expect(registration.safeParse({ ...data, token_endpoint_auth_method: 'client_secret_basic' }).success).toBe(
    false
  );
});
it('caches only validated metadata and checks the exact redirect on every lookup', async () => {
  const resolve = metadataResolver();
  const network = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ ...data, padding: 'x'.repeat(16385) }))
    .mockResolvedValueOnce(Response.json({ ...data, client_id: 'other' }))
    .mockResolvedValueOnce(Response.json(data))
    .mockResolvedValue(Response.json({ ...data, client_name: 'Changed' }));
  try {
    expect(await resolve('https://127.0.0.1/client', redirect)).toBeUndefined();
    expect(network).not.toHaveBeenCalled();
    expect(await resolve(id, redirect)).toBeUndefined();
    expect(await resolve(id, redirect)).toBeUndefined();
    expect(await resolve(id, redirect)).toMatchObject({ name: 'Studio' });
    expect(await resolve(id, redirect + '/')).toBeUndefined();
    expect(await resolve(id, redirect)).toMatchObject({ id });
    expect(network).toHaveBeenCalledTimes(3);
    vi.useFakeTimers();
    vi.advanceTimersByTime(301000);
    expect(await resolve(id, redirect)).toMatchObject({ name: 'Changed' });
  } finally {
    vi.useRealTimers();
    network.mockRestore();
  }
});

it('rejects a stalled metadata request at the deadline', async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  const network = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>(() => {}));
  try {
    const pending = metadataResolver()(id, redirect);
    await vi.waitFor(() => expect(network).toHaveBeenCalled());
    controller.abort();
    expect(await pending).toBeUndefined();
  } finally {
    timeout.mockRestore();
    network.mockRestore();
  }
});
