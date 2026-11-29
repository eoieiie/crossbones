// BUILD-01: a fresh clone must not depend on a built skeleton/core/dist.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (p: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(root, p), 'utf8')) as Record<string, unknown>;

describe('BUILD-01: core resolves from src', () => {
  test('BUILD-01: @crossbones/core entry points are source files that exist, none under dist', () => {
    const pkg = read('skeleton/core/package.json');
    const entries = [pkg.main, pkg.module, pkg.types, JSON.stringify(pkg.exports)]
      .filter((v): v is string => typeof v === 'string')
      .join(' ');
    expect(entries).not.toContain('dist');
    expect(pkg.main).toBe('./src/index.ts');
    expect(pkg.types).toBe('./src/index.ts');
    expect(pkg.exports).toEqual({ '.': './src/index.ts' });
    expect(existsSync(join(root, 'skeleton/core', String(pkg.main)))).toBe(true);
  });

  test('BUILD-01: core resolves the same way as adapters and ui', () => {
    const main = (p: string): unknown => read(p).main;
    expect(main('skeleton/adapters/package.json')).toBe(main('skeleton/core/package.json'));
    expect(main('skeleton/ui/package.json')).toBe(main('skeleton/core/package.json'));
  });
});
