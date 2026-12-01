import { ReactNode } from 'react';
import { StatusTag } from './StatusTag';

export const APPROVAL_RULE_LINE = 'Any change after you approve needs a new approval.';

export interface ApprovalCheckItem {
  tone: 'done' | 'wait' | 'block';
  label: string;
}

export interface ApprovalButton {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export function ApprovalBox(props: {
  title: ReactNode;
  /** Shown as a tooltip on the title, for example the action code. */
  titleHint?: string;
  status?: ReactNode;
  children: ReactNode;
  checks: ApprovalCheckItem[];
  primary?: ApprovalButton;
  secondary?: ApprovalButton;
  testId?: string;
}) {
  const { title, titleHint, status, children, checks, primary, secondary, testId } = props;

  return (
    <section className="cb-approval" data-testid={testId}>
      <div className="cb-approval-header">
        <h3 title={titleHint}>{title}</h3>
        {status && <div>{status}</div>}
      </div>
      <div className="cb-approval-body">{children}</div>
      {checks.length > 0 && (
        <ul className="cb-checks">
          {checks.map((check, idx) => (
            <li key={idx}>
              <StatusTag tone={check.tone} label={check.label} />
            </li>
          ))}
        </ul>
      )}
      <p className="cb-rule-line">{APPROVAL_RULE_LINE}</p>
      <div
        className="cb-approval-actions"
        style={{
          display: 'grid',
          gridTemplateColumns: secondary && primary ? '1fr 1fr' : '1fr',
          gap: '8px',
        }}
      >
        {secondary && (
          <button
            type="button"
            className="cb-btn"
            onClick={secondary.onClick}
            disabled={secondary.disabled}
          >
            {secondary.label}
          </button>
        )}
        {primary && (
          <button
            type="button"
            className="cb-btn cb-btn-primary"
            onClick={primary.onClick}
            disabled={primary.disabled}
          >
            {primary.label}
          </button>
        )}
      </div>
    </section>
  );
}
