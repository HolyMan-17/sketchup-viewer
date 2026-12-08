import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { Panel } from './Panel';

export interface EmptyStateProps {
  title: string;
  description: string;
  tone?: 'light' | 'dark';
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  tone = 'light',
  action,
  className,
}: EmptyStateProps) {
  return (
    <Panel tone={tone} className={cx('px-6 py-12 text-center', className)}>
      <h2
        className={cx(
          'font-display text-2xl tracking-tight',
          tone === 'light' ? 'text-ink-950' : 'text-fog-100',
        )}
      >
        {title}
      </h2>
      <p
        className={cx(
          'mx-auto mt-2 max-w-md text-sm leading-relaxed',
          tone === 'light' ? 'text-ink-700' : 'text-steel-400',
        )}
      >
        {description}
      </p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </Panel>
  );
}
