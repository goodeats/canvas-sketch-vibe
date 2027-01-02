---
name: secrets-and-credentials
description: >-
  Choose where canvas-sketch-vibe stores secrets and credentials. Use when adding,
  rotating, reviewing, or retiring Fly secrets, caller tokens, or user provider keys.
---

# Secrets and credentials

## Choose storage by who owns the credential and how the server uses it

1. **Does the app need it at boot or use it on its own behalf?** Set it on the
   appropriate Fly app and read it through `process.env`.
   - Litestream and Tigris S3 use `AWS_*` and `BUCKET_NAME`.
   - Auth and cryptographic roots include `SESSION_SECRET`, `GITHUB_CLIENT_ID`,
     `GITHUB_CLIENT_SECRET`, `ALLOWED_GITHUB_USER_ID`, and any future master key
     encryption key (KEK).
   - Observability and alerts use `SENTRY_DSN`, `SENTRY_WEBHOOK_SECRET`,
     `POSTHOG_API_KEY`, and `SLACK_ALERTS_WEBHOOK_URL`.
   - Staging-only probe tokens (`SENTRY_PROBE_TOKEN`, `STAGING_TEST_LOGIN_TOKEN`)
     stay on the staging Fly app only; never set them on production.
   - Keep `DEEPSEEK_API_KEY` and `HF_TOKEN` here for our own tools. Revisit
     user-supplied keys only when multi-user bring-your-own-key (BYOK) ships.

2. **Do we issue it to a caller and only need to verify it later?** Store only
   the SHA-256 digest in a separate SQLite database such as
   `/data/art.sqlite.mcp.sqlite`. This covers personal MCP tokens (`tri_`),
   OAuth 2.1 access (`tro_`) and refresh (`trr_`) tokens, and future revocable
   registry tokens.
   - Deliver plaintext once at issuance. Never persist plaintext or reversible
     ciphertext. Check expiry and revocation on every use so revocation is immediate.
   - Keep token records out of `art.sqlite`, downloadable art backups, and
     Litestream replication.

3. **Must the server recover a user's secret to call a provider?** Defer this
   storage until per-user BYOK or a user-connected integration such as Shopify
   or Printful requires plaintext recovery.
   - Require owner security review before merge and mark the PR `no-automerge`.
   - Use AES-256-GCM with a fresh random 96-bit IV per encryption. Bind
     `(owner, provider, env)` as additional authenticated data (AAD). Store the
     IV and authentication tag with the ciphertext and verify the tag before use.
   - Keep the versioned 256-bit master KEK only in the environment. Use a
     separate SQLite file excluded from all backups and replication.
   - Scrub logs and Sentry events. Display only the last four characters.

## Every PR

- [ ] Never commit, log, or return secret values in API responses. The only
      one-time disclosure is delivery of a newly issued token to its caller.
- [ ] Document new names only in [`.env.example`](../../../.env.example) and
      [deployment guidance](../../../docs/plans/deployment.md). Update
      [Sentry scrubbing](../../../shared/sentry/scrub.ts) where applicable.
- [ ] Use distinct staging and production values unless sharing is explicitly
      documented, as for the public PostHog project token.
- [ ] Unset unused or retired Fly secrets promptly on each affected app,
      including legacy names such as `ACCESS_PIN`.
