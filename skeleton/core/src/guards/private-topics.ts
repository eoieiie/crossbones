// PRIV-09 to PRIV-12: the sender's private topics.
import type { GuardResult } from './types';
import { fail, pass } from './types';
import { findPhraseRanges, foldCase } from './text';

/** PRIV-10: topics found in content, case-insensitive whole-word match (PRIV-26) that also accepts a plural of the last word (PRIV-27). */
export function findPrivateTopics(content: string, senderTopics: string[]): string[] {
  const hay = foldCase(content);
  return senderTopics.filter((t) => {
    const needle = foldCase(t.trim());
    return needle.length > 0 && findPhraseRanges(hay, needle).length > 0;
  });
}

/**
 * PRIV-11: block content containing a sender topic until the sender approves.
 * PRIV-12: topics listed in approvedTopics (approved by the topic owner) let content proceed.
 */
export function detectPrivateTopics(
  content: string,
  senderTopics: string[],
  approvedTopics: string[] = []
): GuardResult {
  const approved = new Set(approvedTopics.map((t) => foldCase(t.trim())));
  const blocked = findPrivateTopics(content, senderTopics).filter(
    (t) => !approved.has(foldCase(t.trim()))
  );
  if (blocked.length === 0) return pass();
  return fail(
    'PRIV-11',
    `Content mentions private topic: ${blocked.join(', ')}`,
    'The topic owner must approve before this content is sent',
    blocked
  );
}
