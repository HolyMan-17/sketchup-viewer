import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LinkUnavailableView, type LinkUnavailableKind } from '../components/LinkUnavailableView';
import {
  ModelViewer3D,
  type CameraViewPreset,
  type ModelViewer3DHandle,
  type SceneEntitySummary,
  type StudioBackdrop,
  type TouchNavMode,
  type ViewerGesture,
} from '../components/ModelViewer3D';
import type { TutorialStep } from '../components/tutorial/tutorialMachine';
import type { TutorialEvent } from '../components/ViewerTutorial';
import { Button, Panel, ProgressBar, Spinner, Wordmark } from '../components/ui';
import { RotateToLandscapePrompt } from '../components/RotateToLandscapePrompt';
import { ViewerHud } from '../components/ViewerHud';
import { useIsPortraitMobile } from '../hooks/useIsDesktop';
import { useDecryptedModel, type ModelLoadPhase } from '../hooks/useDecryptedModel';
import { usePublicQuote } from '../hooks/usePublicQuote';
import { ApiError } from '../lib/apiError';

const MAX_TIMEOUT_MS = 2_147_483_647;

function useIsExpired(expiresAt: number | undefined): boolean {
  const [, setCheckCount] = useState(0);
  const isExpired = expiresAt !== undefined && Date.now() >= expiresAt;

  useEffect(() => {
    if (expiresAt === undefined || isExpired) {
      return;
    }

    let timerId: number | undefined;
    const schedule = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        setCheckCount((count) => count + 1);
        return;
      }
      timerId = window.setTimeout(schedule, Math.min(remaining, MAX_TIMEOUT_MS));
    };

    schedule();
    return () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [expiresAt, isExpired]);

  return isExpired;
}

function resolveUnavailableKind(error: unknown): LinkUnavailableKind {
  if (error instanceof ApiError) {
    if (error.status === 404) {
      return 'not_found';
    }
    if (error.reason) {
      return error.reason;
    }
  }
  return 'expired';
}

interface ModelLoadingStageProps {
  backdrop: StudioBackdrop;
  phase: ModelLoadPhase;
  progress: number;
  modelError: unknown;
  onRetry: () => void;
}

function ModelLoadingStage({
  backdrop,
  phase,
  progress,
  modelError,
  onRetry,
}: ModelLoadingStageProps) {
  const mutedText = backdrop === 'light' ? 'text-ink-700' : 'text-steel-400';

  if (modelError) {
    const errorMessage =
      modelError instanceof Error
        ? modelError.message
        : 'Verifica tu conexión e inténtalo nuevamente.';

    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <Panel tone={backdrop} className="max-w-sm p-6 text-center">
          <h2 className="font-display text-2xl">No se pudo cargar el modelo 3D</h2>
          <p className={`mt-2 text-sm ${mutedText}`}>{errorMessage}</p>
          <div className="mt-5 flex justify-center">
            <Button tone={backdrop} variant="secondary" size="touch" onClick={onRetry}>
              Reintentar vista 3D
            </Button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <Panel tone={backdrop} className="w-full max-w-xs p-5 text-center">
        <Spinner label="Cargando modelo 3D cifrado" tone={backdrop} />
        <p
          className={`mt-3 font-mono text-[11px] uppercase tracking-[0.08em] tabular-nums ${mutedText}`}
        >
          {phase === 'decrypting'
            ? 'Descifrando en memoria'
            : `Descargando modelo 3D · ${progress}%`}
        </p>
        <ProgressBar value={progress} label="Progreso de descarga del modelo" className="mt-3" />
      </Panel>
    </div>
  );
}

