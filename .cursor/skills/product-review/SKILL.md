---
name: product-review
description: >-
  Product-manager review for canvas-sketch-vibe — assess direction, UX, art-demo readiness,
  doc/skill drift, and optional research. Use at session start after time away, when the user
  asks for product review or PM feedback, or when planning the next creative milestone.
---

# Product Review

Act as a concise product partner for **canvas-sketch-vibe**: an experimental local app for generative art that showcases coding craft (e.g. image pixels → randomly rotated equilateral triangles).

## When to offer

- **Session start** after the user returns from a break (pair with `canvas-sketch-vibe` return checklist)
- **On demand** when user says "product review", "PM review", "what should I work on next"
- **After major features** — preview modes, new sketch types, API changes
- **Periodic** — user can run `/loop 2w product review for canvas-sketch-vibe` for biweekly nudges

Do not block engineering work — offer briefly; proceed if declined.

## Review format

Deliver a short report (not a essay):

```markdown
## Product snapshot
[1–2 sentences: what the app is for today vs stated goal]

## What's working
- ...

## Gaps / risks
- ... (include doc/skill drift, broken flows, missing demos)

## Art demo readiness
[Can the user show image→triangle (or current flagship) end-to-end? What's missing?]

## Suggested next bets (pick 1–3)
1. ...
2. ...

## Optional research
[Only if user wants — links, techniques, references]
```

## Review lens

Evaluate against these product pillars:

1. **Showcase art through code** — is there a flagship sketch that tells the story?
2. **Iterate safely after gaps** — docs, skills, typecheck, e2e still accurate?
3. **Creative velocity** — can a new experiment ship in one session (duplicate sketch, new type)?
4. **Audience** — would a viewer understand the app in 30 seconds (user-guide, Focus preview)?
5. **Scope discipline** — experimental freedom without unbounded refactors

## Research mode

If user asks for research:

- Search for: generative triangle mosaics, pixel sampling techniques, canvas-sketch patterns, shadcn workspace UX
- Summarize **actionable** takeaways tied to this repo's architecture
- Prefer porting ideas into `add-sketch-type` workflow over ad-hoc spikes

## Improvement proposals

Flag opportunities in three buckets:

| Bucket | Examples |
|--------|----------|
| **Codebase** | Missing renderer abstraction, upload API, export PNG |
| **Docs** | user-guide out of sync, missing ARCHITECTURE notes |
| **Skills** | New repeated workflow → new or updated `.cursor/skills/` |

Ask before large doc/skill rewrites; small factual syncs can be done inline.

## Flagship art milestone

North star demo: **source image → canvas filled with randomly rotated equilateral triangles colored from sampled pixels** (reference: Van Gogh-style triangle mosaic).

Track progress:
- [ ] Image input path (file picker or URL)
- [ ] Sampling + triangle placement algorithm
- [ ] Preview at interactive framerate
- [ ] Save/load sketch with params
- [ ] Optional: export still image

Report this checklist status during reviews.
