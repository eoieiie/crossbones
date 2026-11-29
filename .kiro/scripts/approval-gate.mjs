import { readFileSync, existsSync } from 'fs';
import { createHash } from 'crypto';
import { join } from 'path';

// Outbound action patterns — match anywhere in the command string.
// Each regex uses word-boundary / whitespace anchoring to avoid false positives
// on substrings like "git status" or "echo git push".
const OUTBOUND_PATTERNS = [
  // git … push  (git push, git -C dir push origin main, git --no-pager push, etc.)
  /\bgit\b.*\bpush\b/,
  // npm publish (bare or with flags like --access public)
  /\bnpm\s+publish\b/,
  // npx vercel  or  bare vercel
  /\bvercel\b/,
  // netlify (netlify deploy …)
  /\bnetlify\b/,
  // wrangler (wrangler deploy, wrangler publish, …)
  /\bwrangler\b/,
  // gh repo edit --visibility …
  /\bgh\s+repo\s+edit\b.*--visibility\b/,
  // gh release create …
  /\bgh\s+release\s+create\b/,
  // HOOK-02: gh api (any call can write), gh pr create
  /\bgh\s+api\b/,
  /\bgh\s+pr\s+create\b/,
  // HOOK-02: curl that sends data: -X/--request POST|PUT, -d/--data*, -F/--form, -T/--upload-file
  /\bcurl\b.*(?:\s-X\s*(?:POST|PUT)\b|\s--request[=\s]+(?:POST|PUT)\b)/i,
  /\bcurl\b.*(?:\s-[A-Za-z]*[dFT]\b|\s--data(?:-[a-z]+)?\b|\s--form(?:-string)?\b|\s--upload-file\b)/,
  // HOOK-02: wget that sends data
  /\bwget\b.*(?:--post-(?:data|file)\b|--body-(?:data|file)\b|--method[=\s]+(?:POST|PUT)\b)/i,
];

function isOutboundCommand(cmd) {
  return OUTBOUND_PATTERNS.some((pattern) => pattern.test(cmd));
}

