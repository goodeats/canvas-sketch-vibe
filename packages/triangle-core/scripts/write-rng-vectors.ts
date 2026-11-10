import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStream as createStreamV1_0_0, hashSeed as hashSeedV1_0_0 } from '../src/engines/rng-v1-0-0.js';
import { createStream as createStreamV1_1_0, hashSeed as hashSeedV1_1_0 } from '../src/engines/rng-v1-1-0.js';
import { createStream as createStreamV1_2_0, hashSeed as hashSeedV1_2_0 } from '../src/engines/rng-v1-2-0.js';
import { createStream as createStreamV1_3_0, hashSeed as hashSeedV1_3_0 } from '../src/engines/rng-v1-3-0.js';
import { createStream as createStreamV1_4_0, hashSeed as hashSeedV1_4_0 } from '../src/engines/rng-v1-4-0.js';

const here = dirname(fileURLToPath(import.meta.url));
const streamNames = ['position', 'size', 'fill', 'stroke', 'rotate'] as const;
const hashInputs = ['golden', 'golden:0:position', 'golden:0:fill', 'e2e:0:rotate'];

function vectors(
  engineVersion: string,
  hashSeed: (input: string) => number,
  createStream: typeof createStreamV1_0_0
) {
  return {
    engineVersion,
    provenance: {
      sourceCommit: 'a629d1abecdbcdee8e5700d803076ed145c45dcf',
      runtime: {
        node: '24 (.nvmrc)',
        pureRand: '8.4.2',
        generator: 'xoroshiro128plus',
        hash: 'FNV-1a 32-bit'
      }
    },
    hashSeed: Object.fromEntries(hashInputs.map((input) => [input, hashSeed(input)])),
    streams: Object.fromEntries(
      streamNames.map((name) => {
        const stream = createStream('golden', 0, name);
        return [name, Array.from({ length: 8 }, () => stream.float())];
      })
    )
  };
}

for (const [file, data] of [
  ['1.0.0/rng-vectors.json', vectors('1.0.0', hashSeedV1_0_0, createStreamV1_0_0)],
  ['1.1.0/rng-vectors.json', vectors('1.1.0', hashSeedV1_1_0, createStreamV1_1_0)],
  ['1.2.0/rng-vectors.json', vectors('1.2.0', hashSeedV1_2_0, createStreamV1_2_0)],
  ['1.3.0/rng-vectors.json', vectors('1.3.0', hashSeedV1_3_0, createStreamV1_3_0)],
  ['1.4.0/rng-vectors.json', vectors('1.4.0', hashSeedV1_4_0, createStreamV1_4_0)]
] as const) {
  const path = join(here, '..', 'fixtures', 'engines', file);
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`wrote ${path}`);
}
