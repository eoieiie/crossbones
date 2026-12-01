import { ReactNode } from 'react';
import { Mark } from './Mark';

export interface NavItem {
  id: string;
  label: string;
  count?: number;
  href: string;
  selected?: boolean;
}

export interface AppFrameProps {
  appName: string;
  personName: string;
  navItems: NavItem[];
  topBarEnd?: ReactNode;
  demoBar?: ReactNode;
  rightRail: ReactNode;
  railFirstWhenNarrow?: boolean;
  children: ReactNode;
}

export function AppFrame({
  appName,
  personName,
  navItems,
  topBarEnd,
  demoBar,
  rightRail,
  railFirstWhenNarrow = false,
  children,
}: AppFrameProps) {
  return (
    <div className={`cb-frame ${railFirstWhenNarrow ? 'cb-frame-rail-first' : ''}`}>
      <header className="cb-frame-top">
        <Mark />
        <div className="cb-crumbs">
          Crossbones / <h1>{appName}</h1> / <strong>{personName}</strong>
        </div>
        <span className="cb-frame-spacer" />
        {topBarEnd}
      </header>

      {demoBar && <div className="cb-frame-demo">{demoBar}</div>}

      <nav className="cb-frame-nav" aria-label="Sections">
        {navItems.map((item) => (
          <a key={item.id} href={item.href} aria-current={item.selected ? 'page' : undefined}>
            {item.label}
            {item.count !== undefined && <span className="cb-count">{item.count}</span>}
          </a>
        ))}
      </nav>

      <main className="cb-frame-main">{children}</main>

      <aside className="cb-frame-rail" aria-label="Side panel">
        {rightRail}
      </aside>
    </div>
  );
}
