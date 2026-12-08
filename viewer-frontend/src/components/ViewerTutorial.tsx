import { Check, Move, Rotate3d, X, ZoomIn } from 'lucide-react';
import { useCallback, useEffect, useId, useReducer } from 'react';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { cx } from '../lib/cx';
import type { StudioBackdrop, TouchNavMode } from './ModelViewer3D';
import type { ViewerGesture } from './three/gestureTracker';
import { TutorialIllustration } from './tutorial/TutorialIllustrations';
import {
  createInitialTutorialState,
  tutorialReducer,
  type TutorialStep,
} from './tutorial/tutorialMachine';
import { Button, Panel } from './ui';

export interface ViewerTutorialProps {
  backdrop: StudioBackdrop;
  clientName: string;
  title: string;
  initialStep?: 'welcome' | 'rotate';
  touchNavMode?: TouchNavMode;
  lastGesture: { gesture: ViewerGesture; id: number } | null;
  onStepChange?: (step: TutorialStep) => void;
  onDismiss: () => void;
}

type ActiveTutorialStep = 'rotate' | 'pan' | 'zoom';

const STEP_ORDER: readonly ActiveTutorialStep[] = ['rotate', 'pan', 'zoom'];

const STEP_COPY = {
  rotate: {
    index: 1,
    heading: 'Gira el modelo',
    desktop: 'Mantén presionado el clic izquierdo y arrastra.',
    mobile: 'Elige el botón «Girar» abajo y desliza un dedo para girar.',
  },
  pan: {
    index: 2,
    heading: 'Muévete por la escena',
    desktop: 'Mantén presionado el clic derecho (o Shift + clic izquierdo) y arrastra.',
    mobile: 'Elige el botón «Mover» abajo y desliza un dedo para desplazar.',
  },
  zoom: {
    index: 3,
    heading: 'Acerca y aleja',
    desktop: 'Gira la rueda del ratón: hacia adelante acerca, hacia atrás aleja.',
    mobile: 'Pellizca con dos dedos o usa los botones + y −.',
  },
} as const;

function getStepInstruction(
  step: ActiveTutorialStep,
  mode: 'desktop' | 'mobile',
  touchNavMode: TouchNavMode,
): string {
  if (mode === 'desktop') {
    return STEP_COPY[step].desktop;
  }
  if (step === 'pan' && touchNavMode === 'pan') {
    return 'Con el botón «Mover» elegido abajo, desliza un dedo para desplazar.';
  }
  return STEP_COPY[step].mobile;
}

const WELCOME_CHIPS = [
  { icon: Rotate3d, label: 'Girar' },
  { icon: Move, label: 'Mover' },
  { icon: ZoomIn, label: 'Acercar' },
] as const;

function getFirstName(clientName: string): string {
  const trimmed = clientName.trim();
  if (!trimmed) {
    return '';
  }
  return trimmed.split(/\s+/)[0] ?? '';
}

function getCardSurfaceClass(isLight: boolean): string {
  return isLight
    ? 'border-ink-900/15 bg-paper/96 text-ink-950'
    : 'border-white/15 bg-ink-900/95 text-fog-100';
}

function TutorialCloseButton({
  isLight,
  className,
  onDismiss,
}: {
  isLight: boolean;
  className?: string;
  onDismiss: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onDismiss}
      aria-label="Cerrar guía"
      className={cx(
        'pointer-events-auto inline-flex size-11 shrink-0 items-center justify-center rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2',
        isLight
          ? 'text-ink-700 hover:bg-ink-900/8 focus-visible:outline-ink-700'
          : 'text-steel-400 hover:bg-white/10 hover:text-fog-100 focus-visible:outline-fog-100',
        className,
      )}
    >
      <X className="size-4" aria-hidden="true" />
    </button>
  );
}

