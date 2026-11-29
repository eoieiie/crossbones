import { describe, it, expect } from 'vitest';
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const scriptsDir = dirname(__dirname);
const script = join(scriptsDir, 'approvals-write-guard.mjs');

function run(event: unknown): { exitCode: number; stderr: string } {
  const r = spawnSync('node', [script], {
    input: typeof event === 'string' ? event : JSON.stringify(event),
    encoding: 'utf8',
    cwd: join(scriptsDir, '..', '..'),
  });
  return { exitCode: r.status ?? -1, stderr: r.stderr ?? '' };
}

describe('HOOK-03: only a human creates approvals; file-write tools cannot write .approvals/', () => {
  const denied = [
    {
      tool_name: 'fs_write',
      tool_input: { command: 'create', path: '.approvals/abc.json', text: '{}' },
    },
    { tool_name: 'fs_write', tool_input: { path: '/repo/.approvals/abc.json' } },
    { tool_name: 'str_replace', tool_input: { path: './.approvals/x.json' } },
    { tool_name: 'write', tool_input: { file_path: 'sub/../.approvals/x.json' } },
    { tool_name: 'write', tool_input: { filePath: '.approvals\\x.json' } },
    { tool_name: 'fs_write', tool_input: { path: '.approvals' } },
  ];
  for (const [i, ev] of denied.entries()) {
    it(`HOOK-03: write under .approvals/ is denied (${i + 1})`, () => {
      const r = run(ev);
      expect(r.exitCode).toBe(2);
      expect(r.stderr).toContain('HOOK-03');
    });
  }

  const allowed = [
    { tool_name: 'fs_write', tool_input: { path: 'src/approvals.ts' } },
    { tool_name: 'fs_write', tool_input: { path: 'docs/my.approvals/x.md' } },
    { tool_name: 'fs_write', tool_input: { path: 'notes/.approvals-notes.md' } },
    { tool_name: 'fs_write', tool_input: { path: 'a.txt', text: 'mentions .approvals/ in text' } },
  ];
  for (const [i, ev] of allowed.entries()) {
    it(`HOOK-03: other writes are allowed (${i + 1})`, () => {
      expect(run(ev).exitCode).toBe(0);
    });
  }

  it('HOOK-03: unparsable input that names .approvals/ is denied; other garbage is allowed', () => {
    expect(run('not json .approvals/x.json').exitCode).toBe(2);
    expect(run('not json').exitCode).toBe(0);
  });

  it('HOOK-03: a PreToolUse hook on file-write tools runs the guard', () => {
    const hook = JSON.parse(
      readFileSync(join(scriptsDir, '..', 'hooks', 'approvals-write-guard.json'), 'utf8')
    ) as { hooks: Array<{ trigger: string; matcher: string; action: { command: string } }> };
    const h = hook.hooks[0];
    expect(h.trigger).toBe('PreToolUse');
    expect(h.matcher).toBe('write');
    expect(h.action.command).toBe('node .kiro/scripts/approvals-write-guard.mjs');
  });
});
