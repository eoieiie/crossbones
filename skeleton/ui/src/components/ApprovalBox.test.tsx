// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import {
  ApprovalBox,
  APPROVAL_RULE_LINE,
  type ApprovalCheckItem,
  type ApprovalButton,
} from './ApprovalBox';

afterEach(cleanup);

describe('ApprovalBox component (VIS-19, VIS-09, VIS-05)', () => {
  it('VIS-19: displays title and optional status', () => {
    render(
      <ApprovalBox
        title="Review this?"
        status="Pending review"
        checks={[]}
        children={<p>Content here</p>}
      />
    );
    expect(screen.getByText('Review this?')).toBeTruthy();
    expect(screen.getByText('Pending review')).toBeTruthy();
  });

  it('VIS-19: renders children in body', () => {
    render(
      <ApprovalBox title="Title" checks={[]} children={<p data-testid="body-content">Body</p>} />
    );
    expect(screen.getByTestId('body-content')).toBeTruthy();
  });

  it('VIS-19: renders one li per check with correct tone and label', () => {
    const checks: ApprovalCheckItem[] = [
      { tone: 'done', label: 'Evidence added' },
      { tone: 'wait', label: 'Awaiting approval' },
      { tone: 'block', label: 'Policy blocked' },
    ];
    const { container } = render(
      <ApprovalBox title="Title" checks={checks} children={<p>Content</p>} />
    );
    const items = container.querySelectorAll('.cb-checks li');
    expect(items).toHaveLength(3);
    expect(screen.getByText('Evidence added')).toBeTruthy();
    expect(screen.getByText('Awaiting approval')).toBeTruthy();
    expect(screen.getByText('Policy blocked')).toBeTruthy();
  });

  it('VIS-19: displays rule line exactly once', () => {
    const { container } = render(
      <ApprovalBox
        title="Title"
        checks={[
          { tone: 'done', label: 'Check' },
          { tone: 'wait', label: 'Another' },
        ]}
        children={<p>Content</p>}
      />
    );
    const ruleLine = container.querySelectorAll('.cb-rule-line');
    expect(ruleLine).toHaveLength(1);
    expect(ruleLine[0].textContent).toBe(APPROVAL_RULE_LINE);
  });

  it('VIS-19: renders secondary button first, primary second', () => {
    const secondaryClick = vi.fn();
    const primaryClick = vi.fn();

    const secondary: ApprovalButton = { label: 'Decline', onClick: secondaryClick };
    const primary: ApprovalButton = { label: 'Approve', onClick: primaryClick };

    render(
      <ApprovalBox
        title="Title"
        checks={[]}
        children={<p>Content</p>}
        secondary={secondary}
        primary={primary}
      />
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].textContent).toBe('Decline');
    expect(buttons[1].textContent).toBe('Approve');
  });

  it('VIS-19: buttons share width equally when both present', () => {
    const { container } = render(
      <ApprovalBox
        title="Title"
        checks={[]}
        children={<p>Content</p>}
        secondary={{ label: 'Decline', onClick: () => {} }}
        primary={{ label: 'Approve', onClick: () => {} }}
      />
    );
    const actions = container.querySelector('.cb-approval-actions') as HTMLElement;
    expect(actions.style.gridTemplateColumns).toBe('1fr 1fr');
  });

  it('VIS-19: single button fills footer when only one present', () => {
    const { container } = render(
      <ApprovalBox
        title="Title"
        checks={[]}
        children={<p>Content</p>}
        primary={{ label: 'Approve', onClick: () => {} }}
      />
    );
    const actions = container.querySelector('.cb-approval-actions') as HTMLElement;
    expect(actions.style.gridTemplateColumns).toBe('1fr');
  });

  it('VIS-19: disabled prop passes through to buttons', () => {
    render(
      <ApprovalBox
        title="Title"
        checks={[]}
        children={<p>Content</p>}
        secondary={{ label: 'Decline', onClick: () => {}, disabled: true }}
        primary={{ label: 'Approve', onClick: () => {}, disabled: false }}
      />
    );
    const buttons = screen.getAllByRole('button');
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true);
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(false);
  });

  it('VIS-19: button callbacks fire on click', () => {
    const secondaryClick = vi.fn();
    const primaryClick = vi.fn();

    render(
      <ApprovalBox
        title="Title"
        checks={[]}
        children={<p>Content</p>}
        secondary={{ label: 'Decline', onClick: secondaryClick }}
        primary={{ label: 'Approve', onClick: primaryClick }}
      />
    );

    const buttons = screen.getAllByRole('button');
    buttons[0].click();
    expect(secondaryClick).toHaveBeenCalled();

    buttons[1].click();
    expect(primaryClick).toHaveBeenCalled();
  });

  it('VIS-19: has cb-approval section with optional testId', () => {
    const { container } = render(
      <ApprovalBox title="Title" checks={[]} children={<p>Content</p>} testId="approval-section" />
    );
    expect(screen.getByTestId('approval-section')).toBeTruthy();
    expect(container.querySelector('section.cb-approval')).toBeTruthy();
  });
});
