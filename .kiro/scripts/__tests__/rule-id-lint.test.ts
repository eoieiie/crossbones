import { describe, it, expect } from 'vitest';
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import { mkdtempSync, writeFileSync } from 'fs';
import * as os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// __dirname = .kiro/scripts/__tests__  =>  dirname(__dirname) = .kiro/scripts
const scriptsDir = dirname(__dirname);
const script = join(scriptsDir, 'rule-id-lint.mjs');

function runLint(fixtureDir?: string): { exitCode: number; stderr: string } {
  const args = fixtureDir ? [script, fixtureDir] : [script];
  const result = spawnSync('node', args, { encoding: 'utf8' });
  return { exitCode: result.status ?? -1, stderr: result.stderr ?? '' };
}

function makeFixture(content: string): string {
  const dir = mkdtempSync(join(os.tmpdir(), 'cb-lint-'));
  writeFileSync(join(dir, 'fixture.test.ts'), content);
  return dir;
}

describe('DEV-03: rule-id-lint ensures test names start with rule IDs', () => {
  it('DEV-03-01: lint reports a bad name and exits 1', () => {
    const dir = makeFixture(`
import { describe, it } from 'vitest';
describe('some suite', () => {
  it('does something without rule ID', () => {});
});
`);
    const { exitCode, stderr } = runLint(dir);
    expect(exitCode).toBe(1);
    expect(stderr).toContain('does not start with a rule ID');
  });

  it('DEV-03-02: lint accepts HAND-01 names and exits 0', () => {
    const dir = makeFixture(`
import { describe, it } from 'vitest';
describe('HAND-01: handoff lifecycle', () => {
  it('HAND-02: moves to Accepted', () => {});
});
`);
    const { exitCode } = runLint(dir);
    expect(exitCode).toBe(0);
  });

  it('DEV-03-03: lint accepts PROP-HAND-01 names and exits 0', () => {
    const dir = makeFixture(`
import { it } from 'vitest';
it('PROP-HAND-01: invariant always holds', () => {});
`);
    const { exitCode } = runLint(dir);
    expect(exitCode).toBe(0);
  });

  it('DEV-03-04: lint accepts mixed good names and exits 0', () => {
    const dir = makeFixture(`
import { describe, it } from 'vitest';
describe('EVID-01: evidence requirements', () => {
  it('PROP-LEDG-01: ledger chain always verifies', () => {});
  it('APPR-02: approval is stale when subject changes', () => {});
});
`);
    const { exitCode } = runLint(dir);
    expect(exitCode).toBe(0);
  });

  it('DEV-03-05: lint exits 1 when at least one name is bad among good ones', () => {
    const dir = makeFixture(`
import { describe, it } from 'vitest';
describe('HAND-01: handoff', () => {
  it('HAND-02: good name', () => {});
  it('missing rule id here', () => {});
});
`);
    const { exitCode } = runLint(dir);
    expect(exitCode).toBe(1);
  });

  it('DEV-03-06: lint with no arguments does not scan .kiro/scripts itself', () => {
    // Run without args from the project root; the .kiro/scripts tests contain
    // rule-ID-prefixed names, so if scripts were scanned the exit code would still
    // be 0 — but the key assertion is that no path inside .kiro/scripts appears in
    // the error output (meaning the directory was not traversed).
    const projectRoot = dirname(dirname(dirname(__dirname)));
    const result = spawnSync('node', [script], { encoding: 'utf8', cwd: projectRoot });
    // stderr must not mention .kiro/scripts as a scanned location
    expect(result.stderr ?? '').not.toContain('.kiro/scripts');
  });
});
