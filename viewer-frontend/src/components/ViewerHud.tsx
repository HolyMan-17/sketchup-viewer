import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Info,
  Maximize2,
  Minus,
  Moon,
  Move,
  Plus,
  Rotate3d,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import { memo, useEffect, useState, type RefObject } from 'react';
import { getIsCompactLandscapeViewport, getIsDesktopViewport, useIsCompactLandscape, useIsDesktop } from '../hooks/useIsDesktop';
import { cx } from '../lib/cx';
import type { CameraViewPreset, SceneEntitySummary, StudioBackdrop, TouchNavMode, ViewerGesture } from './ModelViewer3D';
import type { TutorialStep } from './tutorial/tutorialMachine';
import { CameraViewIcon } from './icons/CameraViewIcon';
import { ViewerTutorial, type TutorialEvent } from './ViewerTutorial';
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
  iconOnlyOnNarrow?: boolean;
  compactLandscape?: boolean;
  onToggle: () => void;
}

function ProjectInfoCard({
  title,
  clientName,
  quoteRef,
  notes,
  backdrop,
  open,
  iconOnlyOnNarrow = false,
  compactLandscape = false,
  onToggle,
}: ProjectInfoCardProps) {
  if (!open) {
    if (iconOnlyOnNarrow) {
      return (
        <Button
          tone={backdrop}
          variant="secondary"
          size="touch"
          aria-expanded={false}
          aria-label={title}
          title={title}
          onClick={onToggle}
          className="size-11 px-0 min-[380px]:w-full min-[380px]:justify-between min-[380px]:gap-2 min-[380px]:px-3"
        >
          <Info className="size-4 shrink-0 min-[380px]:hidden" aria-hidden="true" />
          <span className="sr-only min-[380px]:not-sr-only min-[380px]:truncate font-display text-base tracking-tight">
            {title}
          </span>
          <ChevronUp className="hidden size-4 shrink-0 min-[380px]:inline-block" aria-hidden="true" />
        </Button>
      );
    }

    return (
      <Button
        tone={backdrop}
        variant="secondary"
        size="touch"
        aria-expanded={false}
        onClick={onToggle}
        className={cx(
          'w-full max-w-full justify-between gap-1.5',
          compactLandscape ? 'px-2.5' : 'px-3',
        )}
      >
        <span className={cx('truncate font-display tracking-tight', compactLandscape ? 'text-base' : 'text-lg')}>
          {title}
        </span>
        <ChevronUp className="size-4 shrink-0" aria-hidden="true" />
      </Button>
    );
  }

  const isLight = backdrop === 'light';

  return (
    <Panel tone={backdrop} className={cx(compactLandscape ? 'max-h-[45dvh] overflow-y-auto p-3' : 'p-4 sm:p-5')}>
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


interface ProjectInfoModalProps {
  title: string;
  clientName: string;
  quoteRef: string | null;
  notes: string | null;
  backdrop: StudioBackdrop;
  compactLandscape: boolean;
  onClose: () => void;
}

function ProjectInfoModal({
  title,
  clientName,
  quoteRef,
  notes,
  backdrop,
  compactLandscape,
  onClose,
}: ProjectInfoModalProps) {
  const isLight = backdrop === 'light';

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div
      data-testid="project-info-modal"
      data-presentation={compactLandscape ? 'dialog' : 'sheet'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-project-info-title"
      onClick={onClose}
      className={cx(
        'pointer-events-auto fixed inset-0 z-30 flex backdrop-blur-[3px] animate-rise',
        isLight ? 'bg-ink-950/28' : 'bg-black/50',
        compactLandscape ? 'items-center justify-center p-3' : 'items-end justify-center p-0 sm:p-4',
      )}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={cx(
          'w-full border shadow-[0_24px_60px_-20px_rgba(41,53,60,0.42)]',
          isLight
            ? 'border-sky-400/90 bg-white/98 text-ink-950'
            : 'border-steel-500/45 bg-[#33424E]/98 text-fog-100',
          compactLandscape
            ? 'max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl p-4'
            : 'max-w-lg max-h-[75dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]',
        )}
      >
        {!compactLandscape ? (
          <div className="mb-3 flex justify-center" aria-hidden="true">
            <span
              className={cx(
                'h-1 w-10 rounded-full',
                isLight ? 'bg-sky-500/80' : 'bg-steel-500/60',
              )}
            />
          </div>
        ) : null}

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={cx(
                  'font-mono text-[11px] font-medium uppercase tracking-[0.08em]',
                  isLight ? 'text-ink-700' : 'text-steel-400',
                )}
              >
                {clientName}
              </p>
              {quoteRef ? (
                <span
                  className={cx(
                    'rounded-full border px-2 py-0.5 font-mono text-[10px] tabular-nums',
                    isLight
                      ? 'border-sky-400 bg-sky-200/70 text-ink-800'
                      : 'border-steel-500/40 bg-ink-950/60 text-fog-200',
                  )}
                >
                  {quoteRef}
                </span>
              ) : null}
            </div>
            <h1
              id="mobile-project-info-title"
              className={cx(
                'mt-1 font-display tracking-tight',
                compactLandscape ? 'text-2xl' : 'text-[28px] leading-tight',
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
            onClick={onClose}
            className="-mr-2 -mt-1 size-11 shrink-0 px-0"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {notes ? (
          <p
            className={cx(
              'mt-3 text-sm leading-relaxed whitespace-pre-line',
              isLight ? 'text-ink-800' : 'text-fog-200',
            )}
          >
            {notes}
          </p>
        ) : (
          <p
            className={cx(
              'mt-3 text-xs italic',
              isLight ? 'text-ink-700/80' : 'text-steel-400',
            )}
          >
            Sin notas adicionales para este presupuesto.
          </p>
        )}
      </div>
    </div>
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
  iconOnly = false,
  highlightRotateToggle = false,
  highlightPanToggle,
  onChangeTouchNavMode,
}: {
  backdrop: StudioBackdrop;
  touchNavMode: TouchNavMode;
  iconOnly?: boolean;
  highlightRotateToggle?: boolean;
  highlightPanToggle: boolean;
  onChangeTouchNavMode: (mode: TouchNavMode) => void;
}) {
  const isLight = backdrop === 'light';

  const getSegmentClass = (active: boolean, highlight: boolean) =>
    cx(
      'relative inline-flex min-h-11 items-center justify-center rounded-md text-xs font-medium tracking-tight transition-colors duration-150 select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
      iconOnly ? 'min-w-10 w-10 px-0' : 'gap-1.5 px-2.5',
      active
        ? isLight
          ? 'bg-ink-800 text-white focus-visible:outline-ink-700'
          : 'bg-fog-100 text-ink-950 focus-visible:outline-fog-100'
        : isLight
          ? 'text-ink-800 hover:bg-ink-900/6 focus-visible:outline-ink-700'
          : 'text-fog-200 hover:bg-white/10 focus-visible:outline-fog-100',
      highlight ? 'animate-tut-spotlight' : null,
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
        title="Girar"
        aria-pressed={touchNavMode === 'rotate'}
        onClick={() => onChangeTouchNavMode('rotate')}
        className={getSegmentClass(touchNavMode === 'rotate', highlightRotateToggle)}
      >
        <Rotate3d className={cx('shrink-0', iconOnly ? 'size-4' : 'size-3.5')} aria-hidden="true" />
        <span className={iconOnly ? 'sr-only' : undefined}>Girar</span>
      </button>

      <button
        type="button"
        title="Mover"
        aria-pressed={touchNavMode === 'pan'}
        onClick={() => onChangeTouchNavMode('pan')}
        className={getSegmentClass(touchNavMode === 'pan', highlightPanToggle)}
      >
        <Move className={cx('shrink-0', iconOnly ? 'size-4' : 'size-3.5')} aria-hidden="true" />
        <span className={iconOnly ? 'sr-only' : undefined}>Mover</span>
        {highlightPanToggle && touchNavMode !== 'pan' ? (
          <span
            aria-hidden="true"
            className={cx(
              'size-1.5 shrink-0 rounded-full bg-[#E09F3E] animate-tut-dot-pulse',
              iconOnly ? 'absolute right-1 top-1' : '',
            )}
          />
        ) : null}
      </button>
    </div>
  );
}

function MobileZoomPill({
  backdrop,
  orientation = 'vertical',
  highlighted = false,
  onZoomIn,
  onZoomOut,
}: {
  backdrop: StudioBackdrop;
  orientation?: 'horizontal' | 'vertical';
  highlighted?: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
}) {
  const isLight = backdrop === 'light';
  const isVertical = orientation === 'vertical';
  const btnClass = cx(
    'inline-flex size-11 items-center justify-center rounded-md transition-colors duration-150 select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
    isLight
      ? 'text-ink-900 hover:bg-ink-900/8 focus-visible:outline-ink-700'
      : 'text-fog-100 hover:bg-white/10 focus-visible:outline-fog-100',
  );

  const zoomInButton = (
    <button
      type="button"
      aria-label="Acercar"
      title="Acercar"
      onClick={onZoomIn}
      className={btnClass}
    >
      <Plus className="size-4" aria-hidden="true" />
    </button>
  );

  const zoomOutButton = (
    <button
      type="button"
      aria-label="Alejar"
      title="Alejar"
      onClick={onZoomOut}
      className={btnClass}
    >
      <Minus className="size-4" aria-hidden="true" />
    </button>
  );

  return (
    <div
      role="group"
      aria-label="Controles de zoom"
      className={cx(
        'pointer-events-auto inline-flex items-center gap-0.5 rounded-lg border p-0.5 transition-shadow',
        isVertical ? 'flex-col' : 'flex-row',
        getPillContainerClass(isLight),
        highlighted && 'animate-tut-spotlight',
      )}
    >
      {isVertical ? (
        <>
          {zoomInButton}
          {zoomOutButton}
        </>
      ) : (
        <>
          {zoomOutButton}
          {zoomInButton}
        </>
      )}
    </div>
  );
}

const CAMERA_VIEW_OPTIONS: ReadonlyArray<{
  id: CameraViewPreset;
  label: string;
  title: string;
}> = [
  { id: 'iso', label: '3/4', title: 'Vista perspectiva 3/4 (1)' },
  { id: 'front', label: 'Frente', title: 'Vista frontal (2)' },
  { id: 'back', label: 'Atrás', title: 'Vista trasera (3)' },
  { id: 'left', label: 'Izq.', title: 'Vista lateral izquierda (4)' },
  { id: 'right', label: 'Der.', title: 'Vista lateral derecha (5)' },
  { id: 'top', label: 'Aérea', title: 'Vista aérea superior (6)' },
];

function EntitySwitcherPill({
  backdrop,
  entities,
  activeEntityId,
  compact = false,
  highlighted = false,
  onSelectEntity,
}: {
  backdrop: StudioBackdrop;
  entities: SceneEntitySummary[];
  activeEntityId: string | null;
  compact?: boolean;
  highlighted?: boolean;
  onSelectEntity: (entityId: string | null) => void;
}) {
  if (entities.length < 2) {
    return null;
  }
  const isLight = backdrop === 'light';
  const getItemClass = (active: boolean) =>
    cx(
      'inline-flex shrink-0 items-center justify-center rounded-md font-medium tracking-tight transition-colors duration-150 select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
      compact ? 'h-7 px-2 text-[11px]' : 'h-8 md:h-9 px-2.5 md:px-3 text-[11px] md:text-xs',
      active
        ? isLight
          ? 'bg-ink-800 text-white focus-visible:outline-ink-700'
          : 'bg-fog-100 text-ink-950 focus-visible:outline-fog-100'
        : isLight
          ? 'text-ink-800 hover:bg-ink-900/6 focus-visible:outline-ink-700'
          : 'text-fog-200 hover:bg-white/10 focus-visible:outline-fog-100',
    );

  return (
    <div
      role="group"
      aria-label="Enfocar módulo 3D"
      className={cx(
        'pointer-events-auto inline-flex max-w-full items-center gap-0.5 overflow-x-auto no-scrollbar rounded-lg border p-0.5 transition-shadow',
        getPillContainerClass(isLight),
        highlighted && 'animate-tut-spotlight',
      )}
    >
      <button
        type="button"
        aria-pressed={activeEntityId === null}
        onClick={() => onSelectEntity(null)}
        className={getItemClass(activeEntityId === null)}
      >
        Todo
      </button>
      {entities.map((entity, idx) => (
        <button
          key={entity.id}
          type="button"
          title={entity.label}
          aria-pressed={activeEntityId === entity.id}
          onClick={() => onSelectEntity(entity.id)}
          className={getItemClass(activeEntityId === entity.id)}
        >
          {compact ? (
            <>
              <span className="sr-only">{entity.label}</span>
              <span aria-hidden="true">{idx + 1}</span>
            </>
          ) : (
            entity.label
          )}
        </button>
      ))}
    </div>
  );
}

function CameraViewBar({
  backdrop,
  activeView,
  orientation = 'horizontal',
  iconOnly = false,
  highlighted = false,
  onSelectView,
}: {
  backdrop: StudioBackdrop;
  activeView: CameraViewPreset;
  orientation?: 'horizontal' | 'vertical';
  iconOnly?: boolean;
  highlighted?: boolean;
  onSelectView: (preset: CameraViewPreset) => void;
}) {
  const isLight = backdrop === 'light';
  const isVertical = orientation === 'vertical';
  return (
    <div
      role="group"
      aria-label="Ángulos de cámara estándar"
      className={cx(
        'pointer-events-auto inline-flex items-center gap-0.5 rounded-lg border p-0.5 transition-shadow',
        isVertical
          ? 'flex-col'
          : 'max-w-full flex-row overflow-x-auto no-scrollbar',
        getPillContainerClass(isLight),
        highlighted && 'animate-tut-spotlight',
      )}
    >
      {CAMERA_VIEW_OPTIONS.map((opt) => {
        const active = activeView === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            title={opt.title}
            aria-label={iconOnly ? opt.label : undefined}
            aria-pressed={active}
            onClick={() => onSelectView(opt.id)}
            className={cx(
              'inline-flex shrink-0 items-center justify-center rounded-md font-medium tracking-tight transition-colors duration-150 select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
              iconOnly
                ? 'size-9'
                : isVertical
                  ? 'h-6 w-11 px-1 text-[10px]'
                  : 'h-8 md:h-9 px-2 md:px-2.5 text-[11px] md:text-xs',
              active
                ? isLight
                  ? 'bg-ink-800 text-white focus-visible:outline-ink-700'
                  : 'bg-fog-100 text-ink-950 focus-visible:outline-fog-100'
                : isLight
                  ? 'text-ink-800 hover:bg-ink-900/6 focus-visible:outline-ink-700'
                  : 'text-fog-200 hover:bg-white/10 focus-visible:outline-fog-100',
            )}
          >
            {iconOnly ? <CameraViewIcon view={opt.id} className="size-[18px]" /> : opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface ViewerToolbarProps {
  backdrop: StudioBackdrop;
  showFullscreenButton: boolean;
  highlightHelpAndReset?: boolean;
  onShowHint: () => void;
  onResetCamera: () => void;
  onToggleBackdrop: () => void;
  onToggleFullscreen: () => void;
}

function ViewerToolbar({
  backdrop,
  showFullscreenButton,
  highlightHelpAndReset = false,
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
        className={cx('size-11 px-0', highlightHelpAndReset && 'animate-tut-spotlight')}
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
        className={cx('size-11 px-0', highlightHelpAndReset && 'animate-tut-spotlight')}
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
  highlightRotateToggle?: boolean;
  highlightPanToggle: boolean;
  highlightZoomPill?: boolean;
  highlightViewBar?: boolean;
  highlightHelpAndReset?: boolean;
  highlightEntitySwitcher?: boolean;
  lastTutorialEvent?: TutorialEvent | null;
  showGestureHint: boolean;
  tutorialSession: number;
  tutorialStartStep: 'welcome' | 'rotate';
  lastGesture: { gesture: ViewerGesture; id: number } | null;
  canFullscreen: boolean;
  entities?: SceneEntitySummary[];
  activeEntityId?: string | null;
  activeView?: CameraViewPreset;
  onSelectEntity?: (entityId: string | null) => void;
  onSelectView?: (preset: CameraViewPreset) => void;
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
  highlightRotateToggle = false,
  highlightPanToggle,
  highlightZoomPill = false,
  highlightViewBar = false,
  highlightHelpAndReset = false,
  highlightEntitySwitcher = false,
  lastTutorialEvent = null,
  showGestureHint,
  tutorialSession,
  tutorialStartStep,
  lastGesture,
  canFullscreen,
  entities = [],
  activeEntityId = null,
  activeView = 'iso',
  onSelectEntity,
  onSelectView,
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
  const isDesktopViewport = useIsDesktop();
  const isCompactLandscape = useIsCompactLandscape();
  const isDesktop = isDesktopViewport && !isCompactLandscape;
  const [infoOpen, setInfoOpen] = useState<boolean>(
    () => getIsDesktopViewport() && !getIsCompactLandscapeViewport(),
  );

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
      } else if (onSelectView && key >= '1' && key <= '6') {
        const idx = Number(key) - 1;
        const option = CAMERA_VIEW_OPTIONS[idx];
        if (option) {
          event.preventDefault();
          onSelectView(option.id);
        }
      } else if (event.key === 'Tab' && onSelectEntity && entities.length >= 2) {
        event.preventDefault();
        const currentIdx = activeEntityId
          ? entities.findIndex((e) => e.id === activeEntityId)
          : -1;
        const nextIdx = currentIdx + 1;
        onSelectEntity(nextIdx < entities.length ? entities[nextIdx]!.id : null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeEntityId, canFullscreen, entities, onResetCamera, onSelectEntity, onSelectView, onToggleFullscreen]);

  const footerOpacityClass = showGestureHint
    ? 'opacity-100'
    : 'opacity-100 group-data-[interacting=true]/hud:opacity-30';

  const tutorialNode = showGestureHint ? (
    <ViewerTutorial
      key={tutorialSession}
      backdrop={backdrop}
      clientName={clientName}
      title={title}
      initialStep={tutorialStartStep}
      touchNavMode={touchNavMode}
      hasMultipleModules={entities.length >= 2}
      compactLandscape={isCompactLandscape}
      lastGesture={lastGesture}
      lastTutorialEvent={lastTutorialEvent}
      onStepChange={onTutorialStepChange}
      onDismiss={onDismissHint}
    />
  ) : null;

  const hasMultipleModules = Boolean(onSelectEntity && entities.length >= 2);
  const isPortraitMobile = !isDesktop && !isCompactLandscape;

  return (
    <div
      ref={containerRef}
      data-interacting="false"
      data-hud-layout={isCompactLandscape ? 'landscape-mobile' : isDesktop ? 'desktop' : 'portrait-mobile'}
      className={cx(
        'group/hud pointer-events-none absolute inset-0 z-10 flex flex-col justify-between gap-1.5',
        isCompactLandscape
          ? 'p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]'
          : isPortraitMobile
            ? 'p-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.625rem,env(safe-area-inset-bottom))]'
            : 'p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]',
      )}
    >
      {/* Top zone: single compact header row across ALL layouts */}
      <div className="shrink-0 flex flex-col gap-1.5">
        <header className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="pointer-events-auto shrink-0">
            <Wordmark
              tone={backdrop}
              variant={isPortraitMobile ? 'icon' : isCompactLandscape ? 'compact' : 'default'}
            />
          </div>
          {hasMultipleModules && onSelectEntity ? (
            <div className="min-w-0 flex justify-center">
              <EntitySwitcherPill
                backdrop={backdrop}
                entities={entities}
                activeEntityId={activeEntityId}
                compact={isPortraitMobile}
                highlighted={highlightEntitySwitcher}
                onSelectEntity={onSelectEntity}
              />
            </div>
          ) : null}
          <div className="pointer-events-auto shrink-0">
            <ExpiryPill expiresAt={expiresAt} surface={backdrop} />
          </div>
        </header>

        {tutorialNode}
      </div>

      {/* Middle zone: flexbox flow prevents any overlap between tutorial card and side rail */}
      {isCompactLandscape ? (
        <div className="flex min-h-0 flex-1 items-center justify-end">
          <div
            className={cx(
              'flex flex-col items-end transition-opacity duration-200 will-change-[opacity]',
              footerOpacityClass,
            )}
          >
            <MobileZoomPill
              backdrop={backdrop}
              orientation="vertical"
              highlighted={highlightZoomPill}
              onZoomIn={onZoomIn}
              onZoomOut={onZoomOut}
            />
          </div>
        </div>
      ) : isPortraitMobile ? (
        <div className="flex min-h-0 flex-1 items-center justify-end">
          <div
            className={cx(
              'flex flex-col items-end transition-opacity duration-200 will-change-[opacity]',
              footerOpacityClass,
            )}
          >
            <div className="flex flex-col items-end gap-1.5">
              {onSelectView ? (
                <CameraViewBar
                  backdrop={backdrop}
                  activeView={activeView}
                  orientation="vertical"
                  iconOnly={true}
                  highlighted={highlightViewBar}
                  onSelectView={onSelectView}
                />
              ) : null}
              <MobileZoomPill
                backdrop={backdrop}
                orientation="vertical"
                highlighted={highlightZoomPill}
                onZoomIn={onZoomIn}
                onZoomOut={onZoomOut}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Bottom zone */}
      {isDesktop ? (
        <footer
          className={cx(
            'shrink-0 flex items-end justify-between gap-3 transition-opacity duration-200 will-change-[opacity]',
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

          <div className="flex flex-col items-end gap-2">
            {onSelectView ? (
              <CameraViewBar
                backdrop={backdrop}
                activeView={activeView}
                highlighted={highlightViewBar}
                onSelectView={onSelectView}
              />
            ) : null}
            <ViewerToolbar
              backdrop={backdrop}
              showFullscreenButton={canFullscreen}
              highlightHelpAndReset={highlightHelpAndReset}
              onShowHint={onShowHint}
              onResetCamera={onResetCamera}
              onToggleBackdrop={onToggleBackdrop}
              onToggleFullscreen={onToggleFullscreen}
            />
          </div>
        </footer>
      ) : isCompactLandscape ? (
        <footer
          className={cx(
            'shrink-0 flex flex-col gap-1 transition-opacity duration-200 will-change-[opacity]',
            footerOpacityClass,
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <TouchModeToggle
                backdrop={backdrop}
                touchNavMode={touchNavMode}
                iconOnly={true}
                highlightRotateToggle={highlightRotateToggle}
                highlightPanToggle={highlightPanToggle}
                onChangeTouchNavMode={onChangeTouchNavMode}
              />
              <aside className="pointer-events-auto min-w-[5.5rem] max-w-[10rem]">
                <ProjectInfoCard
                  title={title}
                  clientName={clientName}
                  quoteRef={quoteRef}
                  notes={notes}
                  backdrop={backdrop}
                  open={false}
                  compactLandscape={true}
                  onToggle={() => setInfoOpen((open) => !open)}
                />
              </aside>
            </div>

            <div className="flex min-w-0 items-center gap-1.5">
              {onSelectView ? (
                <div className="min-w-0">
                  <CameraViewBar
                    backdrop={backdrop}
                    activeView={activeView}
                    orientation="horizontal"
                    iconOnly={true}
                    highlighted={highlightViewBar}
                    onSelectView={onSelectView}
                  />
                </div>
              ) : null}
              <ViewerToolbar
                backdrop={backdrop}
                showFullscreenButton={false}
                highlightHelpAndReset={highlightHelpAndReset}
                onShowHint={onShowHint}
                onResetCamera={onResetCamera}
                onToggleBackdrop={onToggleBackdrop}
                onToggleFullscreen={onToggleFullscreen}
              />
            </div>
          </div>
        </footer>
      ) : (
        <footer
          className={cx(
            'shrink-0 flex flex-col gap-1.5 transition-opacity duration-200 will-change-[opacity]',
            footerOpacityClass,
          )}
        >
          <div className="flex items-center justify-between gap-1.5">
            <TouchModeToggle
              backdrop={backdrop}
              touchNavMode={touchNavMode}
              iconOnly={true}
              highlightRotateToggle={highlightRotateToggle}
              highlightPanToggle={highlightPanToggle}
              onChangeTouchNavMode={onChangeTouchNavMode}
            />

            <aside className="pointer-events-auto flex min-w-0 flex-1 justify-center">
              <ProjectInfoCard
                title={title}
                clientName={clientName}
                quoteRef={quoteRef}
                notes={notes}
                backdrop={backdrop}
                open={false}
                iconOnlyOnNarrow={true}
                onToggle={() => setInfoOpen((open) => !open)}
              />
            </aside>

            <ViewerToolbar
              backdrop={backdrop}
              showFullscreenButton={false}
              highlightHelpAndReset={highlightHelpAndReset}
              onShowHint={onShowHint}
              onResetCamera={onResetCamera}
              onToggleBackdrop={onToggleBackdrop}
              onToggleFullscreen={onToggleFullscreen}
            />
          </div>
        </footer>
      )}

      {!isDesktop && infoOpen ? (
        <ProjectInfoModal
          title={title}
          clientName={clientName}
          quoteRef={quoteRef}
          notes={notes}
          backdrop={backdrop}
          compactLandscape={isCompactLandscape}
          onClose={() => setInfoOpen(false)}
        />
      ) : null}
    </div>
  );
});
