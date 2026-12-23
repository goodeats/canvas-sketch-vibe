import { expect, it, vi } from 'vitest';
import { feedbackHandler } from '../src/tools/feedback.js';

const report = { summary: 'Missing preview', goal: 'Inspect a roll', tool: 'roll', problem: 'Image missing' };
function mockSession(pat = true) {
  const open = new Map<string, string>();
  const linear = {
    findOpen: vi.fn(async (key: string) => open.get(key)),
    create: vi.fn(async (key: string) => {
      open.set(key, 'PAT-1');
      return 'PAT-1';
    }),
    append: vi.fn(async () => {})
  };
  return { linear, isVerifiedPat: vi.fn(async () => pat) };
}
it('creates for verified Pat and appends concurrent duplicates to the open ticket', async () => {
  const session = mockSession();
  const submit = feedbackHandler(session);
  const responses = await Promise.all([submit(report), submit({ ...report, problem: 'IMAGE  missing' })]);
  expect(responses).toMatchObject([
    { structuredContent: { status: 'created', ticketId: 'PAT-1' } },
    { structuredContent: { status: 'appended', ticketId: 'PAT-1' } }
  ]);
  expect(session.linear.create).toHaveBeenCalledTimes(1);
  expect(session.linear.append).toHaveBeenCalledWith('PAT-1', expect.objectContaining({ goal: report.goal }));
});
it('denies non-Pat and failed verification before Linear access', async () => {
  const session = mockSession(false);
  const submit = feedbackHandler(session);
  expect(await submit(report)).toMatchObject({ isError: true });
  session.isVerifiedPat.mockRejectedValueOnce(new Error('private detail'));
  const response = await submit(report);
  expect(response).toMatchObject({ isError: true });
  expect(JSON.stringify(response)).not.toContain('private detail');
  expect(session.linear.findOpen).not.toHaveBeenCalled();
  expect(session.linear.create).not.toHaveBeenCalled();
});
it.each([
  { goal: 'a'.repeat(1001) },
  { suggestedFix: 'Bearer fake-value' },
  { summary: 'api_key=example' },
  { isPat: true }
])('rejects unsafe input before lookup', async (fields) => {
  const session = mockSession();
  expect(await feedbackHandler(session)({ ...report, ...fields })).toMatchObject({ isError: true });
  expect(session.linear.findOpen).not.toHaveBeenCalled();
});
it('limits a session to three attempts per rolling minute', async () => {
  let time = 0;
  const session = mockSession();
  const submit = feedbackHandler(session, () => time);
  for (let i = 0; i < 3; i++) await submit(report);
  expect(await submit(report)).toMatchObject({
    isError: true,
    content: [{ text: expect.stringContaining('rate limit') }]
  });
  expect(session.linear.findOpen).toHaveBeenCalledTimes(3);
  time = 60000;
  expect(await submit(report)).toMatchObject({ structuredContent: { status: 'appended' } });
});
