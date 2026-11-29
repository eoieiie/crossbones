import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const hooksDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'hooks');

interface HookFile {
  hooks: Array<{ name: string; trigger: string; matcher?: string }>;
}

const files = readdirSync(hooksDir).filter((f) => f.endsWith('.json'));
const readme = readFileSync(join(hooksDir, 'README.md'), 'utf8');
const rows = readme.split('\n').filter((l) => l.startsWith('|'));

describe('HOOK-07: the hooks README lists every hook with its event and what it blocks', () => {
  it('HOOK-07: there are five hook files', () => {
    expect(files.sort()).toEqual([
      'approval-gate.json',
      'approvals-write-guard.json',
      'check-before-task.json',
      'meta-check.json',
      'rule-id-names.json',
    ]);
  });

  for (const file of files) {
    const hook = (JSON.parse(readFileSync(join(hooksDir, file), 'utf8')) as HookFile).hooks[0];
    it(`HOOK-07: ${file} has a row with its trigger and a non-empty enforcement text`, () => {
      const row = rows.find((r) => r.includes(`\`${file}\``));
      expect(row, `README row for ${file}`).toBeDefined();
      const cells = (row as string).split('|').map((c) => c.trim());
      // | hook | trigger | enforcement |
      expect(cells[2]).toContain(hook?.trigger as string);
      // A regex matcher holds "|", which cannot sit in a table cell; the README names its file types.
      if (hook?.matcher && !hook.matcher.includes('|')) expect(cells[2]).toContain(hook.matcher);
      expect((cells[3] ?? '').length).toBeGreaterThan(20);
    });
  }

  it('HOOK-07: the README says how a human creates an approval, since the gate no longer prints it', () => {
    expect(readme).toContain('How a human approves a command');
  });
});
