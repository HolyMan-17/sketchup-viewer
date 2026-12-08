import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

export type BadgeTone = 'neutral' | 'sage' | 'brass' | 'rust' | 'steel';
export type BadgeSurface = 'light' | 'dark';

export interface BadgeProps {
  tone?: BadgeTone;
  surface?: BadgeSurface;
  className?: string;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeSurface, Record<BadgeTone, string>> = {
  dark: {
    neutral: 'bg-ink-800/90 text-fog-100 border-white/12',
    sage: 'bg-sage/15 text-fog-100 border-sage/45',
    brass: 'bg-brass/18 text-fog-100 border-brass/50',
    rust: 'bg-rust/20 text-fog-100 border-rust/50',
    steel: 'bg-ink-800/70 text-steel-400 border-white/10',
  },
  light: {
    neutral: 'bg-fog-200/75 text-ink-900 border-ink-900/12',
    sage: 'bg-sage/18 text-ink-950 border-sage/55',
    brass: 'bg-brass/20 text-ink-950 border-brass/55',
    rust: 'bg-rust/18 text-ink-950 border-rust/50',
    steel: 'bg-fog-200/60 text-ink-700 border-ink-900/10',
  },
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-fog-300',
  sage: 'bg-sage',
  brass: 'bg-brass',
  rust: 'bg-rust',
  steel: 'bg-steel-500',
};

export function Badge({
  tone = 'neutral',
  surface = 'dark',
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] tabular-nums',
        TONE_CLASSES[surface][tone],
        className,
      )}
    >
      <span className={cx('size-1.5 rounded-full shrink-0', DOT_CLASSES[tone])} aria-hidden="true" />
      {children}
    </span>
  );
}
