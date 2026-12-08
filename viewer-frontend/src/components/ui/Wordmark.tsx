import { STUDIO_NAME } from '../../lib/config';
import { cx } from '../../lib/cx';

export interface WordmarkProps {
  tone?: 'light' | 'dark';
  className?: string;
}

export function Wordmark({ tone = 'dark', className }: WordmarkProps) {
  const strokeColor = tone === 'dark' ? '#DDDEE5' : '#0D1A33';

  return (
    <span className={cx('inline-flex min-w-0 items-center gap-2.5 select-none', className)}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="24"
          height="24"
          rx="4"
          stroke={strokeColor}
          strokeOpacity="0.8"
          strokeWidth="1.5"
        />
        <path d="M8 20V8H20" stroke={strokeColor} strokeWidth="1.5" strokeLinecap="square" />
        <path d="M8 20L20 8" stroke="#C9A15B" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span
        className={cx(
          'font-display text-lg sm:text-xl tracking-tight leading-tight',
          tone === 'dark' ? 'text-fog-100' : 'text-ink-950',
        )}
      >
        {STUDIO_NAME}
      </span>
    </span>
  );
}
