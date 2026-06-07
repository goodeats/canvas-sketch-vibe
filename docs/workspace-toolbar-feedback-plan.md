# Workspace toolbar — feedback & exploration plan

Tracks post-unification feedback. Each item has a Storybook exploration under **Workspace → Toolbar Explorations** for review before app wiring.

**Legend:** `proposed` → `storybook` → `reviewed` → `scheduled` → `done`

| ID | Status | Story | Owner |
|----|--------|-------|-------|
| WT-001 | reviewed | [WT 001 Single Row Desktop](#wt-001) | — |
| WT-002 | reviewed | [WT 002 Canvas Docked Views](#wt-002) | — |
| WT-003 | reviewed | [WT 003 Sketch Description](#wt-003) | — |
| WT-004 | reviewed | [WT 004 Compact Mobile](#wt-004) | — |
| WT-005 | reviewed | [WT 005 Save Placement](#wt-005) | — |
| WT-006 | reviewed | [WT 006 App Subtitle](#wt-006) | — |
| WT-007 | reviewed | [WT 007 Document Hierarchy](#wt-007) | — |
| WT-008 | reviewed | [WT 008 Brand Reduction](#wt-008) | — |
| WT-009 | reviewed | [WT 009 Inspector Anchor](#wt-009) | — |
| WT-010 | reviewed | [WT 010 Progressive Mobile](#wt-010) | — |
| WT-011 | reviewed | [WT 011 Sketch File Menu](#wt-011) | — |
| WT-012 | reviewed | [WT 012 Center Status Strip](#wt-012) | — |
| WT-013 | reviewed | [WT 013 Touch Targets](#wt-013) | — |
| WT-014 | scheduled | [WT 014 Combined Direction](#wt-014) | — |

---

## WT-001 — Single-row desktop (no wrap)

**Source:** Engineering — desktop reads as two rows when actions wrap.

**Problem:** Focus/Board and Save/Actions land on separate lines; bar feels taller than a true toolbar.

**Exploration:** `lg:flex-nowrap`, shrink/truncate sketch block, metadata in overflow on narrow desktop.

**Accept if:** One visual row at ≥1024px with no vertical stacking.

**Designer review (pass 1):** Row holds, but filename badge still competes with Save. **Rev 1:** Move filename into overflow at `xl` only; keep Save + theme pinned right.

---

## WT-002 — View controls docked to canvas

**Source:** Engineering — Focus/Board far from the viewport they control.

**Problem:** Spatial disconnect; users look at canvas but controls are in global chrome.

**Exploration:** Slim global bar + Focus/Board on canvas card header (or floating pill on canvas).

**Accept if:** View toggle is within ~48px of canvas edge in the story frame.

**Designer review (pass 1):** Card-header dock works; floating pill feels orphaned on empty canvas. **Rev 1:** Prefer card-header dock; drop floating variant from recommended set.

---

## WT-003 — Restore sketch description

**Source:** Engineering — preview `CardDescription` removed in unification.

**Problem:** Context line (“Two composited source images…”) lost.

**Exploration:** One muted line under sketch name in toolbar (truncate + `title` tooltip).

**Accept if:** Description visible on desktop without increasing bar to two rows.

**Designer review (pass 1):** Inline description makes toolbar two lines tall. **Rev 1:** Description as single truncated line beside name on `md+`, hidden on mobile (tooltip on name).

---

## WT-004 — Compact mobile chrome

**Source:** Engineering — mobile toolbar ~3 rows tall.

**Problem:** Too much vertical chrome before canvas.

**Exploration:** One row: `[≡] Name ··· [Save] [⋯]`; Focus/Board in overflow or bottom of canvas.

**Accept if:** Global header ≤56px tall at 390px width.

**Designer review (pass 1):** One row works but hides Focus/Board entirely — too much. **Rev 1:** Keep icon-only Focus/Board as second *canvas* row, not global header row.

---

## WT-005 — Save placement

**Source:** Engineering — Save portaled to header, edits in inspector.

**Problem:** Breaks “edit here, commit here” mental model.

**Exploration A:** Save stays in header (current). B: Save in inspector only. C: Autosave + “Saved” pill in header.

**Accept if:** Clear primary commit affordance; no duplicate Save buttons.

**Designer review (pass 1):** Option C (status pill) best for header; inspector gets subtle “Saved 2m ago”. **Rev 1:** Story shows C as recommended, B as alternate for power users.

---

## WT-006 — App subtitle UX

**Source:** Engineering — “first visit only” subtitle feels arbitrary.

**Problem:** Marketing copy in workspace chrome.

**Exploration:** Never show app subtitle when a sketch is open; optional “Got it” on sketch list only.

**Accept if:** Workspace header never shows “Sketch list, live preview…”.

**Designer review (pass 1):** Agree — remove entirely from workspace mode. **Rev 1:** Story shows workspace variant with zero app subtitle.

---

## WT-007 — Document hierarchy (badge weight)

**Source:** Designer pushback — badges same visual weight as title.

**Problem:** Scene summary, type, filename all read as peers.

**Exploration:** Sketch name `text-base font-semibold`; metadata muted `text-xs` inline or single secondary line.

**Accept if:** Name is clearly the H1 of the bar in side-by-side comparison with current.

**Designer review (pass 1):** Hierarchy improved; scene summary as text beats badge. **Rev 1:** Replace scene badge with muted inline text.

---

## WT-008 — Brand reduction in edit mode

**Source:** Designer pushback — brand competes with work.

**Problem:** “Canvas Sketch Vibe” same size as sketch name.

**Exploration:** Logo/icon only in workspace; full wordmark on sketch list / marketing.

**Accept if:** Brand occupies ≤32px horizontal in exploration.

**Designer review (pass 1):** Icon-only + tooltip is enough. **Rev 1:** Use sidebar trigger as primary nav; drop duplicate layout icon.

---

## WT-009 — Inspector anchor

**Source:** Designer pushback — inspector feels headless.

**Problem:** No local header after toolbar unification.

**Exploration:** “Inspector” label + sketch id under toolbar in right column only.

**Accept if:** Right column has visible anchor without duplicating full toolbar.

**Designer review (pass 1):** Light “Inspector” + filename is sufficient. **Rev 1:** Add sticky subheader in inspector column in combined story.

---

## WT-010 — Progressive responsive (not subtractive)

**Source:** Designer pushback — we hide labels instead of reorganizing.

**Problem:** Information disappears at breakpoints without replacement.

**Exploration:** Mobile overflow “Details” sheet for metadata; desktop shows all.

**Accept if:** Mobile can surface scene summary + filename via one tap.

**Designer review (pass 1):** Details sheet is right pattern. **Rev 1:** Wire Details trigger in mobile exploration (popover, not lost).

---

## WT-011 — Sketch file menu

**Source:** Designer pushback — Actions + Save + settings crowded.

**Problem:** Three affordances for document ops.

**Exploration:** “Sketch” menu (rename, duplicate, delete, settings); Save remains primary button.

**Accept if:** ≤2 visible controls for doc ops (menu + Save).

**Designer review (pass 1):** Menu works; settings must live inside menu. **Rev 1:** Merge metadata popover trigger into Sketch menu.

---

## WT-012 — Center status strip

**Source:** Designer pushback — empty space moved, not solved.

**Problem:** Dead zone between metadata and actions.

**Exploration:** Center pill: zoom %, export, undo placeholders (non-functional in story).

**Accept if:** Center zone has purpose without crowding on 1280px.

**Designer review (pass 1):** Placeholders help balance; don’t ship until features exist. **Rev 1:** Mark as future — show in combined story as ghost/disabled only.

---

## WT-013 — Touch targets & a11y

**Source:** Designer pushback — icon-only tabs may be &lt;44px.

**Problem:** Mobile Focus/Board icons without visible labels.

**Exploration:** `min-h-11 min-w-11`, `aria-label` on icon triggers, visible text at `sm+`.

**Accept if:** Story annotates 44px targets; axe/a11y addon clean on exploration.

**Designer review (pass 1):** Need explicit `aria-label` when text hidden. **Rev 1:** Added labels + size classes in touch-target variant.

---

## WT-014 — Combined recommended direction

**Source:** Synthesis of rev-1 winners.

**Combines:** WT-006, WT-007, WT-008, WT-002 (canvas dock), WT-005C, WT-009, WT-011, WT-013.

**Not in v1:** WT-012 (until commands exist).

**Designer review (pass 1):** Coherent document-first layout. **Rev 1:** Tighten spacing between global bar and canvas dock; inspector subheader aligned to canvas top.

---

## Next steps

1. Review explorations in Storybook (`npm run storybook` → Workspace → Toolbar Explorations).
2. Capture screenshots: `npm run storybook` then `npx playwright test --config=playwright.storybook.config.ts` (extend spec for explorations).
3. Pick items for app implementation — suggest starting with **WT-014** as the integration slice.
4. Update status column as items ship.

## Changelog

| Date | Change |
|------|--------|
| 2026-06-07 | Plan created; explorations + designer pass 1 + rev 1 notes |
| 2026-06-07 | WT-014 prompts parity: `variant="prompt"` toolbar matching sketch chrome |
