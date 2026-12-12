# Private shadcn registry (`@traingles`)

Hosted catalog of shared frontend pieces (rolls shell, cards, contact sheet, theme) so agents and later surfaces install from one place instead of inventing new sidebars and cards. **Do not** submit `@traingles` to the public shadcn registry index.

## Operator (Fly)

Pat sets the Fly secret `REGISTRY_TOKEN` himself (never commit a value, never ask an agent to paste one). Token-minting steps are kept privately, not in this repo.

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
| `app-header` | Unified single-row header: nav toggle, title slot, route actions, inspector toggle only when the page has a controls edge |
| `app-shell` | Signed-in shell (`AppShell` + `AppPanels` + `RollsShell`). One nav edge, optional controls edge, phone tabs |
| `library-layout` | Library pages (`/`, `/rolls`, `/rolls/starred`, `/dashboard`): no empty right column. Depends on `@traingles/app-shell` |
| `editor-layout` | `/lab`: icon-rail nav, canvas, one right controls edge (phone: details sheet). Depends on `@traingles/app-shell` |
| `section-header` | Eyebrow / title / description / actions, and `PageTitle` for the header slot |
| `field-row` | Aligned label and control (`stack` or `split`) |
| `control-group` | One hairline around a row of inputs and buttons |
| `lab-sidebar` | Older name for the same shell as `app-shell`. Still installable. Do not add a third shell |
| `roll-card` | Single roll tile |
| `contact-sheet` | Rolls grid (`roll-feed` + `justified-grid`); depends on `@traingles/roll-card` |
| `theme` | Surface ladder, hairlines, label color, density tokens, `ThemeProvider` |

Layout rule: one navigation edge and one controls edge. Library layouts omit `right`. The editor layout keeps a single inspector. Destinations are real routes (`/rolls`, `/lab`, …), never `?view=`. Token usage is in [`docs/design-system.md`](design-system.md).

See also [`docs/plans/deployment.md`](plans/deployment.md) (secrets) and [`docs/tech-decisions.md`](tech-decisions.md) (T-40).
