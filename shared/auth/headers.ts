/**
 * Headers for signed-out auth pages. CSP allows the React Router document
 * (same-origin scripts/styles/fonts) while keeping form posts scoped and
 * framing blocked. Staging smoke asserts a CSP header on GET /login.
 */
export const authPageHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; form-action 'self' https://github.com; frame-ancestors 'none'; base-uri 'none'",
  'X-Frame-Options': 'DENY',
  // same-origin: form POST to /auth/github keeps a Referer; cross-origin nav to GitHub sends none.
  'Referrer-Policy': 'same-origin'
} as const;
