import { createHmac, timingSafeEqual } from 'node:crypto';
import express, { type Express, type Request, type Response } from 'express';

/** Sentry caps webhook payloads well below this; the limit only protects the process. */
const MAX_BODY = '1mb';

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
};

function record(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : undefined;
}

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function projectName(value: unknown): string | undefined {
  const direct = text(value);
  if (direct) return direct;
  const project = record(value);
  return text(project?.name) ?? text(project?.slug);
}

function issueAlert(payload: Json): SentryAlert | undefined {
  const data = record(payload.data);
  const issue = record(data?.issue) ?? record(payload.issue);
  if (!issue) return undefined;
  return {
    title: text(issue.title) ?? text(issue.culprit) ?? text(issue.shortId) ?? 'Sentry issue',
    project: projectName(issue.project) ?? 'unknown project',
    environment:
      text(issue.environment) ??
      text(data?.environment) ??
      text(payload.environment) ??
      'unknown environment',
    level: text(issue.level) ?? 'unknown level',
    url: text(issue.permalink) ?? text(issue.web_url) ?? text(issue.url)
  };
}

function eventAlert(payload: Json): SentryAlert | undefined {
  const data = record(payload.data);
  const event = record(data?.event);
  if (!event) return undefined;
  return {
    title: text(event.title) ?? text(event.message) ?? 'Sentry event',
    project: projectName(event.project) ?? projectName(data?.project) ?? 'unknown project',
    environment: text(event.environment) ?? 'unknown environment',
    level: text(event.level) ?? 'unknown level',
    url:
      text(event.web_url) ??
      text(event.url) ??
      text(data?.issue_url) ??
      text(event.issue_url) ??
      text(data?.url)
  };
}

function selectAlert(resource: string | undefined, payload: Json): SentryAlert | undefined {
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

/**
 * Sentry Internal Integration webhook -> Slack. Mounted before the auth gate,
 * origin guard, and express.json() so the raw body survives signature verification.
 */
export function mountSentryHookRoutes(app: Express, options: SentryHookOptions = {}): void {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const logger = options.logger ?? console;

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

      const alert = selectAlert(request.get('sentry-hook-resource'), payload);
      if (!alert) {
        response.status(200).json({ ok: true, relayed: false });
        return;
      }

      // Fire and forget: Slack failures are logged, never reflected on the webhook response.
      void postToSlack(fetchImpl, slackUrl, alert).catch((error: unknown) => {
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
