# Private shadcn registry (`@traingles`)

Hosted catalog of shared frontend pieces (rolls shell, cards, contact sheet, theme) so agents and later surfaces install from one place instead of inventing new sidebars and cards. **Do not** submit `@traingles` to the public shadcn registry index.

## Operator (Fly)

Pat sets the secret himself (never commit a value, never ask an agent to paste one):

```bash
fly secrets set REGISTRY_TOKEN=$(openssl rand -hex 32) --app canvas-sketch-vibe-staging
fly secrets set REGISTRY_TOKEN=$(openssl rand -hex 32) --app canvas-sketch-vibe
```

Use the same value in local `.env` as `REGISTRY_TOKEN` when exercising `npx shadcn add @traingles/…`. Unset or wrong token → `GET /r/*.json` returns **401** JSON with `WWW-Authenticate: Bearer`. The rest of the app still boots.

Built JSON lives under `registry/r/` (not `public/`), served only by Express at `/r/{name}.json` after `/healthz` and `/mcp`, before the GitHub gate. Rebuild with `npm run registry:build` after editing root `registry.json` or source files listed there.

## Consumers (`components.json`)

```json
"registries": {
  "@traingles": {
    "url": "https://staging.traingles.com/r/{name}.json",
    "headers": {
      "Authorization": "Bearer ${REGISTRY_TOKEN}"
    }
  }
}
```

Then:

```bash
REGISTRY_TOKEN=… npx shadcn@latest add @traingles/roll-card
```

Optional MCP for discovery (separate from the app's triangle `/mcp`):

```bash
npx shadcn@latest mcp init --client cursor
```

## Seed items

| Name | Role |
| ---- | ---- |
| `sketch-workspace` | Existing workspace block (kept) |
| `lab-sidebar` | Signed-in shell + Recent/Starred (`rolls-shell`, `roll-sidebar`) |
| `roll-card` | Single roll tile |
| `contact-sheet` | Rolls grid (`roll-feed` + `justified-grid`); depends on `@traingles/roll-card` |
| `theme` | CSS variables + `ThemeProvider` / `shared/theme.ts` |

See also [`docs/plans/deployment.md`](plans/deployment.md) (secrets) and [`docs/tech-decisions.md`](tech-decisions.md) (T-40).
