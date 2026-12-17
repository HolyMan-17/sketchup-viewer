import { cx } from '../../lib/cx';

export interface SpinnerProps {
  label?: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export function Spinner({
  label = 'Cargando',
  tone = 'dark',
  className,
}: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cx('inline-flex items-center justify-center', className)}
    >
      <span
        className={cx(
          'size-5 animate-spin rounded-full border-2 border-t-transparent',
          tone === 'dark' ? 'border-fog-200' : 'border-ink-800',
        )}
      />
    </span>
  );
}

export interface ProgressBarProps {
  value: number;
  label?: string;
  className?: string;
}

export function ProgressBar({ value, label = 'Progreso de carga', className }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cx('h-1 w-full overflow-hidden rounded-full bg-stone-300', className)}
    >
      <div
        className="h-full bg-ink-950 transition-[width] duration-150"
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
