// GG-13. One short label per evidence item. The full text goes in the title attribute.
import type { Evidence } from '@crossbones/core';

export interface EvidenceLabel {
  kind: string;
  text: string;
  title: string;
  /** First 8 hex characters of a file hash, shown in a monospace chip. */
  fingerprint?: string;
}

export function evidenceLabel(e: Evidence): EvidenceLabel {
  switch (e.type) {
    case 'link': {
      const url = e.url ?? '';
      return { kind: 'Link', text: url.replace(/^https?:\/\//, ''), title: url };
    }
    case 'file': {
      const label: EvidenceLabel = {
        kind: 'File',
        text: e.fileName ?? 'file',
        title: `${e.fileName ?? 'file'} ${e.fileHash ?? ''}`.trim(),
      };
      if (e.fileHash) label.fingerprint = e.fileHash.slice(0, 8);
      return label;
    }
    case 'test_result': {
      const text = `${e.command ?? 'test'}, exit ${e.exitCode ?? '?'}`;
      return { kind: 'Test', text, title: text };
    }
    default:
      return {
        kind: 'Receipt',
        text: e.receiptId ?? 'receipt',
        title: e.receiptId ?? 'receipt',
      };
  }
}
