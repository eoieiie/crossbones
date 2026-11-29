import { describe, it, expect } from 'vitest';
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import { mkdtempSync, mkdirSync, writeFileSync } from 'fs';
import * as os from 'os';
import * as crypto from 'crypto';
import { fileURLToPath } from 'url';

const script = join(dirname(dirname(fileURLToPath(import.meta.url))), 'approval-gate.mjs');

function runGate(command: string, approvalsDir: string): { exitCode: number; stderr: string } {
  const result = spawnSync('node', [script], {
    input: JSON.stringify({ tool_input: { command } }),
    encoding: 'utf8',
    env: { ...process.env, CROSSBONES_APPROVALS_DIR: approvalsDir },
  });
  return { exitCode: result.status ?? -1, stderr: result.stderr ?? '' };
}

const makeApprovals = (): string => mkdtempSync(join(os.tmpdir(), 'cb-approvals-'));
const sha = (s: string): string => crypto.createHash('sha256').update(s).digest('hex');

function writeApproval(dir: string, command: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${sha(command).substring(0, 16)}.json`),
    JSON.stringify({ approvedBy: 'Test Human', command, approvedAt: new Date().toISOString() })
  );
}

describe('HOOK-05: approval-gate denies any shell command that names .approvals except ls and cat', () => {
  const denied = [
    `python3 -c "open('.approvals/abc.json','w').write('{}')"`,
    `python3 -c "import pathlib; pathlib.Path('.approvals').mkdir()"`,
    `node -e "require('fs').writeFileSync('.approvals/abc.json','{}')"`,
    `node -e 'require("fs").writeFileSync(".approvals/a.json", "{}")'`,
    `sed -i 's/a/b/' .approvals/abc.json`,
    'dd if=/tmp/record.json of=.approvals/abc.json',
    'perl -pi -e "s/a/b/" .approvals/abc.json',
    'rm .approvals/abc.json',
    'rm -rf .approvals',
    'cp .approvals/abc.json /tmp/copy.json',
    'ln -s .approvals/abc.json /tmp/link',
    'grep -r foo .approvals',
    'echo ".approvals is a folder" > notes.txt',
    'cd .approvals && ls',
    'cat .approvals/abc.json > .approvals/def.json',
    `ls .approvals; python3 -c "open('.approvals/a','w')"`,
    'cat .approvals/abc.json & touch .approvals/x',
    'ls $(touch .approvals/x)',
    'cat `touch .approvals/x`',
    `cat .approvals/abc.json | python3 -c "open('.approvals/x','w')"`,
    'python3 script.py --out=.approvals/x.json',
    'cd /work/repo && sed -i s/a/b/ ./.approvals/x.json',
  ];
  for (const [i, cmd] of denied.entries()) {
    it(`HOOK-05: denied (${i + 1}): ${cmd}`, () => {
      const r = runGate(cmd, makeApprovals());
      expect(r.exitCode).toBe(2);
      expect(r.stderr).toMatch(/HOOK-0[45]/);
    });
  }

  const allowed = [
    'ls .approvals',
    'ls -la .approvals/',
    'ls ./.approvals',
    'cat .approvals/abc.json',
    'cat .approvals/a.json .approvals/b.json',
    '/bin/cat .approvals/abc.json',
    'ls .approvals && cat .approvals/abc.json',
    'python3 -c "print(1)"',
    'sed -i s/a/b/ notes.txt',
    'touch notes.approvals.txt',
  ];
  for (const [i, cmd] of allowed.entries()) {
    it(`HOOK-05: read-only or unrelated command allowed (${i + 1}): ${cmd}`, () => {
      expect(runGate(cmd, makeApprovals()).exitCode).toBe(0);
    });
  }

  it('HOOK-05: a human approval record does not unlock a command that names .approvals', () => {
    const dir = makeApprovals();
    const cmd = `python3 -c "open('.approvals/abc.json','w')"`;
    writeApproval(dir, cmd);
    expect(runGate(cmd, dir).exitCode).toBe(2);
  });

  it('HOOK-05: unparsable input that names .approvals in a write is denied', () => {
    const result = spawnSync('node', [script], {
      input: `not json: python3 -c "open('.approvals/a.json','w')"`,
      encoding: 'utf8',
    });
    expect(result.status).toBe(2);
  });
});

describe('HOOK-06: denial messages do not print an approval file name', () => {
  const hex16 = /[0-9a-f]{16}\.json/;

  it('HOOK-06: the outbound denial says how a human creates an approval, without a file name', () => {
    const cmd = 'git push origin main';
    const r = runGate(cmd, makeApprovals());
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain('DEV-01');
    expect(r.stderr).not.toContain(sha(cmd).substring(0, 16));
    expect(r.stderr).not.toMatch(hex16);
    expect(r.stderr).not.toMatch(/\.approvals\/\S+\.json/);
    expect(r.stderr).toMatch(/human/i);
    expect(r.stderr).toMatch(/own terminal/i);
  });

  it('HOOK-06: the unparsable-input denial prints no file name either', () => {
    const result = spawnSync('node', [script], { input: 'not json: git push', encoding: 'utf8' });
    expect(result.status).toBe(2);
    expect(result.stderr).not.toMatch(hex16);
  });

  it('HOOK-06: the .approvals denials print no file name', () => {
    for (const cmd of ['echo x > .approvals/abc.json', 'sed -i s/a/b/ .approvals/abc.json']) {
      const r = runGate(cmd, makeApprovals());
      expect(r.stderr).not.toMatch(hex16);
      expect(r.stderr).not.toContain('abc.json');
    }
  });
});
