# Design system

Signed-in UI shares one set of tokens and a few layout primitives. Add a new page with those, not a fresh sidebar or a pile of one-off padding classes.
Before adding labels, badges, decoration, or copy, read [`.cursor/skills/ui-anti-slop/SKILL.md`](../.cursor/skills/ui-anti-slop/SKILL.md).

## Tokens

Defined on `:root` and `.dark` in `src/styles.css`, and mirrored on the `theme` registry item.

| Token | Use |
| ----- | --- |
| `--surface` | Page / content well |
| `--surface-sunken` | Nav chrome, wells, grouped-control tracks |
| `--surface-raised` | Cards, header, popovers' neighbors, the desktop main stage |
| `--hairline` / `--hairline-strong` | The only border. Do not stack a ring on top of a border |
| `--label` | Form labels and eyebrows (`text-label`, `.eyebrow`) |
| `--state-hover` / `--state-active` | Hover and press on ghost, outline, and list rows |
| `--control-height` | Comfortable field height (2.5rem) |
| `--control-height-compact` | Inspector / toolbar density (1.75rem) |
| `--control-height-touch` | 44px page and phone controls (2.75rem) |
| `--page-gutter` / `--section-gap` | Page padding and section rhythm (`.library-page`) |

Light is warm paper: the nav is one step darker than the content well. Dark keeps the same ladder with low-contrast hairlines.

## Density

| Size | Where |
| ---- | ----- |
| `comfortable` on `Button` | Page actions (Save, Re-roll, Studio links). Meets the 44px tap target |
| `compact` on `Button` | Desktop inspector and toolbar rows |
| `density` on `Input` (`touch`, `comfortable`, `compact`) | Same ladder. Named `density` so the native `size` attribute still works. Search and Lab fields stay `touch` (16px type, 44px tall) |
| `size` on `Select` (`touch`, `comfortable`, `compact`, `sm`) | Same heights as inputs |
| `density` on `TabsList` | `comfortable` or `compact` beside the existing default |

`Badge` variants include `muted` and `outline` on the hairline, with `compact` and `comfortable` sizes.

`Card` variants are `raised` (default), `sunken`, and `plain`. The default is a single hairline, not a ring.

Pages choose a `size` on `Card`, `DialogContent`, or `SheetContent` instead of overriding padding on the container or its slots. Use `sm` (0.75rem) for dense lists, `default` (1rem) for everyday panels, and `comfortable` (1.25rem) for more breathing room. The panel gap and padded slots follow that size via `--panel-space`. Control touch targets stay unchanged.

For page layout, use `p-page` (`--page-gutter`, matching the default inset), `--page-gutter-md` on wider screens, and `gap-section` (`--section-gap`).

## Grouping

- `SectionHeader` — section title, optional eyebrow, description, actions.
- `PageTitle` — the `h1` in the unified header. A docs article keeps its own `h1`; the header label there is a `span.page-title`.
- `FieldRow` — label and control. `stack` in popovers and narrow inspectors, `split` when there is width.
- `ControlGroup` — one hairline around an input plus icon buttons (the Lab seed row).
- `HistoryControls` / `SaveActionCluster` (`src/components/workspace/`) — shared Lab and sketch header undo/redo and save status chrome.
- `VisibilityToggle`, `DefinedColorField`, `PaintRangeLayout` (`src/components/sidebar/`) — shared layer visibility and fill/stroke color field bodies.
- `.surface-group` — a list or link group with one hairline and dividers.
- `.empty-state` — dashed well for an empty library section.
- Lab **design stack rows** (`DesignStackList` / `DesignStackRow`) — grip, eye,
  summary, and − matching compact layer rows; `min-h-11` touch targets; paint
  stacks show the total count and draw all visible entries bottom to top.
  Single-valued stacks show usage against the total, mark the top visible entry
  “In use” and dim visible alternatives. Group sections under Layer, Shape,
  Color and Image & effects.

## Layouts

| Primitive | Routes |
| --------- | ------ |
| `LibraryLayout` | `/`, `/rolls`, `/rolls/starred`, `/dashboard` |
| `EditorLayout` | `/lab`, `/new`, `/sketches/:id`, `/prompts`, `/prompts/:id`, `/templates`, `/templates/:id` |
| `AppShell` / `RollsShell` | Every signed-in page. `lab-sidebar` is the older registry name for this shell |

`LibraryLayout` does not render a right column unless you pass `right`. Do not pass an empty inspector. `EditorLayout` is the one controls edge for Lab and for the sketch, prompt, and template workspaces (`section` defaults to `lab`). Those workspaces put the document list and `WorkspaceModeSelect` in the right controls panel and keep preview plus inspector in the main stage. Create destinations (Sketch editor, Prompts, Templates) sit in the desktop Create group and under More on phones. Docs and Guides keep their contents list and "On this page" TOC inside the same shell; they do not get a separate `docs-layout` item.

Real paths only. Never `?view=`.
