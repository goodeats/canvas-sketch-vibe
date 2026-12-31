const UNITS: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: 'year', seconds: 60 * 60 * 24 * 365 },
  { unit: 'month', seconds: 60 * 60 * 24 * 30 },
  { unit: 'week', seconds: 60 * 60 * 24 * 7 },
  { unit: 'day', seconds: 60 * 60 * 24 },
  { unit: 'hour', seconds: 60 * 60 },
  { unit: 'minute', seconds: 60 },
  { unit: 'second', seconds: 1 }
];

export function formatRelativeTime(iso: string, now = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const deltaSeconds = Math.round((then - now) / 1000);
  const format = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  for (const { unit, seconds } of UNITS) {
    if (Math.abs(deltaSeconds) >= seconds || unit === 'second') {
      return format.format(Math.round(deltaSeconds / seconds), unit);
    }
  }
  return iso;
}

/** Default to UTC for server rendering. */
export function formatCreated(iso: string, zone: 'UTC' | 'local' = 'UTC'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone === 'local' ? undefined : zone
  }).format(date);
}

export function rollTransitionName(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '') || 'item';
  return `roll-${safe}`;
}
