import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx';

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  tone?: 'light' | 'dark';
  children: ReactNode;
}

const PANEL_TONE_CLASSES = {
  dark: 'bg-ink-900/95 text-paper border-white/10 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]',
  light:
    'bg-white text-ink-950 border-sky-500/70 shadow-[0_18px_40px_-24px_rgb(41_53_60/0.16)]',
} as const;

export function Panel({ tone = 'dark', className, children, ...props }: PanelProps) {
  return (
    <div
      className={cx('rounded-lg border', PANEL_TONE_CLASSES[tone], className)}
      {...props}
    >
      {children}
    </div>
  );
}
