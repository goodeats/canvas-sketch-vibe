import { renderToStaticMarkup } from 'react-dom/server';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, it } from 'vitest';
import { requiresSignIn, signInHref } from '@/lib/sign-in';
import { GalleryErrorPage, GeneralErrorBoundary } from './error-boundary';

function renderError(error: unknown, signedIn = false, includeRoot = true) {
  const router = createMemoryRouter(
    [
      {
        id: 'root',
        path: '/',
        children: [{ id: 'page', path: 'rolls', ErrorBoundary: GeneralErrorBoundary, element: null }]
      }
    ],
    {
      initialEntries: ['/rolls?starred=1'],
      hydrationData: {
        loaderData: includeRoot
          ? { root: { authEnabled: true, currentUser: signedIn ? { id: 'owner' } : null } }
          : {},
        errors: { page: error }
      }
    }
  );
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

it('hides exception and server details', () => {
  for (const error of [
    new Error('Unexpected token <'),
    { status: 500, statusText: 'Error', internal: false, data: 'Unexpected token <' }
  ]) {
    const html = renderError(error);
    expect(html).toContain('Please try again');
    expect(html).not.toContain('Unexpected token');
  }
});
it('offers sign in after session expiry even with stale user data', () => {
  expect(
    renderError({ status: 401, statusText: 'Unauthorized', internal: false, data: null }, true)
  ).toContain('href="/login?next=%2Frolls%3Fstarred%3D1"');
  expect(signInHref(new URL('https://example.org/login'))).toBe('/login');
  expect(signInHref(new URL('https://example.org//external.org'))).toBe('/login');
});
it('keeps the library link on signed-in 404s', () => {
  const error = { status: 404, statusText: 'Not Found', internal: false, data: null };
  expect(renderError(error, true)).toContain('href="/rolls"');
  expect(renderError(error)).toContain('href="/login"');
});
it('falls back to sign in when root loader data is missing', () => {
  const error = { status: 404, statusText: 'Not Found', internal: false, data: null };
  expect(renderError(error, false, false)).toContain('href="/login"');
  expect(renderError(error, false, false)).not.toContain('href="/rolls"');
});
it('offers sign in on a standalone gallery error page without root data', () => {
  const router = createMemoryRouter([
    {
      id: 'root',
      path: '/',
      element: (
        <GalleryErrorPage status={404} title="We can't find this page" body="The link may be broken." />
      )
    }
  ]);
  const html = renderToStaticMarkup(<RouterProvider router={router} />);
  expect(html).toContain('Go to sign in');
  expect(html).toContain('href="/login"');
});
it('recognizes 401 and followed login HTML before reading the body', () => {
  expect(requiresSignIn(new Response(null, { status: 401 }))).toBe(true);
  const html = new Response('<!DOCTYPE html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
  Object.defineProperties(html, {
    redirected: { value: true },
    url: { value: 'https://example.org/login?next=%2Frolls' }
  });
  expect(requiresSignIn(html)).toBe(true);
  expect(requiresSignIn(Response.json({}))).toBe(false);
});
