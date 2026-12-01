// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ActivityFeed, toActivity, relativeTime, type ActivityItem } from './ActivityFeed';
import { type LedgerEvent } from '@crossbones/core';

afterEach(cleanup);

describe('ActivityFeed component (VIS-12)', () => {
  describe('toActivity', () => {
    it('VIS-12: converts person actors to their names', () => {
      const events: LedgerEvent[] = [
        {
          type: 'HandoffCreated',
          timestamp: 1000,
          actorId: 'alice',
          hash: 'h1',
          previousHash: 'p1',
          payload: {},
        },
      ];
      const names = { alice: 'Alice' };
      const result = toActivity(events, names);
      expect(result[0].who).toBe('Alice');
    });

    it('VIS-12: converts agent actors to "<Name>\'s AI"', () => {
      const events: LedgerEvent[] = [
        {
          type: 'HandoffAccepted',
          timestamp: 1000,
          actorId: 'jun-agent',
          hash: 'h1',
          previousHash: 'p1',
          payload: {},
        },
      ];
      const names = { jun: 'Jun' };
      const result = toActivity(events, names);
      expect(result[0].who).toBe("Jun's AI");
    });

    it('VIS-12: uses actorId when person not in names', () => {
      const events: LedgerEvent[] = [
        {
          type: 'HandoffCreated',
          timestamp: 1000,
          actorId: 'unknown',
          hash: 'h1',
          previousHash: 'p1',
          payload: {},
        },
      ];
      const names = {};
      const result = toActivity(events, names);
      expect(result[0].who).toBe('unknown');
    });

    it('VIS-12: excludes BodyPartServed and FingerprintVerified events', () => {
      const events: LedgerEvent[] = [
        {
          type: 'HandoffCreated',
          timestamp: 1000,
          actorId: 'alice',
          hash: 'h1',
          previousHash: 'p1',
          payload: {},
        },
        {
          type: 'BodyPartServed',
          timestamp: 2000,
          actorId: 'bob',
          hash: 'h2',
          previousHash: 'p2',
          payload: {},
        },
        {
          type: 'FingerprintVerified',
          timestamp: 3000,
          actorId: 'charlie',
          hash: 'h3',
          previousHash: 'p3',
          payload: {},
        },
      ];
      const names = { alice: 'Alice', bob: 'Bob', charlie: 'Charlie' };
      const result = toActivity(events, names);
      expect(result).toHaveLength(1);
      expect(result[0].what).toBe('sent');
    });

    it('VIS-12: returns events newest first', () => {
      const events: LedgerEvent[] = [
        {
          type: 'HandoffCreated',
          timestamp: 1000,
          actorId: 'alice',
          hash: 'h1',
          previousHash: 'p1',
          payload: {},
        },
        {
          type: 'HandoffAccepted',
          timestamp: 2000,
          actorId: 'bob',
          hash: 'h2',
          previousHash: 'p2',
          payload: {},
        },
      ];
      const names = { alice: 'Alice', bob: 'Bob' };
      const result = toActivity(events, names);
      expect(result[0].what).toBe('accepted');
      expect(result[1].what).toBe('sent');
    });
  });

  describe('relativeTime', () => {
    it('VIS-12: returns "now" for times under 60 seconds', () => {
      const now = 5000;
      expect(relativeTime(4999, now)).toBe('now');
      expect(relativeTime(4941, now)).toBe('now');
    });

    it('VIS-12: returns minutes "Nm"', () => {
      const now = 5000000;
      expect(relativeTime(5000000 - 60000, now)).toBe('1m');
      expect(relativeTime(5000000 - 300000, now)).toBe('5m');
    });

    it('VIS-12: returns hours "Nh"', () => {
      const now = 5000000;
      expect(relativeTime(5000000 - 3600000, now)).toBe('1h');
      expect(relativeTime(5000000 - 7200000, now)).toBe('2h');
    });

    it('VIS-12: returns days "Nd"', () => {
      const now = 5000000;
      expect(relativeTime(5000000 - 86400000, now)).toBe('1d');
      expect(relativeTime(5000000 - 172800000, now)).toBe('2d');
    });
  });

  describe('ActivityFeed component', () => {
    it('VIS-12: renders activity items as ordered list', () => {
      const items: ActivityItem[] = [
        { id: 'a1', who: 'Alice', what: 'Handoff sent', at: 1000 },
        { id: 'a2', who: "Bob's AI", what: 'Handoff accepted', at: 2000 },
      ];
      const { container } = render(<ActivityFeed items={items} now={3000} />);
      expect(container.querySelector('ol.cb-activity')).toBeTruthy();
    });

    it('VIS-12: renders one line per item with who, what, and time', () => {
      const items: ActivityItem[] = [
        { id: 'a1', who: 'Alice', what: 'Handoff sent', at: 1000 },
        { id: 'a2', who: "Bob's AI", what: 'Handoff accepted', at: 2000 },
      ];
      render(<ActivityFeed items={items} now={3000} />);
      const lines = screen.getAllByRole('listitem');
      expect(lines).toHaveLength(2);
      expect(screen.getByText('Alice')).toBeTruthy();
      expect(screen.getByText("Bob's AI")).toBeTruthy();
      expect(screen.getByText('Handoff sent')).toBeTruthy();
      expect(screen.getByText('Handoff accepted')).toBeTruthy();
    });

    it('VIS-12: respects limit parameter', () => {
      const items: ActivityItem[] = Array.from({ length: 15 }, (_, i) => ({
        id: `a${i}`,
        who: `User${i}`,
        what: `Event ${i}`,
        at: 1000 + i * 100,
      }));
      const { container } = render(<ActivityFeed items={items} now={5000} limit={5} />);
      const lines = container.querySelectorAll('li');
      expect(lines).toHaveLength(5);
    });

    it('VIS-12: defaults to limit of 8', () => {
      const items: ActivityItem[] = Array.from({ length: 15 }, (_, i) => ({
        id: `a${i}`,
        who: `User${i}`,
        what: `Event ${i}`,
        at: 1000 + i * 100,
      }));
      const { container } = render(<ActivityFeed items={items} now={5000} />);
      const lines = container.querySelectorAll('li');
      expect(lines).toHaveLength(8);
    });

    it('VIS-12: renders time element', () => {
      const items: ActivityItem[] = [{ id: 'a1', who: 'Alice', what: 'Handoff sent', at: 1000 }];
      const { container } = render(<ActivityFeed items={items} now={3000} />);
      const timeElem = container.querySelector('time');
      expect(timeElem).toBeTruthy();
      expect(timeElem?.textContent).toMatch(/^(now|\d+[mhd])$/);
    });
  });

  describe('VIS-12: activity lines name their object', () => {
    const ev = (type: string, actorId: string, payload: unknown, n: number) =>
      ({ type, actorId, payload, timestamp: n, hash: 'h' + n, previousHash: '' }) as never;
    it('VIS-12: an approval names the action and two events for one approval show once', () => {
      const items = toActivity(
        [
          ev('ApprovalCreated', 'mina', { subjectId: 'a1' }, 1),
          ev('ActionApproved', 'mina', { actionId: 'a1' }, 2),
        ],
        { mina: 'Mina' },
        { a1: 'Email to Dana' }
      );
      expect(items.map((x) => `${x.who} ${x.what}`)).toEqual(['Mina approved Email to Dana']);
    });
  });

  describe('VIS-12: only events that arrive together merge', () => {
    const ev = (type: string, actorId: string, n: number) =>
      ({ type, actorId, payload: {}, timestamp: n, hash: 'h' + n, previousHash: '' }) as never;
    it('VIS-12: two rules learned hours apart stay two lines', () => {
      const items = toActivity([ev('RuleLearned', 'jun', 0), ev('RuleLearned', 'jun', 7_200_000)], {
        jun: 'Jun',
      });
      expect(items).toHaveLength(2);
    });
  });
});
