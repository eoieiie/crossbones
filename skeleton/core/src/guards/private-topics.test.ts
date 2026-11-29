import { describe, expect, it } from 'vitest';
import { detectPrivateTopics } from '../index';

describe('PRIV: private topics', () => {
  it('PRIV-10: private topics matched case-insensitively', () => {
    const r = detectPrivateTopics('We discussed my MOVING today', ['moving']);
    expect(r.passed).toBe(false);
    expect(r.matches).toEqual(['moving']);
    expect(detectPrivateTopics('연봉 이야기', ['연봉']).passed).toBe(false);
  });

  it('PRIV-10: unrelated content and empty topics do not match', () => {
    expect(detectPrivateTopics('quarterly roadmap', ['moving', 'travel plans']).passed).toBe(true);
    expect(detectPrivateTopics('anything', ['', '  ']).passed).toBe(true);
    expect(detectPrivateTopics('anything', []).passed).toBe(true);
  });

  it('PRIV-11: content with private topic is blocked', () => {
    const r = detectPrivateTopics('My travel plans update', ['travel plans']);
    expect(r.passed).toBe(false);
    expect(r.ruleId).toBe('PRIV-11');
  });

  it('PRIV-12: topic owner approval allows content', () => {
    expect(detectPrivateTopics('My travel plans update', ['travel plans'], ['Travel plans']).passed).toBe(true);
  });

  it('PRIV-12: approving one topic does not approve another', () => {
    const r = detectPrivateTopics('travel plans and moving', ['travel plans', 'moving'], ['travel plans']);
    expect(r.passed).toBe(false);
    expect(r.matches).toEqual(['moving']);
  });
});
