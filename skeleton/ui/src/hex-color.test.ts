import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { globSync } from 'tinyglobby';

const root = join(__dirname, '../../..');
const HEX = /#[0-9a-fA-F]{3,8}\b/g;

/** Hex colors in `css` other than the two accent values the theme may set. */
export function hexViolations(css: string, allowed: string[]): string[] {
  const ok = new Set(allowed.map((c) => c.toLowerCase()));
  return [...css.matchAll(HEX)].map((m) => m[0].toLowerCase()).filter((c) => !ok.has(c));
}

function accentPair(app: string): string[] {
  const theme = readFileSync(join(root, app, 'src/theme.css'), 'utf8');
  const pick = (name: string) =>
    new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})\\b`).exec(theme)?.[1] ?? '';
  return [pick('cb-accent'), pick('cb-accent-text')];
}

describe('VIS-17: app CSS holds no hex color except the accent pair', () => {
  it('VIS-17: the scan flags 3-, 4-, 6- and 8-digit hex colors and allows the accent pair', () => {
    const css =
      ':root{--cb-accent:#2f54c8;--cb-accent-text:#ffffff}a{color:#fff}b{color:#abcd}i{color:#123456aa}';
    expect(hexViolations(css, ['#2f54c8', '#ffffff'])).toEqual(['#fff', '#abcd', '#123456aa']);
  });

  for (const app of ['duo-relay', 'group-gate']) {
    it(`VIS-17: ${app} CSS files use no hex color besides --cb-accent and --cb-accent-text`, () => {
      const allowed = accentPair(app);
      expect(allowed.every((c) => c.length > 0)).toBe(true);
      const files = globSync('src/**/*.css', { cwd: join(root, app), absolute: true });
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
        expect(hexViolations(readFileSync(file, 'utf8'), allowed), file).toEqual([]);
      }
    });
  }
});
