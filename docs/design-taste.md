# Design taste

Apply these rules to new and changed UI. Existing screens may still have gaps. When a pattern repeats, append a rule here so every agent lane can use it.

## Design principles

- Start at 375px and polish the phone layout before expanding it. Use shared shadcn/ui variants and CSS tokens from the [design system](design-system.md).
- Design features across design types. If several types can use an action, give them one shared interaction and keep type-specific details in their controls.
- Give each view its own route. Never select a view with `?view=`.

## Review checklist

1. **Keep the whole artwork visible.** Fit the entire canvas in the available space. Never crop the art or cover it with controls. On mobile, put inspectors in collapsible sheets so closing them restores the full view.
2. **Make controls easy to tap.** Enforce a minimum 44 × 44 CSS pixel touch target in the shared primitives in `src/components/ui`, including icon buttons.
3. **Preserve zoom.** Use at least 16px text in mobile form controls. Never disable pinch-zoom.
4. **Use consistent spacing.** Choose the primitive’s size variant at the page level. Leave its padding intact and use named spacing tokens for layout.
5. **Keep workspaces connected.** Use one app shell and one primary navigation system. Make each workspace reachable through it and follow the [responsive route layout](../.cursor/skills/responsive-route/SKILL.md).
6. **Use one vocabulary.** Follow the [glossary](glossary.md) and use the same names everywhere, including Rolls, Collections, and Studio. Match page titles, navigation, actions, and confirmations.
7. **Show what happened.** For every async action, show loading and success feedback beside the trigger. Link to the result. Reset forms on success and preserve input on failure.
8. **Make information available without hover.** Ensure touch and keyboard users can discover the same labels, hints, and actions.
9. **Explain failures in plain language.** Say what failed and how to recover. Never expose environment details, server internals, or raw errors to end users.
10. **Make public pages easy to share.** Include artist credit, a human-readable title, and a clear call to action. Size Open Graph images for the intended preview. Use one consistent brand name on the page and in its metadata.
11. **Show local times.** Render timestamps in the viewer’s time zone.
12. **Make menus and dialogs predictable.** Never put a destructive action first in a menu. When a dialog closes, return focus to its trigger or a logical successor if the trigger was removed.

For visual restraint and wording, follow the [UI and copy skill](../.cursor/skills/ui-anti-slop/SKILL.md).

For standalone navigation use `StandaloneLink`, and for native ranges use `Slider`. Compact controls expand below 48rem or when any pointer is coarse. Use the `touch-ui:` variant to let surrounding rows grow or wrap at the same breakpoint.
