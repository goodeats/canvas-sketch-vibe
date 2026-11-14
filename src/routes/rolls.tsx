import { type LoaderFunctionArgs, Outlet, useLoaderData } from 'react-router';

export function loader({ request }: LoaderFunctionArgs) {
  const host = new URL(request.url).hostname;
  return { staging: host === 'staging.traingles.com' };
}

export function RollsLayout() {
  const { staging } = useLoaderData<typeof loader>();
  return <Outlet context={{ staging }} />;
}

export default RollsLayout;
