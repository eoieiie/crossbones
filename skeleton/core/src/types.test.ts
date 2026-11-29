import { describe, expect, it } from 'vitest';
import {
  err,
  ok,
  type ActionIntent,
  type AppConfig,
  type ApprovalPolicy,
  type EventType,
  type Handoff,
  type LedgerEvent,
  type Override,
  type Result,
} from './index';

describe('CONFIG-01: core types compile and Result helpers work', () => {
  it('CONFIG-01: AppConfig, ApprovalPolicy and event types accept valid shapes', () => {
    const policies: ApprovalPolicy[] = [
      { type: 'requester' },
      { type: 'owner' },
      { type: 'list', principals: ['a'] },
      { type: 'quorum', k: 2, n: 3, requiredRole: 'lead' },
      { type: 'role', role: 'cofounder' },
    ];
    const config: AppConfig = {
      people: [{ id: 'a', name: 'A', role: 'cofounder', privateTopics: ['x'] }],
      actions: { send_email: policies[0] },
      metaLanguagePhrases: { english: [], korean: [], patterns: [] },
      piiDetection: {
        enableEmail: true,
        enablePhone: true,
        enableKoreanRRN: true,
        enableCreditCard: true,
        enableBankAccount: true,
      },
      contentSizeThreshold: 10000,
    };
    const types: EventType[] = ['HandoffCreated', 'PassageWithheld'];
    const event: LedgerEvent = {
      type: types[0],
      timestamp: 1,
      actorId: 'a',
      hash: 'h',
      previousHash: '',
      payload: {},
    };
    const intent: ActionIntent = {
      id: '1',
      actionType: 'send_email',
      content: 'c',
      contentHash: 'h',
      requesterId: 'a',
      status: 'pending',
      createdAt: 1,
    };
    const override: Override = {
      id: '1',
      ruleId: 'META-01',
      contentHash: 'h',
      reason: 'r',
      approverId: 'a',
      timestamp: 1,
    };
    const handoff: Pick<Handoff, 'state'> = { state: 'New' };
    expect(config.people).toHaveLength(1);
    expect([event, intent, override, handoff]).toHaveLength(4);
  });

  it('HAND-06: Result helpers build ok and error values with rule IDs', () => {
    const good: Result<number> = ok(1);
    const bad: Result<number> = err('HAND-06', 'bad', 'fix');
    expect(good).toEqual({ ok: true, value: 1 });
    expect(bad).toEqual({ ok: false, error: { ruleId: 'HAND-06', message: 'bad', hint: 'fix' } });
    expect(err('HAND-06', 'm')).toEqual({ ok: false, error: { ruleId: 'HAND-06', message: 'm' } });
  });
});
