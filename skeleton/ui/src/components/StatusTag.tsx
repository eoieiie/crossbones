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
