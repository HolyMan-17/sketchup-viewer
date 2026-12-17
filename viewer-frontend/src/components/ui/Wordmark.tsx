import studioLogo from '../../assets/logo.png';
import { STUDIO_NAME } from '../../lib/config';
import { cx } from '../../lib/cx';

export interface WordmarkProps {
  tone?: 'light' | 'dark';
  className?: string;
}

export function Wordmark({ tone = 'dark', className }: WordmarkProps) {
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-2.5 select-none', className)}>
      <img
        src={studioLogo}
        alt=""
        aria-hidden="true"
        width={40}
        height={40}
        className={cx(
          'h-9 w-9 sm:h-10 sm:w-10 shrink-0 object-contain',
          tone === 'dark' && 'invert brightness-110',
        )}
      />
      <span
        className={cx(
          'font-display text-lg sm:text-xl tracking-tight leading-tight',
          tone === 'dark' ? 'text-paper' : 'text-ink-950',
        )}
      >
        {STUDIO_NAME}
      </span>
    </span>
  );
}
