import { cx } from '../../lib/cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent' | 'white';
export type ButtonSize = 'sm' | 'md' | 'touch' | 'lg';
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
  lg: 'min-h-14 px-8 py-3.5 text-base font-semibold gap-2.5 rounded-lg',
};

const VARIANT_CLASSES: Record<SurfaceTone, Record<ButtonVariant, string>> = {
  dark: {
    primary: 'bg-white text-ink-950 hover:bg-paper border border-transparent',
    secondary:
      'bg-ink-800 text-paper border border-white/12 hover:bg-ink-700 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]',
    ghost: 'bg-transparent text-fog-200 hover:bg-white/8 border border-transparent',
    danger: 'bg-rust/20 text-paper border border-rust/50 hover:bg-rust/30',
    accent:
      'bg-brass text-white hover:bg-brass/90 font-semibold border border-transparent shadow-[0_10px_30px_-10px_rgb(68_87_109/0.45)]',
    white:
      'bg-white text-ink-950 hover:bg-paper border border-transparent shadow-[0_14px_36px_-12px_rgb(255_255_255/0.35)]',
  },
  light: {
    primary:
      'bg-ink-800 text-white hover:bg-ink-950 border border-transparent shadow-[0_10px_24px_-12px_rgb(68_87_109/0.45)]',
    secondary:
      'bg-white text-ink-950 border border-sky-500/80 hover:bg-sky-400/50 shadow-[inset_0_1px_0_rgb(255_255_255/0.9)]',
    ghost: 'bg-transparent text-ink-800 hover:bg-ink-950/6 border border-transparent',
    danger: 'bg-rust text-white hover:bg-rust/90 border border-transparent',
    accent: 'bg-brass text-white hover:bg-brass/90 font-semibold border border-transparent',
    white: 'bg-white text-ink-950 hover:bg-sky-400/50 border border-sky-500/70 shadow-sm',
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
