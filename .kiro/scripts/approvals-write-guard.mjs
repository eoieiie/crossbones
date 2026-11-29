// HOOK-03. PreToolUse on file-write tools: deny any write under .approvals/.
// Only a human creates approval records; an agent must never write one.
import { resolve, sep } from 'path';

const DENY_MESSAGE =
  'HOOK-03: writes under .approvals/ are denied: only a human creates approval records.\n';

/** Collect string values of path-like keys from the tool input. */
function collectPaths(input) {
  const out = [];
  const visit = (value, key) => {
    if (typeof value === 'string') {
      if (/path|file|target|dest/i.test(key)) out.push(value);
    } else if (Array.isArray(value)) {
      for (const v of value) visit(v, key);
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) visit(v, k);
    }
  };
  visit(input, '');
  return out;
}

function isUnderApprovals(p, cwd) {
  const normalized = p.replace(/\\/g, '/');
  const abs = resolve(cwd, normalized);
  return abs.split(sep).includes('.approvals');
}

let stdin = '';
process.stdin.on('data', (chunk) => {
  stdin += chunk;
});
process.stdin.on('end', () => {
  let event;
  try {
    event = JSON.parse(stdin);
  } catch {
    // Unparsable input: deny only when it names the approvals folder.
    if (/(^|[\\/\s"'])\.approvals([\\/\s"']|$)/.test(stdin)) {
      process.stderr.write(DENY_MESSAGE);
      process.exit(2);
    }
    process.exit(0);
  }
  const cwd = typeof event?.cwd === 'string' ? event.cwd : process.cwd();
  const input = event?.tool_input ?? event?.input ?? {};
  if (collectPaths(input).some((p) => isUnderApprovals(p, cwd))) {
    process.stderr.write(DENY_MESSAGE);
    process.exit(2);
  }
  process.exit(0);
});
