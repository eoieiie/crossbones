import { stat, readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { parseJSONL, verifyChain, type LedgerEvent } from '@crossbones/core';
import { sha256Hasher } from './hasher';
import { api, startFixture, type Fixture } from './test-support';

let f: Fixture;
beforeAll(async () => {
  f = await startFixture();
});
afterAll(async () => {
  await f.close();
});

const sendAsAlice = async (body: string, summary = 'Task'): Promise<string> => {
  const r = await api(f, 'alice', 'POST', '/api/handoffs', { to: 'bob', summary, body });
  expect(r.status).toBe(201);
  return r.json.id as string;
};

describe('HTTP API', () => {
  test('HTTP-01: API binds to 127.0.0.1', async () => {
    const addr = f.base.replace('http://', '').split(':')[0];
    expect(addr).toBe('127.0.0.1');
    // A request with a foreign Host header is refused (DNS rebinding guard).
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(
        { host: '127.0.0.1', port: f.port, path: '/api/state', headers: { host: 'evil.example' } },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        }
      );
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });

  test('AUTH-01: tokens file has mode 600 and holds one token per agent and human', async () => {
    const s = await stat(f.tokensFile);
    expect(s.mode & 0o777).toBe(0o600);
    const file = JSON.parse(await readFile(f.tokensFile, 'utf8')) as {
      tokens: Array<{ id: string; type: string; principalId: string }>;
    };
    expect(file.tokens.map((t) => `${t.id}:${t.type}:${t.principalId}`).sort()).toEqual([
      'alice-agent:agent:alice',
      'alice:human:alice',
      'bob-agent:agent:bob',
      'bob:human:bob',
    ]);
    expect(new Set(f.tokens.values()).size).toBe(4);
  });

  test('HTTP-08: API authenticates with bearer token', async () => {
    expect((await api(f, null, 'GET', '/api/state')).status).toBe(401);
    expect((await api(f, null, 'GET', '/api/state', undefined, 'wrong')).status).toBe(401);
    expect((await api(f, 'alice', 'GET', '/api/state')).status).toBe(200);
  });

  test('AUTH-05: protected endpoints require token', async () => {
    for (const [m, p] of [
      ['GET', '/api/handoffs'],
      ['POST', '/api/handoffs'],
      ['POST', '/api/approvals'],
      ['GET', '/api/ledger'],
      ['POST', '/api/ledger/verify'],
      ['POST', '/api/undo'],
    ] as const) {
      expect((await api(f, null, m, p, m === 'GET' ? undefined : {})).status).toBe(401);
    }
    // An agent token is valid but the state and ledger endpoints are human-only.
    const r = await api(f, 'alice-agent', 'GET', '/api/state');
    expect(r.status).toBe(400);
    expect(r.json.ruleId).toBe('AUTH-05');
  });

  test('HTTP-02: workspace state queries', async () => {
    await sendAsAlice('state query body');
    const r = await api(f, 'bob', 'GET', '/api/state');
    expect(r.status).toBe(200);
    expect(r.json.readOnly).toBe(false);
    expect((r.json.handoffs as unknown[]).length).toBeGreaterThan(0);
    expect(r.json.people).toEqual([
      { id: 'alice', name: 'Alice', role: 'founder' },
      { id: 'bob', name: 'Bob', role: 'founder' },
    ]);
  });

  test('HTTP-03: handoff operations', async () => {
    const id = await sendAsAlice('Prepare the investor update', 'Update');
    const list = await api(f, 'bob', 'GET', '/api/handoffs');
    const row = (list.json as unknown as Array<Record<string, unknown>>).find((h) => h.id === id);
    expect(row?.summary).toBe('Update');
    expect(row).not.toHaveProperty('body');
    expect(row).not.toHaveProperty('fingerprint');

    const detail = await api(f, 'bob', 'GET', `/api/handoffs/${id}`);
    expect(detail.json.body).toBe('Prepare the investor update');
    expect(detail.json.fingerprint).toMatch(/^[0-9a-f]{8}$/); // humans may see it (requirement 2.4)
    const fp = detail.json.fingerprint as string;

    const bad = await api(f, 'bob', 'POST', `/api/handoffs/${id}/accept`, {
      fingerprint: 'zzzzzzzz',
    });
    expect(bad.status).toBe(400);
    expect(bad.json.ruleId).toBe('TEXT-08');
    expect(bad.text).not.toContain(fp);

    expect(
      (await api(f, 'bob', 'POST', `/api/handoffs/${id}/accept`, { fingerprint: fp })).status
    ).toBe(200);
    const noEvidence = await api(f, 'bob', 'POST', `/api/handoffs/${id}/complete`, {});
    expect(noEvidence.json.ruleId).toBe('EVID-01');
    const ev = await api(f, 'bob', 'POST', `/api/handoffs/${id}/evidence`, {
      type: 'link',
      url: 'https://example.com/update',
    });
    expect(ev.status).toBe(200);
    const done = await api(f, 'bob', 'POST', `/api/handoffs/${id}/complete`, {});
    expect(done.status).toBe(200);
    expect(done.json.state).toBe('Done');

    const declined = await sendAsAlice('Decline me');
    expect((await api(f, 'bob', 'POST', `/api/handoffs/${declined}/decline`, {})).json.state).toBe(
      'Declined'
    );
    // A third party view: alice cannot accept her own handoff.
    const own = await sendAsAlice('Mine');
    expect((await api(f, 'alice', 'POST', `/api/handoffs/${own}/decline`, {})).json.ruleId).toBe(
      'HAND-06'
    );
  });

  test('HTTP-04: approval operations', async () => {
    const action = await api(f, 'alice', 'POST', '/api/actions', {
      actionType: 'send_email',
      content: 'Weekly update to investors',
    });
    expect(action.status).toBe(201);
    const actionId = action.json.id as string;
    const hash = action.json.contentHash as string;

    const byAgent = await api(f, 'alice-agent', 'POST', '/api/approvals', {
      subjectId: actionId,
      subjectHash: hash,
    });
    expect(byAgent.status).toBe(400);
    expect(byAgent.json.ruleId).toBe('APPR-04');

    const stale = await api(f, 'alice', 'POST', '/api/approvals', {
      subjectId: actionId,
      subjectHash: 'f'.repeat(64),
    });
    expect(stale.json.ruleId).toBe('APPR-07');
    const missing = await api(f, 'alice', 'POST', '/api/approvals', { subjectId: actionId });
    expect(missing.json.ruleId).toBe('APPR-06');

    const ok = await api(f, 'alice', 'POST', '/api/approvals', {
      subjectId: actionId,
      subjectHash: hash,
    });
    expect(ok.status).toBe(201);
    expect(ok.json.approverId).toBe('alice');
    expect(ok.json.subjectHash).toBe(hash);
    const list = await api(f, 'alice', 'GET', '/api/approvals');
    expect((list.json as unknown as unknown[]).length).toBeGreaterThan(0);

    // Reject blocks an action.
    const other = await api(f, 'alice', 'POST', '/api/actions', {
      actionType: 'send_email',
      content: 'Reject me',
    });
    const rej = await api(f, 'alice', 'POST', '/api/approvals/reject', {
      subjectId: other.json.id,
      reason: 'no',
    });
    expect(rej.json.result).toBe('rejected');
    expect(
      (await api(f, 'alice-agent', 'POST', '/api/approvals/reject', { subjectId: other.json.id }))
        .json.ruleId
    ).toBe('APPR-04');
  });

  test('HTTP-05: action operations', async () => {
    const action = await api(f, 'alice', 'POST', '/api/actions', {
      actionType: 'send_email',
      content: 'Ship it',
    });
    const id = action.json.id as string;
    const early = await api(f, 'alice', 'POST', `/api/actions/${id}/execute`);
    expect(early.status).toBe(400);
    expect(early.json.ruleId).toBe('GATE-01');
    expect(
      (await api(f, 'alice', 'POST', '/api/actions', { actionType: 'nope', content: 'x' })).json
        .ruleId
    ).toBe('POLICY-07');

    // bob is not the owner: his approval does not satisfy the owner policy.
    await api(f, 'bob', 'POST', '/api/approvals', {
      subjectId: id,
      subjectHash: action.json.contentHash,
    });
    expect((await api(f, 'alice', 'POST', `/api/actions/${id}/execute`)).json.ruleId).toBe(
      'GATE-03'
    );

    await api(f, 'alice', 'POST', '/api/approvals', {
      subjectId: id,
      subjectHash: action.json.contentHash,
    });
    expect((await api(f, 'alice-agent', 'POST', `/api/actions/${id}/execute`)).json.ruleId).toBe(
      'APPR-04'
    );
    const run = await api(f, 'alice', 'POST', `/api/actions/${id}/execute`);
    expect(run.status).toBe(200);
    expect((run.json.evidence as Record<string, unknown>).type).toBe('connector_receipt');
    expect((run.json.action as Record<string, unknown>).status).toBe('executed');
    expect((await api(f, 'alice', 'POST', `/api/actions/${id}/execute`)).json.ruleId).toBe(
      'GATE-05'
    );
    const all = await api(f, 'alice', 'GET', '/api/actions');
    expect(
      (all.json as unknown as Array<Record<string, unknown>>).some(
        (a) => a.id === id && a.status === 'executed'
      )
    ).toBe(true);
  });

  test('HTTP-06: ledger export and verify', async () => {
    const res = await api(f, 'alice', 'GET', '/api/ledger');
    expect(res.status).toBe(200);
    const parsed = parseJSONL(res.text);
    expect(parsed.ok).toBe(true);
    const events = (parsed.ok ? parsed.value : []) as LedgerEvent[];
    expect(events.length).toBeGreaterThan(5);
    expect(verifyChain(events, sha256Hasher)).toEqual({ ok: true, value: null });
    const v = await api(f, 'bob', 'POST', '/api/ledger/verify');
    expect(v.json.valid).toBe(true);
    expect(v.json.length).toBe(events.length);
    expect(f.storage).toBeDefined();
    expect((await f.storage.exportLedger()).trim().split('\n').length).toBe(events.length);
  });

  test('HTTP-07: violations return 400 with rule ID', async () => {
    const badJson = await api(f, 'alice', 'POST', '/api/handoffs', '{nope');
    expect(badJson.status).toBe(400);
    expect(badJson.json.ruleId).toBe('PARSE-02');
    const noBody = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 's',
      body: '',
    });
    expect(noBody.status).toBe(400);
    expect(noBody.json.ruleId).toBe('HAND-01');
    expect(typeof noBody.json.reason).toBe('string');
    const claim = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 's',
      body: 'The work is done and completed.',
    });
    expect(claim.status).toBe(400);
    expect(String(claim.json.ruleId)).toMatch(/^CLAIM-/);
    const meta = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 's',
      body: 'As an AI, I wrote this.',
    });
    expect(String(meta.json.ruleId)).toMatch(/^META-/);
    const priv = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 's',
      body: 'About the travel plans.',
    });
    expect(priv.json.ruleId).toBe('PRIV-11');
  });

  test('PRIV-14: a human override with a reason lets a PII hit through for that content only', async () => {
    const body = 'Contact me at jane@example.com';
    const blocked = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 's',
      body,
    });
    expect(blocked.status).toBe(400);
    const ruleId = blocked.json.ruleId as string;
    expect(ruleId).toMatch(/^PRIV-/);
    const hash = sha256Hasher.hash(body);
    const noReason = await api(f, 'alice', 'POST', '/api/overrides', {
      ruleId,
      contentHash: hash,
      reason: ' ',
    });
    expect(noReason.json.ruleId).toBe('PRIV-14');
    expect(
      (
        await api(f, 'alice-agent', 'POST', '/api/overrides', {
          ruleId,
          contentHash: hash,
          reason: 'ok',
        })
      ).json.ruleId
    ).toBe('APPR-04');
    expect(
      (
        await api(f, 'alice', 'POST', '/api/overrides', {
          ruleId,
          contentHash: hash,
          reason: 'Public address',
        })
      ).status
    ).toBe(201);
    expect(
      (await api(f, 'alice', 'POST', '/api/handoffs', { to: 'bob', summary: 's', body })).status
    ).toBe(201);
    const changed = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 's',
      body: `${body} again`,
    });
    expect(changed.status).toBe(400);
  });

  test('PRIV-22: only the owner adds or removes disclosure rules; later deliveries withhold', async () => {
    const rule = { owner: 'alice', recipient: 'bob', phrase: 'our runway is short' };
    expect((await api(f, 'bob', 'POST', '/api/disclosure-rules', rule)).json.ruleId).toBe(
      'PRIV-22'
    );
    expect((await api(f, 'alice-agent', 'POST', '/api/disclosure-rules', rule)).json.ruleId).toBe(
      'PRIV-22'
    );
    expect((await api(f, 'bob', 'DELETE', '/api/disclosure-rules', rule)).json.ruleId).toBe(
      'PRIV-22'
    );
    expect((await api(f, 'alice', 'POST', '/api/disclosure-rules', rule)).status).toBe(201);

    const id = await sendAsAlice('Hello Bob. Our runway is short. See the deck.');
    const detail = await api(f, 'bob', 'GET', `/api/handoffs/${id}`);
    expect(String(detail.json.body)).not.toContain('runway');
    expect(String(detail.json.body)).toContain('See the deck');
    const state = await api(f, 'alice', 'GET', '/api/state');
    expect((state.json.withheld as unknown[]).length).toBe(1);

    expect((await api(f, 'alice', 'DELETE', '/api/disclosure-rules', rule)).status).toBe(200);
    const id2 = await sendAsAlice('Again: our runway is short.');
    expect(String((await api(f, 'bob', 'GET', `/api/handoffs/${id2}`)).json.body)).toContain(
      'runway'
    );
    expect((await api(f, 'alice', 'DELETE', '/api/disclosure-rules', rule)).json.ruleId).toBe(
      'PRIV-20'
    );
  });

  test('HAND-10: undo appends a compensating event and needs a reason', async () => {
    const id = await sendAsAlice('Undo me');
    const exported = parseJSONL((await api(f, 'alice', 'GET', '/api/ledger')).text);
    const events = exported.ok ? exported.value : [];
    const index = events.findIndex(
      (e) => e.type === 'HandoffCreated' && (e.payload as { id: string }).id === id
    );
    expect(
      (await api(f, 'alice', 'POST', '/api/undo', { targetIndex: index, reason: '' })).json.ruleId
    ).toBe('HAND-10');
    expect(
      (await api(f, 'alice-agent', 'POST', '/api/undo', { targetIndex: index, reason: 'x' })).json
        .ruleId
    ).toBe('APPR-04');
    expect(
      (
        await api(f, 'alice', 'POST', '/api/undo', {
          targetIndex: index,
          reason: 'Sent by mistake',
        })
      ).status
    ).toBe(200);
    expect((await api(f, 'bob', 'GET', `/api/handoffs/${id}`)).json.ruleId).toBe('HAND-06');
    const after = parseJSONL((await api(f, 'alice', 'GET', '/api/ledger')).text);
    expect(after.ok && after.value.length).toBe(events.length + 1);
    expect(after.ok && after.value[index]).toEqual(events[index]);
  });

  test('TEXT-05: a REST read of a 3-part handoff has no fingerprint field and the trailer only in part 3', async () => {
    const body = 'abcdefghij'.repeat(10);
    const id = await sendAsAlice(body);
    const fp = sha256Hasher.fingerprint(body);
    const parts = [] as Array<Record<string, unknown>>;
    for (const n of [1, 2, 3]) {
      const r = await api(f, 'bob-agent', 'GET', `/api/handoffs/${id}?part=${n}`);
      expect(r.status).toBe(200);
      expect(r.json).not.toHaveProperty('fingerprint');
      parts.push(r.json);
    }
    expect(parts.map((p) => p.totalParts)).toEqual([3, 3, 3]);
    expect(String(parts[0]?.text)).not.toContain(fp);
    expect(String(parts[1]?.text)).not.toContain(fp);
    expect(String(parts[2]?.text).endsWith(`\nFingerprint: ${fp}`)).toBe(true);
    expect((await api(f, 'bob-agent', 'GET', `/api/handoffs/${id}?part=4`)).json.ruleId).toBe(
      'TEXT-05'
    );
    // Wrong attempt after reading only part 1, then the ledger shows matched:false without a fingerprint.
    const wrong = await api(f, 'bob-agent', 'POST', `/api/handoffs/${id}/accept`, {
      fingerprint: 'deadbeef',
    });
    expect(wrong.json.ruleId).toBe('TEXT-08');
    expect(wrong.text).not.toContain(fp);
    const ledger = (await api(f, 'bob', 'GET', '/api/ledger')).text;
    const attempts = ledger.split('\n').filter((l) => l.includes('FingerprintVerified'));
    expect(attempts.length).toBeGreaterThan(0);
    expect(attempts[attempts.length - 1]).toContain('"matched":false');
    expect(attempts[attempts.length - 1]).not.toContain(fp);
    expect(
      (await api(f, 'bob-agent', 'POST', `/api/handoffs/${id}/accept`, { fingerprint: fp })).status
    ).toBe(200);
  });
});

