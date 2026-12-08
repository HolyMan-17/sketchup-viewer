import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Maximize2,
  Minus,
  Moon,
  Move,
  Plus,
  Rotate3d,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { memo, useEffect, useState, type RefObject } from 'react';
import { getIsDesktopViewport, useIsDesktop } from '../hooks/useIsDesktop';
import { cx } from '../lib/cx';
import type { StudioBackdrop, TouchNavMode, ViewerGesture } from './ModelViewer3D';
import type { TutorialStep } from './tutorial/tutorialMachine';
import { ViewerTutorial } from './ViewerTutorial';
import { Button, ExpiryPill, Panel, Wordmark } from './ui';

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
        className="w-full max-w-full justify-between gap-2 px-3"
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

function getPillContainerClass(isLight: boolean): string {
  return isLight
    ? 'border-ink-900/12 bg-paper/95 shadow-[inset_0_1px_0_rgb(255_255_255/0.7)]'
    : 'border-white/12 bg-ink-900/95 shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]';
}

function TouchModeToggle({
  backdrop,
  touchNavMode,
  highlightPanToggle,
  onChangeTouchNavMode,
}: {
  backdrop: StudioBackdrop;
  touchNavMode: TouchNavMode;
  highlightPanToggle: boolean;
  onChangeTouchNavMode: (mode: TouchNavMode) => void;
}) {
  const isLight = backdrop === 'light';

  const getSegmentClass = (active: boolean, highlight: boolean) =>
    cx(
      'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium tracking-tight transition-colors duration-150 select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
      active
        ? isLight
          ? 'bg-ink-950 text-fog-100 focus-visible:outline-ink-700'
          : 'bg-fog-100 text-ink-950 focus-visible:outline-fog-100'
        : isLight
          ? 'text-ink-800 hover:bg-ink-900/6 focus-visible:outline-ink-700'
          : 'text-fog-200 hover:bg-white/10 focus-visible:outline-fog-100',
      highlight ? 'ring-2 ring-brass shadow-[0_0_0_3px_rgba(201,161,91,0.28)]' : null,
    );

  return (
    <div
      role="group"
      aria-label="Modo de navegación táctil"
      className={cx(
        'pointer-events-auto inline-flex items-center gap-0.5 rounded-lg border p-0.5',
        getPillContainerClass(isLight),
      )}
    >
      <button
        type="button"
        aria-pressed={touchNavMode === 'rotate'}
        onClick={() => onChangeTouchNavMode('rotate')}
        className={getSegmentClass(touchNavMode === 'rotate', false)}
      >
        <Rotate3d className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Girar</span>
      </button>

      <button
        type="button"
        aria-pressed={touchNavMode === 'pan'}
        onClick={() => onChangeTouchNavMode('pan')}
        className={getSegmentClass(
          touchNavMode === 'pan',
          highlightPanToggle && touchNavMode !== 'pan',
        )}
      >
        <Move className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Mover</span>
        {highlightPanToggle && touchNavMode !== 'pan' ? (
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-brass animate-tut-dot-pulse"
          />
        ) : null}
      </button>
    </div>
  );
}

