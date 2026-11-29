// rule-id-lint.mjs
import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, resolve } from 'path';

// Rule ID pattern: optionally PROP- prefix, then 2-6 capital letters, dash, digits
const RULE_ID_PATTERN = /^(PROP-)?[A-Z]{2,6}-\d+/;

function findTestNames(content) {
  const names = [];
  const testRegex = /\b(?:test|it)\s*\(\s*['"`]([^'"`]+)['"`]/g;
  let match;
  while ((match = testRegex.exec(content)) !== null) {
    names.push(match[1]);
  }
  return names;
}

function scanDirectory(dir) {
  const issues = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return issues;
  }

  for (const file of entries) {
    const fullPath = join(dir, file);
    let stats;
    try {
      stats = statSync(fullPath);
    } catch {
      continue;
    }

    if (stats.isDirectory()) {
      if (file === 'node_modules' || file === 'dist') continue;
      issues.push(...scanDirectory(fullPath));
    } else if (/\.(test|spec)\.tsx?$/.test(file)) {
      try {
        const content = readFileSync(fullPath, 'utf8');
        const testNames = findTestNames(content);
        for (const name of testNames) {
          if (!RULE_ID_PATTERN.test(name.trim())) {
            issues.push({ file: fullPath, name: name.trim() });
          }
        }
      } catch {
        // Skip files that can't be read
      }
    }
  }

  return issues;
}

// Determine which directories to scan.
// CLI arguments are used directly (resolved against cwd).
// With no arguments, scan skeleton, duo-relay, and group-gate under cwd (whichever exist).
// Never scan .kiro/scripts.
const cwd = process.cwd();
let dirsToScan;

if (process.argv.length > 2) {
  dirsToScan = process.argv.slice(2).map((d) => resolve(d));
} else {
  dirsToScan = ['skeleton', 'duo-relay', 'group-gate']
    .map((d) => join(cwd, d))
    .filter((d) => existsSync(d));
}

const allIssues = [];

for (const dir of dirsToScan) {
  if (existsSync(dir)) {
    allIssues.push(...scanDirectory(dir));
  }
}

if (allIssues.length > 0) {
  for (const issue of allIssues) {
    console.error(`${issue.file}: test name "${issue.name}" does not start with a rule ID`);
  }
  process.exit(1);
}

process.exit(0);
