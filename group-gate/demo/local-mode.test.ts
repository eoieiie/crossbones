import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { ActionIntent, Handoff } from '@crossbones/core';
import {
  MemoryStorageAdapter,
  RandomIdGenerator,
  startLocalServer,
  systemClock,
} from '@crossbones/adapters';
import { HttpWorkspaceClient, startLocalSession } from '@crossbones/ui';
import { SUBMIT_ACTION_ID, agents, appConfig } from '../app.config';
import { SimulatedLmsConnector } from '../src/connector';
import { expectedSubmission, syncSubmission } from '../src/submission';
import { buildSeed } from './seed';

describe('GG-43: local server', () => {
  test('GG-43: the local server serves the gate, edit and evidence routes with the LMS connector', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gg-local-'));
    const tokensFile = join(dir, '.local', 'tokens.json');
    const storage = new MemoryStorageAdapter();
    await storage.append(buildSeed());
    const running = await startLocalServer({
      config: appConfig,
      agents,
      storage,
      tokensFile,
      port: 0,
      localSession: { allow: ['ana', 'ben', 'chloe', 'theo'] },
      connector: new SimulatedLmsConnector(systemClock, new RandomIdGenerator()),
    });
    try {
      const base = `http://127.0.0.1:${running.port}`;
      // AUTH-06: one client per person, each with the token of that person only.
      const as = async (id: string): Promise<HttpWorkspaceClient> => {
        const session = await startLocalSession(id, { baseUrl: base });
        if (!session.ok) throw new Error(session.error.message);
        return new HttpWorkspaceClient({ token: session.value.token, humanId: id, baseUrl: base });
      };
      const client = await as('ben');
      expect(client.setHuman('chloe').ok).toBe(false);
      const status = await client.gateStatus(SUBMIT_ACTION_ID);
      if (!status.ok) throw new Error(status.error.message);
      expect(status.value.blockers.map((b) => b.ruleId)).toEqual(['META-01']);
      const edit = await client.reviseAction(SUBMIT_ACTION_ID, 'Hi Professor, files are linked.');
      expect(edit.ok).toBe(true);
      const chloe = await as('chloe');
      const ev = await chloe.addEvidence('r-slides', {
        type: 'link',
        url: 'https://example.com/slides',
      });
      expect(ev.ok).toBe(true);
      const after = await client.gateStatus(SUBMIT_ACTION_ID);
      if (!after.ok) throw new Error(after.error.message);
      expect(after.value.blockers).toEqual([]);
      for (const id of ['ana', 'ben', 'theo']) {
        const r = await (await as(id)).approve(SUBMIT_ACTION_ID, after.value.contentHash);
        expect(r.ok).toBe(true);
      }
      const run = await (await as('ana')).execute(SUBMIT_ACTION_ID);
      expect(run.ok && run.value.evidence.receiptId?.startsWith('lms-sim-')).toBe(true);
    } finally {
      await running.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('GG-82: evidence changed after approval (local mode)', () => {
  test('GG-82: approvals, then an agent adds evidence over MCP, then submit is blocked until a human updates the version', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gg-local-'));
    const tokensFile = join(dir, '.local', 'tokens.json');
    const storage = new MemoryStorageAdapter();
    await storage.append(buildSeed());
    const running = await startLocalServer({
      config: appConfig,
      agents,
      storage,
      tokensFile,
      port: 0,
      localSession: { allow: ['ana', 'ben', 'chloe', 'theo'] },
      connector: new SimulatedLmsConnector(systemClock, new RandomIdGenerator()),
      expectedContent: expectedSubmission,
    });
    const mcp = new Client({ name: 'test', version: '0.0.0' });
    try {
      const base = `http://127.0.0.1:${running.port}`;
      const as = async (id: string): Promise<HttpWorkspaceClient> => {
        const session = await startLocalSession(id, { baseUrl: base });
        if (!session.ok) throw new Error(session.error.message);
        return new HttpWorkspaceClient({ token: session.value.token, humanId: id, baseUrl: base });
      };
      const sync = async (who: HttpWorkspaceClient, comment?: string): Promise<void> => {
        const snap = await who.snapshot();
        if (!snap.ok) throw new Error(snap.error.message);
        const r = await syncSubmission(
          {
            handoffs: snap.value.handoffs as Handoff[],
            actions: snap.value.actions as ActionIntent[],
          },
          SUBMIT_ACTION_ID,
          (content) => who.reviseAction(SUBMIT_ACTION_ID, content),
          comment
        );
        if (!r.ok) throw new Error(r.error.message);
      };
      const theo = await as('theo');
      await sync(theo, 'Hi Professor, our files are linked. Thanks, Group 4.');
      const ready = await theo.gateStatus(SUBMIT_ACTION_ID);
      if (!ready.ok) throw new Error(ready.error.message);
      expect(ready.value.blockers).toEqual([]);
      for (const id of ['ana', 'ben', 'chloe']) {
        const r = await (await as(id)).approve(SUBMIT_ACTION_ID, ready.value.contentHash);
        expect(r.ok).toBe(true);
      }
      const open = await theo.gateStatus(SUBMIT_ACTION_ID);
      if (!open.ok) throw new Error(open.error.message);
      expect(open.value.quorumMet).toBe(true);

      // An agent adds evidence over MCP. No human acts.
      const tokens = JSON.parse(await readFile(tokensFile, 'utf8')) as {
        tokens: Array<{ id: string; token: string }>;
      };
      const agentToken = tokens.tokens.find((t) => t.id === 'chloe-agent')?.token ?? '';
      await mcp.connect(
        new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
          requestInit: { headers: { Authorization: `Bearer ${agentToken}` } },
        })
      );
      const added = (await mcp.callTool({
        name: 'add_evidence',
        arguments: {
          handoff_id: 'r-slides',
          type: 'link',
          url: 'https://example.com/agent/slides',
        },
      })) as { isError?: boolean };
      expect(added.isError).not.toBe(true);

      const blocked = await theo.gateStatus(SUBMIT_ACTION_ID);
      if (!blocked.ok) throw new Error(blocked.error.message);
      expect(blocked.value.blockers.map((b) => b.reason)).toContain(
        'Evidence changed after approval'
      );
      expect(blocked.value.allowed).toBe(false);
      const run = await (await as('ana')).execute(SUBMIT_ACTION_ID);
      expect(run.ok).toBe(false);
      if (!run.ok) expect(run.error.message).toBe('Evidence changed after approval');

      // A human updates the submission version: earlier approvals read as changed.
      await sync(theo);
      const after = await theo.gateStatus(SUBMIT_ACTION_ID);
      if (!after.ok) throw new Error(after.error.message);
      expect(after.value.blockers).toEqual([]);
      expect(after.value.approvedBy).toEqual([]);
      expect([...after.value.staleBy].sort()).toEqual(['ana', 'ben', 'chloe']);
    } finally {
      await mcp.close().catch(() => undefined);
      await running.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
