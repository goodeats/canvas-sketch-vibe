---
name: ui-anti-slop
description: >-
  Visual and copy restraint for canvas-sketch-vibe UI: no unmotivated decoration,
  decorative eyebrows or badges, internal-jargon copy, or marketing voice. Use for
  any change to components, routes, Storybook stories, styles, or user-facing text.
---

# UI anti-slop

trAIngles is a creative tool. The artwork is the content; the UI should get out of its way.
Every visual choice must orient the user, show state, or make the next action clear. If it only shows that it could be made, cut it.
Adapted from birep's public-domain *LLM UI Smells & How to Avoid Them*.

Layout, routes, touch targets, and tooltips are in `responsive-route`. Tokens and variants are in [`docs/design-system.md`](../../../docs/design-system.md). This skill covers taste and copy only.

## Core rules

1. **Motivated only.** No gradient, glow, blur, glass, shadow, animation, or pulse unless it communicates state, hierarchy, or focus. "It looked plain" is not a reason.
2. **Use the system.** Use shadcn variants (`Button` `comfortable`/`compact`, `Badge` `muted`/`outline`, `Card` `raised`/`sunken`/`plain`) and tokens (`--surface*`, `--hairline`, `--label`). No raw hex colors, no new accent palettes, no indigo/violet gradients, and no "indie" cream + serif + terracotta restyle.
3. **No decorative eyebrows.** No tiny uppercase, letter-spaced, or monospace labels (`01 // OVERVIEW`, `// STATUS`) above headings. Use `.eyebrow` / `SectionHeader eyebrow` only when it names a real group the title does not.
4. **Badges only for exceptions.** A badge marks a non-default, changing, or actionable state (error, hidden, syncing, unsaved). Do not badge the normal state. Never animate a badge unless a background process is running. Do not add uppercase `PASS` / `ACTIVE`-style pills; if a stack's behavior matters, say it in words once.
5. **No nested containers.** Separate with spacing, hairline dividers, or type. Do not put cards inside cards, or give every row a border, radius, and shadow.
6. **Icons, not emoji.** No emoji in headings, buttons, nav, or empty states. Use the existing Lucide icon set, one weight, and only when the icon adds meaning. Every icon-only control gets an `aria-label` (use `IconButton`).
7. **Copy is about the user's task.** Do not leak implementation, architecture, or prompt context: no "client-side", "SQLite", "engine pipeline", "basis", "recipe schema", or "stack bottom → top" in labels or hints. Use glossary terms only where the user already sees them (recipe, roll, seed).
8. **Plain voice, no repetition.** No Elevate / Unleash / Supercharge / Seamless / Empower, no slogans, no "Welcome back ✨". Do not add a hint that repeats its button, and do not label a disabled button with an instruction (`Select items to import`). Name the action (`Import`) and disable it.

## Responsive craft

- Follow the `responsive-route` audit: 44px touch targets, 16px inputs, no horizontal overflow at 360/390.
- Hover-only affordances need a touch equivalent. Tooltips never carry information the user must have.
- Check phone and desktop stories (light and dark) before calling a UI change done.

## Do not

- Do not restyle the legacy editor's existing gradients or blur as a drive-by. `AGENTS.md` says no drastic changes to the current editor. Fix them only when the ticket asks.
- Do not add a dependency, font, or icon set for decoration.

## Before opening the PR

Look at the rendered screen (phone + desktop). For each new label, badge, border, or effect, answer: *what does the user learn from this?* Delete anything without an answer.
