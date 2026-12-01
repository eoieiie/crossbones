// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { isRecordMode, useRecordMode, attachArrowKeys } from './record';

describe('VIS-10: record mode', () => {
  describe('isRecordMode', () => {
    it('VIS-10-01: returns true for record=1', () => {
      expect(isRecordMode('?record=1')).toBe(true);
    });

    it('VIS-10-02: returns false for no parameter', () => {
      expect(isRecordMode('')).toBe(false);
      expect(isRecordMode('?')).toBe(false);
    });

    it('VIS-10-03: returns false for record=0', () => {
      expect(isRecordMode('?record=0')).toBe(false);
    });

    it('VIS-10-04: returns false for record=2', () => {
      expect(isRecordMode('?record=2')).toBe(false);
    });

    it('VIS-10-05: returns false for record= (empty)', () => {
      expect(isRecordMode('?record=')).toBe(false);
    });

    it('VIS-10-06: returns true for record=1 with other params', () => {
      expect(isRecordMode('?record=1&other=value')).toBe(true);
    });
  });

  describe('useRecordMode', () => {
    it('VIS-10-07: reads location.search once', () => {
      // Mock location.search
      const originalSearch = window.location.search;
      Object.defineProperty(window.location, 'search', {
        writable: true,
        value: '?record=1',
        configurable: true,
      });
      expect(useRecordMode()).toBe(true);

      Object.defineProperty(window.location, 'search', {
        value: originalSearch,
        configurable: true,
      });
    });
  });

  describe('attachArrowKeys', () => {
    let onNext: ReturnType<typeof vi.fn>;
    let onBack: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      onNext = vi.fn();
      onBack = vi.fn();
    });

    afterEach(() => {
      vi.clearAllMocks();
    });

    it('VIS-10-08: calls onNext for ArrowRight', () => {
      attachArrowKeys(true, onNext, onBack);

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
      window.dispatchEvent(event);

      expect(onNext).toHaveBeenCalledOnce();
      expect(onBack).not.toHaveBeenCalled();
    });

    it('VIS-10-09: calls onBack for ArrowLeft', () => {
      attachArrowKeys(true, onNext, onBack);

      const event = new KeyboardEvent('keydown', { key: 'ArrowLeft' });
      window.dispatchEvent(event);

      expect(onBack).toHaveBeenCalledOnce();
      expect(onNext).not.toHaveBeenCalled();
    });

    it('VIS-10-10: ignores arrow keys when inactive', () => {
      attachArrowKeys(false, onNext, onBack);

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
      window.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();
    });

    it('VIS-10-11: ignores arrow keys when focus is in input', () => {
      attachArrowKeys(true, onNext, onBack);

      const input = document.createElement('input');
      document.body.appendChild(input);
      input.focus();

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
      input.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();

      document.body.removeChild(input);
    });

    it('VIS-10-12: ignores arrow keys when focus is in textarea', () => {
      attachArrowKeys(true, onNext, onBack);

      const textarea = document.createElement('textarea');
      document.body.appendChild(textarea);
      textarea.focus();

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
      textarea.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();

      document.body.removeChild(textarea);
    });

    it('VIS-10-13: ignores arrow keys when focus is in select', () => {
      attachArrowKeys(true, onNext, onBack);

      const select = document.createElement('select');
      document.body.appendChild(select);
      select.focus();

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
      select.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();

      document.body.removeChild(select);
    });

    it('VIS-10-14: ignores arrow keys when focus is in contenteditable', () => {
      attachArrowKeys(true, onNext, onBack);

      const div = document.createElement('div');
      div.contentEditable = 'true';
      document.body.appendChild(div);
      div.focus();

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
      div.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();

      document.body.removeChild(div);
    });

    it('VIS-10-15: ignores arrow keys when ctrl is held', () => {
      attachArrowKeys(true, onNext, onBack);

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true });
      window.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();
    });

    it('VIS-10-16: ignores arrow keys when shift is held', () => {
      attachArrowKeys(true, onNext, onBack);

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true });
      window.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();
    });

    it('VIS-10-17: ignores arrow keys when alt is held', () => {
      attachArrowKeys(true, onNext, onBack);

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true });
      window.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();
    });

    it('VIS-10-18: ignores arrow keys when meta is held', () => {
      attachArrowKeys(true, onNext, onBack);

      const event = new KeyboardEvent('keydown', { key: 'ArrowRight', metaKey: true });
      window.dispatchEvent(event);

      expect(onNext).not.toHaveBeenCalled();
    });
  });
});
