import {
  parseJSONL,
  printJSONL,
  projectVerifiedState,
  err,
  ok,
  type Hasher,
  type LedgerEvent,
  type Result,
  type StorageAdapter,
  type WorkspaceState,
} from '@crossbones/core';
import { sha256Hasher } from '../hasher';

/**
 * STOR-01, STOR-05, STOR-06. Common behavior of every storage adapter.
 * The ledger is the only thing persisted: `append` adds events, `load` replays them through
 * the core projection. Subclasses provide three text operations on the JSONL ledger.
 */
export abstract class LedgerStorage implements StorageAdapter {
  private pending: LedgerEvent[] = [];

  constructor(protected readonly hasher: Hasher = sha256Hasher) {}

  protected abstract readText(): Promise<string>;
  protected abstract appendText(text: string): Promise<void>;
  protected abstract replaceText(text: string): Promise<void>;

  /** Queues events for the next `save`. */
  queue(events: readonly LedgerEvent[]): void {
    this.pending.push(...events);
  }

  /** STOR-05: serializes the queued ledger events (one JSON line each) and appends them. */
  async save(_state?: WorkspaceState): Promise<void> {
    if (this.pending.length === 0) return;
    const batch = this.pending;
    await this.appendText(printJSONL(batch));
    this.pending = this.pending.slice(batch.length);
  }

  /** Queues and saves in one step. */
  async append(events: readonly LedgerEvent[]): Promise<void> {
    this.queue(events);
    try {
      await this.save();
    } catch (e) {
      // A failed write must not leave these events queued, or a retry would store them twice.
      this.pending = this.pending.filter((p) => !events.includes(p));
      throw e;
    }
  }

  /** Stored events in order. Fails with PARSE-02 when the stored text is not a valid ledger. */
  async loadEvents(): Promise<Result<LedgerEvent[]>> {
    return parseJSONL(await this.readText());
  }

  /** STOR-06: deserializes the stored events and replays them. A broken chain gives readOnly. */
  async load(): Promise<WorkspaceState> {
    const events = await this.loadEvents();
    if (!events.ok) throw new Error(`${events.error.ruleId}: ${events.error.message}`);
    return projectVerifiedState(events.value, this.hasher);
  }

  async exportLedger(): Promise<string> {
    return this.readText();
  }

  /** Replaces the stored ledger. The text must parse as events; chain breaks are kept (read-only). */
  async importLedger(jsonl: string): Promise<void> {
    const parsed = parseJSONL(jsonl);
    if (!parsed.ok) throw new Error(`${parsed.error.ruleId}: ${parsed.error.message}`);
    this.pending = [];
    await this.replaceText(printJSONL(parsed.value));
  }

  /** Result form of importLedger for callers that do not want exceptions. */
  async tryImportLedger(jsonl: string): Promise<Result<void>> {
    try {
      await this.importLedger(jsonl);
      return ok(undefined);
    } catch (e) {
      return err('PARSE-02', e instanceof Error ? e.message : String(e));
    }
  }
}
