import { describe, expect, test } from 'vitest';
import type { Evidence } from '@crossbones/core';
import { evidenceLabel } from './evidence-label';

describe('EVID-12: evidence labels carry the agent-reported mark', () => {
  test('EVID-12: link, file and test result are agent-reported, a receipt is not', () => {
    const items: Array<[Evidence, boolean]> = [
      [{ type: 'link', timestamp: 1, url: 'https://x.io/a' }, true],
      [{ type: 'file', timestamp: 1, fileName: 'a.pdf', fileHash: 'a'.repeat(64) }, true],
      [{ type: 'test_result', timestamp: 1, command: 'npm test', exitCode: 0 }, true],
      [{ type: 'connector_receipt', timestamp: 1, receiptId: 'r1' }, false],
    ];
    for (const [e, expected] of items) expect(evidenceLabel(e).agentReported).toBe(expected);
  });

  test('EVID-12: the label text itself does not change', () => {
    const l = evidenceLabel({ type: 'link', timestamp: 1, url: 'https://x.io/a' });
    expect(l).toMatchObject({ kind: 'Link', text: 'x.io/a', title: 'https://x.io/a' });
  });
});
