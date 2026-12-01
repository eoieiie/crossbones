import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const e2e = resolve(__dirname, '..', 'e2e');
const specs = readdirSync(e2e).filter((f) => f.endsWith('.spec.ts'));
const RAW =
  /\.(locator|getByRole|getByText|getByLabel|getByTestId|getByPlaceholder|getByTitle|\$\$?)\(|page\.click\(|page\.fill\(/;

describe('GG-46: selectors only in e2e/pages.ts', () => {
  test('GG-46: there are spec files and a pages.ts', () => {
    expect([...specs].sort()).toEqual([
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

  test.each(specs)('GG-46: %s has no raw selectors', (file) => {
    expect(readFileSync(join(e2e, file), 'utf8')).not.toMatch(RAW);
  });

  test.each(specs)('GG-45: every test in %s starts with a rule ID', (file) => {
    const text = readFileSync(join(e2e, file), 'utf8');
    const names = [...text.matchAll(/\btest\(\s*(['"`])((?:\\.|(?!\1).)+)\1/g)].map(
      (m) => m[2] ?? ''
    );
    expect(names.length).toBeGreaterThan(0);
    // VIS: the visual-refresh rule family (.kiro/specs/visual-refresh).
    for (const n of names) expect(n).toMatch(/^(GG|UIL|VIS)-\d{2}:/);
  });

  test('GG-49: the config serves the production build with vite preview on port 5193', () => {
    const cfg = readFileSync(resolve(__dirname, '..', 'playwright.config.ts'), 'utf8');
    expect(cfg).toContain('5193');
    expect(cfg).toContain('vite preview');
    expect(cfg).toContain('npm run build');
    expect(cfg).toContain('width: 360');
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '..', 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.scripts.e2e).toBe('playwright test');
    expect(pkg.scripts.preview).toContain('5193');
    expect(pkg.devDependencies['@playwright/test']).toBe('1.56.1');
  });
});
