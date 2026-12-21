import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { cx } from '../lib/cx';
import type { ViewerGesture } from './three/gestureTracker';
import type { CameraViewPreset, SceneEntitySummary } from './three/sceneEntities';
import type { StudioBackdrop, TouchNavMode } from './three/sceneSetup';
import { mountViewerRuntime, type ViewerRuntimeHandle } from './three/viewerRuntime';
import { Button, Panel, Spinner } from './ui';

export type { CameraViewPreset, SceneEntitySummary, StudioBackdrop, TouchNavMode, ViewerGesture };

export interface ModelViewer3DHandle {
  resetCamera: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  focusEntity: (entityId: string | null) => void;
  setCameraView: (preset: CameraViewPreset) => void;
}

export interface ModelViewer3DProps {
  buffer: ArrayBuffer;
  backdrop?: StudioBackdrop;
  touchNavMode?: TouchNavMode;
  className?: string;
  onFirstInteraction?: () => void;
  onGesture?: (gesture: ViewerGesture) => void;
  onInteractionChange?: (active: boolean) => void;
  onModelReady?: () => void;
  onEntitiesDetected?: (entities: SceneEntitySummary[]) => void;
  onActiveEntityChange?: (entityId: string | null) => void;
  onParseError?: (message: string) => void;
}

function ViewerParsingOverlay({ backdrop }: { backdrop: StudioBackdrop }) {
  const isLight = backdrop === 'light';
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div
        className={cx(
          'flex flex-col items-center gap-3 rounded-lg px-5 py-4',
          isLight
            ? 'border border-ink-900/12 bg-paper/95 shadow-sm'
            : 'bg-ink-950/92',
        )}
      >
        <Spinner label="Construyendo geometría 3D" tone={backdrop} />
        <p
          className={cx(
            'font-mono text-[11px] uppercase tracking-[0.08em]',
            isLight ? 'text-ink-700' : 'text-fog-200',
          )}
        >
          Preparando escena 3D
        </p>
      </div>
    </div>
  );
}

function ViewerErrorOverlay({
  backdrop,
  contextLost,
  parseFailed,
  onReload,
}: {
  backdrop: StudioBackdrop;
  contextLost: boolean;
  parseFailed: string | null;
  onReload: () => void;
}) {
  const isLight = backdrop === 'light';
  return (
    <div
      className={cx(
        'absolute inset-0 flex items-center justify-center p-5',
        isLight ? 'bg-paper/92' : 'bg-ink-950/92',
      )}
    >
      <Panel tone={backdrop} className="max-w-sm p-6 text-center">
        <h2 className="font-display text-2xl">
          {contextLost ? 'La memoria gráfica se pausó' : 'No se pudo mostrar el modelo 3D'}
        </h2>
        <p className={cx('mt-2 text-sm', isLight ? 'text-ink-700' : 'text-steel-400')}>
          {contextLost
            ? 'Tu navegador liberó los recursos WebGL al quedar en segundo plano.'
            : parseFailed}
        </p>
        <div className="mt-5 flex justify-center">
          <Button tone={backdrop} variant="secondary" size="touch" onClick={onReload}>
            Recargar vista 3D
          </Button>
        </div>
      </Panel>
    </div>
  );
}

