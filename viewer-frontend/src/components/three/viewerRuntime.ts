import { createGestureTracker, type ViewerGesture } from './gestureTracker';
import {
  applyStudioBackdrop,
  applyTouchNavMode,
  clampControlsTarget,
  computeNormalizedDamping,
  createViewerEngine,
  detectPerformanceProfile,
  disposeObject3D,
  disposeViewerEngine,
  frameModelToScene,
  freezeStaticModelMatrices,
  parseGlbBuffer,
  recoverViewerEngineContext,
  resetEngineCamera,
  syncAdaptivePanSpeed,
  zoomEngineCamera,
  type StudioBackdrop,
  type TouchNavMode,
  type ViewerEngine,
} from './sceneSetup';

export interface ViewerRuntimeCallbacks {
  getBackdrop: () => StudioBackdrop;
  getTouchMode: () => TouchNavMode;
  onFirstInteraction: () => void;
  onGesture: (gesture: ViewerGesture) => void;
  onInteractionChange: (active: boolean) => void;
  onModelReady: () => void;
  onContextLostChange: (lost: boolean) => void;
  onError: (message: string) => void;
}

export interface ViewerRuntimeHandle {
  setBackdrop: (backdrop: StudioBackdrop) => void;
  syncTouchMode: (mode: TouchNavMode) => void;
  resetCamera: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  dispose: () => void;
}

function didCameraMove(
  engine: ViewerEngine,
  prevCamX: number,
  prevCamY: number,
  prevCamZ: number,
  prevTargetX: number,
  prevTargetY: number,
  prevTargetZ: number,
): boolean {
  const pos = engine.camera.position;
  const target = engine.controls.target;
  return (
    Math.abs(pos.x - prevCamX) > 1e-4 ||
    Math.abs(pos.y - prevCamY) > 1e-4 ||
    Math.abs(pos.z - prevCamZ) > 1e-4 ||
    Math.abs(target.x - prevTargetX) > 1e-4 ||
    Math.abs(target.y - prevTargetY) > 1e-4 ||
    Math.abs(target.z - prevTargetZ) > 1e-4
  );
}

/**
 * Mounts the WebGL/Three.js viewer engine inside `container` with demand-driven rendering,
 * frame-rate-normalized damping, distance-adaptive panning, eager shader warm-up,
 * capture-phase touch/pinch tracking, static shadow maps, and full disposal.
 */
