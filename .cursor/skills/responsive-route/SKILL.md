---
name: responsive-route
description: >-
  Add a signed-in route page that is mobile-first, uses AppPanels, and has phone
  and desktop stories plus Playwright snapshots. Use when creating a page, a new
  route module, or extending the phone shell (top bar, bottom tabs, drawers).
---

# Responsive route

Signed-in pages are phone-first. Base styles target a 360–430px screen. `md` (768), `lg` (1024), and `xl` (1280) only add layout. `src/routes/lab.tsx` is the worked copy of [`template-route.tsx`](template-route.tsx).

## Layout rule: one nav edge, one controls edge

Each page gets at most **one navigation edge** and **one controls edge**. A "sidebar" is whichever edge holds the controls for the current task — not only a strip on the left. Do not invent a per-page bespoke sidebar or a second primary nav.

- **Navigation edge:** the shared app destinations (desktop left nav / phone bottom tabs + More). Same `href` and label in both lists.
- **Controls edge:** the task chrome for that page (Lab layers + design panel, roll detail metadata, docs "On this page" TOC, and so on). Not every page needs a controls edge. Equivalent Lab and sketch controls (history, save status, layer visibility, fill/stroke color bodies) live in `src/components/workspace/` and `src/components/sidebar/` — reuse those instead of copying chrome into a feature folder.
- **Real routes only.** Register paths in `app/routes.ts`. Never use `?view=` (or similar query flags) to swap primary destinations. Old `?view=` bookmarks may 302 to a real path; new links must not emit them.
- **Cmd-K** on `/lab` opens the find-a-control command palette (PAT-263). It is not the primary way to move around the rest of the app — selection and real routes are. Lab document chords (undo/redo, copy/paste, duplicate, export, palette) are declared in `src/features/lab/lab-hotkeys.ts` and registered with TanStack Hotkeys — do not add hand-rolled `keydown` listeners for those actions.

Reuse `AppPanels` / `RollsShell`. Do not copy a fixed left-rail width or docked-panel pair onto every new page — edges depend on the page model below. Phone breakpoints and safe-area rules still apply everywhere.
Visual restraint, badges, and user-facing copy: follow [`ui-anti-slop`](../ui-anti-slop/SKILL.md).

## Per-page model

