import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { cx } from '../lib/cx';
import {
  applyStudioBackdrop,
  createViewerEngine,
  disposeObject3D,
  disposeViewerEngine,
  frameModelToScene,
  parseGlbBuffer,
  resetEngineCamera,
  type StudioBackdrop,
  type ViewerEngine,
} from './three/sceneSetup';
import { Button, Panel, Spinner } from './ui';

export type { StudioBackdrop };

export interface ModelViewer3DHandle {
  resetCamera: () => void;
}

export interface ModelViewer3DProps {
  buffer: ArrayBuffer;
  backdrop?: StudioBackdrop;
  className?: string;
  onFirstInteraction?: () => void;
  onModelReady?: () => void;
  onParseError?: (message: string) => void;
}

export const ModelViewer3D = forwardRef<ModelViewer3DHandle, ModelViewer3DProps>(
  (
    {
      buffer,
      backdrop = 'dark',
      className,
      onFirstInteraction,
      onModelReady,
      onParseError,
    },
    ref,
  ) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<ViewerEngine | null>(null);
    const backdropRef = useRef<StudioBackdrop>(backdrop);
    const interactedRef = useRef(false);
    const callbacksRef = useRef({ onFirstInteraction, onModelReady, onParseError });

    const [contextLost, setContextLost] = useState(false);
    const [parseFailed, setParseFailed] = useState<string | null>(null);
    const [parsing, setParsing] = useState(true);
    const [reloadToken, setReloadToken] = useState(0);

    useEffect(() => {
      callbacksRef.current = { onFirstInteraction, onModelReady, onParseError };
    }, [onFirstInteraction, onModelReady, onParseError]);

    useEffect(() => {
      backdropRef.current = backdrop;
      if (engineRef.current) {
        applyStudioBackdrop(engineRef.current, backdrop);
      }
    }, [backdrop]);

    useImperativeHandle(
      ref,
      () => ({
        resetCamera() {
          if (engineRef.current) {
            resetEngineCamera(engineRef.current);
          }
        },
      }),
      [],
    );

    useEffect(() => {
      const container = hostRef.current;
      if (!container) {
        return;
      }

      let disposed = false;
      let rafId = 0;
      setContextLost(false);
      setParseFailed(null);
      setParsing(true);

      let engine: ViewerEngine;
      try {
        engine = createViewerEngine(container, backdropRef.current);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'No se pudo inicializar la vista 3D WebGL.';
        setParseFailed(message);
        setParsing(false);
        callbacksRef.current.onParseError?.(message);
        return;
      }
      engineRef.current = engine;

      const canvas = engine.renderer.domElement;

      const notifyInteraction = () => {
        if (interactedRef.current) {
          return;
        }
        interactedRef.current = true;
        callbacksRef.current.onFirstInteraction?.();
      };

      const handleContextLost = (event: Event) => {
        event.preventDefault();
        setContextLost(true);
      };

      const handleContextRestored = () => {
        setContextLost(false);
      };

      canvas.addEventListener('pointerdown', notifyInteraction, { passive: true });
      canvas.addEventListener('wheel', notifyInteraction, { passive: true });
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const resizeObserver = new ResizeObserver(() => {
        const width = Math.max(container.clientWidth, 1);
        const height = Math.max(container.clientHeight, 1);
        engine.camera.aspect = width / height;
        engine.camera.updateProjectionMatrix();
        engine.renderer.setSize(width, height);
      });
      resizeObserver.observe(container);

      const renderLoop = () => {
        if (disposed) {
          return;
        }
        rafId = requestAnimationFrame(renderLoop);
        engine.controls.update();
        engine.renderer.render(engine.scene, engine.camera);
      };
      rafId = requestAnimationFrame(renderLoop);

      void parseGlbBuffer(buffer)
        .then((root) => {
          if (disposed) {
            disposeObject3D(root);
            return;
          }
          engine.modelRoot = root;
          engine.scene.add(root);
          engine.defaultPose = frameModelToScene(root, engine.camera, engine.controls);
          setParsing(false);
          callbacksRef.current.onModelReady?.();
        })
        .catch((err: unknown) => {
          if (disposed) {
            return;
          }
          const message = err instanceof Error ? err.message : 'No se pudo procesar el modelo 3D.';
          setParseFailed(message);
          setParsing(false);
          callbacksRef.current.onParseError?.(message);
        });

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        canvas.removeEventListener('pointerdown', notifyInteraction);
        canvas.removeEventListener('wheel', notifyInteraction);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        engineRef.current = null;
        disposeViewerEngine(engine);
      };
    }, [buffer, reloadToken]);

    return (
      <div
        onContextMenu={(event) => event.preventDefault()}
        className={cx(
          'relative h-full w-full select-none overflow-hidden touch-none overscroll-none',
          className,
        )}
      >
        <div ref={hostRef} className="h-full w-full touch-none overscroll-none" />

        {parsing && !contextLost && !parseFailed ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3 rounded-lg bg-ink-950/75 px-5 py-4 backdrop-blur-sm">
              <Spinner label="Construyendo geometría 3D" tone="dark" />
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-fog-200">
                Preparando escena 3D
              </p>
            </div>
          </div>
        ) : null}

        {contextLost || parseFailed ? (
          <div className="absolute inset-0 flex items-center justify-center bg-ink-950/85 p-5 backdrop-blur-sm">
            <Panel tone="dark" className="max-w-sm p-6 text-center">
              <h2 className="font-display text-2xl text-fog-100">
                {contextLost ? 'La memoria gráfica se pausó' : 'No se pudo mostrar el modelo 3D'}
              </h2>
              <p className="mt-2 text-sm text-steel-400">
                {contextLost
                  ? 'Tu navegador liberó los recursos WebGL al quedar en segundo plano.'
                  : parseFailed}
              </p>
              <div className="mt-5 flex justify-center">
                <Button
                  tone="dark"
                  variant="secondary"
                  size="touch"
                  onClick={() => setReloadToken((token) => token + 1)}
                >
                  Recargar vista 3D
                </Button>
              </div>
            </Panel>
          </div>
        ) : null}
      </div>
    );
  },
);

ModelViewer3D.displayName = 'ModelViewer3D';
