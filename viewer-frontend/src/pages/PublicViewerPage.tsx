import { useCallback, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { LinkUnavailableView, type LinkUnavailableKind } from '../components/LinkUnavailableView';
import {
  ModelViewer3D,
  type ModelViewer3DHandle,
  type StudioBackdrop,
} from '../components/ModelViewer3D';
import { Button, Panel, ProgressBar, Spinner, Wordmark } from '../components/ui';
import { ViewerHud } from '../components/ViewerHud';
import { useDecryptedModel, type ModelLoadPhase } from '../hooks/useDecryptedModel';
import { useNow } from '../hooks/useNow';
import { usePublicQuote } from '../hooks/usePublicQuote';
import { ApiError } from '../lib/apiError';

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
  if (modelError) {
    const errorMessage =
      modelError instanceof Error
        ? modelError.message
        : 'Verifica tu conexión e inténtalo nuevamente.';

    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <Panel tone={backdrop} className="max-w-sm p-6 text-center">
          <h2 className="font-display text-2xl">No se pudo cargar el modelo 3D</h2>
          <p className="mt-2 text-sm text-steel-400">{errorMessage}</p>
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
        <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.08em] text-steel-400 tabular-nums">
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
  const now = useNow(15_000);

  const isExpiredLive = Boolean(data && data.expiresAt <= now);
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
  const viewerRef = useRef<ModelViewer3DHandle | null>(null);
  const [backdrop, setBackdrop] = useState<StudioBackdrop>('dark');
  const [hintDismissed, setHintDismissed] = useState(false);
  const [modelReady, setModelReady] = useState(false);

  const canFullscreen =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  const handleResetCamera = useCallback(() => {
    viewerRef.current?.resetCamera();
  }, []);

  const handleToggleBackdrop = useCallback(() => {
    setBackdrop((prev) => (prev === 'dark' ? 'light' : 'dark'));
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
    setHintDismissed(false);
  }, []);

  const handleDismissHint = useCallback(() => {
    setHintDismissed(true);
  }, []);

  const handleModelReady = useCallback(() => {
    setModelReady(true);
  }, []);

  if (isLoading) {
    return (
      <div className="h-[100dvh] w-full overflow-hidden overscroll-none bg-blueprint flex flex-col justify-between p-4 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <header>
          <Wordmark tone="dark" />
        </header>
        <div className="flex flex-col items-center gap-3 text-center">
          <Spinner label="Cargando vista previa" tone="dark" />
          <p className="font-mono text-xs uppercase tracking-[0.06em] text-steel-400">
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

  const rootBg = backdrop === 'light' ? 'bg-paper' : 'bg-blueprint';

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
          onFirstInteraction={handleDismissHint}
          onModelReady={handleModelReady}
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
        title={data.title}
        clientName={data.clientName}
        quoteRef={data.quoteRef}
        notes={data.notes}
        expiresAt={data.expiresAt}
        backdrop={backdrop}
        showGestureHint={Boolean(buffer && modelReady && !hintDismissed)}
        canFullscreen={canFullscreen}
        onShowHint={handleShowHint}
        onDismissHint={handleDismissHint}
        onResetCamera={handleResetCamera}
        onToggleBackdrop={handleToggleBackdrop}
        onToggleFullscreen={handleToggleFullscreen}
      />
    </div>
  );
}