export function mountViewerRuntime(
  container: HTMLElement,
  buffer: ArrayBuffer,
  callbacks: ViewerRuntimeCallbacks,
): ViewerRuntimeHandle {
  const profile = detectPerformanceProfile();
  const engine = createViewerEngine(container, callbacks.getBackdrop(), profile);

  let disposed = false;
  let contextLost = false;
  let rafId = 0;
  let lastFrameTime: number | null = null;
  let needsRender = true;
  let inRenderFrame = false;
  let isInteracting = false;
  let hasInteracted = false;
  let suppressPanAfterPinch = false;

  let lastWidth = Math.round(Math.max(container.clientWidth, 1));
  let lastHeight = Math.round(Math.max(container.clientHeight, 1));
  let lastDpr = Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio);

  const activeTouchIds = new Set<number>();
  const activePointerIds = new Set<number>();
  applyTouchNavMode(engine, callbacks.getTouchMode(), 0, false);

  const notifyFirstInteraction = () => {
    if (hasInteracted) {
      return;
    }
    hasInteracted = true;
    callbacks.onFirstInteraction();
  };

  const renderLoop = (timestamp: number) => {
    rafId = 0;
    if (disposed || contextLost) {
      lastFrameTime = null;
      return;
    }

    const dtSeconds =
      lastFrameTime === null ? 1 / 60 : (timestamp - lastFrameTime) / 1000;
    lastFrameTime = timestamp;

    needsRender = false;
    inRenderFrame = true;

    const prevCamX = engine.camera.position.x;
    const prevCamY = engine.camera.position.y;
    const prevCamZ = engine.camera.position.z;
    const prevTargetX = engine.controls.target.x;
    const prevTargetY = engine.controls.target.y;
    const prevTargetZ = engine.controls.target.z;

    engine.controls.dampingFactor = computeNormalizedDamping(dtSeconds);
    syncAdaptivePanSpeed(engine);
    engine.controls.update();
    clampControlsTarget(engine);
    engine.renderer.render(engine.scene, engine.camera);

    inRenderFrame = false;

    const moved = didCameraMove(
      engine,
      prevCamX,
      prevCamY,
      prevCamZ,
      prevTargetX,
      prevTargetY,
      prevTargetZ,
    );
    if (isInteracting || needsRender || moved) {
      rafId = requestAnimationFrame(renderLoop);
    } else {
      lastFrameTime = null;
    }
  };

  const requestRender = () => {
    needsRender = true;
    if (!disposed && !contextLost && rafId === 0) {
      rafId = requestAnimationFrame(renderLoop);
    }
  };
  requestRender();

  const gestureTracker = createGestureTracker(callbacks.onGesture, {
    getTouchMode: callbacks.getTouchMode,
  });

  const syncEngineTouchState = () => {
    if (activeTouchIds.size === 0) {
      suppressPanAfterPinch = false;
    }
    applyTouchNavMode(
      engine,
      callbacks.getTouchMode(),
      activeTouchIds.size,
      suppressPanAfterPinch,
    );
  };

  const setInteractingState = (next: boolean) => {
    if (isInteracting === next) {
      return;
    }
    isInteracting = next;
    callbacks.onInteractionChange(next);
  };

  const handlePointerDown = (event: PointerEvent) => {
    notifyFirstInteraction();
    activePointerIds.add(event.pointerId);
    setInteractingState(true);
    if (event.pointerType !== 'mouse') {
      activeTouchIds.add(event.pointerId);
      if (activeTouchIds.size >= 2) {
        suppressPanAfterPinch = true;
      }
      syncEngineTouchState();
    }
    gestureTracker.pointerDown(event);
    requestRender();
  };

  const handlePointerMove = (event: PointerEvent) => {
    gestureTracker.pointerMove(event);
    if (isInteracting) {
      requestRender();
    }
  };

  const handlePointerUp = (event: PointerEvent) => {
    activePointerIds.delete(event.pointerId);
    if (activePointerIds.size === 0) {
      setInteractingState(false);
    }
    if (event.pointerType !== 'mouse' || activeTouchIds.has(event.pointerId)) {
      activeTouchIds.delete(event.pointerId);
      syncEngineTouchState();
    }
    gestureTracker.pointerUp(event);
    requestRender();
  };

  const handleWindowBlur = () => {
    activePointerIds.clear();
    activeTouchIds.clear();
    suppressPanAfterPinch = false;
    setInteractingState(false);
    gestureTracker.reset();
    applyTouchNavMode(engine, callbacks.getTouchMode(), 0, false);
    requestRender();
  };

  const handleWheel = () => {
    notifyFirstInteraction();
    gestureTracker.wheel();
    requestRender();
  };

  const handleControlsChange = () => {
    if (!inRenderFrame) {
      requestRender();
    }
  };

  const handleContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTime = null;
    callbacks.onContextLostChange(true);
  };

  const handleContextRestored = () => {
    contextLost = false;
    recoverViewerEngineContext(engine);
    callbacks.onContextLostChange(false);
    requestRender();
  };

  const canvas = engine.renderer.domElement;
  canvas.addEventListener('pointerdown', handlePointerDown, { capture: true, passive: true });
  canvas.addEventListener('pointermove', handlePointerMove, { passive: true });
  canvas.addEventListener('lostpointercapture', handlePointerUp, { passive: true });
  canvas.addEventListener('wheel', handleWheel, { passive: true });
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  window.addEventListener('pointerup', handlePointerUp, { capture: true, passive: true });
  window.addEventListener('pointercancel', handlePointerUp, { capture: true, passive: true });
  window.addEventListener('blur', handleWindowBlur);

  const controlsWithEvents = engine.controls as unknown as {
    addEventListener?: (type: string, listener: () => void) => void;
    removeEventListener?: (type: string, listener: () => void) => void;
  };
  controlsWithEvents.addEventListener?.('change', handleControlsChange);

  const resizeObserver = new ResizeObserver(() => {
    const nextWidth = Math.round(container.clientWidth);
    const nextHeight = Math.round(container.clientHeight);
    const nextDpr = Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio);
    if (nextWidth <= 0 || nextHeight <= 0) {
      return;
    }
    if (nextWidth === lastWidth && nextHeight === lastHeight && nextDpr === lastDpr) {
      return;
    }
    lastWidth = nextWidth;
    lastHeight = nextHeight;
    lastDpr = nextDpr;
    engine.camera.aspect = nextWidth / nextHeight;
    engine.camera.updateProjectionMatrix();
    engine.renderer.setPixelRatio(nextDpr);
    engine.renderer.setSize(nextWidth, nextHeight, false);
    requestRender();
  });
  resizeObserver.observe(container);

  void parseGlbBuffer(buffer, profile)
    .then((root) => {
      if (disposed) {
        disposeObject3D(root);
        return;
      }
      engine.modelRoot = root;
      engine.scene.add(root);
      const pose = frameModelToScene(root, engine.camera, engine.controls);
      engine.defaultPose = pose;
      engine.panBounds = pose.panBounds;
      freezeStaticModelMatrices(root);
      if (engine.renderer.shadowMap) {
        engine.renderer.shadowMap.needsUpdate = true;
      }
      if (typeof engine.renderer.compile === 'function') {
        engine.renderer.compile(engine.scene, engine.camera);
      }
      requestRender();
      callbacks.onModelReady();
    })
    .catch((err: unknown) => {
      if (disposed) {
        return;
      }
      callbacks.onError(
        err instanceof Error ? err.message : 'No se pudo procesar el modelo 3D.',
      );
    });

  return {
    setBackdrop(backdrop) {
      applyStudioBackdrop(engine, backdrop);
      requestRender();
    },
    syncTouchMode(mode) {
      applyTouchNavMode(engine, mode, activeTouchIds.size, suppressPanAfterPinch);
    },
    resetCamera() {
      resetEngineCamera(engine);
      requestRender();
    },
    zoomIn() {
      zoomEngineCamera(engine, 'in');
      requestRender();
    },
    zoomOut() {
      zoomEngineCamera(engine, 'out');
      requestRender();
    },
    dispose() {
      disposed = true;
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      controlsWithEvents.removeEventListener?.('change', handleControlsChange);
      canvas.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('lostpointercapture', handlePointerUp);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('pointerup', handlePointerUp, { capture: true });
      window.removeEventListener('pointercancel', handlePointerUp, { capture: true });
      window.removeEventListener('blur', handleWindowBlur);
      disposeViewerEngine(engine);
    },
  };
}
