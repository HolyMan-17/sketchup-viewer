import { X } from 'lucide-react';
import { useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../../lib/cx';

export interface ModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClassName?: string;
}

/** Accessible light-surface native `<dialog>` modal portaled to `document.body`. */
export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClassName = 'max-w-2xl',
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cerrar fondo del diálogo"
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-ink-950/70 backdrop-blur-xs"
      />
      <dialog
        open
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(
          'relative z-10 m-0 flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-xl border border-ink-900/15 bg-paper p-0 text-ink-950 shadow-2xl animate-rise',
          maxWidthClassName,
        )}
      >
        <header className="flex items-start justify-between gap-4 border-b border-ink-900/10 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-2xl tracking-tight text-ink-950">
              {title}
            </h2>
            {subtitle ? <p className="mt-0.5 text-xs text-ink-700">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar diálogo"
            className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-700 transition-colors hover:bg-ink-900/6 hover:text-ink-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-700"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </dialog>
    </div>,
    document.body,
  );
}