function MobileZoomPill({
  backdrop,
  onZoomIn,
  onZoomOut,
}: {
  backdrop: StudioBackdrop;
  onZoomIn: () => void;
  onZoomOut: () => void;
}) {
  const isLight = backdrop === 'light';
  const btnClass = cx(
    'inline-flex size-11 items-center justify-center rounded-md transition-colors duration-150 select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
    isLight
      ? 'text-ink-900 hover:bg-ink-900/8 focus-visible:outline-ink-700'
      : 'text-fog-100 hover:bg-white/10 focus-visible:outline-fog-100',
  );

  return (
    <div
      role="group"
      aria-label="Controles de zoom"
      className={cx(
        'pointer-events-auto inline-flex items-center gap-0.5 rounded-lg border p-0.5',
        getPillContainerClass(isLight),
      )}
    >
      <button
        type="button"
        aria-label="Alejar"
        title="Alejar"
        onClick={onZoomOut}
        className={btnClass}
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Acercar"
        title="Acercar"
        onClick={onZoomIn}
        className={btnClass}
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

interface ViewerToolbarProps {
  backdrop: StudioBackdrop;
  showFullscreenButton: boolean;
  onShowHint: () => void;
  onResetCamera: () => void;
  onToggleBackdrop: () => void;
  onToggleFullscreen: () => void;
}

function ViewerToolbar({
  backdrop,
  showFullscreenButton,
  onShowHint,
  onResetCamera,
  onToggleBackdrop,
  onToggleFullscreen,
}: ViewerToolbarProps) {
  const isLight = backdrop === 'light';

  return (
    <div
      role="toolbar"
      aria-label="Controles del visor 3D"
      className="pointer-events-auto flex items-center justify-end gap-1.5 sm:gap-2"
    >
      <Button
        tone={backdrop}
        variant="secondary"
        size="touch"
        aria-label="Mostrar guía de navegación"
        title="Guía de navegación"
        onClick={onShowHint}
        className="size-11 px-0"
      >
        <HelpCircle className="size-4" aria-hidden="true" />
      </Button>

      <Button
        tone={backdrop}
        variant="secondary"
        size="touch"
        aria-label="Restablecer cámara (R)"
        title="Restablecer vista (R)"
        onClick={onResetCamera}
        className="size-11 px-0"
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
        className="size-11 px-0"
      >
        {isLight ? (
          <Moon className="size-4" aria-hidden="true" />
        ) : (
          <Sun className="size-4" aria-hidden="true" />
        )}
      </Button>

      {showFullscreenButton ? (
        <Button
          tone={backdrop}
          variant="secondary"
          size="touch"
          aria-label="Pantalla completa (F)"
          title="Pantalla completa (F)"
          onClick={onToggleFullscreen}
          className="size-11 px-0"
        >
          <Maximize2 className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}

export interface ViewerHudProps {
  containerRef?: RefObject<HTMLDivElement | null>;
  title: string;
  clientName: string;
  quoteRef: string | null;
  notes: string | null;
  expiresAt: number;
  backdrop: StudioBackdrop;
  touchNavMode: TouchNavMode;
  highlightPanToggle: boolean;
  showGestureHint: boolean;
  tutorialSession: number;
  tutorialStartStep: 'welcome' | 'rotate';
  lastGesture: { gesture: ViewerGesture; id: number } | null;
  canFullscreen: boolean;
  onChangeTouchNavMode: (mode: TouchNavMode) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onTutorialStepChange: (step: TutorialStep) => void;
  onShowHint: () => void;
  onDismissHint: () => void;
  onResetCamera: () => void;
  onToggleBackdrop: () => void;
  onToggleFullscreen: () => void;
}

export const ViewerHud = memo(function ViewerHud({
  containerRef,
  title,
  clientName,
  quoteRef,
  notes,
  expiresAt,
  backdrop,
  touchNavMode,
  highlightPanToggle,
  showGestureHint,
  tutorialSession,
  tutorialStartStep,
  lastGesture,
  canFullscreen,
  onChangeTouchNavMode,
  onZoomIn,
  onZoomOut,
  onTutorialStepChange,
  onShowHint,
  onDismissHint,
  onResetCamera,
  onToggleBackdrop,
  onToggleFullscreen,
}: ViewerHudProps) {
  const isDesktop = useIsDesktop();
  const [infoOpen, setInfoOpen] = useState<boolean>(getIsDesktopViewport);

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

  const footerOpacityClass = showGestureHint
    ? 'opacity-100'
    : 'opacity-100 group-data-[interacting=true]/hud:opacity-30';

  return (
    <div
      ref={containerRef}
      data-interacting="false"
      className="group/hud pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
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
          <ViewerTutorial
            key={tutorialSession}
            backdrop={backdrop}
            clientName={clientName}
            title={title}
            initialStep={tutorialStartStep}
            touchNavMode={touchNavMode}
            lastGesture={lastGesture}
            onStepChange={onTutorialStepChange}
            onDismiss={onDismissHint}
          />
        ) : null}
      </div>

      {isDesktop ? (
        <footer
          className={cx(
            'flex items-end justify-between gap-3 transition-opacity duration-200 will-change-[opacity]',
            footerOpacityClass,
          )}
        >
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
            showFullscreenButton={canFullscreen}
            onShowHint={onShowHint}
            onResetCamera={onResetCamera}
            onToggleBackdrop={onToggleBackdrop}
            onToggleFullscreen={onToggleFullscreen}
          />
        </footer>
      ) : (
        <footer
          className={cx(
            'flex flex-col gap-2 transition-opacity duration-200 will-change-[opacity]',
            footerOpacityClass,
          )}
        >
          {infoOpen ? (
            <aside className="pointer-events-auto w-full">
              <ProjectInfoCard
                title={title}
                clientName={clientName}
                quoteRef={quoteRef}
                notes={notes}
                backdrop={backdrop}
                open={true}
                onToggle={() => setInfoOpen(false)}
              />
            </aside>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <TouchModeToggle
              backdrop={backdrop}
              touchNavMode={touchNavMode}
              highlightPanToggle={highlightPanToggle}
              onChangeTouchNavMode={onChangeTouchNavMode}
            />
            <MobileZoomPill backdrop={backdrop} onZoomIn={onZoomIn} onZoomOut={onZoomOut} />
          </div>

          <div className="flex items-center justify-between gap-2">
            <aside className="pointer-events-auto min-w-0 flex-1">
              {!infoOpen ? (
                <ProjectInfoCard
                  title={title}
                  clientName={clientName}
                  quoteRef={quoteRef}
                  notes={notes}
                  backdrop={backdrop}
                  open={false}
                  onToggle={() => setInfoOpen(true)}
                />
              ) : null}
            </aside>

            <ViewerToolbar
              backdrop={backdrop}
              showFullscreenButton={false}
              onShowHint={onShowHint}
              onResetCamera={onResetCamera}
              onToggleBackdrop={onToggleBackdrop}
              onToggleFullscreen={onToggleFullscreen}
            />
          </div>
        </footer>
      )}
    </div>
  );
});
