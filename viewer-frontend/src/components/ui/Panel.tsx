import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx';

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  tone?: 'light' | 'dark';
  children: ReactNode;
}

const PANEL_TONE_CLASSES = {
  dark: 'bg-ink-900/90 text-fog-100 border-white/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]',
  light:
    'bg-fog-100/65 text-ink-950 border-ink-900/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)]',
} as const;

export function Panel({ tone = 'dark', className, children, ...props }: PanelProps) {
  return (
    <div
      className={cx('rounded-lg border backdrop-blur-sm', PANEL_TONE_CLASSES[tone], className)}
      {...props}
    >
      {children}
    </div>
  );
}
