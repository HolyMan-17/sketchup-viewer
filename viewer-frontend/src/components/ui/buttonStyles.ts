import { cx } from '../../lib/cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'touch';
export type SurfaceTone = 'light' | 'dark';

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  tone?: SurfaceTone;
  className?: string;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  touch: 'min-h-11 min-w-11 px-4 text-sm gap-2',
};

const VARIANT_CLASSES: Record<SurfaceTone, Record<ButtonVariant, string>> = {
  dark: {
    primary: 'bg-fog-100 text-ink-950 hover:bg-paper border border-transparent',
    secondary:
      'bg-ink-800 text-fog-100 border border-white/12 hover:bg-ink-700 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]',
    ghost: 'bg-transparent text-fog-200 hover:bg-white/8 border border-transparent',
    danger: 'bg-rust/20 text-fog-100 border border-rust/50 hover:bg-rust/30',
  },
  light: {
    primary: 'bg-ink-950 text-fog-100 hover:bg-ink-800 border border-transparent',
    secondary:
      'bg-fog-100/70 text-ink-950 border border-ink-900/12 hover:bg-fog-100 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)]',
    ghost: 'bg-transparent text-ink-800 hover:bg-ink-900/6 border border-transparent',
    danger: 'bg-rust text-paper hover:bg-rust/90 border border-transparent',
  },
};

const FOCUS_CLASSES: Record<SurfaceTone, string> = {
  dark: 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fog-100',
  light: 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700',
};

/** Shared class builder used by both `<Button />` and `<ButtonLink />`. */
export function buttonClassName({
  variant = 'primary',
  size = 'md',
  tone = 'dark',
  className,
}: ButtonStyleOptions = {}): string {
  return cx(
    'inline-flex items-center justify-center rounded-md font-medium tracking-tight transition-colors duration-150 select-none cursor-pointer disabled:opacity-45 disabled:pointer-events-none',
    SIZE_CLASSES[size],
    VARIANT_CLASSES[tone][variant],
    FOCUS_CLASSES[tone],
    className,
  );
}
