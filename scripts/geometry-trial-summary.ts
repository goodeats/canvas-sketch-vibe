import { readFileSync } from 'node:fs';
import { z } from 'zod';

const trial = z.object({
  candidate: z.string().trim().min(1),
  promptId: z.string().trim().min(1),
  intentScore: z.number().int().min(1).max(5).nullish(),
  firstTryValid: z.boolean().nullish(),
  latencyMs: z.number().nonnegative().nullish(),
  usd: z.number().nonnegative().nullish()
});

export type GeometryTrial = z.infer<typeof trial>;

function mean(values: (number | boolean | null | undefined)[]) {
  const known = values.filter((value) => value != null);
  return {
    count: known.length,
    mean: known.length ? known.reduce<number>((sum, value) => sum + Number(value), 0) / known.length : null
  };
}

/** Coverage uses the union. Means use observed values on shared prompts only. */
export function summarizeGeometryTrials(rows: readonly GeometryTrial[]) {
  const groups = new Map<string, Map<string, GeometryTrial>>();
  const prompts = new Set<string>();
  for (const row of z.array(trial).parse(rows)) {
    const { candidate, promptId } = row;
    const trials = groups.get(candidate) ?? new Map<string, GeometryTrial>();
    if (trials.has(promptId)) {
      throw new Error(`Duplicate trial for ${candidate} on ${promptId}`);
    }
    trials.set(promptId, row);
    groups.set(candidate, trials);
    prompts.add(promptId);
  }

  const matchedPromptIds = [...prompts].filter((id) => [...groups.values()].every((group) => group.has(id)));
  return {
    totalPrompts: prompts.size,
    matchedPromptIds,
    candidates: [...groups].map(([candidate, trials]) => {
      const matched = matchedPromptIds.map((id) => trials.get(id));
      return {
        candidate,
        recordedPrompts: trials.size,
        intentScore: mean(matched.map((row) => row?.intentScore)),
        firstTryValidity: mean(matched.map((row) => row?.firstTryValid)),
        latencyMs: mean(matched.map((row) => row?.latencyMs)),
        usdPerPrompt: mean(matched.map((row) => row?.usd))
      };
    })
  };
}

// node scripts/geometry-trial-summary.ts < trials.json (array of GeometryTrial)
if (import.meta.main) {
  console.log(JSON.stringify(summarizeGeometryTrials(JSON.parse(readFileSync(0, 'utf8'))), null, 2));
}
