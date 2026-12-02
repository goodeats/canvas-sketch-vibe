import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';

/** Sentry caps webhook payloads well below this; the limit only protects the process. */
const MAX_BODY = '1mb';

/**
 * Window for suppressing a second Slack post for the same Sentry issue id across
 * `issue.created` (Internal Integration) and `event_alert.triggered` (alert rules
 * #6437474 / #6437583). Long enough for near-simultaneous dual delivery; short
 * enough that a later re-fire after a process restart still alerts.
 */
const DEDUPE_TTL_MS = 10 * 60 * 1000;

type Json = Record<string, unknown>;

export type SentryAlert = {
  title: string;
  project: string;
  environment: string;
  level: string;
  url?: string;
};

export type SentryHookOptions = {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  logger?: Pick<Console, 'warn' | 'error'>;
  /** Injectable clock for dedupe TTL tests. */
  now?: () => number;
  /** Override dedupe window (ms). */
  dedupeTtlMs?: number;
};

type Selected = {
  alert: SentryAlert;
  /** Shared across issue.created (`data.issue.id`) and event_alert (`data.event.issue_id`). */
  issueId?: string;
};

function record(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : undefined;
}

function text(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** Drop Sentry placeholders that look like a title but carry no information. */
function meaningfulText(value: unknown): string | undefined {
  const trimmed = text(value);
  if (!trimmed) return undefined;
  if (/^<untitled>$/i.test(trimmed)) return undefined;
  return trimmed;
}

function firstMeaningful(...values: unknown[]): string | undefined {
  for (const value of values) {
    const next = meaningfulText(value);
    if (next) return next;
  }
  return undefined;
}

function projectName(value: unknown): string | undefined {
  const direct = meaningfulText(value);
  // Numeric project ids are not useful display names.
  if (direct && !/^\d+$/.test(direct)) return direct;
  const project = record(value);
  return meaningfulText(project?.name) ?? meaningfulText(project?.slug);
}

/** Pull the project slug out of Sentry API/web URLs when `event.project` is only an id. */
function projectSlugFromUrl(value: unknown): string | undefined {
  const url = text(value);
  if (!url) return undefined;
  const api = url.match(/\/projects\/[^/]+\/([^/?#]+)\/(?:events|issues)\b/i);
  if (api?.[1]) return api[1];
  const query = url.match(/[?&]project(?:_slug)?=([^&]+)/i);
  if (query?.[1] && !/^\d+$/.test(query[1])) return decodeURIComponent(query[1]);
  return undefined;
}

function tagValue(tags: unknown, key: string): string | undefined {
  if (!Array.isArray(tags)) return undefined;
  for (const entry of tags) {
    if (Array.isArray(entry) && entry.length >= 2 && entry[0] === key) {
      return meaningfulText(entry[1]);
    }
    const asRecord = record(entry);
    if (asRecord && meaningfulText(asRecord.key) === key) {
      return meaningfulText(asRecord.value);
    }
  }
  return undefined;
}

function metadataTitle(metadata: Json | undefined): string | undefined {
  if (!metadata) return undefined;
  const titled = meaningfulText(metadata.title);
  if (titled) return titled;
  const type = meaningfulText(metadata.type);
  const value = meaningfulText(metadata.value);
  if (type && value) return `${type}: ${value}`;
  return type ?? value;
}

function issueAlert(payload: Json): Selected | undefined {
  const data = record(payload.data);
  const issue = record(data?.issue) ?? record(payload.issue);
  if (!issue) return undefined;
  return {
    issueId: text(issue.id),
    alert: {
      title:
        firstMeaningful(issue.title, issue.culprit, issue.shortId, metadataTitle(record(issue.metadata))) ??
        'Sentry issue',
      project: projectName(issue.project) ?? 'unknown project',
      environment:
        firstMeaningful(issue.environment, data?.environment, payload.environment) ?? 'unknown environment',
      level: firstMeaningful(issue.level) ?? 'unknown level',
      url: firstMeaningful(issue.permalink, issue.web_url, issue.url)
    }
  };
}

function eventAlert(payload: Json): Selected | undefined {
  const data = record(payload.data);
  const event = record(data?.event);
  if (!event) return undefined;
  const metadata = record(event.metadata);
  const issueAlertMeta = record(data?.issue_alert);
  return {
    issueId: text(event.issue_id),
    alert: {
      title:
        firstMeaningful(
          event.title,
          metadataTitle(metadata),
          event.message,
          event.culprit,
          data?.triggered_rule,
          issueAlertMeta?.title
        ) ?? 'Sentry event',
      project:
        projectName(event.project) ??
        projectName(data?.project) ??
        projectSlugFromUrl(event.url) ??
        projectSlugFromUrl(event.web_url) ??
        projectSlugFromUrl(data?.url) ??
        tagValue(event.tags, 'project') ??
        'unknown project',
      environment:
        firstMeaningful(event.environment, tagValue(event.tags, 'environment'), data?.environment) ??
        'unknown environment',
      level: firstMeaningful(event.level, tagValue(event.tags, 'level')) ?? 'unknown level',
      url: firstMeaningful(
        event.web_url,
        data?.web_url,
        data?.issue_url,
        event.issue_url,
        event.url,
        data?.url
      )
    }
  };
}

function selectAlert(resource: string | undefined, payload: Json): Selected | undefined {
  if (resource === 'issue') {
    return text(payload.action) === 'created' ? issueAlert(payload) : undefined;
  }
  if (resource === 'event_alert') return eventAlert(payload);
  return undefined;
}

function validSignature(rawBody: Buffer, secret: string, header: string | undefined): boolean {
  if (!header || !/^[0-9a-f]{64}$/i.test(header)) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  return timingSafeEqual(Buffer.from(header, 'hex'), expected);
}

function slackText(alert: SentryAlert): string {
  const lines = [
    `:rotating_light: New Sentry alert: ${alert.title}`,
    `project: ${alert.project} | environment: ${alert.environment} | level: ${alert.level}`
  ];
  if (alert.url) lines.push(alert.url);
  return lines.join('\n');
}

async function postToSlack(fetchImpl: typeof fetch, webhookUrl: string, alert: SentryAlert): Promise<void> {
  const response = await fetchImpl(webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: slackText(alert) })
  });
  if (!response.ok) throw new Error(`Slack webhook responded ${response.status}`);
}

function log(logger: Pick<Console, 'warn' | 'error'>, event: string, fields: Json = {}): void {
  logger.warn(JSON.stringify({ msg: 'sentry-hook', event, ...fields }));
}

function createIssueDedupe(ttlMs: number, now: () => number) {
  const seen = new Map<string, number>();
  return {
    /** Returns true when this issue id should be relayed (first sighting in the TTL window). */
    claim(issueId: string | undefined): boolean {
      if (!issueId) return true;
      const t = now();
      for (const [id, at] of seen) {
        if (t - at > ttlMs) seen.delete(id);
      }
      const previous = seen.get(issueId);
      if (previous !== undefined && t - previous <= ttlMs) return false;
      seen.set(issueId, t);
      return true;
    }
  };
}

/**
 * Sentry Internal Integration webhook -> Slack. Mounted before the auth gate,
 * origin guard, and express.json() so the raw body survives signature verification.
 *
 * Relays both `issue`/`created` (Issue webhooks on `traingles-alerts`) and
 * `event_alert` (Issue Alert rules). The same new issue often triggers both; we
 * post once per Sentry issue id within a short in-memory TTL. Test alerts still
 * post when they carry a fresh issue id (or none).
 */
export function mountSentryHookRoutes(app: Express, options: SentryHookOptions = {}): void {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const logger = options.logger ?? console;
  const dedupe = createIssueDedupe(options.dedupeTtlMs ?? DEDUPE_TTL_MS, options.now ?? Date.now);

  app.post(
    '/hooks/sentry',
    express.raw({ type: () => true, limit: MAX_BODY }),
    (request: Request, response: Response) => {
      const secret = env.SENTRY_WEBHOOK_SECRET;
      const slackUrl = env.SLACK_ALERTS_WEBHOOK_URL;
      if (!secret || !slackUrl) {
        log(logger, 'not_configured', {
          missing: [
            ...(secret ? [] : ['SENTRY_WEBHOOK_SECRET']),
            ...(slackUrl ? [] : ['SLACK_ALERTS_WEBHOOK_URL'])
          ]
        });
        response.status(503).json({ error: 'Sentry webhook is not configured' });
        return;
      }

      const rawBody = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      if (!validSignature(rawBody, secret, request.get('sentry-hook-signature'))) {
        log(logger, 'bad_signature');
        response.status(401).json({ error: 'Invalid signature' });
        return;
      }

      let payload: Json | undefined;
      try {
        payload = record(JSON.parse(rawBody.toString('utf8')));
      } catch {
        payload = undefined;
      }
      if (!payload) {
        response.status(400).json({ error: 'Invalid JSON body' });
        return;
      }

      const selected = selectAlert(request.get('sentry-hook-resource'), payload);
      if (!selected) {
        response.status(200).json({ ok: true, relayed: false });
        return;
      }

      if (!dedupe.claim(selected.issueId)) {
        log(logger, 'deduped', { issueId: selected.issueId });
        response.status(200).json({ ok: true, relayed: false, deduped: true });
        return;
      }

      // Fire and forget: Slack failures are logged, never reflected on the webhook response.
      void postToSlack(fetchImpl, slackUrl, selected.alert).catch((error: unknown) => {
        logger.error(
          JSON.stringify({
            msg: 'sentry-hook',
            event: 'slack_failed',
            error: error instanceof Error ? error.message : String(error)
          })
        );
      });
      response.status(200).json({ ok: true, relayed: true });
    }
  );
}
