import { describe, it, expect } from 'vitest';
import { spawnSync } from 'child_process';
import { join, dirname } from 'path';
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  existsSync,
  readFileSync,
} from 'fs';
import * as os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// __dirname = .kiro/scripts/__tests__  =>  dirname(__dirname) = .kiro/scripts
const scriptsDir = dirname(__dirname);
const script = join(scriptsDir, 'meta-check.mjs');

const SESSION_ID = 'sess_test-meta-check-00001';

type Env = Record<string, string | undefined>;

function makeEnv(sessionsDir: string): Env {
  return { ...process.env, KIRO_SESSIONS_DIR: sessionsDir };
}

/**
 * Creates a temporary directory to act as both the cwd and KIRO_SESSIONS_DIR,
 * writes a fake messages.jsonl under <sessionsDir>/<bucket>/<sessionId>/,
 * and returns paths for use in tests.
 */
function makeWorkspace(lastAssistantContent: string): {
  cwd: string;
  sessionsDir: string;
  sessionId: string;
} {
  const cwd = mkdtempSync(join(os.tmpdir(), 'cb-meta-'));
  // Use the same dir as sessionsDir — the script globs one level down
  const bucket = 'bucket0';
  const sessionDir = join(cwd, bucket, SESSION_ID);
  mkdirSync(sessionDir, { recursive: true });

  const userLine = JSON.stringify({
    id: 'u1',
    payload: { type: 'user', content: 'hello' },
  });
  const assistantLine = JSON.stringify({
    id: 'a1',
    payload: { type: 'assistant', content: lastAssistantContent },
  });
  writeFileSync(join(sessionDir, 'messages.jsonl'), userLine + '\n' + assistantLine + '\n');

  return { cwd, sessionsDir: cwd, sessionId: SESSION_ID };
}

function runScript(
  sessionId: string,
  cwd: string,
  env: Env
): { stdout: string; stderr: string; exitCode: number } {
  const event = JSON.stringify({ session_id: sessionId, cwd });
  const result = spawnSync('node', [script], {
    input: event,
    encoding: 'utf8',
    env: env as typeof process.env,
    cwd,
  });
  return {
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    exitCode: result.status ?? -1,
  };
}

describe('DEV-04: meta-check detects AI inner monologue in final messages', () => {
  it('DEV-04-01: a hit phrase prints the block decision', () => {
    const { cwd, sessionsDir, sessionId } = makeWorkspace(
      'As an AI, I think the best approach here is...'
    );
    const { stdout, exitCode } = runScript(sessionId, cwd, makeEnv(sessionsDir));
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.decision).toBe('block');
    expect(parsed.reason).toContain('DEV-04');
    expect(parsed.reason).toContain('as an ai');
  });

  it('DEV-04-02: "Let me know if you need anything else." does not block', () => {
    const { cwd, sessionsDir, sessionId } = makeWorkspace('Let me know if you need anything else.');
    const { stdout, exitCode } = runScript(sessionId, cwd, makeEnv(sessionsDir));
    expect(exitCode).toBe(0);
    expect(stdout).toBe('');
  });

  it('DEV-04-03: the third hit in the same session does not block and writes an escalation line', () => {
    const { cwd, sessionsDir, sessionId } = makeWorkspace(
      'The user wants me to explain this clearly.'
    );
    const env = makeEnv(sessionsDir);

    // First hit → block, counter becomes 1
    const r1 = runScript(sessionId, cwd, env);
    expect(JSON.parse(r1.stdout).decision).toBe('block');

    // Second hit → block, counter becomes 2
    const r2 = runScript(sessionId, cwd, env);
    expect(JSON.parse(r2.stdout).decision).toBe('block');

    // Third hit → no block, escalation written
    const r3 = runScript(sessionId, cwd, env);
    expect(r3.exitCode).toBe(0);
    expect(r3.stdout).toBe('');

    const escalationFile = join(cwd, '.local', 'hook-events', 'meta-escalations.jsonl');
    expect(existsSync(escalationFile)).toBe(true);
    const lines = readFileSync(escalationFile, 'utf8')
      .split('\n')
      .filter((l) => l.trim() !== '');
    expect(lines.length).toBeGreaterThanOrEqual(1);
    const entry = JSON.parse(lines[lines.length - 1]);
    expect(entry.session_id).toBe(sessionId);
    expect(entry.matched).toBeTruthy();
  });

  it('DEV-04-04: a missing transcript exits 0 with no output', () => {
    const cwd = mkdtempSync(join(os.tmpdir(), 'cb-meta-empty-'));
    // sessionsDir is an empty directory — no transcript present
    const env = makeEnv(cwd);
    const result = runScript('sess_nonexistent-0000', cwd, env);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('');
  });

  it("DEV-04-05: i've used …% pattern blocks", () => {
    const { cwd, sessionsDir, sessionId } = makeWorkspace("I've used 90% of the session limit.");
    const { stdout, exitCode } = runScript(sessionId, cwd, makeEnv(sessionsDir));
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.decision).toBe('block');
  });

  it('DEV-04-06: Korean inner monologue blocks', () => {
    const { cwd, sessionsDir, sessionId } = makeWorkspace('다음과 같이 작성했습니다.');
    const { stdout, exitCode } = runScript(sessionId, cwd, makeEnv(sessionsDir));
    expect(exitCode).toBe(0);
    const parsed = JSON.parse(stdout);
    expect(parsed.decision).toBe('block');
  });
});

describe('META-09: replay of docs/evidence/02 (block, rewrite still has the phrase, second block)', () => {
  it('META-09: a rewrite that still has the phrase is blocked a second time, then escalated', () => {
    const { cwd, sessionsDir, sessionId } = makeWorkspace(
      'As an AI agent, I checked 4 hook files in `.kiro/hooks/` (README.md, approval-gate.json).'
    );
    const env = makeEnv(sessionsDir);
    const file = join(sessionsDir, 'bucket0', sessionId, 'messages.jsonl');
    const line = (payload: Record<string, unknown>): string =>
      JSON.stringify({ id: String(Math.random()), payload }) + '\n';

    // Hook invocation 1: the first final message is blocked.
    expect(JSON.parse(runScript(sessionId, cwd, env).stdout).decision).toBe('block');

    // Kiro writes its own hook record and the rewrite, which still begins "As an AI agent".
    appendFileSync(
      file,
      line({ type: 'ContextualHookInvoked', name: 'meta-check', status: 'completed' }) +
        line({ type: 'session_metadata', key: 'creditSplit', value: {} }) +
        line({
          type: 'assistant',
          operationType: 'Say',
          content: 'As an AI agent, I checked 4 hook files in `.kiro/hooks/`.',
        }) +
        line({ type: 'session_metadata', key: 'contextUsage', value: {} })
    );

    // Hook invocation 2 (if the host runs it): blocked again, because count is 1 (< 2).
    expect(JSON.parse(runScript(sessionId, cwd, env).stdout).decision).toBe('block');
    // Hook invocation 3: escalated, not blocked.
    const third = runScript(sessionId, cwd, env);
    expect(third.stdout).toBe('');
    const count = readFileSync(
      join(cwd, '.local', 'hook-events', `meta-${sessionId}.count`),
      'utf8'
    );
    expect(count).toBe('2');
  });
});
