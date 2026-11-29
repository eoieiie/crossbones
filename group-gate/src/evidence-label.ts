// GG-13. One short label per evidence item. The full text goes in the title attribute.
import { isAgentReported, type Evidence } from '@crossbones/core';

export interface EvidenceLabel {
  kind: string;
  text: string;
  title: string;
  /** First 8 hex characters of a file hash, shown in a monospace chip. */
  fingerprint?: string;
  /** EVID-12: true for everything except a connector receipt. */
  agentReported: boolean;
}

export function evidenceLabel(e: Evidence): EvidenceLabel {
  return { ...labelOf(e), agentReported: isAgentReported(e) };
}

function labelOf(e: Evidence): Omit<EvidenceLabel, 'agentReported'> {
  switch (e.type) {
    case 'link': {
      const url = e.url ?? '';
      return { kind: 'Link', text: url.replace(/^https?:\/\//, ''), title: url };
    }
    case 'file': {
      const label: Omit<EvidenceLabel, 'agentReported'> = {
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
