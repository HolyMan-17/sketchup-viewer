import studioLogo from '../../assets/logo.png';
import { STUDIO_NAME } from '../../lib/config';
import { cx } from '../../lib/cx';

export interface WordmarkProps {
  tone?: 'light' | 'dark';
  variant?: 'default' | 'compact' | 'icon';
  className?: string;
}

export function Wordmark({ tone = 'dark', variant = 'default', className }: WordmarkProps) {
  return (
    <span
      className={cx(
        'inline-flex min-w-0 items-center select-none',
        variant === 'compact' ? 'gap-1.5' : 'gap-2.5',
        className,
      )}
    >
      <img
        src={studioLogo}
        alt=""
        aria-hidden="true"
        width={40}
        height={40}
        className={cx(
          'shrink-0 object-contain',
          variant === 'icon'
            ? 'h-8 w-8'
            : variant === 'compact'
              ? 'h-7 w-7'
              : 'h-9 w-9 sm:h-10 sm:w-10',
          tone === 'dark' && 'invert brightness-110',
        )}
      />
      <span
        className={cx(
          'font-display tracking-tight leading-tight',
          variant === 'icon'
            ? 'sr-only'
            : variant === 'compact'
              ? 'max-w-[9.5rem] truncate text-sm'
              : 'text-lg sm:text-xl',
          tone === 'dark' ? 'text-paper' : 'text-ink-950',
        )}
      >
        {STUDIO_NAME}
      </span>
    </span>
  );
}
