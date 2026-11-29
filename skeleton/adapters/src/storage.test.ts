import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import {
  appendEvents,
  createHandoff,
  handoffAcceptedEvent,
  handoffCreatedEvent,
  verifyChain,
  type LedgerEvent,
} from '@crossbones/core';
import { sha256Hasher } from './hasher';
import { JSONLAdapter } from './storage/jsonl';
import { LocalStorageAdapter, type KeyValueStorage } from './storage/local-storage';
import { MemoryStorageAdapter } from './storage/memory';
import type { LedgerStorage } from './storage/ledger-storage';

function sampleLedger(): LedgerEvent[] {
  const body = 'Draft the pitch deck';
  const h = createHandoff('h1', 'alice', 'bob', 'Deck', body, sha256Hasher.hash(body), 10);
  if (!h.ok) throw new Error('setup');
  const r = appendEvents(
    [],
    [
      handoffCreatedEvent(h.value, 'alice'),
      handoffAcceptedEvent('h1', h.value.fingerprint, 20, 'bob'),
    ],
    sha256Hasher
  );
  if (!r.ok) throw new Error('setup');
  return r.value;
}

class StubLocalStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

async function roundTrip(store: LedgerStorage, ledger: LedgerEvent[]): Promise<void> {
  await store.append(ledger.slice(0, 1));
  await store.append(ledger.slice(1));
  const state = await store.load();
  expect(state.readOnly).toBe(false);
  expect(state.handoffs.get('h1')?.state).toBe('Accepted');
  const events = await store.loadEvents();
  expect(events.ok && events.value).toEqual(ledger);
}

const dirs: string[] = [];
afterAll(async () => {
  await Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true })));
});

describe('storage adapters', () => {
  test('STOR-02: memory adapter stores in-memory', async () => {
    const a = new MemoryStorageAdapter();
    expect((await a.load()).handoffs.size).toBe(0);
    await roundTrip(a, sampleLedger());
    // A second adapter does not see the first one's data.
    expect((await new MemoryStorageAdapter().load()).handoffs.size).toBe(0);
  });

  test('STOR-03: localStorage adapter persists', async () => {
    const stub = new StubLocalStorage();
    await roundTrip(new LocalStorageAdapter(stub), sampleLedger());
    // "Reload the page": a new adapter over the same storage sees the ledger.
    const reloaded = await new LocalStorageAdapter(stub).load();
    expect(reloaded.handoffs.get('h1')?.state).toBe('Accepted');
  });

  test('STOR-04: JSONL adapter stores one event per line', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cb-jsonl-'));
    dirs.push(dir);
    const file = join(dir, 'nested', 'ledger.jsonl');
    const ledger = sampleLedger();
    const a = new JSONLAdapter(file);
    await a.append(ledger);
    const lines = (await readFile(file, 'utf8')).split('\n').filter((l) => l !== '');
    expect(lines).toHaveLength(ledger.length);
    for (const l of lines) expect(() => JSON.parse(l)).not.toThrow();
  });

  test('STOR-05: save serializes events', async () => {
    const stub = new StubLocalStorage();
    const a = new LocalStorageAdapter(stub);
    const ledger = sampleLedger();
    a.queue(ledger);
    expect(stub.data.size).toBe(0);
    await a.save();
    const text = stub.data.get('crossbones.ledger') ?? '';
    expect(text.endsWith('\n')).toBe(true);
    expect(
      text
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l).hash)
    ).toEqual(ledger.map((e) => e.hash));
    await a.save();
    expect(stub.data.get('crossbones.ledger')).toBe(text);
  });

  test('STOR-05: a failed append is not kept in the queue, so a retry stores the events once', async () => {
    const ledger = sampleLedger();
    let fail = true;
    const kv: KeyValueStorage = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => {
        if (fail) throw new Error('quota exceeded');
        data.set(k, v);
      },
    };
    const data = new Map<string, string>();
    const store = new LocalStorageAdapter(kv, 'ledger');
    await expect(store.append(ledger.slice(0, 1))).rejects.toThrow('quota');
    fail = false;
    await store.append(ledger.slice(0, 1));
    await store.append(ledger.slice(1));
    const events = await store.loadEvents();
    expect(events.ok && events.value).toEqual(ledger);
  });

  test('STOR-06: load deserializes and replays', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cb-jsonl-'));
    dirs.push(dir);
    const file = join(dir, 'ledger.jsonl');
    await roundTrip(new JSONLAdapter(file), sampleLedger());
    const fresh = new JSONLAdapter(file);
    const events = await fresh.loadEvents();
    expect(events.ok && verifyChain(events.value, sha256Hasher)).toEqual({ ok: true, value: null });
    expect((await fresh.load()).handoffs.get('h1')?.state).toBe('Accepted');
  });

  test('STOR-06: a tampered ledger loads read-only', async () => {
    const ledger = sampleLedger();
    const tampered = ledger.map((e, i) => (i === 0 ? { ...e, actorId: 'mallory' } : e));
    const a = new MemoryStorageAdapter();
    await a.importLedger(tampered.map((e) => JSON.stringify(e)).join('\n'));
    expect((await a.load()).readOnly).toBe(true);
  });

  test('STOR-01: export and import round-trip the JSONL ledger', async () => {
    const a = new MemoryStorageAdapter();
    await a.append(sampleLedger());
    const text = await a.exportLedger();
    const b = new MemoryStorageAdapter();
    await b.importLedger(text);
    expect(await b.exportLedger()).toBe(text);
    const bad = await b.tryImportLedger('not json');
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.error.ruleId).toBe('PARSE-02');
  });
});
