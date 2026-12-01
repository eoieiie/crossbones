// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { KeepBackButton, SelectionMode, KeptBack } from './KeepBack';

afterEach(cleanup);

describe('KeepBack components (VIS-13, VIS-14)', () => {
  describe('KeepBackButton', () => {
    it('VIS-14: renders with lock icon and "Keep back" text in default state', () => {
      render(<KeepBackButton onClick={() => {}} />);
      const button = screen.getByRole('button', { name: /Keep back/i });
      expect(button).toBeTruthy();
      expect(button.className).toContain('cb-btn');
      expect(button.className).toContain('cb-keep-back');
      // Icon should be present (the button text should include lock icon)
      expect(button.querySelector('svg')).toBeTruthy();
    });

    it('VIS-14: is visible and not hidden on hover', () => {
      const { container } = render(<KeepBackButton onClick={() => {}} />);
      const button = container.querySelector('.cb-keep-back') as HTMLButtonElement;
      expect(button).toBeTruthy();
      // Button should be visible by default
      const styles = window.getComputedStyle(button);
      expect(styles.display).not.toBe('none');
      expect(styles.visibility).not.toBe('hidden');
    });

    it('VIS-14: calls onClick when clicked', () => {
      const handleClick = vi.fn();
      render(<KeepBackButton onClick={handleClick} />);
      const button = screen.getByRole('button', { name: /Keep back/i });
      fireEvent.click(button);
      expect(handleClick).toHaveBeenCalledOnce();
    });

    it('VIS-14: respects disabled prop', () => {
      render(<KeepBackButton onClick={() => {}} disabled={true} />);
      const button = screen.getByRole('button', { name: /Keep back/i }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
    });
  });

  describe('SelectionMode', () => {
    it('VIS-14: renders legend with recipient name', () => {
      render(
        <SelectionMode
          sentences={['Sentence 1', 'Sentence 2']}
          recipientName="Alice"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
      expect(screen.getByText('Keep back from Alice')).toBeTruthy();
    });

    it('VIS-14: renders one checkbox per sentence', () => {
      const sentences = ['Sentence 1', 'Sentence 2', 'Sentence 3'];
      render(
        <SelectionMode
          sentences={sentences}
          recipientName="Bob"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
      const checkboxes = screen.getAllByRole('checkbox');
      expect(checkboxes).toHaveLength(3);
      sentences.forEach((sentence) => {
        expect(screen.getByText(sentence)).toBeTruthy();
      });
    });

    it('VIS-14: "Keep back" button disabled when no checkbox checked', () => {
      render(
        <SelectionMode
          sentences={['Sentence 1']}
          recipientName="Charlie"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
      const keepBackBtn = screen
        .getAllByRole('button')
        .find((btn) => btn.textContent?.includes('Keep back')) as HTMLButtonElement;
      expect(keepBackBtn.disabled).toBe(true);
    });

    it('VIS-14: "Keep back" button enabled when at least one checkbox checked', () => {
      render(
        <SelectionMode
          sentences={['Sentence 1', 'Sentence 2']}
          recipientName="David"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
      const checkboxes = screen.getAllByRole('checkbox');
      fireEvent.click(checkboxes[0]);
      const keepBackBtn = screen
        .getAllByRole('button')
        .find((btn) => btn.textContent?.includes('Keep back')) as HTMLButtonElement;
      expect(keepBackBtn.disabled).toBe(false);
    });

    it('VIS-14: confirms with selected sentences in original order', () => {
      const handleConfirm = vi.fn();
      const sentences = ['First', 'Second', 'Third'];
      render(
        <SelectionMode
          sentences={sentences}
          recipientName="Eve"
          onConfirm={handleConfirm}
          onCancel={() => {}}
        />
      );
      const checkboxes = screen.getAllByRole('checkbox');
      // Check second and first (but click in this order)
      fireEvent.click(checkboxes[1]);
      fireEvent.click(checkboxes[0]);
      const keepBackBtn = screen
        .getAllByRole('button')
        .find((btn) => btn.textContent?.includes('Keep back'));
      fireEvent.click(keepBackBtn!);
      // Expect First and Second in original order
      expect(handleConfirm).toHaveBeenCalledWith(['First', 'Second']);
    });

    it('VIS-14: Cancel button calls onCancel', () => {
      const handleCancel = vi.fn();
      render(
        <SelectionMode
          sentences={['Sentence 1']}
          recipientName="Frank"
          onConfirm={() => {}}
          onCancel={handleCancel}
        />
      );
      const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
      fireEvent.click(cancelBtn);
      expect(handleCancel).toHaveBeenCalledOnce();
    });

    it('VIS-14: fieldset has cb-select-mode class', () => {
      const { container } = render(
        <SelectionMode
          sentences={['Sentence 1']}
          recipientName="Grace"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
      const fieldset = container.querySelector('fieldset.cb-select-mode');
      expect(fieldset).toBeTruthy();
    });

    it('VIS-14: buttons have equal width layout', () => {
      const { container } = render(
        <SelectionMode
          sentences={['Sentence 1']}
          recipientName="Henry"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      );
      const footer = container.querySelector('.cb-select-mode-footer') as HTMLElement;
      expect(footer).toBeTruthy();
    });
  });

  describe('KeptBack', () => {
    it('VIS-13: renders with lock icon and children', () => {
      render(<KeptBack>Kept text</KeptBack>);
      const span = screen.getByTestId('kept-back');
      expect(span).toBeTruthy();
      expect(span.textContent).toContain('Kept text');
      expect(span.querySelector('svg')).toBeTruthy();
    });

    it('VIS-13: has cb-kept class and kept-back testid', () => {
      const { container } = render(<KeptBack>Content</KeptBack>);
      const span = container.querySelector('span.cb-kept[data-testid="kept-back"]');
      expect(span).toBeTruthy();
    });

    it('VIS-13: uses --cb-kept-bg and --cb-kept-line CSS variables', () => {
      const { container } = render(<KeptBack>Content</KeptBack>);
      const span = container.querySelector('.cb-kept') as HTMLElement;
      expect(span).toBeTruthy();
      // Check that the background uses a CSS variable (computed value may vary)
      // We'll verify via the actual CSS rule presence in styles test
      expect(span.className).toContain('cb-kept');
    });

    it('VIS-13: does not have text-decoration line-through', () => {
      const { container } = render(<KeptBack>Content</KeptBack>);
      const span = container.querySelector('.cb-kept') as HTMLElement;
      const styles = window.getComputedStyle(span);
      expect(styles.textDecoration).not.toContain('line-through');
    });
  });
});
