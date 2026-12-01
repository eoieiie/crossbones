// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AppFrame } from './AppFrame';
import { readFileSync } from 'fs';
import { resolve } from 'path';

describe('AppFrame (VIS-11)', () => {
  beforeEach(cleanup);

  const defaultProps = {
    appName: 'Duo Relay',
    personName: 'Jun',
    navItems: [
      { id: 'inbox', label: 'Inbox', count: 5, href: '/inbox' },
      { id: 'drafts', label: 'Drafts', count: 2, href: '/drafts' },
      { id: 'approvals', label: 'Approvals', href: '/approvals', selected: true },
      { id: 'rules', label: 'Rules', href: '/rules' },
      { id: 'ledger', label: 'Ledger', href: '/ledger' },
    ],
    rightRail: <div>Rail content</div>,
    children: <div>Main content</div>,
  };

  it('VIS-11: top bar reads "Crossbones / Duo Relay / Jun"', () => {
    render(<AppFrame {...defaultProps} />);
    const header = screen.getByRole('banner');
    expect(header.textContent).toContain('Crossbones');
    expect(header.textContent).toContain('Duo Relay');
    expect(header.textContent).toContain('Jun');
  });

  it('VIS-11: nav renders each label', () => {
    render(<AppFrame {...defaultProps} />);
    const labels = ['Inbox', 'Drafts', 'Approvals', 'Rules', 'Ledger'];
    labels.forEach((label) => {
      const elements = screen.queryAllByText(label);
      expect(elements.length).toBeGreaterThan(0);
    });
  });

  it('VIS-11: nav renders counts', () => {
    render(<AppFrame {...defaultProps} />);
    const links = screen.getAllByRole('link');

    // Find Inbox link and check count
    const inboxLink = links.find((el) => el.textContent?.includes('Inbox'));
    const inboxCount = inboxLink?.querySelector('.cb-count');
    expect(inboxCount?.textContent).toBe('5');
    // Find Drafts link and check count
    const draftsLink = links.find((el) => el.textContent?.includes('Drafts'));
    const draftsCount = draftsLink?.querySelector('.cb-count');
    expect(draftsCount?.textContent).toBe('2');
  });

  it('VIS-11: only selected link has aria-current="page"', () => {
    render(<AppFrame {...defaultProps} />);
    const links = screen.getAllByRole('link');
    const approvalsLink = links.find((el) => el.textContent?.includes('Approvals'));
    expect(approvalsLink?.getAttribute('aria-current')).toBe('page');
    const inboxLink = links.find((el) => el.textContent?.includes('Inbox'));
    expect(inboxLink?.getAttribute('aria-current')).toBeNull();
  });

  it('VIS-11: rail content is inside the aside', () => {
    const { container } = render(<AppFrame {...defaultProps} />);
    const rail = container.querySelector('.cb-frame-rail');
    expect(rail).toBeDefined();
    expect(rail?.textContent).toContain('Rail content');
  });

  it('VIS-11: demo bar renders only when given', () => {
    const { container: container1 } = render(<AppFrame {...defaultProps} />);
    expect(container1.querySelector('.cb-frame-demo')).toBeNull();

    cleanup();

    const { container: container2 } = render(
      <AppFrame {...defaultProps} demoBar={<div className="demo">Demo</div>} />
    );
    const demoBar = container2.querySelector('.cb-frame-demo');
    expect(demoBar).toBeDefined();
    expect(demoBar?.textContent).toContain('Demo');
  });

  it('VIS-11: styles.css defines --cb-topbar-height, --cb-nav-width, --cb-main-max-width, --cb-rail-width', () => {
    const cssPath = resolve(__dirname, '../styles.css');
    const cssContent = readFileSync(cssPath, 'utf-8');
    expect(cssContent).toContain('--cb-topbar-height');
    expect(cssContent).toContain('--cb-nav-width');
    expect(cssContent).toContain('--cb-main-max-width');
    expect(cssContent).toContain('--cb-rail-width');
  });

  it('VIS-11: styles.css has media query max-width: 899px for responsive layout', () => {
    const cssPath = resolve(__dirname, '../styles.css');
    const cssContent = readFileSync(cssPath, 'utf-8');
    expect(cssContent).toContain('@media (max-width: 899px)');
  });

  it('VIS-11: main column has max-width constraint', () => {
    const cssPath = resolve(__dirname, '../styles.css');
    const cssContent = readFileSync(cssPath, 'utf-8');
    expect(cssContent).toMatch(
      /\.cb-frame-main > \*\s*\{[^}]*max-width:\s*var\(--cb-main-max-width\)/
    );
  });
});
