/**
 * Storybook resolves `radix-ui/package.json` for compatibility metadata.
 * The package exports map blocks that path until ./package.json is exported.
 * @see https://github.com/radix-ui/primitives/issues/3818
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packageJsonPath = join(root, 'node_modules', 'radix-ui', 'package.json');

try {
  const raw = readFileSync(packageJsonPath, 'utf8');
  const pkg = JSON.parse(raw);
  const exportsMap = pkg.exports ?? {};

  if (exportsMap['./package.json']) {
    process.exit(0);
  }

  pkg.exports = {
    ...exportsMap,
    './package.json': './package.json'
  };

  writeFileSync(packageJsonPath, `${JSON.stringify(pkg, null, 2)}\n`);
  console.log('patched radix-ui exports for Storybook (./package.json)');
} catch (error) {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
    process.exit(0);
  }
  throw error;
}
