// meta-check.mjs
// Triggered on Stop. Reads the last assistant message from the session
// transcript and blocks if it contains AI inner monologue phrases.
// Allows at most 2 blocks per session; after that, escalates and exits 0.

import { readFileSync, writeFileSync, mkdirSync, appendFileSync, existsSync } from 'fs';
import { join } from 'path';
import * as os from 'os';

// Inner-monologue patterns (case-insensitive).
// 'let me know' must NOT match, so it is explicitly excluded from 'let me'.
const MONOLOGUE_PHRASES = [
  'as an ai',
  'as a language model',
  'let me think',
  'the user wants',
  'the user asked',
  '<thinking>',
  'session limit',
  'context window',
  'note to self',
  '세션 제한',
  '사용자가 원하는',
  '다음과 같이 작성했습니다',
];

// "i've used" followed by a percent sign within 20 characters
const PERCENT_PATTERN = /i've used.{0,20}%/i;

function findMonologue(text) {
  const lower = text.toLowerCase();
  for (const phrase of MONOLOGUE_PHRASES) {
    if (lower.includes(phrase)) {
      return phrase;
    }
  }
  if (PERCENT_PATTERN.test(text)) {
    return "i've used …%";
  }
  return null;
}

function findTranscript(sessionsBase, sessionId) {
  if (!existsSync(sessionsBase)) return null;
  let buckets;
  try {
    buckets = readdirSync(sessionsBase);
  } catch {
    return null;
  }
  for (const bucket of buckets) {
    const candidate = join(sessionsBase, bucket, sessionId, 'messages.jsonl');
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

// readdirSync polyfill (not imported at top to keep imports clean)
import { readdirSync } from 'fs';

let stdin = '';
process.stdin.on('data', (chunk) => {
  stdin += chunk;
});
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(stdin.trim());
    const sessionId = event.session_id;
    const cwd = event.cwd || process.cwd();

    if (!sessionId) {
      process.exit(0);
    }

    const sessionsBase = process.env.KIRO_SESSIONS_DIR || join(os.homedir(), '.kiro', 'sessions');
    const transcriptPath = findTranscript(sessionsBase, sessionId);

    if (!transcriptPath) {
      process.exit(0);
    }

    // Read transcript and find the last assistant message
    let raw;
    try {
      raw = readFileSync(transcriptPath, 'utf8');
    } catch {
      process.exit(0);
    }

    const lines = raw.split('\n').filter((l) => l.trim() !== '');
    let lastAssistant = null;
    for (let i = lines.length - 1; i >= 0; i--) {
      let msg;
      try {
        msg = JSON.parse(lines[i]);
      } catch {
        continue;
      }
      if (msg?.payload?.type === 'assistant') {
        lastAssistant = msg;
        break;
      }
    }

    if (!lastAssistant) {
      process.exit(0);
    }

    const content =
      typeof lastAssistant.payload.content === 'string'
        ? lastAssistant.payload.content
        : JSON.stringify(lastAssistant.payload.content);

    const hit = findMonologue(content);
    if (!hit) {
      process.exit(0);
    }

    // Check and increment the rewrite counter
    const eventsDir = join(cwd, '.local', 'hook-events');
    mkdirSync(eventsDir, { recursive: true });
    const counterFile = join(eventsDir, `meta-${sessionId}.count`);

    let count = 0;
    if (existsSync(counterFile)) {
      try {
        count = parseInt(readFileSync(counterFile, 'utf8').trim(), 10) || 0;
      } catch {
        count = 0;
      }
    }

    if (count >= 2) {
      // Escalate instead of blocking
      const escalationFile = join(eventsDir, 'meta-escalations.jsonl');
      const entry = JSON.stringify({
        session_id: sessionId,
        matched: hit,
        timestamp: new Date().toISOString(),
      });
      appendFileSync(escalationFile, entry + '\n');
      process.exit(0);
    }

    // Increment counter and block
    writeFileSync(counterFile, String(count + 1));
    process.stdout.write(
      JSON.stringify({
        decision: 'block',
        reason: `DEV-04: your final message contains inner monologue (${hit}). Rewrite the final message without meta sentences.`,
      })
    );
    process.exit(0);
  } catch {
    process.exit(0);
  }
});
