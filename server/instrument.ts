import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';
import { config as loadEnv } from 'dotenv';
import { posthogEnvironment } from '../shared/posthog/environment.js';
import { initSentry } from './sentry.js';

type LogAttributes = Record<string, string | number | boolean>;

let provider: LoggerProvider | undefined;
let emit: (severityText: string, body: string, attributes?: LogAttributes) => void = () => {};

function missingConfigurationWarning(variable: string): void {
  console.warn(
    `${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`
  );
}

export function initPostHogLogs(): void {
  if (provider) return;

  const token = process.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim();
  const host = process.env.VITE_PUBLIC_POSTHOG_HOST?.trim();
  if (!token) missingConfigurationWarning('VITE_PUBLIC_POSTHOG_PROJECT_TOKEN');
  if (!host) missingConfigurationWarning('VITE_PUBLIC_POSTHOG_HOST');
  if (!token || !host) return;

  const environment = posthogEnvironment(process.env);
  const logExporter = new OTLPLogExporter({
    url: `${host.replace(/\/$/, '')}/i/v1/logs`,
    headers: { Authorization: `Bearer ${token}` }
  });
  provider = new LoggerProvider({
    resource: resourceFromAttributes({
      'service.name': 'canvas-sketch-vibe-server',
      'deployment.environment': environment
    }),
    processors: [new BatchLogRecordProcessor({ exporter: logExporter })]
  });

  const logger = provider.getLogger('posthog-server-lifecycle');
  emit = (severityText, body, attributes) =>
    logger.emit({
      severityText,
      body,
      attributes: { environment, ...attributes }
    });
}

export function logPostHog(severityText: string, body: string, attributes?: LogAttributes): void {
  emit(severityText, body, attributes);
}

export async function closePostHogLogs(): Promise<void> {
  if (!provider) return;

  try {
    await Promise.race([provider.shutdown(), new Promise<void>((resolve) => setTimeout(resolve, 2_000))]);
  } catch {
    // Log delivery must not delay application shutdown.
  }
}

loadEnv();
initSentry();
initPostHogLogs();
