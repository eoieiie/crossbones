import { createHash } from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  appendEvents,
  eventCompensatedEvent,
  projectState,
  redactLedgerFor,
  visibleStateFor,
} from './index';
import type { Hasher, LedgerEvent, LedgerEventDraft } from './index';

const hasher: Hasher = {
  hash: (d) => createHash('sha256').update(d).digest('hex'),
  fingerprint: (d) => createHash('sha256').update(d).digest('hex').slice(0, 8),
};

const rule = (owner: string, phrase: string): LedgerEventDraft => ({
  type: 'RuleLearned',
  timestamp: 1,
  actorId: owner,
  payload: { owner, recipient: 'other', phrase, time: 1 },
});
const withheld = (owner: string, sentence: string): LedgerEventDraft => ({
  type: 'PassageWithheld',
  timestamp: 2,
  actorId: owner,
  payload: { owner, recipient: 'other', sentence, phrase: 'p' },
});
const build = (d: LedgerEventDraft[]): LedgerEvent[] => {
  const r = appendEvents([], d, hasher);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe('PRIV-24, PRIV-25: visibility (core)', () => {
  const ledger = build([
    rule('mina', 'secret-phrase'),
    withheld('mina', 'secret sentence'),
    eventCompensatedEvent(0, 'removed', 3, 'mina'),
  ]);

  it('PRIV-24: state keeps only the viewer own withheld entries and rules', () => {
    const state = projectState(build([rule('mina', 'a'), rule('jun', 'b'), withheld('mina', 's')]));
    const jun = visibleStateFor(state, 'jun');
    expect(jun.withheld).toEqual([]);
    expect([...jun.disclosureRules.keys()]).toEqual(['jun']);
    const mina = visibleStateFor(state, 'mina');
    expect(mina.withheld).toHaveLength(1);
    expect([...mina.disclosureRules.keys()]).toEqual(['mina']);
  });

  it('PRIV-25: other viewers get empty redacted payloads and unchanged index, type, actor and hashes', () => {
    const seen = redactLedgerFor(ledger, 'jun');
    expect(seen).toHaveLength(ledger.length);
    seen.forEach((e, i) => {
      const o = ledger[i] as LedgerEvent;
      expect([e.type, e.timestamp, e.actorId, e.hash, e.previousHash]).toEqual([
        o.type,
        o.timestamp,
        o.actorId,
        o.hash,
        o.previousHash,
      ]);
      expect(e.payload).toEqual({});
      expect(e.redacted).toBe(true);
    });
    expect(redactLedgerFor(ledger, 'mina')).toEqual(ledger);
  });

  it('PROP-PRIV-24: for any history a non-owner view never contains the marker and the owner view does', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z]{6,12}$/),
        fc.constantFrom('mina', 'jun', 'ana'),
        fc.constantFrom('mina', 'jun', 'ana'),
        fc.boolean(),
        (word, owner, viewer, undone) => {
          const marker = `MK${word}`;
          const drafts = [rule(owner, marker), withheld(owner, `the ${marker} sentence`)];
          if (undone) drafts.push(eventCompensatedEvent(0, 'removed', 3, owner));
          const l = build(drafts);
          const state = JSON.stringify([
            ...visibleStateFor(projectState(l), viewer).withheld,
            ...[...visibleStateFor(projectState(l), viewer).disclosureRules.entries()],
          ]);
          const events = JSON.stringify(redactLedgerFor(l, viewer));
          const has = (t: string): boolean => t.includes(marker);
          return viewer === owner ? has(events) && has(state) : !has(state) && !has(events);
        }
      )
    );
  });
});