| Kind | Routes | Nav edge | Controls edge |
| ---- | ------ | -------- | ------------- |
| **Library** | `/` (Home), `/rolls`, `/rolls/starred`, `/saved-designs`, `/saved-designs/:id` | Desktop: Slack-style left nav (real routes), with **Home** first in Library linking to `/` (PAT-217). Phone: bottom tabs **Rolls**, **Lab**, **Studio** (`/dashboard`), **More** — no phone Home tab unless requested. Docs and Guides stay in the More sheet and in the desktop **Learn** group (PAT-186). Studio destinations (Artworks, Collections, Offers, Publications, Campaigns) sit in the desktop Studio group and under **More** on phones — never a fifth phone tab (PAT-228). Saved designs sits in the Library group on desktop and under **More** on phones (PAT-213). The wordmark also links to `/` (PAT-232). | Page tools only when needed (e.g. roll detail metadata in the right panel on `/rolls/:rollId`). `/`, `/rolls`, and `/rolls/starred` omit the right inspector. Feed title + Search live in the unified `app-topbar` (PAT-232). |
| **Create workspaces** | `/new`, `/sketches/:id`, `/prompts`, `/prompts/:id`, `/templates`, `/templates/:id` | Same shared app nav. Desktop Create group: **Lab**, **Sketch editor**, **Prompts**, **Templates**. Phone: those three destinations stay in **More** (no extra tab). | `EditorLayout` with `section` `sketches` / `prompts` / `templates`. Right controls hold `WorkspaceModeSelect` plus the workspace list. Preview and inspector stay in the main stage (`SketchWorkspaceShell` `embedded`). Title and primary actions go in `AppHeader`. Keep Lab on its own route. |
| **Lab** | `/lab` | Desktop nav collapses to an **icon rail**. | Sticky Piece | Layers tabs in the right inspector. Layers opens by default with the stack and selected layer. Once the stack scrolls away, the Editing chip jumps to the list. Choosing another row restores the inspector position and open sections. Piece holds Name, Canvas, Background, Variation (Seed), Engine and Recipe JSON. The desktop and tablet title opens Piece. Find a control switches scope before focusing. Layer controls (layer rows: drag handle, eye, menu — PAT-219). On phones: canvas on top; open **Controls** (header) for the fullscreen, keyboard-safe inspector sheet (PAT-163 / T-32 — not a bottom drawer; keyboards and drawers fight). The phone sheet keeps the same Piece | Layers tabs, and pins Save / Re-roll / Export to a sticky bottom bar above the keyboard with `env(safe-area-inset-bottom)` (PAT-378); the desktop and tablet sticky top action bar stays put. Phone header keeps Undo/Redo + **More** (Find a control, New, Presets, Help, Play) so nothing overlaps the mark; zoom pill is centered in the canvas (PAT-352). |
| **Lab command palette** | `/lab` (same route) | — | Find-a-control overlay (Cmd/Ctrl-K, `/`, desktop header search, phone **More → Find a control**). Centered dialog on desktop, bottom sheet on phone. No permanent bottom bar. Empty query shows recents + grouped suggestions; bare words scope to the selected layer first (`lab-composer.tsx`, `lab-focus-targets.ts`; PAT-263 rework of PAT-220). Choosing a suggestion opens Controls on a phone, selects its layer and opens its inspector section before focusing the field. Later shared with PAT-111 chat. |
| **Docs / Guides** | `/docs/*`, `/guides/*` | Same shared app nav. Desktop also shows a **left contents** list (`DocsSectionNav`) in the reading well. Phone uses the top **"Docs menu"** drawer for section browsing — not a second bottom bar. | Sticky right **"On this page"** TOC on wide screens (`xl`, `DocsPageToc`). Phone uses the top **"On this page"** dropdown (`DocsOnThisPageMenu`). Shipped with PAT-189 part B. |
| **Public landing** | `/o/:slug` | **Not** `RollsShell`. Wordmark-only top nav (`trAIngles`). Register outside `_app` in `app/routes.ts`. | Single CTA (`min-h-11`) through `/go/:publicationId`. No phone tab bar, no Studio links. Pattern: PAT-231 / T-49. |

## Add the page

1. Copy `template-route.tsx` to `src/routes/<name>.tsx` (kebab-case). Export the page as `default`.
2. Register it in `app/routes.ts` under the pathless `_app` layout: `route('your-path', '../src/routes/<name>.tsx')`. Use a real path segment, not a query view.
3. Wrap a library page in `LibraryLayout` (`/`, `/rolls`, `/rolls/starred`, `/dashboard`) and an editor workspace in `EditorLayout` (`/lab`, `/new`, `/sketches/:id`, `/prompts*`, `/templates*`). Both sit on `RollsShell` → `AppShell` (`AppPanels`). `lab-sidebar` is the older registry name for that shell; do not add a third one. Pass `right` only when this page's **controls edge** belongs in the shared right panel (roll detail metadata/thread and Lab controls are the worked examples). Omit `right` when there is no inspector — `AppPanels` then skips `#app-details-docked`, the collapsed right rail, and the header right-toggle so the main column uses full width (`/`, `/rolls`, `/rolls/starred`). Put the route title and actions in the unified header (`AppHeader`) via `title` / `actions` or `AppHeaderTitle` / `AppHeaderActions` portals — `PageTitle` is the header `h1`. Do not stack a second sticky title bar under `app-topbar`. Page padding is `.library-page`. Section titles are `SectionHeader`, label/control pairs are `FieldRow`, joined inputs are `ControlGroup`. Page actions use `Button` `size="comfortable"`; inspector rows use `compact`. Tokens and the rest of the variants live in [`docs/design-system.md`](../../../docs/design-system.md). Do not add a second nav list beside the shared left nav.
4. Add a bottom-tab and/or sidebar entry in `src/features/rolls/components/rolls-shell.tsx` (`tabs`) and `src/features/rolls/components/roll-sidebar.tsx` when the page is a primary destination. Both lists must use the same href and label. Prefer an existing group (Library, Create, Studio, Learn, More) over a new chrome pattern. Follow the per-page model: Library destinations do not get their own phone tab unless Pat asks.
5. Read cookies in the root loader if the page has docked panel state. `sidebar_state` and `panel_right_state` are already on the root loader so the first paint matches. Do not read `localStorage` for layout.