// HOOK-04: shell commands that write into .approvals/ (the file-write hook does not see these).
const APPROVALS_REF = /(^|[>/\s"'=])\.approvals(?=[/\s"']|$)/;
const APPROVALS_REDIRECT =
  /(?:\d*|&)>>?\|?\s*["']?[^\s"'<>|;&]*(?:^|[/\s"'=])?\.approvals(?=[/\s"']|$)/;
const WRITERS_ANY_ARG = new Set(['tee', 'touch', 'mv']);
const WRITERS_LAST_ARG = new Set(['cp', 'ln', 'install']);

function stripQuotes(t) {
  return t.replace(/^["']|["']$/g, '');
}

function segmentWritesApprovals(segment) {
  if (!APPROVALS_REF.test(segment)) return false;
  if (APPROVALS_REDIRECT.test(segment)) return true;
  const tokens = segment.trim().split(/\s+/).map(stripQuotes);
  let i = 0;
  while (i < tokens.length && (/^[A-Za-z_]\w*=/.test(tokens[i]) || tokens[i] === 'sudo')) i++;
  const name = (tokens[i] ?? '').split('/').pop();
  const args = tokens.slice(i + 1);
  if (WRITERS_ANY_ARG.has(name)) return args.some((a) => APPROVALS_REF.test(a));
  if (WRITERS_LAST_ARG.has(name)) {
    const positional = args.filter((a) => !a.startsWith('-'));
    const target = positional[positional.length - 1] ?? '';
    const flagged = args.some(
      (a, k) => /^(-t|--target-directory)$/.test(args[k - 1] ?? '') && APPROVALS_REF.test(a)
    );
    return (
      APPROVALS_REF.test(target) ||
      flagged ||
      args.some((a) => /^--target-directory=/.test(a) && APPROVALS_REF.test(a))
    );
  }
  return false;
}

function writesApprovals(cmd) {
  return cmd.split(/&&|\|\||[;|\n]/).some(segmentWritesApprovals);
}

const HOOK04_MESSAGE =
  'HOOK-04: shell writes into .approvals/ are blocked: only a human creates approval records.\n';

// HOOK-05: any shell command that names .approvals is denied, except a plain read-only ls or cat.
// Interpreters (python3 -c, node -e), sed -i, dd and the like can all write a record, so the
// command name is not a safe filter.
const APPROVALS_NAME = /(?<![\w-])\.approvals(?![\w-])/;
const PATH_ARG = /^[\w./~*?[\]@%+:-]+$/;

function isPlainListing(segment) {
  if (/[>&`]|\$\(|\$\{|<\(/.test(segment)) return false;
  const tokens = segment.trim().split(/\s+/);
  let i = 0;
  while (i < tokens.length && /^[A-Za-z_]\w*=\S*$/.test(tokens[i])) i++;
  const name = (tokens[i] ?? '').split('/').pop();
  if (name !== 'ls' && name !== 'cat') return false;
  return tokens.slice(i + 1).every((a) => PATH_ARG.test(stripQuotes(a)));
}

function namesApprovalsUnsafely(cmd) {
  return cmd
    .split(/&&|\|\||[;|\n]/)
    .some((segment) => APPROVALS_NAME.test(segment) && !isPlainListing(segment));
}

const HOOK05_MESSAGE =
  'HOOK-05: shell commands that name .approvals are denied, except read-only ls and cat. ' +
  'Only a human creates approval records, in their own terminal outside this session.\n';

const OUTBOUND_MESSAGE =
  'DEV-01: outbound command blocked: it needs a recorded human approval. ' +
  'A human creates the record in their own terminal, outside this agent session ' +
  '(see .kiro/hooks/README.md, "How a human approves a command").\n';

function sha256(str) {
  return createHash('sha256').update(str).digest('hex');
}

function getApprovalsDir() {
  if (process.env.CROSSBONES_APPROVALS_DIR) {
    return process.env.CROSSBONES_APPROVALS_DIR;
  }
  return join(process.cwd(), '.approvals');
}

function loadApprovalRecord(hash) {
  const approvalsDir = getApprovalsDir();
  if (!existsSync(approvalsDir)) {
    return null;
  }
  const recordPath = join(approvalsDir, `${hash.substring(0, 16)}.json`);
  if (existsSync(recordPath)) {
    try {
      const content = readFileSync(recordPath, 'utf8');
      return JSON.parse(content);
    } catch {
      return null;
    }
  }
  return null;
}

// Read STDIN
let stdin = '';
process.stdin.on('data', (chunk) => {
  stdin += chunk;
});
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(stdin);

    // Extract command from various locations
    let command = null;
    if (event?.tool_input?.command) {
      command = event.tool_input.command;
    } else if (event?.tool_input?.cmd) {
      command = event.tool_input.cmd;
    } else if (event?.command) {
      command = event.command;
    }

    // If no command found, fail open (exit 0)
    if (command === null) {
      process.exit(0);
    }

    // HOOK-04: no approval record can unlock a shell write into .approvals/
    if (writesApprovals(command)) {
      process.stderr.write(HOOK04_MESSAGE);
      process.exit(2);
    }
    if (namesApprovalsUnsafely(command)) {
      process.stderr.write(HOOK05_MESSAGE);
      process.exit(2);
    }

    // Check if it's an outbound command
    if (isOutboundCommand(command)) {
      const hash = sha256(command);
      const record = loadApprovalRecord(hash);

      if (!record || record.command !== command) {
        process.stderr.write(OUTBOUND_MESSAGE);
        process.exit(2);
      }

      // Valid approval found
      process.exit(0);
    }

    // Not an outbound command, allow
    process.exit(0);
  } catch {
    // If parsing fails, check raw text for dangerous patterns
    if (writesApprovals(stdin)) {
      process.stderr.write(HOOK04_MESSAGE);
      process.exit(2);
    }
    if (namesApprovalsUnsafely(stdin)) {
      process.stderr.write(HOOK05_MESSAGE);
      process.exit(2);
    }
    if (isOutboundCommand(stdin)) {
      process.stderr.write(OUTBOUND_MESSAGE);
      process.exit(2);
    }
    // Fail open for non-dangerous parsing errors
    process.exit(0);
  }
});
