---
name: engineering-principles
description: >-
  The pstack engineering principles adopted by canvas-sketch-vibe, each mapped to a concrete rule
  in this repo (headless recipe engine, versioning, verification, subagents). Use at the start of
  any multi-step task, when choosing between designs, when tempted to add instead of subtract, or
  when the user steers with a principle name like "prove it works" or "subtract before you add".
---

# Engineering principles

Adapted from [pstack](https://github.com/backnotprop/pstack) (poteto's skill pack; also at `cursor/plugins/pstack`). Only the principles that change decisions here are listed.

**Usage rule:** when a principle changes a decision, name it in the reply **with the decision it changed**. Naming a principle without a decision behind it is name-dropping.

The user may steer with these names ("apply prove it works"). Each name points at the rule below.

## Core: how much to build

| Principle | In this repo |
| --------- | ------------ |
| **Laziness protocol** | Smallest change that solves it. Prefer a new basis value or optional field over a new sketch type or design type. |
| **Subtract before you add** | Don't extend the legacy three-way model (`params` + `designRows` + `layers[].overrides`). New work goes into the recipe engine. |
| **Foundational thinking** | Settle the recipe and scene schemas (plan D3) before writing generation logic. Data shape first. |
| **Redesign from first principles** | Add a new requirement (multi-layer, 3D, pixel sampling) as if it had been there from day one: change the schema with a migration, don't bolt on a flag. |
| **Exhaust the design space** | For art direction or an unprecedented design, build 2–3 competing prototypes in parallel (best-of-n subagents) and compare rendered images. |
| **Build the lever** | When a step repeats (rendering fixtures, regenerating goldens, importing sketches), write the script. Scripts do repeatable work; agents make judgment calls. |
| **Experience first** | The user wants to think high-level. Prefer fewer, polished outcomes (a render they can look at) over many rough ones. |

## Architecture: where state and validation live

| Principle | In this repo |
| --------- | ------------ |
| **Model the domain** | Use the design vocabulary (layout, template, size, palette, fill, stroke, line, rotate) with `basis` enums. Encode rules in schemas and lookup tables, not scattered `if`s. |
| **Boundary discipline** | Parse and migrate recipes with Zod at CLI, HTTP, MCP, and DB read. `generate()` and everything inside it trust their types and stay pure. |
| **Type system discipline** | Discriminated unions per basis, so `fill: { basis: 'defined' }` without a color can't type-check. Derive TS types from the Zod schemas. |
| **Make operations idempotent** | DB migrations, imports, and fixture regeneration converge to the same end state when rerun. |
| **Separate before serializing shared state** | Parallel agents get separate worktrees/branches; random streams are separated per design so one design's draws don't disturb another's. |

## Verification: what counts as proof

| Principle | In this repo |
| --------- | ------------ |
| **Prove it works** | Run the real artifact: render the PNG and open it, hit the endpoint, run the route. See the `verify` skill. |
| **Fix root causes** | Reproduce, then trace. See the self-heal loop in `verify`. |
| **Attack the premise** | After two failed fixes on the same assumption, test the assumption itself. |
| **Sequence verifiable units** | One logical change per commit, each ending green on `npm run verify`. Order commits so the series proves itself. |
| **Test behavior, not implementation** | Fixtures, golden scenes, and rendered output over assertions on internals. |

## Delegation and meta

| Principle | In this repo |
| --------- | ------------ |
| **Guard the context window** | Load only the skills a task needs (routing in `AGENTS.md`). Send bulk reading (especially `reference/`) to subagents; keep summaries with file paths in the main thread. |
| **Never block on the human** | Proceed on reasonable assumptions, show the result, and let the user course-correct. Confirm only irreversible actions (deleting stored data, force-pushing). |
| **Encode lessons in structure** | A repeated mistake becomes a type, a `check:structure` rule, or a test before it becomes more prose. See `verify`. |

## Optional: full pstack

The full plugin (`/add-plugin pstack` in Cursor, or `npx skills add backnotprop/pstack`) adds playbooks (`/poteto-mode`) and review skills (`/interrogate`, `/arena`, `/swarm`). This file is the repo-local subset, so agents without the plugin behave the same way.
