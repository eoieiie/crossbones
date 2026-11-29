import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { newApp } from '../../scripts/new-app.mjs';

const templateDir = resolve(process.cwd(), 'skeleton/app-template');
const tmps: string[] = [];

function fakeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'cb-newapp-'));
  tmps.push(root);
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ name: 'r', workspaces: ['skeleton/*'] })
  );
  return root;
}

afterEach(() => {
  for (const d of tmps.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('TMPL-06: new-app script', () => {
  it('TMPL-06: accepts an app name and rejects a missing or invalid one', () => {
    const root = fakeRoot();
    expect(() => newApp('', { root, templateDir })).toThrow(/App name/);
    expect(() => newApp('Bad Name', { root, templateDir })).toThrow(/App name/);
    const cli = spawnSync('node', [resolve(process.cwd(), 'scripts/new-app.mjs')], {
      encoding: 'utf8',
    });
    expect(cli.status).toBe(2);
    expect(cli.stderr).toContain('Usage');
  });

  it('TMPL-07: copies the template without node_modules or dist', () => {
    const root = fakeRoot();
    const target = newApp('my-app', { root, templateDir });
    expect(target).toBe(join(root, 'my-app'));
    for (const f of ['app.config.ts', 'src/main.tsx', 'src/screens/Inbox.tsx', 'vite.config.ts']) {
      expect(existsSync(join(target, f)), f).toBe(true);
    }
    expect(existsSync(join(target, 'node_modules'))).toBe(false);
    expect(existsSync(join(target, 'new-app.test.ts'))).toBe(false);
    expect(existsSync(join(target, 'template.test.tsx'))).toBe(false);
  });

  it('TMPL-08: sets the package name and adds the app to the root workspaces', () => {
    const root = fakeRoot();
    newApp('my-app', { root, templateDir });
    const pkg = JSON.parse(readFileSync(join(root, 'my-app/package.json'), 'utf8'));
    expect(pkg.name).toBe('my-app');
    const rootPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    expect(rootPkg.workspaces).toEqual(['skeleton/*', 'my-app']);
    expect(readFileSync(join(root, 'my-app/app.config.ts'), 'utf8')).toContain(
      "appName = 'my-app'"
    );
  });

  it('TMPL-09: creates the demo directory with a seed', () => {
    const root = fakeRoot();
    newApp('my-app', { root, templateDir });
    expect(existsSync(join(root, 'my-app/demo/seed.ts'))).toBe(true);
  });

  it('TMPL-09: refuses to overwrite an existing directory', () => {
    const root = fakeRoot();
    mkdirSync(join(root, 'taken'));
    expect(() => newApp('taken', { root, templateDir })).toThrow(/already exists/);
  });
});
