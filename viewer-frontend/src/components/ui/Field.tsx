import {
  forwardRef,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from '../../lib/cx';

export interface LabelProps extends LabelHTMLAttributes<HTMLLabelElement> {
  tone?: 'light' | 'dark';
}

export function Label({ tone = 'light', className, ...props }: LabelProps) {
  return (
    <label
      className={cx(
        'block font-mono text-[11px] font-medium uppercase tracking-[0.06em]',
        tone === 'light' ? 'text-ink-700' : 'text-steel-400',
        className,
      )}
      {...props}
    />
  );
}

const CONTROL_BASE =
  'w-full rounded-md border px-3 py-2 text-sm transition-colors duration-150 placeholder:text-steel-500';

const CONTROL_TONE = {
  light:
    'bg-paper border-ink-900/15 text-ink-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700',
  dark: 'bg-ink-950/70 border-white/12 text-fog-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fog-100',
} as const;

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  tone?: 'light' | 'dark';
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ tone = 'light', className, ...props }, ref) => (
    <input ref={ref} className={cx(CONTROL_BASE, CONTROL_TONE[tone], className)} {...props} />
  ),
);
TextInput.displayName = 'TextInput';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  tone?: 'light' | 'dark';
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(
  ({ tone = 'light', className, ...props }, ref) => (
    <textarea ref={ref} className={cx(CONTROL_BASE, CONTROL_TONE[tone], className)} {...props} />
  ),
);
TextArea.displayName = 'TextArea';
