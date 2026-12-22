import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const assets = 'build/client/assets/';
const files = readdirSync(assets).filter((file) => file.endsWith('.js'));
const manifests = files.filter((file) => file.startsWith('manifest-'));
if (manifests.length !== 1) throw new Error('Expected one React Router manifest. Run npm run build.');
const source = readFileSync(assets + manifests[0], 'utf8');
const { entry } = JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}') + 1)) as {
  entry: { module: string; imports: string[] };
};
const initial = new Set([entry.module, ...entry.imports]);
const chunks = files
  .map((file) => ({ file, bytes: gzipSync(readFileSync(assets + file)).length }))
  .sort((a, b) => b.bytes - a.bytes);
for (const isEntry of [true, false]) {
  const group = chunks.filter(({ file }) => initial.has(`/assets/${file}`) === isEntry);
  console.log(
    isEntry ? 'Entry with imports' : 'Other JS',
    group.length,
    group.reduce((sum, c) => sum + c.bytes, 0),
    'gzip bytes'
  );
  for (const { file, bytes } of group) console.log(bytes, file);
}
