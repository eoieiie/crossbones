import React from 'react';
import { Icon } from '../icons/Icon';

export type StatusTone = 'neutral' | 'wait' | 'done' | 'block' | 'kept';

const TONE_ICONS: Record<StatusTone, React.ComponentProps<typeof Icon>['name']> = {
  neutral: 'pencil',
  wait: 'clock',
  done: 'check',
  block: 'alert',
  kept: 'lock',
};

/**
 * VIS-08. The icon of a status, colored by its tone through CSS. It keeps the cb-dot class so
 * existing callers and tests find it; it is no longer a colored dot.
 */
export function StatusIcon({ tone }: { tone: StatusTone }) {
  return (
    <span className="cb-dot" data-icon-tone={tone} aria-hidden="true">
      <Icon name={TONE_ICONS[tone]} />
    </span>
  );
}

export function StatusTag({ tone, label }: { tone: StatusTone; label: string }) {
  const iconName = TONE_ICONS[tone];
  return (
    <span
      className="cb-status"
      data-tone={tone}
      data-testid="status-tag"
      style={{
        color: `var(--cb-${tone === 'neutral' ? 'muted' : tone})`,
      }}
    >
      <Icon name={iconName} />
      {label}
    </span>
  );
}
