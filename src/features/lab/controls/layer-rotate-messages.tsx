import type { LabIssue } from '@shared/rolls/lab';
import { messagesFor } from './field-helpers';

export function LayerRotateMessages({ prefix, issues }: { prefix: string; issues: LabIssue[] }) {
  return (
    <>
      {messagesFor(issues, `${prefix}.designs.rotate`).map((message) => (
        <p key={message} role="alert" className="text-destructive text-sm">
          {message}
        </p>
      ))}
    </>
  );
}