describe('PRIV-24, PRIV-25, HTTP-09: the server filters withheld text per viewer', () => {
  const MARKER = 'zebra-marker-77';
  const setup = async (): Promise<void> => {
    await api(f, 'alice', 'POST', '/api/disclosure-rules', {
      owner: 'alice',
      recipient: 'bob',
      phrase: MARKER,
    });
    const r = await api(f, 'alice', 'POST', '/api/handoffs', {
      to: 'bob',
      summary: 'Plan',
      body: `Hello Bob. The ${MARKER} plan is private. See the deck.`,
    });
    expect(r.status).toBe(201);
  };

  test('PRIV-24: state for a recipient has no withheld entries or rules of the owner', async () => {
    await setup();
    const owner = await api(f, 'alice', 'GET', '/api/state');
    expect(owner.text).toContain(MARKER);
    const viewer = await api(f, 'bob', 'GET', '/api/state');
    expect(viewer.status).toBe(200);
    expect(viewer.text).not.toContain(MARKER);
    expect(viewer.json.withheld).toEqual([]);
    expect(viewer.json.disclosureRules).toEqual([]);
    const alt = await api(f, 'bob', 'GET', '/api/workspace/state');
    expect(alt.text).not.toContain(MARKER);
  });

  test('PRIV-25: ledger for a recipient has redacted PassageWithheld and RuleLearned payloads', async () => {
    await setup();
    const owner = await api(f, 'alice', 'GET', '/api/ledger');
    expect(owner.text).toContain(MARKER);
    const viewer = await api(f, 'bob', 'GET', '/api/ledger');
    expect(viewer.text).not.toContain(MARKER);
    const lines = viewer.text
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Record<string, unknown>);
    const redacted = lines.filter((e) => e.type === 'PassageWithheld' || e.type === 'RuleLearned');
    expect(redacted.length).toBeGreaterThan(0);
    for (const e of redacted) {
      expect(e.payload).toEqual({});
      expect(e.redacted).toBe(true);
    }
  });

  test('HTTP-09: ledger verify reports the same result for every viewer', async () => {
    await setup();
    const a = await api(f, 'alice', 'GET', '/api/ledger/verify');
    const b = await api(f, 'bob', 'GET', '/api/ledger/verify');
    expect(a.json.valid).toBe(true);
    expect(b.json).toEqual(a.json);
    const ownerLines = (await api(f, 'alice', 'GET', '/api/ledger')).text
      .split('\n')
      .filter(Boolean);
    const viewerLines = (await api(f, 'bob', 'GET', '/api/ledger')).text
      .split('\n')
      .filter(Boolean);
    expect(viewerLines.length).toBe(a.json.length);
    expect(viewerLines.length).toBe(ownerLines.length);
    ownerLines.forEach((line, i) => {
      const o = JSON.parse(line) as Record<string, unknown>;
      const v = JSON.parse(viewerLines[i] as string) as Record<string, unknown>;
      for (const k of ['type', 'timestamp', 'actorId', 'hash', 'previousHash']) {
        expect(v[k]).toEqual(o[k]);
      }
      if (v.type === 'PassageWithheld') expect(v.payload).toEqual({});
    });
  });
});
