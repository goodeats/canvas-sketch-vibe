# Design Inspector recipe

Internal scaffolding for canvas-sketch-vibe inspector panels. Source of truth lives in `src/components/sidebar/`; wire business forms in `src/features/editor/components/panels/`.

## Panel kinds (pick one)

| Kind | Shell | Examples |
|------|--------|----------|
| **A · Sketch-level** | `SidebarPanel` + `DesignVariantFieldGroup` | Frame, Template, Background |
| **B · Design type** | `ListDesignPanel` + `DesignRowChrome` | Layout, Size, Palette, Fill, Stroke, Line, Rotate |
| **C · Entity list** | `SidebarPanel` + `DesignVariantRow` | Layers, Image rows |

## Design-type slots (kind B)

| Slot | Rule |
|------|------|
| **Primary** | Value tweaked most — always visible |
| **Secondary** | Optional companion cell |
| **Popover** | Basis / format / advanced — never inline labels |
| **Header actions** | Only Link (inherit) + Plus (add variant) |

## Rules

- Always reserve the gear slot (`DesignRowChrome` / `reserveTrailingSlot`).
- Header chrome is quiet until panel hover (shell handles this).
- Do not invent a fourth layout.
- Storybook contract: `Sidebar/Overview/Panel Kinds`.

## Install (this repo)

```bash
npm run registry:build
# Built items under public/r/
```

Items: `design-inspector` (shells + row atoms + this recipe), `sketch-workspace` (app chrome).
