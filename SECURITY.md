# Security Policy

## Supported versions

Security fixes land on the default branch `dev` and ship to production through a release PR into `main`. Please report issues against the current hosted apps and the latest `dev` tip rather than older snapshots.

## Reporting a vulnerability

Do **not** open a public GitHub issue for a security problem.

Email the maintainer with enough detail to reproduce the issue:

- What you found and where (hosted URL path, local route, or CLI/MCP surface)
- Steps to reproduce, and what you expected instead
- Impact if someone abused it (data exposure, auth bypass, remote code execution, etc.)
- Your preferred contact if follow-up is needed

Use the email on the [GitHub profile for goodeats](https://github.com/goodeats) (or the address listed on that profile). If email is unavailable, open a [private security advisory](https://github.com/goodeats/canvas-sketch-vibe/security/advisories/new) on this repository.

Please give a reasonable window to investigate and ship a fix before any public disclosure.

## What not to include

- Do not paste live secrets, tokens, private keys, session cookies, or full `.env` files into issues, PRs, or chat.
- Setting names such as `HF_TOKEN`, `SESSION_SECRET`, or `MCP_BEARER_TOKEN` are fine to mention; values are not.
- Do not ask maintainers or agents to mint, rotate, or paste credentials in public channels.

## Scope

In scope: the public repository, the hosted apps at `https://traingles.com` and `https://staging.traingles.com` (intentional spelling), and the triangle CLI / MCP surfaces documented in this repo.

Out of scope: third-party services you configure yourself (Fly, GitHub OAuth apps, Hugging Face, Sentry, Slack), social-engineering reports without a concrete product bug, and denial-of-service load testing without prior coordination.
