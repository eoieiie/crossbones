// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FLASH_MS, StoryRecap, Tabs, flashCard } from './index';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

describe('UIL-13: the card that changed scrolls into view and is highlighted', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  test('UIL-27: data-last-focus persists on the last card and moves with the next flash', () => {
    const { container } = render(
      <div>
        <article data-focus-key="a">A</article>
        <article data-focus-key="b">B</article>
      </div>
    );
    const a = container.querySelector('[data-focus-key="a"]') as HTMLElement;
    const b = container.querySelector('[data-focus-key="b"]') as HTMLElement;
    flashCard(container, 'a');
    act(() => {
      vi.advanceTimersByTime(FLASH_MS + 1);
    });
    expect(a.hasAttribute('data-flash')).toBe(false);
    expect(a.getAttribute('data-last-focus')).toBe('true');
    flashCard(container, 'b');
    expect(a.hasAttribute('data-last-focus')).toBe(false);
    expect(b.getAttribute('data-last-focus')).toBe('true');
  });

  test('UIL-13: the highlight lasts 1.5 seconds and the card is scrolled into view', () => {
    const { container } = render(
      <div>
        <article data-focus-key="action:a1">Card</article>
        <article data-focus-key="action:a2">Other</article>
      </div>
    );
    const card = container.querySelector('[data-focus-key="action:a1"]') as HTMLElement;
    const scrolled = vi.fn();
    card.scrollIntoView = scrolled;
    expect(FLASH_MS).toBe(1500);
    expect(flashCard(container, 'action:a1')).toBe(true);
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(card.getAttribute('data-flash')).toBe('true');
    expect(
      container.querySelector('[data-focus-key="action:a2"]')?.hasAttribute('data-flash')
    ).toBe(false);
    act(() => {
      vi.advanceTimersByTime(FLASH_MS - 1);
    });
    expect(card.getAttribute('data-flash')).toBe('true');
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(card.hasAttribute('data-flash')).toBe(false);
  });

  test('UIL-13: a card that is not on screen is reported, not thrown', () => {
    const { container } = render(<p>Empty</p>);
    expect(flashCard(container, 'missing')).toBe(false);
  });

  test('UIL-13: flashing again restarts the 1.5 seconds', () => {
    const { container } = render(<article data-focus-key="k">Card</article>);
    const card = container.querySelector('article') as HTMLElement;
    card.scrollIntoView = vi.fn();
    flashCard(container, 'k');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    flashCard(container, 'k');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(card.getAttribute('data-flash')).toBe('true');
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(card.hasAttribute('data-flash')).toBe(false);
  });

  test('UIL-13: the highlight is a visible style', () => {
    expect(css).toMatch(/\[data-flash='true'\]\s*\{[^}]*(outline|box-shadow|background)/);
  });

  test('UIL-13: Tabs can be opened from outside and still open by click', () => {
    const tabs = [
      { id: 'a', label: 'Alpha', content: <p>First</p> },
      { id: 'b', label: 'Beta', content: <p>Second</p> },
    ];
    const seen: string[] = [];
    const { rerender } = render(<Tabs tabs={tabs} active="a" onChange={(id) => seen.push(id)} />);
    expect(screen.getByText('First')).toBeTruthy();
    rerender(<Tabs tabs={tabs} active="b" onChange={(id) => seen.push(id)} />);
    expect(screen.getByText('Second')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Beta' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Alpha' }));
    expect(seen).toEqual(['a']);
  });

  test('UIL-13: Tabs without a controlled tab keep their own state', () => {
    render(
      <Tabs
        tabs={[
          { id: 'a', label: 'Alpha', content: <p>First</p> },
          { id: 'b', label: 'Beta', content: <p>Second</p> },
        ]}
      />
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Beta' }));
    expect(screen.getByText('Second')).toBeTruthy();
  });
});

describe('UIL-14: the recap at the end of the story', () => {
  const lines = ['One proved this.', 'Two proved that.', 'Three proved the rest.'];

  test('UIL-14: shows three lines and a link to the other app', () => {
    render(
      <StoryRecap lines={lines} otherApp={{ label: 'Open Group Gate', url: 'http://x.test/' }} />
    );
    const card = screen.getByRole('region', { name: 'What this story proved' });
    expect(card.querySelectorAll('li')).toHaveLength(3);
    const link = screen.getByRole('link', { name: 'Open Group Gate' }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('http://x.test/');
  });

  test('UIL-14: without a URL the link is hidden and the card stays', () => {
    render(<StoryRecap lines={lines} otherApp={{ label: 'Open Group Gate', url: undefined }} />);
    expect(screen.getByRole('region', { name: 'What this story proved' })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('UIL-14: an empty URL also hides the link', () => {
    render(<StoryRecap lines={lines} otherApp={{ label: 'Open Group Gate', url: '  ' }} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('UIL-14: a URL that is not http or https is not linked', () => {
    render(<StoryRecap lines={lines} otherApp={{ label: 'Open', url: 'javascript:alert(1)' }} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
