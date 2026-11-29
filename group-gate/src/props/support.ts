// Shared generators for the PROP-GG tests. Not a test file.
import fc from 'fast-check';
import { SUBMIT_ACTION_ID } from '../../app.config';
import { EDITED_COMMENT } from '../../demo/seed';
import { openTestClient } from '../test-support';

export const PEOPLE = ['ana', 'ben', 'chloe', 'theo'] as const;

/** Any subset of the four members. */
export const subsetArb = fc.subarray([...PEOPLE]);

export async function freshClient(clean: boolean) {
  const client = await openTestClient();
  if (clean) {
    const r = await client.workspace.reviseAction(client.humanIdentity('ben'), {
      actionId: SUBMIT_ACTION_ID,
      content: EDITED_COMMENT,
    });
    if (!r.ok) throw new Error(r.error.message);
  }
  return client;
}

export type TestClient = Awaited<ReturnType<typeof freshClient>>;

export async function currentHash(client: TestClient): Promise<string> {
  const s = await client.workspace.gateStatus(SUBMIT_ACTION_ID);
  if (!s.ok) throw new Error(s.error.message);
  return s.value.contentHash;
}

export async function approveAll(client: TestClient, ids: readonly string[]): Promise<void> {
  const subjectHash = await currentHash(client);
  for (const id of ids) {
    const r = await client.workspace.approve(client.humanIdentity(id), {
      subjectId: SUBMIT_ACTION_ID,
      subjectHash,
    });
    if (!r.ok) throw new Error(r.error.message);
  }
}
