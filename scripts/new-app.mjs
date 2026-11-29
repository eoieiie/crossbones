// TMPL-06 to TMPL-09. Usage: node scripts/new-app.mjs <name>
// Copies skeleton/app-template to ./<name>, sets the package name and adds it to the root workspaces.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = /^[a-z][a-z0-9-]*$/;
const SKIP = new Set(['node_modules', 'dist']);

/** Create the app. `root` is the repository root; `templateDir` defaults to root/skeleton/app-template. */
export function newApp(name, { root, templateDir = join(root, 'skeleton', 'app-template') }) {
  if (typeof name !== 'string' || !NAME.test(name)) {
    throw new Error(
      'App name must be lowercase letters, digits and dashes, starting with a letter'
    );
  }
  const target = join(root, name);
  if (existsSync(target)) throw new Error(`${target} already exists`);
  if (!existsSync(templateDir)) throw new Error(`Template not found: ${templateDir}`);

  cpSync(templateDir, target, {
    recursive: true,
    filter: (src) => !SKIP.has(basename(src)) && !/\.test\.tsx?$/.test(src),
  });
  mkdirSync(join(target, 'demo'), { recursive: true });

  const pkgPath = join(target, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.name = name;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

  const configPath = join(target, 'app.config.ts');
  if (existsSync(configPath)) {
    writeFileSync(
      configPath,
      readFileSync(configPath, 'utf8').replace("appName = 'Crossbones App'", `appName = '${name}'`)
    );
  }

  const rootPkgPath = join(root, 'package.json');
  const rootPkg = JSON.parse(readFileSync(rootPkgPath, 'utf8'));
  const workspaces = Array.isArray(rootPkg.workspaces) ? rootPkg.workspaces : [];
  if (!workspaces.includes(name)) workspaces.push(name);
  rootPkg.workspaces = workspaces;
  writeFileSync(rootPkgPath, `${JSON.stringify(rootPkg, null, 2)}\n`);
  return target;
}

function main() {
  const name = process.argv[2];
  if (!name) {
    console.error('Usage: node scripts/new-app.mjs <name>');
    process.exit(2);
  }
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  try {
    const target = newApp(name, { root });
    console.log(`Created ${target}. Run npm install, then npm run dev -w ${name}.`);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