export function PublicViewerPage() {
  const { token } = useParams<{ token: string }>();
  const { data, isLoading, error } = usePublicQuote(token);
  const isExpiredLive = useIsExpired(data?.expiresAt);

  const {
    buffer,
    progress,
    phase,
    error: modelError,
    refetch: refetchModel,
  } = useDecryptedModel(
    isExpiredLive ? undefined : data?.downloadUrl,
    isExpiredLive ? undefined : data?.encKeyB64,
  );

  const rootRef = useRef<HTMLDivElement | null>(null);
  const hudContainerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<ModelViewer3DHandle | null>(null);
  const gestureIdRef = useRef(0);
  const tutorialEventIdRef = useRef(0);
  const [backdrop, setBackdrop] = useState<StudioBackdrop>('light');
  const [touchNavMode, setTouchNavMode] = useState<TouchNavMode>('rotate');
  const [hintDismissed, setHintDismissed] = useState(false);
  const [tutorialSession, setTutorialSession] = useState(0);
  const [tutorialStartStep, setTutorialStartStep] = useState<'welcome' | 'rotate'>('welcome');
  const [tutorialStep, setTutorialStep] = useState<TutorialStep>('welcome');
  const [lastGesture, setLastGesture] = useState<{ gesture: ViewerGesture; id: number } | null>(
    null,
  );
  const [lastTutorialEvent, setLastTutorialEvent] = useState<TutorialEvent | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [entities, setEntities] = useState<SceneEntitySummary[]>([]);
  const [activeEntityId, setActiveEntityId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<CameraViewPreset>('iso');

  const canFullscreen =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  const isPortraitMobile = useIsPortraitMobile();
  const [showLandscapePrompt, setShowLandscapePrompt] = useState<boolean>(
    () => isPortraitMobile,
  );

  useEffect(() => {
    if (showLandscapePrompt && !isPortraitMobile) {
      setShowLandscapePrompt(false);
    }
  }, [showLandscapePrompt, isPortraitMobile]);

  const handleSkipLandscapePrompt = useCallback(() => {
    setShowLandscapePrompt(false);
  }, []);

  const tutorialActive = Boolean(
    buffer && modelReady && !hintDismissed && !showLandscapePrompt,
  );
  const tutorialActiveRef = useRef(tutorialActive);

  useEffect(() => {
    tutorialActiveRef.current = tutorialActive;
  }, [tutorialActive]);

  const handleInteractionChange = useCallback((interacting: boolean) => {
    const el = hudContainerRef.current;
    if (el) {
      el.dataset.interacting = interacting ? 'true' : 'false';
    }
  }, []);

  const handleResetCamera = useCallback(() => {
    setActiveEntityId(null);
    setActiveView('iso');
    viewerRef.current?.resetCamera();
  }, []);

  const handleSelectEntity = useCallback((entityId: string | null) => {
    setActiveEntityId(entityId);
    setActiveView('iso');
    viewerRef.current?.focusEntity(entityId);
    if (tutorialActiveRef.current) {
      tutorialEventIdRef.current += 1;
      setLastTutorialEvent({ type: 'module', id: tutorialEventIdRef.current });
    }
  }, []);

  const handleSelectView = useCallback((preset: CameraViewPreset) => {
    setActiveView(preset);
    viewerRef.current?.setCameraView(preset);
    if (tutorialActiveRef.current) {
      tutorialEventIdRef.current += 1;
      setLastTutorialEvent({ type: 'view', id: tutorialEventIdRef.current });
    }
  }, []);

  const handleToggleBackdrop = useCallback(() => {
    setBackdrop((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!canFullscreen) {
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void rootRef.current?.requestFullscreen?.();
    }
  }, [canFullscreen]);

  const handleShowHint = useCallback(() => {
    setTouchNavMode('rotate');
    setTutorialStartStep('rotate');
    setTutorialStep('rotate');
    setTutorialSession((session) => session + 1);
    setLastGesture(null);
    setLastTutorialEvent(null);
    setHintDismissed(false);
  }, []);

  const handleDismissHint = useCallback(() => {
    setHintDismissed(true);
  }, []);

  const handleModelReady = useCallback(() => {
    setModelReady(true);
  }, []);

  const handleGesture = useCallback((gesture: ViewerGesture) => {
    if (!tutorialActiveRef.current) {
      return;
    }
    gestureIdRef.current += 1;
    setLastGesture({ gesture, id: gestureIdRef.current });
  }, []);

  const handleZoomIn = useCallback(() => {
    viewerRef.current?.zoomIn();
    handleGesture('zoom');
  }, [handleGesture]);

  const handleZoomOut = useCallback(() => {
    viewerRef.current?.zoomOut();
    handleGesture('zoom');
  }, [handleGesture]);

  const handleTutorialStepChange = useCallback((step: TutorialStep) => {
    setTutorialStep(step);
    if (step === 'rotate' || step === 'zoom' || step === 'done') {
      setTouchNavMode('rotate');
    }
  }, []);

  if (isLoading) {
    return (
      <div className="h-[100dvh] w-full overflow-hidden overscroll-none bg-[#F8F9FB] flex flex-col justify-between p-4 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <header>
          <Wordmark tone="light" />
        </header>
        <div className="flex flex-col items-center gap-3 text-center">
          <Spinner label="Cargando vista previa" tone="light" />
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-ink-700">
            Preparando tu vista 3D
          </p>
        </div>
        <div />
      </div>
    );
  }

  if (isExpiredLive) {
    return <LinkUnavailableView reason="expired" />;
  }

  if (error || !data) {
    return <LinkUnavailableView reason={resolveUnavailableKind(error)} />;
  }

  const rootBg = backdrop === 'light' ? 'bg-[#F8F9FB]' : 'bg-[#29353C]';

  return (
    <div
      ref={rootRef}
      className={`relative h-[100dvh] w-full overflow-hidden overscroll-none touch-none ${rootBg}`}
    >
      {buffer ? (
        <ModelViewer3D
          ref={viewerRef}
          buffer={buffer}
          backdrop={backdrop}
          touchNavMode={touchNavMode}
          onGesture={handleGesture}
          onInteractionChange={handleInteractionChange}
          onModelReady={handleModelReady}
          onEntitiesDetected={setEntities}
          onActiveEntityChange={setActiveEntityId}
        />
      ) : (
        <ModelLoadingStage
          backdrop={backdrop}
          phase={phase}
          progress={progress}
          modelError={modelError}
          onRetry={() => void refetchModel()}
        />
      )}

      <ViewerHud
        containerRef={hudContainerRef}
        title={data.title}
        clientName={data.clientName}
        quoteRef={data.quoteRef}
        notes={data.notes}
        expiresAt={data.expiresAt}
        backdrop={backdrop}
        touchNavMode={touchNavMode}
        highlightRotateToggle={tutorialActive && tutorialStep === 'rotate'}
        highlightPanToggle={tutorialActive && tutorialStep === 'pan'}
        highlightZoomPill={tutorialActive && tutorialStep === 'zoom'}
        highlightViewBar={tutorialActive && tutorialStep === 'views'}
        highlightEntitySwitcher={tutorialActive && tutorialStep === 'modules'}
        highlightHelpAndReset={tutorialActive && tutorialStep === 'done'}
        lastTutorialEvent={lastTutorialEvent}
        showGestureHint={tutorialActive}
        tutorialSession={tutorialSession}
        tutorialStartStep={tutorialStartStep}
        lastGesture={lastGesture}
        canFullscreen={canFullscreen}
        entities={entities}
        activeEntityId={activeEntityId}
        activeView={activeView}
        onSelectEntity={handleSelectEntity}
        onSelectView={handleSelectView}
        onChangeTouchNavMode={setTouchNavMode}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onTutorialStepChange={handleTutorialStepChange}
        onShowHint={handleShowHint}
        onDismissHint={handleDismissHint}
        onResetCamera={handleResetCamera}
        onToggleBackdrop={handleToggleBackdrop}
        onToggleFullscreen={handleToggleFullscreen}
      />

      {showLandscapePrompt && (
        <RotateToLandscapePrompt
          backdrop={backdrop}
          onSkip={handleSkipLandscapePrompt}
        />
      )}
    </div>
  );
}
