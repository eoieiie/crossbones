// Injected dependencies. Core never touches I/O directly.
import type { ActionIntent, Evidence, WorkspaceState } from './types';

/** STOR-01 */
export interface StorageAdapter {
  save(state: WorkspaceState): Promise<void>;
  load(): Promise<WorkspaceState>;
  /** JSONL, one event per line */
  exportLedger(): Promise<string>;
  importLedger(jsonl: string): Promise<void>;
}

export interface Clock {
  /** Unix timestamp in milliseconds */
  now(): number;
}

export interface IdGenerator {
  next(): string;
}

export interface Hasher {
  /** SHA-256 hex */
  hash(data: string): string;
  /** First 8 hex chars of the SHA-256 hash */
  fingerprint(data: string): string;
}

export interface Connector {
  /** Executes an action and returns a connector_receipt evidence item */
  execute(action: ActionIntent): Promise<Evidence>;
}
