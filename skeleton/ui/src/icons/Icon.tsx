import React from 'react';

export type IconName =
  | 'pencil'
  | 'clock'
  | 'check'
  | 'alert'
  | 'lock'
  | 'inbox'
  | 'drafts'
  | 'approvals'
  | 'rules'
  | 'ledger'
  | 'agent';

interface IconProps {
  viewBox: string;
  children: React.ReactNode;
}

const ICONS: Record<IconName, IconProps> = {
  pencil: {
    viewBox: '0 0 16 16',
    children: <path d="M2 14h12M3 11l8-8M11 3l2-2 2 2-2 2M6 10l-3 3" />,
  },
  clock: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <circle cx="8" cy="8" r="6.5" />
        <path d="M8 5v3l2.5 1.5" />
      </>
    ),
  },
  check: {
    viewBox: '0 0 16 16',
    children: <path d="M2 8l4 4 8-8" />,
  },
  alert: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <path d="M8 1.5l6.5 11.5H1.5L8 1.5" />
        <path d="M8 6v3M8 11v.5" />
      </>
    ),
  },
  lock: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <rect x="2" y="6" width="12" height="8" rx="1" />
        <path d="M4 6V4a4 4 0 0 1 8 0v2" />
      </>
    ),
  },
  inbox: {
    viewBox: '0 0 16 16',
    children: <path d="M1.5 4h3l1-2h6l1 2h3v9a1 1 0 0 1-1 1h-12a1 1 0 0 1-1-1V4" />,
  },
  drafts: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <path d="M1.5 3.5h13v9a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-9" />
        <path d="M1.5 3.5L3 1.5h10l1.5 2" />
      </>
    ),
  },
  approvals: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <circle cx="4" cy="4" r="2.5" />
        <path d="M1 8c0-1.1.9-2 2-2h2c1.1 0 2 .9 2 2v5a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V8" />
        <circle cx="12" cy="4" r="2.5" />
        <path d="M9 8c0-1.1.9-2 2-2h2c1.1 0 2 .9 2 2v5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V8" />
      </>
    ),
  },
  rules: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <path d="M2 2h12v12H2z" />
        <path d="M5 5h6M5 8h6M5 11h4" />
      </>
    ),
  },
  ledger: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <path d="M1.5 2h13v12h-13z" />
        <path d="M1.5 4h13M1.5 6.5h13M1.5 9h13M1.5 11.5h13" />
      </>
    ),
  },
  agent: {
    viewBox: '0 0 16 16',
    children: (
      <>
        <circle cx="8" cy="8" r="1.5" />
        <path d="M8 1v2M8 13v2M1 8h2m11 0h2M2.6 2.6l1.4 1.4M11.4 11.4l1.4 1.4M2.6 13.4l1.4-1.4M11.4 4.6l1.4-1.4" />
      </>
    ),
  },
};

export function Icon({ name, label }: { name: IconName; label?: string }) {
  const icon = ICONS[name];
  const props = {
    width: '16',
    height: '16',
    viewBox: icon.viewBox,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.5',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  if (label) {
    return (
      <svg {...props} role="img" aria-label={label}>
        {icon.children}
      </svg>
    );
  }

  return (
    <svg {...props} aria-hidden="true">
      {icon.children}
    </svg>
  );
}
