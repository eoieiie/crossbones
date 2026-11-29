import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  MemoryStorageAdapter,
  RandomIdGenerator,
  startLocalServer,
  systemClock,
} from '@crossbones/adapters';
import { HttpWorkspaceClient, startLocalSession } from '@crossbones/ui';
import { SUBMIT_ACTION_ID, agents, appConfig } from '../app.config';
import { SimulatedLmsConnector } from '../src/connector';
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
