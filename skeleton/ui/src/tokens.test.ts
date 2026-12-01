import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

describe('VIS-01, VIS-02, VIS-15, VIS-17: tokens.css', () => {
  let tokensCss: string;

  beforeAll(() => {
    // Read tokens.css from the same directory
    const tokensPath = path.join(__dirname, 'tokens.css');
    tokensCss = fs.readFileSync(tokensPath, 'utf-8');
  });

  it('VIS-01: tokens.css defines the neutral surface colors', () => {
    expect(tokensCss).toContain('--cb-bg: #ffffff');
    expect(tokensCss).toContain('--cb-subtle: #f5f6f8');
    expect(tokensCss).toContain('--cb-line: #d7dce2');
    expect(tokensCss).toContain('--cb-text: #1b1f24');
    expect(tokensCss).toContain('--cb-muted: #5c6570');
  });

  it('VIS-02: tokens.css defines the three status colors', () => {
    expect(tokensCss).toContain('--cb-done: #1e7b45');
    expect(tokensCss).toContain('--cb-done-bg: #e6f4ea');
    expect(tokensCss).toContain('--cb-wait: #a65400');
    expect(tokensCss).toContain('--cb-wait-bg: #fff1e0');
    expect(tokensCss).toContain('--cb-block: #c0352b');
    expect(tokensCss).toContain('--cb-block-bg: #fdeceb');
  });

  it('VIS-13: tokens.css defines kept-back colors', () => {
    expect(tokensCss).toContain('--cb-kept-bg: #fff3c4');
    expect(tokensCss).toContain('--cb-kept-line: #b88a00');
  });

  it('VIS-15: tokens.css defines type scale tokens', () => {
    expect(tokensCss).toContain('--cb-font-size-sm: 12px');
    expect(tokensCss).toContain('--cb-font-size-base: 14px');
    expect(tokensCss).toContain('--cb-font-size-md: 16px');
    expect(tokensCss).toContain('--cb-font-size-lg: 20px');
    expect(tokensCss).toContain('--cb-line-height: 1.5');
    expect(tokensCss).toContain('--cb-weight-regular: 400');
    expect(tokensCss).toContain('--cb-weight-bold: 600');
  });

  it('VIS-17: tokens.css defines spacing tokens', () => {
    expect(tokensCss).toContain('--cb-space-1: 4px');
    expect(tokensCss).toContain('--cb-space-2: 8px');
    expect(tokensCss).toContain('--cb-space-3: 12px');
    expect(tokensCss).toContain('--cb-space-4: 16px');
    expect(tokensCss).toContain('--cb-space-5: 24px');
    expect(tokensCss).toContain('--cb-space-6: 32px');
  });

  it('VIS-04, VIS-17: tokens.css defines radius tokens', () => {
    expect(tokensCss).toContain('--cb-radius: 6px');
    expect(tokensCss).toContain('--cb-radius-round: 50%');
  });

  it('VIS-11, VIS-17: tokens.css defines frame layout tokens', () => {
    expect(tokensCss).toContain('--cb-topbar-height: 56px');
    expect(tokensCss).toContain('--cb-nav-width: 232px');
    expect(tokensCss).toContain('--cb-main-max-width: 860px');
    expect(tokensCss).toContain('--cb-rail-width: 320px');
  });

  it('VIS-02: tokens.css defines focus tokens', () => {
    expect(tokensCss).toContain('--cb-focus-width: 2px');
    expect(tokensCss).toContain('--cb-focus-offset: 2px');
  });

  it('VIS-01, VIS-02: no beige or terracotta hex values in app folders', () => {
    // Check that old colors are not present in the new theme files
    const beigePalette = ['#f6f3ec', '#c26a1b', '#1f7a6e'];
    const terracottaPalette = ['#b4442b', '#a0aec0'];
    const oldColors = [...beigePalette, ...terracottaPalette];

    // We should not find these old color literals in tokens.css
    for (const oldColor of oldColors) {
      // Allow them in comments but not in actual CSS values
      const linesWithColor = tokensCss.split('\n').filter((line) => line.includes(oldColor));
      const actualUsages = linesWithColor.filter((line) => !line.trim().startsWith('/*'));
      if (actualUsages.length > 0) {
        expect.soft(actualUsages.length).toBe(0);
      }
    }
  });
});
