import type { LoaderFunctionArgs } from 'react-router';

export async function loader({ context }: LoaderFunctionArgs) {
  if (!context.downloadBackup) return Response.json({ message: 'Sign in required' }, { status: 401 });
  try {
    return await context.downloadBackup();
  } catch {
    return Response.json({ message: 'Backup failed' }, { status: 500 });
  }
}
