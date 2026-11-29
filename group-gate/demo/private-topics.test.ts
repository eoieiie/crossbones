import { describe, expect, test } from 'vitest';
import { detectPrivateTopics } from '@crossbones/core';
import { MemoryStorageAdapter, Workspace, type Identity } from '@crossbones/adapters/browser';
import { appConfig, privateTopics } from '../app.config';

const anaAgent: Identity = { id: 'ana-agent', type: 'agent', principalId: 'ana' };

async function send(body: string): Promise<{ ok: boolean; ruleId?: string }> {
  const ws = await Workspace.open({ config: appConfig, storage: new MemoryStorageAdapter() });
  const r = await ws.sendHandoff(anaAgent, { to: 'ben', summary: 'Contact list', body });
  return r.ok ? { ok: true } : { ok: false, ruleId: r.error.ruleId };
}

describe('GG-84: Group Gate private topics match plural forms', () => {
  test('GG-84: the topic "phone number" matches "phone numbers" in the core guard', () => {
    expect(privateTopics).toContain('phone number');
    for (const text of ['Her phone numbers', 'her Phone Numbers.', 'the phone number']) {
      expect(detectPrivateTopics(text, privateTopics).passed, text).toBe(false);
    }
    expect(detectPrivateTopics('phone numbering plan', privateTopics).passed).toBe(true);
  });

  test('GG-84: a handoff that mentions "phone numbers" is held back for the topic owner', async () => {
    expect(await send('Please collect the phone numbers of the group')).toEqual({
      ok: false,
      ruleId: 'PRIV-11',
    });
    expect(await send('Please collect the phone number of the group')).toEqual({
      ok: false,
      ruleId: 'PRIV-11',
    });
  });

  test('GG-84: "home address" and "student ID" plurals match, other words do not', () => {
    expect(detectPrivateTopics('Their home addresses', privateTopics).passed).toBe(false);
    expect(detectPrivateTopics('All student IDs', privateTopics).passed).toBe(false);
    expect(detectPrivateTopics('Our addressing scheme', privateTopics).passed).toBe(true);
  });

  test('GG-84: a handoff without a private topic is delivered', async () => {
    expect((await send('Please collect the slides')).ok).toBe(true);
  });
});
