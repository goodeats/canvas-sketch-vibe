import { z } from 'zod';
import { type RegisterTools, result } from '../server-helpers.js';

const sensitive =
  /bearer\s+|(?:authorization|cookie|password|secret|token|api[-_ ]?key)["']?\s*[:=]|-----BEGIN .*PRIVATE KEY|(?:sk-|lin_api_|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|eyJ)[\w.-]{6,}|[\w+/=-]{48,}/i;
const field = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .trim()
    .min(1)
    .refine((value) => !sensitive.test(value), 'Remove credentials before submitting feedback.');
const inputSchema = z.strictObject({
  summary: field(160),
  goal: field(1000),
  tool: field(80),
  problem: field(2000),
  rollId: field(128).optional(),
  recipeId: field(128).optional(),
  suggestedFix: field(1500).optional(),
  severity: field(32).optional()
});
type Report = z.infer<typeof inputSchema>;
interface FeedbackSession {
  isVerifiedPat(): Promise<boolean>;
  linear: {
    findOpen(key: string): Promise<string | undefined>;
    create(key: string, report: Report): Promise<string>;
    append(id: string, report: Report): Promise<void>;
  };
}
function failure(text: string) {
  return { isError: true, content: [{ type: 'text' as const, text }] };
}

// One instance per trusted session. No production identity or Linear adapter is wired.
export function feedbackHandler(session?: FeedbackSession, now = Date.now) {
  const attempts: number[] = [];
  let pending = Promise.resolve();
  return async (input: unknown) => {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return failure('Invalid feedback. Check lengths and remove credentials.');
    if (!session) return failure('Feedback filing unavailable.');
    const time = now();
    while (attempts[0] !== undefined && attempts[0] <= time - 60000) attempts.shift();
    if (attempts.length >= 3) return failure('Feedback rate limit reached.');
    attempts.push(time);
    const task = pending
      .then(async () => {
        if ((await session.isVerifiedPat()) !== true) return failure('Feedback filing unavailable.');
        const report = parsed.data;
        const key = JSON.stringify(
          [report.tool, report.problem].map((s) => s.toLowerCase().replace(/\s+/g, ' '))
        );
        const existing = await session.linear.findOpen(key);
        if (existing) {
          await session.linear.append(existing, report);
          return result({ status: 'appended', ticketId: existing });
        }
        const ticketId = await session.linear.create(key, report);
        return result({ status: 'created', ticketId });
      })
      .catch(() => failure('Feedback filing unavailable.'));
    pending = task.then(() => undefined);
    return task;
  };
}

export const registerFeedback: RegisterTools = (server) => {
  server.registerTool(
    'submit_feedback',
    {
      title: 'Submit feedback',
      description:
        'Report a tool problem for human triage in Linear. Filing is currently disabled. Omit credentials. No art or code changes.',
      inputSchema,
      outputSchema: z.object({ status: z.enum(['created', 'appended']), ticketId: z.string() }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
    },
    feedbackHandler()
  );
};
