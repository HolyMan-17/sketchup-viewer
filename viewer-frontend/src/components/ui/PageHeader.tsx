import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

export interface PageHeaderProps {
  title: string;
  count?: number;
  countLabel?: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  count,
  countLabel,
  subtitle,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cx(
        'flex flex-col gap-3 border-b border-ink-900/10 pb-5 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div>
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-3xl tracking-tight text-ink-950 sm:text-4xl">
            {title}
          </h1>
          {typeof count === 'number' ? (
            <span className="font-display italic text-xl text-steel-500 tabular-nums">
              {count} {countLabel ?? ''}
            </span>
          ) : null}
        </div>
        {subtitle ? <p className="mt-1 text-sm text-ink-700">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}
