// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Icon, type IconName } from './Icon';

afterEach(cleanup);

describe('Icon component (VIS-16)', () => {
  const iconNames: IconName[] = [
    'pencil',
    'clock',
    'check',
    'alert',
    'lock',
    'inbox',
    'drafts',
    'approvals',
    'rules',
    'ledger',
    'agent',
  ];

  it('VIS-16: renders each icon as a 16x16 SVG', () => {
    for (const name of iconNames) {
      const { container } = render(<Icon name={name} />);
      const svg = container.querySelector('svg');
      expect(svg).toBeTruthy();
      expect(svg?.getAttribute('width')).toBe('16');
      expect(svg?.getAttribute('height')).toBe('16');
      expect(svg?.getAttribute('viewBox')).toBe('0 0 16 16');
      expect(svg?.getAttribute('fill')).toBe('none');
      expect(svg?.getAttribute('stroke')).toBe('currentColor');
      expect(svg?.getAttribute('stroke-width')).toBe('1.5');
      expect(svg?.getAttribute('stroke-linecap')).toBe('round');
      expect(svg?.getAttribute('stroke-linejoin')).toBe('round');
    }
  });

  it('VIS-16: has aria-hidden when no label', () => {
    const { container } = render(<Icon name="check" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
  });

  it('VIS-16: has role and aria-label when label is provided', () => {
    render(<Icon name="check" label="Done" />);
    const svg = screen.getByRole('img', { hidden: false });
    expect(svg.getAttribute('aria-label')).toBe('Done');
  });
});
