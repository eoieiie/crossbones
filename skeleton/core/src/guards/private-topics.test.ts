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
    expect(detectPrivateTopics('quarterly roadmap', ['moving', 'family event']).passed).toBe(true);
    expect(detectPrivateTopics('anything', ['', '  ']).passed).toBe(true);
    expect(detectPrivateTopics('anything', []).passed).toBe(true);
  });

  it('PRIV-11: content with private topic is blocked', () => {
    const r = detectPrivateTopics('My family event update', ['family event']);
    expect(r.passed).toBe(false);
    expect(r.ruleId).toBe('PRIV-11');
  });

  it('PRIV-12: topic owner approval allows content', () => {
    expect(
      detectPrivateTopics('My family event update', ['family event'], ['Family Event']).passed
    ).toBe(true);
  });

  it('PRIV-12: approving one topic does not approve another', () => {
    const r = detectPrivateTopics(
      'family event and moving',
      ['family event', 'moving'],
      ['family event']
    );
    expect(r.passed).toBe(false);
    expect(r.matches).toEqual(['moving']);
  });
});

describe('PRIV-26: private topics match whole words', () => {
  it('PRIV-26: "removing" and "unmoving" do not match "moving"', () => {
    expect(detectPrivateTopics('removing the old tier', ['moving']).passed).toBe(true);
    expect(detectPrivateTopics('an unmoving target', ['moving']).passed).toBe(true);
  });

  it('PRIV-26: "Moving" and "moving." match, multi-word phrases still match', () => {
    expect(detectPrivateTopics('Moving next month', ['moving']).passed).toBe(false);
    expect(detectPrivateTopics('I am moving.', ['moving']).passed).toBe(false);
    expect(detectPrivateTopics('A Family Event on Friday', ['family event']).passed).toBe(false);
  });
});

describe('PRIV-09: private topics come from the principal configuration', () => {
  it('PRIV-09: the topic list of a person is the list the guard checks', () => {
    const person = { id: 'ana', privateTopics: ['home address', 'student ID'] };
    expect(detectPrivateTopics('Her home address is X', person.privateTopics).passed).toBe(false);
    expect(detectPrivateTopics('Her home address is X', []).passed).toBe(true);
  });
});

describe('PRIV-27: a topic matches a simple plural of its last word', () => {
  it('PRIV-27: "phone number" matches "phone numbers"', () => {
    expect(detectPrivateTopics('Call the phone numbers', ['phone number']).passed).toBe(false);
    expect(detectPrivateTopics('Call the Phone Numbers.', ['phone number']).passed).toBe(false);
    expect(detectPrivateTopics('Call the phone number', ['phone number']).passed).toBe(false);
  });

  it('PRIV-27: "es" plural of the last word matches', () => {
    expect(detectPrivateTopics('Three bus passes', ['bus pass']).passed).toBe(false);
    expect(detectPrivateTopics('Our tax boxes', ['tax box']).passed).toBe(false);
  });

  it('PRIV-27: only the last word takes a plural, and whole-word matching still holds', () => {
    expect(detectPrivateTopics('phones number', ['phone number']).passed).toBe(true);
    expect(detectPrivateTopics('removings', ['moving']).passed).toBe(true);
    expect(detectPrivateTopics('movingx and unmovings', ['moving']).passed).toBe(true);
    expect(detectPrivateTopics('phone numbering', ['phone number']).passed).toBe(true);
  });
});
