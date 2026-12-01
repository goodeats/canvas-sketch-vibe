import { type ActionFunctionArgs, data, redirect } from 'react-router';

export function loader() {
  return data({ error: 'Use POST' }, { status: 405, headers: { Allow: 'POST' } });
}

export async function action({ context }: ActionFunctionArgs) {
  context.auth?.logout(false);
  throw redirect('/login', 303);
}
