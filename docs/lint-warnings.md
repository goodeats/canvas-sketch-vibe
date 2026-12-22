# Reviewing Biome warnings

Run `npm run lint:warnings` from the repo root to compare the working tree (including untracked source) with local `origin/dev`. Pass a commit to choose another baseline, for example `npm run lint:warnings -- e5276fb`. The command runs the installed Biome on a temporary Git archive and the working tree, using each tree's configuration. It prints base, current and newly flagged counts by rule, followed by locations. Warnings are advisory and leave the exit status at zero. Git or Biome failures still fail the command. The existing lint and verification gates are unchanged.

Git diff maps unchanged lines back to their original positions. Each prior warning can match once by path, line, column, rule and message. Inspect flagged lines before calling them regressions. Edits, moves and renames can cause existing warnings to be flagged.

## PAT-331 baseline

Biome 2.6.11 measured the following counts. The one flagged array key moved within `recipe-json-pane.tsx`.

| Rule | Audit e5276fb | dev 5332589 | Flagged |
| --- | ---: | ---: | ---: |
| useKeyWithClickEvents | 1 | 1 | 0 |
| useSemanticElements | 3 | 3 | 0 |
| noImportantStyles | 11 | 11 | 0 |
| useMathMinMax | 1 | 1 | 0 |
| useOptionalChain | 1 | 1 | 0 |
| useExhaustiveDependencies | 12 | 12 | 0 |
| noNonNullAssertion | 410 | 427 | 17 |
| noArrayIndexKey | 6 | 6 | 1 |
| noDocumentCookie | 2 | 2 | 0 |
| noExplicitAny | 1 | 1 | 0 |
| **Total** | **448** | **465** | **18** |

To reproduce the removal check on 5332589, temporarily change `getAbsolutePath(value: string): any` to `getAbsolutePath(value: any): string` in `.storybook/main.ts`. Run `npm run lint:warnings -- 5332589` and undo the edit. The report flags the new parameter at 31:33 even though both trees have one explicit `any` and 465 warnings overall.
