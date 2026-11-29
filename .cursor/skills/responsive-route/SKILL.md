---
name: responsive-route
description: >-
  Add a signed-in route page that is mobile-first, uses AppPanels, and has phone
  and desktop stories plus Playwright snapshots. Use when creating a page, a new
  route module, or extending the phone shell (top bar, bottom tabs, drawers).
---

# Responsive route

Signed-in pages are phone-first. Base styles target a 360–430px screen. `md` (768), `lg` (1024), and `xl` (1280) only add layout. `src/routes/lab.tsx` is the worked copy of [`template-route.tsx`](template-route.tsx). Its right panel is the recipe controls.

## Add the page

1. Copy `template-route.tsx` to `src/routes/<name>.tsx` (kebab-case). Export the page as `default`.
2. Register it in `app/routes.ts` under the pathless `_app` layout: `route('your-path', '../src/routes/<name>.tsx')`.
3. Wrap the page in `AppPanels` (the template) or `RollsShell` (the library nav, tabs, and wordmark already wired through `AppPanels`). Pass `right` for the context panel; the roll detail route puts metadata and the thread there, and the feed shows a short "open a roll" empty state. The `/rolls` feed keeps search and filters behind the quiet sticky bar: a popover on desktop and a full-width bottom sheet on phones so the art leads.
4. Add a bottom-tab and sidebar entry in `src/features/rolls/components/rolls-shell.tsx` (`tabs`) and `src/features/rolls/components/roll-sidebar.tsx` when the page is a primary destination. Both lists must use the same href and label.
5. Read cookies in the root loader if the page has docked panel state. `sidebar_state` and `panel_right_state` are already on the root loader so the first paint matches. Do not read `localStorage` for layout.

## Mobile-first classes

Write the small-screen classes first, then the breakpoint:

```tsx
<main className="flex min-w-0 flex-col gap-4 p-4 md:p-6 lg:flex-row">
```

| Token | Width | Use |
| ----- | ----- | --- |
| (none) | 360–430 | One column, 16px body, 48px top bar, bottom tabs |
| `md:` | 768 | Drop the bottom tab bar. Right panel is a right sheet. |
| `lg:` | 1024 | Dock the left and right panels. They collapse to icons. |
| `xl:` | 1280 | Wider feed rows only. Do not invent a new shell. |

## Rules that fail the audit

- No horizontal overflow. `min-w-0` on flex children. E2E asserts `scrollWidth <= innerWidth` at 360 and 390.
- Tap targets are at least 44px (`min-h-11`, `size-11`). The top bar content row is 48px (`h-12`) plus `env(safe-area-inset-top)`.
- Use `svh` / `dvh`, never `vh`.
- Inputs, including search, are at least 16px (`text-base`). Smaller text zooms iOS.
- Safe area: the shell sets `--app-tabbar` to the 3.25rem tab bar plus `env(safe-area-inset-bottom)` and `.app-main` pads its content by that variable. Fixed bars use it too. Do not add a second `env(safe-area-inset-bottom)` on top of the tab bar.
- The `/rolls` gallery is a two-column square grid below `md`; the justified wall returns at 768. Pin a story with `data-layout="phone"` when the grid must follow the phone shell in a desktop browser.
- Below `lg`, panels are overlays. The left one is a sheet. On a phone the right one is a full-screen panel with its own scroll and a visible close button; it sizes to the visual viewport so a focused input stays above the keyboard. The bottom tab bar hides while a text field has focus or the visual viewport shrinks for the keyboard. `AppPanels` already traps focus, closes on Escape or swipe (left sheet), and returns focus to the button that opened it. On a phone the left nav closes when the route changes. Shortcuts are Cmd/Ctrl+B and Cmd/Ctrl+. Do not add another listener for those keys.
- Every icon button has an `aria-label`.

## Stories

In `*.stories.tsx`, render both themes at a phone frame and a desktop frame. Pin `layout="phone"` or `layout="desktop"` on `RollsShell` / `AppPanels` so the story does not depend on the browser window. See `rolls-shell.stories.tsx`.

## Playwright snapshots

Add a case next to the gallery shots in `e2e/visual.spec.ts`: 390×844 and 1440×900, light and dark. Name the files `<page>-<theme>-<size>.png`. Update with `npm run test:e2e -- e2e/visual.spec.ts --update-snapshots` only when the change is intentional.

Overflow and panel toggles live in `e2e/responsive-shell.spec.ts`. Extend the URL list when the new page is signed in.
