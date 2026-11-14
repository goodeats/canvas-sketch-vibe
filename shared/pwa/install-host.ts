const INSTALL_HOSTS = new Set(['traingles.com', 'staging.traingles.com', 'localhost', '127.0.0.1']);

/**
 * The installed app is for the public hosts only.
 * Loopback is included so Lighthouse and Playwright can prove installability.
 * `*.fly.dev` is never installable.
 */
export function isInstallableHost(hostname: string): boolean {
  const host = hostname.toLowerCase().split(':')[0] ?? '';
  if (host === 'fly.dev' || host.endsWith('.fly.dev')) return false;
  return INSTALL_HOSTS.has(host);
}
