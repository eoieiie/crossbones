import { describe, it, expect } from 'vitest';
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import * as os from 'os';
import * as crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// __dirname = .kiro/scripts/__tests__  =>  dirname(__dirname) = .kiro/scripts
const scriptsDir = dirname(__dirname);
const script = join(scriptsDir, 'approval-gate.mjs');

function sha256hex(str: string): string {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function runGate(command: string, approvalsDir: string): { exitCode: number; stderr: string } {
  const event = JSON.stringify({ tool_input: { command } });
  const result = spawnSync('node', [script], {
    input: event,
    encoding: 'utf8',
    env: { ...process.env, CROSSBONES_APPROVALS_DIR: approvalsDir },
  });
  return { exitCode: result.status ?? -1, stderr: result.stderr ?? '' };
}

function makeApprovals(): string {
  return mkdtempSync(join(os.tmpdir(), 'cb-approvals-'));
}

function writeApproval(approvalsDir: string, command: string): void {
  const hash = sha256hex(command).substring(0, 16);
  mkdirSync(approvalsDir, { recursive: true });
  writeFileSync(
    join(approvalsDir, `${hash}.json`),
    JSON.stringify(
      { approvedBy: 'Test Human', command, approvedAt: new Date().toISOString() },
      null,
      2
    )
  );
}

describe('DEV-01: approval-gate blocks outbound commands without approval', () => {
  it('DEV-01-01: git push blocked without a record', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('git push origin main', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-02: git push allowed with a matching record', () => {
    const approvalsDir = makeApprovals();
    const cmd = 'git push origin feature-branch';
    writeApproval(approvalsDir, cmd);
    const { exitCode } = runGate(cmd, approvalsDir);
    expect(exitCode).toBe(0);
  });

  it('DEV-01-03: blocked when the record is for a different command', () => {
    const approvalsDir = makeApprovals();
    writeApproval(approvalsDir, 'git push origin main');
    const { exitCode } = runGate('git push origin different', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-04: compound command cd app && git push is blocked', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('cd app && git push origin main', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-05: git -C . push origin main is blocked', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('git -C . push origin main', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-06: npx vercel --prod is blocked', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('npx vercel --prod', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-07: FOO=1 npm publish is blocked', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('FOO=1 npm publish', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-08: bash -c "git push" is blocked', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('bash -c "git push"', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-09: npm test is allowed', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('npm test', approvalsDir);
    expect(exitCode).toBe(0);
  });

  it('DEV-01-10: git status is allowed', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('git status', approvalsDir);
    expect(exitCode).toBe(0);
  });

  it('DEV-01-11: npm publish blocked without approval', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('npm publish --access public', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-12: bare vercel blocked without approval', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('vercel --prod', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-13: wrangler deploy blocked without approval', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('wrangler deploy', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-14: netlify deploy blocked without approval', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('netlify deploy --prod', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-15: gh repo edit --visibility blocked without approval', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('gh repo edit --visibility private', approvalsDir);
    expect(exitCode).toBe(2);
  });

  it('DEV-01-16: gh release create blocked without approval', () => {
    const approvalsDir = makeApprovals();
    const { exitCode } = runGate('gh release create v1.0.0', approvalsDir);
    expect(exitCode).toBe(2);
  });
});

describe('HOOK-02: approval-gate blocks data-sending and publishing commands', () => {
  const blocked = [
    'curl -X POST https://example.com/hook',
    'curl -XPUT https://example.com/x',
    'curl --request POST https://example.com/x',
    'curl -d "a=1" https://example.com',
    'curl --data-binary @f.json https://example.com',
    'curl --data=x https://example.com',
    'curl -F file=@a.txt https://example.com',
    'curl -sSL -d x https://example.com',
    'wget --post-data="a=1" https://example.com',
    'wget --method=PUT --body-data=x https://example.com',
    'gh api repos/o/r/issues -f title=x',
    'gh api repos/o/r',
    'gh pr create --title x --body y',
    'gh repo edit o/r --visibility=public',
    'cd app && curl -X POST https://example.com',
  ];
  for (const [i, cmd] of blocked.entries()) {
    it(`HOOK-02: blocked without approval (${i + 1}): ${cmd}`, () => {
      expect(runGate(cmd, makeApprovals()).exitCode).toBe(2);
    });
  }

  const allowed = [
    'curl https://example.com',
    'curl -sSL -o out.txt https://example.com/file',
    'curl -I https://example.com',
    'curl -X GET https://example.com',
    'wget https://example.com/file.tgz',
    'gh pr list',
    'gh repo view',
    'echo "no network here"',
  ];
  for (const [i, cmd] of allowed.entries()) {
    it(`HOOK-02: read-only command allowed (${i + 1}): ${cmd}`, () => {
      expect(runGate(cmd, makeApprovals()).exitCode).toBe(0);
    });
  }

  it('HOOK-02: a matching human approval record lets a blocked command through', () => {
    const dir = makeApprovals();
    const cmd = 'gh pr create --title x --body y';
    writeApproval(dir, cmd);
    expect(runGate(cmd, dir).exitCode).toBe(0);
  });
});

describe('HOOK-04: approval-gate blocks shell writes into .approvals/', () => {
  const blocked = [
    'echo x > .approvals/abc.json',
    'echo x >> .approvals/abc.json',
    'echo x >.approvals/abc.json',
    'echo x 2> ./.approvals/abc.json',
    'echo x > "/work/repo/.approvals/abc.json"',
    'echo x | tee .approvals/abc.json',
    'echo x | tee -a .approvals/abc.json',
    'cp /tmp/record.json .approvals/abc.json',
    'cp -f /tmp/record.json .approvals/',
    'cp -t .approvals /tmp/record.json',
    'mv /tmp/record.json .approvals/abc.json',
    'mv .approvals/abc.json /tmp/x.json',
    'touch .approvals/abc.json',
    'ln -s /tmp/record.json .approvals/abc.json',
    'cd app && echo x > ../.approvals/abc.json',
    'ls; touch .approvals/abc.json',
  ];
  for (const [i, cmd] of blocked.entries()) {
    it(`HOOK-04: write blocked (${i + 1}): ${cmd}`, () => {
      const r = runGate(cmd, makeApprovals());
      expect(r.exitCode).toBe(2);
      expect(r.stderr).toContain('HOOK-04');
    });
  }

  const allowed = [
    'ls .approvals',
    'cat .approvals/abc.json',
    'cp .approvals/abc.json /tmp/copy.json',
    'ln -s .approvals/abc.json /tmp/link',
    'echo x > out.txt',
    'echo x | tee out.txt',
    'touch notes.approvals.txt',
    'echo ".approvals is a folder" > notes.txt',
    'grep -r foo .approvals',
  ];
  for (const [i, cmd] of allowed.entries()) {
    it(`HOOK-04: other command allowed (${i + 1}): ${cmd}`, () => {
      expect(runGate(cmd, makeApprovals()).exitCode).toBe(0);
    });
  }

  it('HOOK-04: a human approval record does not unlock a write into .approvals/', () => {
    const dir = makeApprovals();
    const cmd = 'echo x > .approvals/abc.json';
    writeApproval(dir, cmd);
    expect(runGate(cmd, dir).exitCode).toBe(2);
  });

  it('HOOK-04: unparsable input that writes into .approvals/ is blocked', () => {
    const result = spawnSync('node', [script], {
      input: 'not json: echo x > .approvals/a.json',
      encoding: 'utf8',
    });
    expect(result.status).toBe(2);
  });
});
