import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStream as createStreamV1_0_0, hashSeed as hashSeedV1_0_0 } from '../src/engines/rng-v1-0-0.js';
import { createStream as createStreamV1_1_0, hashSeed as hashSeedV1_1_0 } from '../src/engines/rng-v1-1-0.js';
import { createStream as createStreamV1_2_0, hashSeed as hashSeedV1_2_0 } from '../src/engines/rng-v1-2-0.js';
import { createStream as createStreamV1_3_0, hashSeed as hashSeedV1_3_0 } from '../src/engines/rng-v1-3-0.js';
import { createStream as createStreamV1_4_0, hashSeed as hashSeedV1_4_0 } from '../src/engines/rng-v1-4-0.js';
import { createStream as createStreamV1_5_0, hashSeed as hashSeedV1_5_0 } from '../src/engines/rng-v1-5-0.js';
import { createStream as createStreamV1_6_0, hashSeed as hashSeedV1_6_0 } from '../src/engines/rng-v1-6-0.js';
import { createStream as createStreamV1_7_0, hashSeed as hashSeedV1_7_0 } from '../src/engines/rng-v1-7-0.js';
import { createStream as createStreamV2_0_0, hashSeed as hashSeedV2_0_0 } from '../src/engines/rng-v2-0-0.js';
import { createStream as createStreamV2_1_0, hashSeed as hashSeedV2_1_0 } from '../src/engines/rng-v2-1-0.js';
import { createStream as createStreamV2_2_0, hashSeed as hashSeedV2_2_0 } from '../src/engines/rng-v2-2-0.js';
import { createStream as createStreamV2_3_0, hashSeed as hashSeedV2_3_0 } from '../src/engines/rng-v2-3-0.js';
import { createStream as createStreamV2_4_0, hashSeed as hashSeedV2_4_0 } from '../src/engines/rng-v2-4-0.js';
import { createStream as createStreamV2_5_0, hashSeed as hashSeedV2_5_0 } from '../src/engines/rng-v2-5-0.js';

const here = dirname(fileURLToPath(import.meta.url));
const streamNames = ['position', 'size', 'fill', 'stroke', 'rotate'] as const;
const hashInputs = ['golden', 'golden:0:position', 'golden:0:fill', 'e2e:0:rotate'];

/** Commit each version's vectors were first written from; rerunning must not rewrite older provenance. */
const sourceCommits: Record<string, string> = {
  '1.0.0': 'a629d1abecdbcdee8e5700d803076ed145c45dcf',
  '1.1.0': 'a629d1abecdbcdee8e5700d803076ed145c45dcf',
  '1.2.0': '27fe997efabbc29ac4fa517727d57a1a74fc9013',
  '1.3.0': '4dcbff75f4fafc5020af5032e1005c56a981856a',
  '1.4.0': 'a629d1abecdbcdee8e5700d803076ed145c45dcf',
  '1.5.0': '74761293ac05a641bac4361e4154dacc17943d8e',
  '1.6.0': '0bdaa770c3b2fe44b6fa29ff630aeb18716993ce',
  '1.7.0': '4b70c9e12aa839ded79af462f397e28f5d3ace88',
  '2.0.0': '17c6b1229e24b1451afcdffdaf6c1497c0b9a50f',
  '2.1.0': 'a6f0ae50468498b7922ea953a8852dd2aac39b4c',
  '2.2.0': '35c6120e11a389b2f05918af9dbecde4755b0992',
  '2.3.0': '57ea8afeca58b32ee57335b9a74d0ab7a463a991',
  '2.4.0': '8f1fffe005c42759068647b4759efce1da3b7616',
  '2.5.0': '0000000000000000000000000000000000000000'
};

function vectors(
  engineVersion: string,
  hashSeed: (input: string) => number,
  createStream: (seed: string, layerIndex: number, name: string) => { float(): number },
  extraStreams: readonly string[] = []
) {
  return {
    engineVersion,
    provenance: {
      sourceCommit: sourceCommits[engineVersion],
      runtime: {
        node: '24 (.nvmrc)',
        pureRand: '8.4.2',
        generator: 'xoroshiro128plus',
        hash: 'FNV-1a 32-bit'
      }
    },
    hashSeed: Object.fromEntries(hashInputs.map((input) => [input, hashSeed(input)])),
    streams: Object.fromEntries(
      [...streamNames, ...extraStreams].map((name) => {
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
  ['1.4.0/rng-vectors.json', vectors('1.4.0', hashSeedV1_4_0, createStreamV1_4_0)],
  ['1.5.0/rng-vectors.json', vectors('1.5.0', hashSeedV1_5_0, createStreamV1_5_0)],
  ['1.6.0/rng-vectors.json', vectors('1.6.0', hashSeedV1_6_0, createStreamV1_6_0, ['line'])],
  ['1.7.0/rng-vectors.json', vectors('1.7.0', hashSeedV1_7_0, createStreamV1_7_0, ['line'])],
  ['2.0.0/rng-vectors.json', vectors('2.0.0', hashSeedV2_0_0, createStreamV2_0_0, ['line'])],
  ['2.1.0/rng-vectors.json', vectors('2.1.0', hashSeedV2_1_0, createStreamV2_1_0, ['line', 'placement'])],
  ['2.2.0/rng-vectors.json', vectors('2.2.0', hashSeedV2_2_0, createStreamV2_2_0, ['line', 'placement'])],
  ['2.3.0/rng-vectors.json', vectors('2.3.0', hashSeedV2_3_0, createStreamV2_3_0, ['line', 'placement'])],
  ['2.4.0/rng-vectors.json', vectors('2.4.0', hashSeedV2_4_0, createStreamV2_4_0, ['line', 'placement'])],
  [
    '2.5.0/rng-vectors.json',
    vectors('2.5.0', hashSeedV2_5_0, createStreamV2_5_0, ['line', 'placement', 'field'])
  ]
] as const) {
  const path = join(here, '..', 'fixtures', 'engines', file);
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`wrote ${path}`);
}