function TutorialWelcomeDialog({
  backdrop,
  mode,
  clientName,
  title,
  onStart,
  onDismiss,
}: {
  backdrop: StudioBackdrop;
  mode: 'desktop' | 'mobile';
  clientName: string;
  title: string;
  onStart: () => void;
  onDismiss: () => void;
}) {
  const headingId = useId();
  const isLight = backdrop === 'light';
  const firstName = getFirstName(clientName);
  const greeting = firstName ? `Hola, ${firstName}.` : 'Hola.';

  return (
    <div
      data-testid="viewer-tutorial"
      data-tutorial-mode={mode}
      className={cx(
        'pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-4 animate-rise',
        isLight ? 'bg-paper/75 md:bg-paper/55' : 'bg-ink-950/75 md:bg-ink-950/55',
      )}
    >
      <Panel
        tone={backdrop}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="w-full max-w-sm p-6 shadow-xl"
      >
        <p
          className={cx(
            'font-mono text-[11px] uppercase tracking-[0.08em]',
            isLight ? 'text-ink-700' : 'text-brass',
          )}
        >
          Bienvenido a tu vista 3D
        </p>
        <h2 id={headingId} className="mt-1.5 font-display text-3xl tracking-tight">
          {greeting}
        </h2>
        <p
          className={cx(
            'mt-2.5 text-sm leading-relaxed',
            isLight ? 'text-ink-800' : 'text-fog-200',
          )}
        >
          Esta es la vista 3D de tu proyecto <strong className="font-semibold">{title}</strong>. Te
          mostramos en 3 pasos cómo explorarlo.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {WELCOME_CHIPS.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className={cx(
                'flex flex-col items-center gap-1 rounded-md border px-2 py-2 text-center',
                isLight
                  ? 'border-ink-900/10 bg-paper/75 text-ink-900'
                  : 'border-white/10 bg-ink-950/50 text-fog-100',
              )}
            >
              <Icon className="size-4 text-brass" aria-hidden="true" />
              <span className="font-mono text-[10px] uppercase tracking-[0.06em]">{label}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <Button
            tone={backdrop}
            variant="primary"
            size="touch"
            onClick={onStart}
            className="w-full"
          >
            Comenzar guía
          </Button>
          <Button
            tone={backdrop}
            variant="ghost"
            size="touch"
            onClick={onDismiss}
            className="w-full"
          >
            Explorar por mi cuenta
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function TutorialDoneCard({
  backdrop,
  mode,
  onDismiss,
}: {
  backdrop: StudioBackdrop;
  mode: 'desktop' | 'mobile';
  onDismiss: () => void;
}) {
  const isLight = backdrop === 'light';

  return (
    <div
      data-testid="viewer-tutorial"
      data-tutorial-mode={mode}
      className="mt-3 flex justify-center animate-rise"
    >
      <div
        className={cx(
          'pointer-events-none flex w-full max-w-[22rem] flex-col gap-2.5 rounded-xl border px-4 py-3.5 shadow-md',
          getCardSurfaceClass(isLight),
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-sage/20 text-sage animate-tut-pop">
              <Check className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-display text-xl leading-tight">
                ¡Listo! Ya puedes explorar tu proyecto.
              </p>
              <p className={cx('mt-1 text-xs', isLight ? 'text-ink-700' : 'text-steel-400')}>
                Vuelve a ver esta guía con ? o centra la vista con el botón de reinicio.
              </p>
            </div>
          </div>

          <TutorialCloseButton isLight={isLight} className="-mr-2 -mt-1.5" onDismiss={onDismiss} />
        </div>

        <div className="flex justify-end">
          <Button
            tone={backdrop}
            variant="primary"
            size="touch"
            onClick={onDismiss}
            className="pointer-events-auto"
          >
            Explorar
          </Button>
        </div>
      </div>
    </div>
  );
}

function TutorialStepCard({
  backdrop,
  mode,
  touchNavMode,
  step,
  succeeded,
  onNext,
  onDismiss,
}: {
  backdrop: StudioBackdrop;
  mode: 'desktop' | 'mobile';
  touchNavMode: TouchNavMode;
  step: ActiveTutorialStep;
  succeeded: boolean;
  onNext: () => void;
  onDismiss: () => void;
}) {
  const isLight = backdrop === 'light';
  const copy = STEP_COPY[step];
  const instruction = getStepInstruction(step, mode, touchNavMode);

  return (
    <div
      data-testid="viewer-tutorial"
      data-tutorial-mode={mode}
      className="mt-3 flex justify-center animate-rise"
    >
      <div
        className={cx(
          'pointer-events-none flex w-full max-w-[22rem] flex-col gap-2.5 rounded-xl border px-4 py-3 shadow-md',
          getCardSurfaceClass(isLight),
        )}
      >
        {/* Top row: step counter + 3 progress bars + close X */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-2.5">
            <span
              className={cx(
                'font-mono text-[10px] uppercase tracking-[0.08em] shrink-0',
                isLight ? 'text-ink-700' : 'text-brass',
              )}
            >
              Paso {copy.index} de 3
            </span>
            <div className="flex flex-1 gap-1" aria-hidden="true">
              {STEP_ORDER.map((stepKey, idx) => (
                <span
                  key={stepKey}
                  className={cx(
                    'h-1 flex-1 rounded-full transition-colors',
                    idx < copy.index ? 'bg-brass' : isLight ? 'bg-ink-900/12' : 'bg-white/15',
                  )}
                />
              ))}
            </div>
          </div>

          <TutorialCloseButton isLight={isLight} className="-mr-2 -my-1.5" onDismiss={onDismiss} />
        </div>

        {/* Middle: crisp illustration + heading & instruction */}
        <div className="flex items-center gap-3">
          <TutorialIllustration step={step} device={mode} isLight={isLight} />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl leading-tight">{copy.heading}</h2>
            <p className={cx('mt-1 text-sm leading-snug', isLight ? 'text-ink-700' : 'text-fog-200')}>
              {instruction}
            </p>
          </div>
        </div>

        {/* Bottom row: live feedback + skip/next button */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div aria-live="polite" className="flex items-center gap-2 min-w-0">
            {succeeded ? (
              <>
                <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-sage/25 text-sage animate-tut-pop">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-sage">
                  ¡Muy bien!
                </span>
              </>
            ) : (
              <>
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full bg-brass animate-tut-dot-pulse"
                />
                <span
                  className={cx('text-xs leading-tight', isLight ? 'text-ink-700' : 'text-steel-400')}
                >
                  Inténtalo ahora sobre el modelo
                </span>
              </>
            )}
          </div>

          <Button
            tone={backdrop}
            variant="ghost"
            size="touch"
            onClick={onNext}
            className="pointer-events-auto shrink-0 px-3"
          >
            {step === 'zoom' ? 'Terminar' : 'Siguiente'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ViewerTutorial({
  backdrop,
  clientName,
  title,
  initialStep = 'welcome',
  touchNavMode = 'rotate',
  lastGesture,
  onStepChange,
  onDismiss,
}: ViewerTutorialProps) {
  const isDesktop = useIsDesktop();
  const mode = isDesktop ? 'desktop' : 'mobile';

  const [state, dispatch] = useReducer(tutorialReducer, initialStep, createInitialTutorialState);

  const applyTransition = useCallback(
    (action: { type: 'START' } | { type: 'NEXT' }) => {
      const next = tutorialReducer(state, action);
      dispatch(action);
      if (next.step !== state.step) {
        onStepChange?.(next.step);
      }
    },
    [state, onStepChange],
  );

  // Dispatch matching/non-matching gesture updates whenever a new gesture event arrives
  useEffect(() => {
    if (!lastGesture) {
      return;
    }
    dispatch({ type: 'GESTURE', gesture: lastGesture.gesture });
  }, [lastGesture]);

  // Auto-advance 900ms after the user successfully performs the step's gesture
  useEffect(() => {
    if (!state.succeeded) {
      return;
    }
    const timer = window.setTimeout(() => {
      applyTransition({ type: 'NEXT' });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [state.succeeded, state.step, applyTransition]);

  // Auto-dismiss 3.5s after reaching the completion card
  useEffect(() => {
    if (state.step !== 'done') {
      return;
    }
    const timer = window.setTimeout(onDismiss, 3500);
    return () => window.clearTimeout(timer);
  }, [state.step, onDismiss]);

  // Allow Escape to close any tutorial phase
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  if (state.step === 'welcome') {
    return (
      <TutorialWelcomeDialog
        backdrop={backdrop}
        mode={mode}
        clientName={clientName}
        title={title}
        onStart={() => applyTransition({ type: 'START' })}
        onDismiss={onDismiss}
      />
    );
  }

  if (state.step === 'done') {
    return <TutorialDoneCard backdrop={backdrop} mode={mode} onDismiss={onDismiss} />;
  }

  return (
    <TutorialStepCard
      backdrop={backdrop}
      mode={mode}
      touchNavMode={touchNavMode}
      step={state.step}
      succeeded={state.succeeded}
      onNext={() => applyTransition({ type: 'NEXT' })}
      onDismiss={onDismiss}
    />
  );
}
