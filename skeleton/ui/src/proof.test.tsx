// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import {
  FingerprintChip,
  ProofProvider,
  ProofSwitch,
  RuleBadge,
  displayText,
  readProofParam,
  ruleLabel,
  ruleTone,
} from './index';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

describe('UIL-11: the "Show proof" switch', () => {
  test('UIL-11: proof is off by default and ?proof=1 turns it on', () => {
    expect(readProofParam('')).toBe(false);
    expect(readProofParam('?as=jun')).toBe(false);
    expect(readProofParam('?proof=0')).toBe(false);
    expect(readProofParam('?proof=1')).toBe(true);
    expect(readProofParam('?as=jun&proof=1')).toBe(true);
  });

  test('UIL-11: the switch is a labelled switch, off by default, and toggles proof for its children', () => {
    render(
      <ProofProvider>
        <ProofSwitch />
        <RuleBadge ruleId="PRIV-18" recipient="Mina" />
      </ProofProvider>
    );
    const sw = screen.getByRole('switch', { name: 'Show proof' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText('PRIV-18')).toBeNull();
    fireEvent.click(sw);
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('PRIV-18')).toBeTruthy();
    expect(window.location.search).toContain('proof=1');
    fireEvent.click(sw);
    expect(screen.queryByText('PRIV-18')).toBeNull();
    expect(window.location.search).not.toContain('proof');
  });

  test('UIL-11: the provider starts on when the URL says ?proof=1', () => {
    window.history.replaceState(null, '', '/?proof=1');
    render(
      <ProofProvider>
        <ProofSwitch />
      </ProofProvider>
    );
    expect(screen.getByRole('switch', { name: 'Show proof' }).getAttribute('aria-checked')).toBe(
      'true'
    );
  });

  test('UIL-11: with proof off a rule chip shows plain words only, with proof on it adds the rule ID', () => {
    const off = render(
      <ProofProvider initial={false}>
        <RuleBadge ruleId="META-01" />
      </ProofProvider>
    );
    expect(off.container.textContent).toBe('AI note left in the text');
    expect(off.container.querySelector('.cb-badge-code')).toBeNull();
    off.unmount();
    const on = render(
      <ProofProvider initial={true}>
        <RuleBadge ruleId="META-01" />
      </ProofProvider>
    );
    expect(on.container.querySelector('.cb-badge-code')?.textContent).toBe('META-01');
  });

  test('UIL-11: with proof off an unknown rule ID never shows as a code', () => {
    const { container } = render(<RuleBadge ruleId="DEMO-02" />);
    expect(container.textContent).not.toContain('DEMO-02');
    expect(container.textContent?.length).toBeGreaterThan(0);
  });

  test('UIL-11: a fingerprint shows nothing when proof is off', () => {
    const { container } = render(<FingerprintChip kind="read" fingerprint="5a0dee80" />);
    expect(container.textContent).toBe('');
  });

  test('UIL-11: with proof on every hash has its label', () => {
    render(
      <ProofProvider initial={true}>
        <FingerprintChip kind="read" fingerprint="5a0dee80" />
        <FingerprintChip kind="approved" fingerprint="248b5074" />
        <FingerprintChip kind="submission" fingerprint="864e873c" />
        <FingerprintChip kind="file" fingerprint="16bbf9be" />
      </ProofProvider>
    );
    expect(screen.getByText('Read in full · 5a0dee80')).toBeTruthy();
    expect(screen.getByText('Approved version 248b5074')).toBeTruthy();
    expect(screen.getByText('Submission version 864e873c')).toBeTruthy();
    expect(screen.getByText('File hash 16bbf9be')).toBeTruthy();
  });

  test('UIL-11: a blocked reason keeps its plain words with proof off and on', () => {
    const label = 'Needs 3 approvals including the leader';
    const off = render(<RuleBadge ruleId="POLICY-04" label={label} />);
    expect(off.container.textContent).toBe(label);
    off.unmount();
    const on = render(
      <ProofProvider initial={true}>
        <RuleBadge ruleId="POLICY-04" label={label} />
      </ProofProvider>
    );
    expect(on.container.textContent).toContain(label);
  });
});

describe('UIL-12: calm colors', () => {
  test('UIL-12: a masked phone number reads "Phone number hidden", not "Private information"', () => {
    expect(ruleLabel('PRIV-01')).toBe('Phone number hidden');
    expect(ruleLabel('PRIV-11')).toBe('Private information');
  });

  test('UIL-12: protective outcomes are not blocked tone; things that need a person stay blocked', () => {
    expect(ruleTone('PRIV-01')).toBe('protected');
    expect(ruleTone('PRIV-18')).toBe('protected');
    expect(ruleTone('PRIV-19')).toBe('protected');
    expect(ruleTone('CLAIM-01')).toBe('protected');
    expect(ruleTone('APPR-04')).toBe('protected');
    expect(ruleTone('META-01')).toBe('blocked');
    expect(ruleTone('EVID-01')).toBe('blocked');
    expect(ruleTone('PRIV-11')).toBe('blocked');
  });

  test('UIL-12: RuleBadge uses the protective tone by default for a masked phone and a not-sent sentence', () => {
    const { container } = render(
      <>
        <RuleBadge ruleId="PRIV-01" />
        <RuleBadge ruleId="PRIV-18" recipient="Mina" />
      </>
    );
    expect(container.querySelectorAll('[data-tone="protected"]')).toHaveLength(2);
    expect(container.querySelector('[data-tone="blocked"]')).toBeNull();
  });

  test('UIL-12: the protective tone uses the neutral text color and the accent, never the red', () => {
    const rule = /\.cb-rule\[data-tone='protected'\][^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('--cb-accent');
    expect(rule).not.toContain('--cb-brick');
    expect(css).toMatch(/\.cb-rule\[data-tone='protected'\]\s+\.cb-rule-label\s*\{[^}]*--cb-text/);
  });

  test('UIL-12: "[masked:phone]" displays as "•••• (phone hidden)" and other text is unchanged', () => {
    expect(displayText('Her number is [masked:phone], thanks')).toBe(
      'Her number is •••• (phone hidden), thanks'
    );
    expect(displayText('ID [masked:rrn] and [masked:credit_card]')).toBe(
      'ID •••• (ID number hidden) and •••• (card number hidden)'
    );
    expect(displayText('Nothing to hide')).toBe('Nothing to hide');
  });
});

describe('UIL-15: no separator next to a hidden part', () => {
  test('UIL-15: a chip with a lead separator renders it only when proof is on', () => {
    const { container, rerender } = render(
      <ProofProvider initial={false}>
        <p>
          Approved by Mina
          <FingerprintChip lead=" · " fingerprint="abcd1234" />
        </p>
      </ProofProvider>
    );
    expect(container.textContent).toBe('Approved by Mina');
    rerender(
      <ProofProvider initial={false}>
        <p>
          Approved by Mina
          <FingerprintChip lead=" · " fingerprint="" />
        </p>
      </ProofProvider>
    );
    expect(container.textContent).toBe('Approved by Mina');
  });

  test('UIL-15: with proof on the separator and the chip render together', () => {
    const { container } = render(
      <ProofProvider initial={true}>
        <p>
          Approved by Mina
          <FingerprintChip lead=" · " fingerprint="abcd1234" />
        </p>
      </ProofProvider>
    );
    expect(container.textContent).toMatch(/^Approved by Mina · .*abcd1234$/);
  });
});
