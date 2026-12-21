import { Check, Compass, Layers, Move, Rotate3d, X, ZoomIn } from 'lucide-react';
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

export interface TutorialEvent {
  type: 'view' | 'module';
  id: number;
}

export interface ViewerTutorialProps {
  backdrop: StudioBackdrop;
  clientName: string;
  title: string;
  initialStep?: 'welcome' | 'rotate';
  touchNavMode?: TouchNavMode;
  hasMultipleModules?: boolean;
  compactLandscape?: boolean;
  lastGesture: { gesture: ViewerGesture; id: number } | null;
  lastTutorialEvent?: TutorialEvent | null;
  onStepChange?: (step: TutorialStep) => void;
  onDismiss: () => void;
}

type ActiveTutorialStep = 'rotate' | 'pan' | 'zoom' | 'views' | 'modules';

const BASE_STEPS: readonly ActiveTutorialStep[] = ['rotate', 'pan', 'zoom', 'views'];
const MULTI_MODULE_STEPS: readonly ActiveTutorialStep[] = [
  'rotate',
  'pan',
  'zoom',
  'views',
  'modules',
];

const STEP_COPY = {
  rotate: {
    heading: 'Gira el modelo',
    desktop: 'Mantén presionado el clic izquierdo y arrastra.',
    mobile: 'Elige el botón «Girar» (icono 3D) abajo y desliza un dedo para girar.',
    prompt: 'Inténtalo ahora sobre el modelo',
  },
  pan: {
    heading: 'Muévete por la escena',
    desktop: 'Mantén presionado el clic derecho (o Shift + clic izquierdo) y arrastra.',
    mobile: 'Elige el botón «Mover» abajo (icono flechas) y desliza un dedo para desplazar.',
    prompt: 'Inténtalo ahora sobre el modelo',
  },
  zoom: {
    heading: 'Acerca y aleja',
    desktop: 'Gira la rueda del ratón: hacia adelante acerca, hacia atrás aleja.',
    mobile: 'Pellizca con dos dedos o usa los botones + y − a la derecha.',
    prompt: 'Inténtalo ahora sobre el modelo',
  },
  views: {
    heading: 'Ángulos de cámara',
    desktop:
      'Usa la barra inferior (3/4, Frente, Atrás, Izq., Der., Aérea) o las teclas 1–6 para cambiar de ángulo.',
    mobile:
      'Usa los iconos de cubo (3/4, Frente, Atrás, Izq., Der., Aérea) para cambiar de ángulo.',
    prompt: 'Prueba elegir un ángulo',
  },
  modules: {
    heading: 'Cambia entre módulos',
    desktop:
      'Elige Todo, Módulo 1, Módulo 2… arriba, haz doble clic en un mueble o pulsa Tab para centrarlo.',
    mobile:
      'Toca Todo, 1, 2… (Módulo 1, Módulo 2) arriba o haz doble toque en un mueble para centrarlo.',
    prompt: 'Prueba cambiar a otro módulo',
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

const BASE_WELCOME_CHIPS = [
  { icon: Rotate3d, label: 'Girar' },
  { icon: Move, label: 'Mover' },
  { icon: ZoomIn, label: 'Acercar' },
  { icon: Compass, label: 'Vistas' },
] as const;

const MULTI_MODULE_WELCOME_CHIPS = [
  ...BASE_WELCOME_CHIPS,
  { icon: Layers, label: 'Módulos' },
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
  compactLandscape = false,
  clientName,
  title,
  hasMultipleModules,
  onStart,
  onDismiss,
}: {
  backdrop: StudioBackdrop;
  mode: 'desktop' | 'mobile';
  compactLandscape?: boolean;
  clientName: string;
  title: string;
  hasMultipleModules: boolean;
  onStart: () => void;
  onDismiss: () => void;
}) {
  const headingId = useId();
  const isLight = backdrop === 'light';
  const firstName = getFirstName(clientName);
  const greeting = firstName ? `Hola, ${firstName}.` : 'Hola.';
  const chips = hasMultipleModules ? MULTI_MODULE_WELCOME_CHIPS : BASE_WELCOME_CHIPS;
  const totalSteps = chips.length;

  return (
    <div
      data-testid="viewer-tutorial"
      data-tutorial-mode={mode}
      className={cx(
        'pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-4 animate-rise',
        isLight ? 'bg-paper/75 md:bg-paper/55' : 'bg-ink-950/75 md:bg-ink-950/55',
      )}
    >
      <Panel
        tone={backdrop}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className={cx(
          'w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto shadow-xl',
          compactLandscape ? 'max-w-lg p-4' : 'max-w-sm p-5 sm:p-6',
        )}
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
          mostramos en {totalSteps} pasos cómo explorarlo.
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {chips.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className={cx(
                'flex min-w-[4.5rem] flex-1 flex-col items-center gap-1 rounded-md border px-2 py-2 text-center',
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
  compactLandscape = false,
  onDismiss,
}: {
  backdrop: StudioBackdrop;
  mode: 'desktop' | 'mobile';
  compactLandscape?: boolean;
  onDismiss: () => void;
}) {
  const isLight = backdrop === 'light';
  const isMobile = mode === 'mobile';

  if (compactLandscape) {
    return (
      <div
        data-testid="viewer-tutorial"
        data-tutorial-mode={mode}
        className="flex w-full justify-center animate-rise"
      >
        <div
          className={cx(
            'pointer-events-none flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 shadow-md',
            getCardSurfaceClass(isLight),
          )}
        >
          <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-sage/20 text-sage animate-tut-pop">
            <Check className="size-3.5" aria-hidden="true" />
          </span>
          <p className="min-w-0 flex-1 truncate font-display text-sm leading-tight">
            ¡Listo! Ya puedes explorar tu proyecto.
          </p>
          <Button
            tone={backdrop}
            variant="primary"
            size="sm"
            onClick={onDismiss}
            className="pointer-events-auto h-7 shrink-0 px-2.5 text-xs"
          >
            Explorar
          </Button>
          <TutorialCloseButton isLight={isLight} className="-my-2 -mr-1.5" onDismiss={onDismiss} />
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="viewer-tutorial"
      data-tutorial-mode={mode}
      className={cx('flex justify-center animate-rise', isMobile ? 'mt-0' : 'mt-3')}
    >
      <div
        className={cx(
          'pointer-events-none flex w-full flex-col rounded-xl border shadow-md',
          isMobile
            ? 'max-w-[18.5rem] gap-2 px-3 py-2.5'
            : 'max-w-[22rem] gap-2.5 px-4 py-3.5',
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
  compactLandscape = false,
  touchNavMode,
  step,
  steps,
  succeeded,
  onNext,
  onDismiss,
}: {
  backdrop: StudioBackdrop;
  mode: 'desktop' | 'mobile';
  compactLandscape?: boolean;
  touchNavMode: TouchNavMode;
  step: ActiveTutorialStep;
  steps: readonly ActiveTutorialStep[];
  succeeded: boolean;
  onNext: () => void;
  onDismiss: () => void;
}) {
  const isLight = backdrop === 'light';
  const copy = STEP_COPY[step];
  const instruction = getStepInstruction(step, mode, touchNavMode);
  const stepIndex = Math.max(1, steps.indexOf(step) + 1);
  const totalSteps = steps.length;
  const isLastStep = stepIndex === totalSteps;

  const isMobile = mode === 'mobile';

  if (compactLandscape) {
    return (
      <div
        data-testid="viewer-tutorial"
        data-tutorial-mode={mode}
        className="flex w-full justify-center animate-rise"
      >
        <div
          className={cx(
            'pointer-events-none flex w-full items-center gap-2 rounded-lg border px-2.5 py-1 shadow-md',
            getCardSurfaceClass(isLight),
          )}
        >
          <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden">
            <div className="scale-[0.42]">
              <TutorialIllustration step={step} device={mode} isLight={isLight} />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={cx(
                  'font-mono text-[10px] uppercase tracking-[0.06em] shrink-0',
                  isLight ? 'text-ink-700' : 'text-brass',
                )}
              >
                Paso {stepIndex} de {totalSteps}
              </span>
              <h2 className="truncate font-display text-sm font-semibold leading-tight">
                {copy.heading}
              </h2>
            </div>
            <p
              className={cx(
                'truncate text-[11px] leading-tight',
                isLight ? 'text-ink-700' : 'text-fog-200',
              )}
            >
              {instruction}
            </p>
          </div>

          <div aria-live="polite" className="hidden sm:flex items-center gap-1 shrink-0">
            {succeeded ? (
              <>
                <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-sage/25 text-sage animate-tut-pop">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-sage">
                  ¡Muy bien!
                </span>
              </>
            ) : null}
          </div>

          <Button
            tone={backdrop}
            variant="ghost"
            size="sm"
            onClick={onNext}
            className="pointer-events-auto h-7 shrink-0 px-2.5 text-xs"
          >
            {isLastStep ? 'Terminar' : 'Siguiente'}
          </Button>

          <TutorialCloseButton isLight={isLight} className="-my-2 -mr-1.5" onDismiss={onDismiss} />
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="viewer-tutorial"
      data-tutorial-mode={mode}
      className={cx(
        'flex animate-rise',
        compactLandscape ? 'justify-start' : 'justify-center',
        isMobile ? 'mt-0' : 'mt-3',
      )}
    >
      <div
        className={cx(
          'pointer-events-none flex w-full flex-col rounded-xl border shadow-md',
          isMobile
            ? compactLandscape
              ? 'max-w-[17rem] gap-1 px-2.5 py-1.5'
              : 'max-w-[20rem] gap-1 px-2.5 py-1.5'
            : 'max-w-[22rem] gap-2.5 px-4 py-3',
          getCardSurfaceClass(isLight),
        )}
      >
        {/* Top row: step counter + progress bars + close X */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-1 items-center gap-2">
            <span
              className={cx(
                'font-mono text-[10px] uppercase tracking-[0.08em] shrink-0',
                isLight ? 'text-ink-700' : 'text-brass',
              )}
            >
              Paso {stepIndex} de {totalSteps}
            </span>
            <div className="flex flex-1 gap-1" aria-hidden="true">
              {steps.map((stepKey, idx) => (
                <span
                  key={stepKey}
                  className={cx(
                    'h-1 flex-1 rounded-full transition-colors',
                    idx < stepIndex ? 'bg-brass' : isLight ? 'bg-ink-900/12' : 'bg-white/15',
                  )}
                />
              ))}
            </div>
          </div>

          <TutorialCloseButton
            isLight={isLight}
            className={isMobile ? '-mr-2 -my-2.5' : '-mr-2 -my-2'}
            onDismiss={onDismiss}
          />
        </div>

        {/* Middle: crisp illustration (strict 44x44 box on mobile) + heading & instruction */}
        <div className={cx('flex items-center', isMobile ? 'gap-2' : 'gap-3')}>
          {isMobile ? (
            <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden">
              <div className="scale-[0.55]">
                <TutorialIllustration step={step} device={mode} isLight={isLight} />
              </div>
            </div>
          ) : (
            <TutorialIllustration step={step} device={mode} isLight={isLight} />
          )}
          <div className="min-w-0 flex-1">
            <h2 className={cx('font-display leading-tight', isMobile ? 'text-sm font-semibold' : 'text-xl')}>
              {copy.heading}
            </h2>
            <p
              className={cx(
                'leading-snug',
                isMobile ? 'mt-0.5 text-[11px]' : 'mt-1 text-sm',
                isLight ? 'text-ink-700' : 'text-fog-200',
              )}
            >
              {instruction}
            </p>
          </div>
        </div>

        {/* Bottom row: live feedback + skip/next button */}
        <div className={cx('flex items-center justify-between gap-2', isMobile ? '' : 'pt-0.5')}>
          <div aria-live="polite" className="flex items-center gap-1.5 min-w-0">
            {succeeded ? (
              <>
                <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-sage/25 text-sage animate-tut-pop">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-sage">
                  ¡Muy bien!
                </span>
              </>
            ) : (
              <>
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-brass animate-tut-dot-pulse"
                />
                <span
                  className={cx(
                    'truncate leading-tight',
                    isMobile ? 'text-[11px]' : 'text-xs',
                    isLight ? 'text-ink-700' : 'text-steel-400',
                  )}
                >
                  {copy.prompt}
                </span>
              </>
            )}
          </div>

          <Button
            tone={backdrop}
            variant="ghost"
            size={isMobile ? 'sm' : 'touch'}
            onClick={onNext}
            className={cx(
              'pointer-events-auto shrink-0',
              isMobile ? 'h-7 px-2.5 text-xs' : 'px-3',
            )}
          >
            {isLastStep ? 'Terminar' : 'Siguiente'}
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
  hasMultipleModules = false,
  compactLandscape = false,
  lastGesture,
  lastTutorialEvent = null,
  onStepChange,
  onDismiss,
}: ViewerTutorialProps) {
  const isDesktop = useIsDesktop();
  const mode = isDesktop && !compactLandscape ? 'desktop' : 'mobile';

  const [state, dispatch] = useReducer(
    tutorialReducer,
    { initialStep, hasMultipleModules },
    ({ initialStep: step, hasMultipleModules: multi }) =>
      createInitialTutorialState(step, multi),
  );

  useEffect(() => {
    dispatch({ type: 'SYNC_MODULES', hasMultipleModules });
  }, [hasMultipleModules]);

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

  // Dispatch interactive view/module events during the views & modules steps
  useEffect(() => {
    if (!lastTutorialEvent) {
      return;
    }
    if (lastTutorialEvent.type === 'view') {
      dispatch({ type: 'VIEW_CHANGED' });
    } else if (lastTutorialEvent.type === 'module') {
      dispatch({ type: 'MODULE_SWITCHED' });
    }
  }, [lastTutorialEvent]);

  // Auto-advance 900ms after the user successfully performs the step's action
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
        compactLandscape={compactLandscape}
        clientName={clientName}
        title={title}
        hasMultipleModules={state.hasMultipleModules}
        onStart={() => applyTransition({ type: 'START' })}
        onDismiss={onDismiss}
      />
    );
  }

  if (state.step === 'done') {
    return (
      <TutorialDoneCard
        backdrop={backdrop}
        mode={mode}
        compactLandscape={compactLandscape}
        onDismiss={onDismiss}
      />
    );
  }

  const steps = state.hasMultipleModules ? MULTI_MODULE_STEPS : BASE_STEPS;

  return (
    <TutorialStepCard
      backdrop={backdrop}
      mode={mode}
      compactLandscape={compactLandscape}
      touchNavMode={touchNavMode}
      step={state.step}
      steps={steps}
      succeeded={state.succeeded}
      onNext={() => applyTransition({ type: 'NEXT' })}
      onDismiss={onDismiss}
    />
  );
}