export const ModelViewer3D = memo(
  forwardRef<ModelViewer3DHandle, ModelViewer3DProps>(
    (
      {
        buffer,
        backdrop = 'light',
        touchNavMode = 'rotate',
        className,
        onFirstInteraction,
        onGesture,
        onInteractionChange,
        onModelReady,
        onEntitiesDetected,
        onActiveEntityChange,
        onParseError,
      },
      ref,
    ) => {
      const hostRef = useRef<HTMLDivElement | null>(null);
      const runtimeRef = useRef<ViewerRuntimeHandle | null>(null);
      const backdropRef = useRef<StudioBackdrop>(backdrop);
      const touchNavModeRef = useRef<TouchNavMode>(touchNavMode);
      const interactedRef = useRef(false);
      const callbacksRef = useRef({
        onFirstInteraction,
        onGesture,
        onInteractionChange,
        onModelReady,
        onEntitiesDetected,
        onActiveEntityChange,
        onParseError,
      });

      const [contextLost, setContextLost] = useState(false);
      const [parseFailed, setParseFailed] = useState<string | null>(null);
      const [parsing, setParsing] = useState(true);
      const [reloadToken, setReloadToken] = useState(0);

      useEffect(() => {
        callbacksRef.current = {
          onFirstInteraction,
          onGesture,
          onInteractionChange,
          onModelReady,
          onEntitiesDetected,
          onActiveEntityChange,
          onParseError,
        };
      }, [
        onFirstInteraction,
        onGesture,
        onInteractionChange,
        onModelReady,
        onEntitiesDetected,
        onActiveEntityChange,
        onParseError,
      ]);

      useEffect(() => {
        backdropRef.current = backdrop;
        runtimeRef.current?.setBackdrop(backdrop);
      }, [backdrop]);

      useEffect(() => {
        touchNavModeRef.current = touchNavMode;
        runtimeRef.current?.syncTouchMode(touchNavMode);
      }, [touchNavMode]);

      useImperativeHandle(
        ref,
        () => ({
          resetCamera: () => runtimeRef.current?.resetCamera(),
          zoomIn: () => runtimeRef.current?.zoomIn(),
          zoomOut: () => runtimeRef.current?.zoomOut(),
          focusEntity: (entityId) => runtimeRef.current?.focusEntity(entityId),
          setCameraView: (preset) => runtimeRef.current?.setCameraView(preset),
        }),
        [],
      );

      useEffect(() => {
        const container = hostRef.current;
        if (!container) {
          return;
        }

        setContextLost(false);
        setParseFailed(null);
        setParsing(true);

        let runtime: ViewerRuntimeHandle;
        try {
          runtime = mountViewerRuntime(container, buffer, {
            getBackdrop: () => backdropRef.current,
            getTouchMode: () => touchNavModeRef.current,
            onFirstInteraction: () => {
              if (interactedRef.current) {
                return;
              }
              interactedRef.current = true;
              callbacksRef.current.onFirstInteraction?.();
            },
            onGesture: (gesture) => callbacksRef.current.onGesture?.(gesture),
            onInteractionChange: (active) => callbacksRef.current.onInteractionChange?.(active),
            onModelReady: () => {
              setParsing(false);
              callbacksRef.current.onModelReady?.();
            },
            onEntitiesDetected: (detected) => callbacksRef.current.onEntitiesDetected?.(detected),
            onActiveEntityChange: (entityId) => callbacksRef.current.onActiveEntityChange?.(entityId),
            onContextLostChange: setContextLost,
            onError: (message) => {
              setParseFailed(message);
              setParsing(false);
              callbacksRef.current.onParseError?.(message);
            },
          });
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'No se pudo inicializar la vista 3D WebGL.';
          setParseFailed(message);
          setParsing(false);
          callbacksRef.current.onParseError?.(message);
          return;
        }

        runtimeRef.current = runtime;
        return () => {
          runtimeRef.current = null;
          runtime.dispose();
        };
      }, [buffer, reloadToken]);

      const hasError = contextLost || Boolean(parseFailed);

      return (
        <div
          onContextMenu={(event) => event.preventDefault()}
          className={cx(
            'relative h-full w-full select-none overflow-hidden touch-none overscroll-none',
            className,
          )}
        >
          <div ref={hostRef} className="h-full w-full touch-none overscroll-none" />

          {parsing && !hasError ? <ViewerParsingOverlay backdrop={backdrop} /> : null}

          {hasError ? (
            <ViewerErrorOverlay
              backdrop={backdrop}
              contextLost={contextLost}
              parseFailed={parseFailed}
              onReload={() => setReloadToken((token) => token + 1)}
            />
          ) : null}
        </div>
      );
    },
  ),
);

ModelViewer3D.displayName = 'ModelViewer3D';
