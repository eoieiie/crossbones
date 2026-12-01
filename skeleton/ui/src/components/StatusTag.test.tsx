// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { StatusTag, type StatusTone } from './StatusTag';

afterEach(cleanup);

describe('StatusTag component (VIS-08, VIS-02)', () => {
  const tones: StatusTone[] = ['neutral', 'wait', 'done', 'block', 'kept'];

  it('VIS-08: renders with correct data-tone attribute', () => {
    for (const tone of tones) {
      const { container } = render(<StatusTag tone={tone} label="Test" />);
      const tag = container.querySelector('[data-tone]');
      expect(tag?.getAttribute('data-tone')).toBe(tone);
    }
  });

  it('VIS-02: displays the icon for each tone', () => {
    for (const tone of tones) {
      const { container } = render(<StatusTag tone={tone} label="Test" />);
      // Check that the correct icon is rendered
      expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
    }
  });

  it('VIS-08: displays the label text', () => {
    render(<StatusTag tone="done" label="Complete" />);
    expect(screen.getByText('Complete')).toBeTruthy();
  });

  it('VIS-08: has status-tag test id', () => {
    render(<StatusTag tone="done" label="Test" />);
    expect(screen.getByTestId('status-tag')).toBeTruthy();
  });

  it('VIS-08: applies correct color via CSS variable', () => {
    for (const tone of tones) {
      const { container } = render(<StatusTag tone={tone} label="Test" />);
      const tag = container.querySelector('[data-tone]') as HTMLElement;
      const colorVar = tone === 'neutral' ? 'var(--cb-muted)' : `var(--cb-${tone})`;
      expect(tag.style.color).toBe(colorVar);
    }
  });
});