## Mobile-first classes

Write the small-screen classes first, then the breakpoint:

```tsx
<main className="flex min-w-0 flex-col gap-4 p-4 md:p-6 lg:flex-row">
```

| Token | Width | Use |
| ----- | ----- | --- |
| (none) | 360–430 | One column, 16px body, 48px top bar, bottom tabs |
| `md:` | 768 | Drop the bottom tab bar. Shared right panel (when the page has one) is a right sheet. |
| `lg:` | 1024 | Dock the shared nav edge and, when present, the page's controls edge. Collapsed icon rail is for Lab (and other pages that opt into icon collapse) — not a mandate that every page mirrors Lab's widths. |
| `xl:` | 1280 | Wider feed rows; Docs sticky "On this page" TOC. Do not invent a new shell. |

## Rules that fail the audit

- No horizontal overflow. `min-w-0` on flex children. E2E asserts `scrollWidth <= innerWidth` at 360 and 390.
- Tap targets are at least 44px (`min-h-11`, `size-11`). The top bar content row is 48px (`h-12`) plus `env(safe-area-inset-top)`.
- Use `svh` / `dvh`, never `vh`.
- Inputs, including search, are at least 16px (`text-base`). Smaller text zooms iOS.
- Safe area: the shell sets `--app-tabbar` to the 3.25rem tab bar plus `env(safe-area-inset-bottom)` and `.app-main` pads its content by that variable. Fixed bars use it too. Do not add a second `env(safe-area-inset-bottom)` on top of the tab bar.
- The `/rolls` gallery is a two-column square grid below `md`; the justified wall returns at 768. Pin a story with `data-layout="phone"` when the grid must follow the phone shell in a desktop browser.
- Below `lg`, panels are overlays. The left one is a sheet. On a phone the right one is a full-screen panel with its own scroll and a visible close button; it sizes to the visual viewport so a focused input stays above the keyboard. The bottom tab bar hides while a text field has focus or the visual viewport shrinks for the keyboard. `AppPanels` already traps focus, closes on Escape or swipe (left sheet), and returns focus to the button that opened it. On a phone the left nav closes when the route changes. Shortcuts are Cmd/Ctrl+B and Cmd/Ctrl+. Do not add another listener for those keys.
- Every icon button has an `aria-label`.
- Do not add a second bottom tab bar, a page-local primary nav that duplicates the shared destinations, or a `?view=` switcher for Library / Lab / Studio / Docs destinations.

## Stories

In `*.stories.tsx`, render both themes at a phone frame and a desktop frame. Pin `layout="phone"` or `layout="desktop"` on `RollsShell` / `AppPanels` so the story does not depend on the browser window. See `rolls-shell.stories.tsx`.

## Playwright snapshots

Add a case next to the gallery shots in `e2e/visual.spec.ts`: 390×844 and 1440×900, light and dark. Name the files `<page>-<theme>-<size>.png`. Update with `npm run test:e2e -- e2e/visual.spec.ts --update-snapshots` only when the change is intentional.

Overflow and panel toggles live in `e2e/responsive-shell.spec.ts`. Extend the URL list when the new page is signed in. Docs chrome (contents, TOC, Docs menu, On this page) is covered in `e2e/docs-shell.spec.ts`.

## Tooltips for controls

Use `IconButton` for icon controls. Its label supplies the accessible name and
the visible hint. Use `ControlTooltip` for a control with its own markup,
such as a drag handle. Lab actions keep visible text labels at every viewport;
elsewhere keep one on touch layouts when it fits.
Use shortcut text only for an existing action.

The root tooltip provider uses 300 ms on hover, immediate keyboard focus,
and a 250 ms grace period when moving between neighboring controls. Radix
dismisses hints on Escape, press, or scroll. The portaled content stays within
the viewport, above sheets, and lets pointer events through. Keep tooltips short
and use the shared wrapper in place of native `title` attributes on controls.
