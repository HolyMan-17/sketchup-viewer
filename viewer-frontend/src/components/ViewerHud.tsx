import { ChevronDown, ChevronUp, Maximize2, Moon, RotateCcw, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cx } from '../lib/cx';
import type { StudioBackdrop } from './ModelViewer3D';
import { Button, ExpiryPill, Panel, Wordmark } from './ui';

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(min-width: 768px)').matches;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

interface ProjectInfoCardProps {
  title: string;
  clientName: string;
  quoteRef: string | null;
  notes: string | null;
  backdrop: StudioBackdrop;
  open: boolean;
  onToggle: () => void;
}

function ProjectInfoCard({
  title,
  clientName,
  quoteRef,
  notes,
  backdrop,
  open,
  onToggle,
}: ProjectInfoCardProps) {
  if (!open) {
    return (
      <Button
        tone={backdrop}
        variant="secondary"
        size="touch"
        aria-expanded={false}
        onClick={onToggle}
        className="max-w-full justify-between gap-3"
      >
        <span className="truncate font-display text-lg tracking-tight">{title}</span>
        <ChevronUp className="size-4 shrink-0" aria-hidden="true" />
      </Button>
    );
  }

  const isLight = backdrop === 'light';

  return (
    <Panel tone={backdrop} className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <p
              className={cx(
                'font-mono text-[11px] uppercase tracking-[0.06em]',
                isLight ? 'text-ink-700' : 'text-steel-400',
              )}
            >
              {clientName}
            </p>
            {quoteRef ? (
              <span
                className={cx(
                  'font-mono text-[11px] tabular-nums',
                  isLight ? 'text-ink-700' : 'text-fog-300',
                )}
              >
                {quoteRef}
              </span>
            ) : null}
          </div>
          <h1
            className={cx(
              'mt-1 font-display text-2xl sm:text-3xl tracking-tight',
              isLight ? 'text-ink-950' : 'text-fog-100',
            )}
          >
            {title}
          </h1>
        </div>

        <Button
          tone={backdrop}
          variant="ghost"
          size="touch"
          aria-label="Ocultar información del proyecto"
          aria-expanded={true}
          onClick={onToggle}
          className="-mr-2 -mt-2 px-0"
        >
          <ChevronDown className="size-4" aria-hidden="true" />
        </Button>
      </div>

      {notes ? (
        <p className={cx('mt-2 text-sm leading-relaxed', isLight ? 'text-ink-800' : 'text-fog-200')}>
          {notes}
        </p>
      ) : null}
    </Panel>
  );
}

interface ViewerToolbarProps {
  backdrop: StudioBackdrop;
  canFullscreen: boolean;
  onResetCamera: () => void;
  onToggleBackdrop: () => void;
  onToggleFullscreen: () => void;
}

function ViewerToolbar({
  backdrop,
  canFullscreen,
  onResetCamera,
  onToggleBackdrop,
  onToggleFullscreen,
}: ViewerToolbarProps) {
  const isLight = backdrop === 'light';

  return (
    <div
      role="toolbar"
      aria-label="Controles del visor 3D"
      className="pointer-events-auto flex items-center justify-end gap-2"
    >
      <Button
        tone={backdrop}
        variant="secondary"
        size="touch"
        aria-label="Restablecer cámara (R)"
        title="Restablecer vista (R)"
        onClick={onResetCamera}
        className="px-0"
      >
        <RotateCcw className="size-4" aria-hidden="true" />
      </Button>

      <Button
        tone={backdrop}
        variant="secondary"
        size="touch"
        aria-label={isLight ? 'Cambiar a estudio oscuro' : 'Cambiar a estudio claro'}
        title={isLight ? 'Fondo oscuro' : 'Fondo claro'}
        onClick={onToggleBackdrop}
        className="px-0"
      >
        {isLight ? (
          <Moon className="size-4" aria-hidden="true" />
        ) : (
          <Sun className="size-4" aria-hidden="true" />
        )}
      </Button>

      {canFullscreen ? (
        <Button
          tone={backdrop}
          variant="secondary"
          size="touch"
          aria-label="Pantalla completa (F)"
          title="Pantalla completa (F)"
          onClick={onToggleFullscreen}
          className="px-0"
        >
          <Maximize2 className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

export interface ViewerHudProps {
  title: string;
  clientName: string;
  quoteRef: string | null;
  notes: string | null;
  expiresAt: number;
  backdrop: StudioBackdrop;
  showGestureHint: boolean;
  canFullscreen: boolean;
  onDismissHint: () => void;
  onResetCamera: () => void;
  onToggleBackdrop: () => void;
  onToggleFullscreen: () => void;
}

export function ViewerHud({
  title,
  clientName,
  quoteRef,
  notes,
  expiresAt,
  backdrop,
  showGestureHint,
  canFullscreen,
  onDismissHint,
  onResetCamera,
  onToggleBackdrop,
  onToggleFullscreen,
}: ViewerHudProps) {
  const [infoOpen, setInfoOpen] = useState<boolean>(isDesktopViewport);

  useEffect(() => {
    if (!showGestureHint) {
      return;
    }
    const timer = window.setTimeout(onDismissHint, 5500);
    return () => window.clearTimeout(timer);
  }, [showGestureHint, onDismissHint]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isEditableTarget(event.target)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === 'r') {
        event.preventDefault();
        onResetCamera();
      } else if (key === 'i') {
        event.preventDefault();
        setInfoOpen((open) => !open);
      } else if (key === 'f' && canFullscreen) {
        event.preventDefault();
        onToggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canFullscreen, onResetCamera, onToggleFullscreen]);

  const isLight = backdrop === 'light';

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div>
        <header className="flex items-center justify-between gap-3">
          <div className="pointer-events-auto">
            <Wordmark tone={backdrop} />
          </div>
          <div className="pointer-events-auto shrink-0">
            <ExpiryPill expiresAt={expiresAt} surface={backdrop} />
          </div>
        </header>

        {showGestureHint ? (
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={onDismissHint}
              className={cx(
                'pointer-events-auto min-h-9 rounded-full border px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] backdrop-blur-sm transition-opacity duration-150 cursor-pointer',
                isLight
                  ? 'border-ink-900/12 bg-paper/85 text-ink-900'
                  : 'border-white/12 bg-ink-900/85 text-fog-200',
              )}
            >
              Arrastra para rotar · Pellizca o usa la rueda para acercar
            </button>
          </div>
        ) : null}
      </div>

      <footer className="flex flex-col-reverse gap-3 md:flex-row md:items-end md:justify-between">
        <aside className="pointer-events-auto max-w-md">
          <ProjectInfoCard
            title={title}
            clientName={clientName}
            quoteRef={quoteRef}
            notes={notes}
            backdrop={backdrop}
            open={infoOpen}
            onToggle={() => setInfoOpen((open) => !open)}
          />
        </aside>

        <ViewerToolbar
          backdrop={backdrop}
          canFullscreen={canFullscreen}
          onResetCamera={onResetCamera}
          onToggleBackdrop={onToggleBackdrop}
          onToggleFullscreen={onToggleFullscreen}
        />
      </footer>
    </div>
  );
}
