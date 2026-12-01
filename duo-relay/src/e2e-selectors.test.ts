import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const e2e = resolve(__dirname, '..', 'e2e');
const specs = readdirSync(e2e).filter((f) => f.endsWith('.spec.ts'));
const RAW =
  /\.(locator|getByRole|getByText|getByLabel|getByTestId|getByPlaceholder|getByTitle|\$\$?)\(|page\.click\(|page\.fill\(/;

describe('DUO-33: selectors only in e2e/pages.ts', () => {
  test('DUO-33: there are spec files and a pages.ts', () => {
    expect(specs.sort()).toEqual([
      'clarity.spec.ts',
      'first-scene.spec.ts',
      'mobile.spec.ts',
      'polish.spec.ts',
      'product.spec.ts',
      'story.spec.ts',
      'try-it.spec.ts',
    ]);
    expect(readFileSync(join(e2e, 'pages.ts'), 'utf8')).toMatch(/getByRole|locator/);
  });

  test.each(specs)('DUO-33: %s has no raw selectors', (file) => {
    const text = readFileSync(join(e2e, file), 'utf8');
    expect(text).not.toMatch(RAW);
  });

  test.each(specs)('DUO-32: every test in %s starts with a rule ID', (file) => {
    const text = readFileSync(join(e2e, file), 'utf8');
    const names = [...text.matchAll(/\btest\(\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1] ?? '');
    expect(names.length).toBeGreaterThan(0);
    // VIS: the visual-refresh rule family (.kiro/specs/visual-refresh).
    for (const n of names) expect(n).toMatch(/^(DUO|UIL|VIS)-\d{2}:/);
  });

  test('DUO-34: the config serves the production build with vite preview on port 5191', () => {
    const cfg = readFileSync(resolve(__dirname, '..', 'playwright.config.ts'), 'utf8');
    expect(cfg).toContain('5191');
    expect(cfg).toContain('vite preview');
    expect(cfg).toContain('npm run build');
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '..', 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.scripts.e2e).toBe('playwright test');
    expect(pkg.devDependencies['@playwright/test']).toBe('1.56.1');
  });
});
