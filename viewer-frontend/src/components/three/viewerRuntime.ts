import * as THREE from 'three';
import { createGestureTracker, type ViewerGesture } from './gestureTracker';
import {
  computeAspectAdjustedCameraPosition,
  computePresetCameraPose,
  detectSceneEntities,
  type CameraViewPreset,
  type SceneEntity,
  type SceneEntitySummary,
} from './sceneEntities';
import {
  applySmartWheelZoom,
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
  onEntitiesDetected?: (entities: SceneEntitySummary[]) => void;
  onActiveEntityChange?: (entityId: string | null) => void;
  onContextLostChange: (lost: boolean) => void;
  onError: (message: string) => void;
}

export interface ViewerRuntimeHandle {
  setBackdrop: (backdrop: StudioBackdrop) => void;
  syncTouchMode: (mode: TouchNavMode) => void;
  resetCamera: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  focusEntity: (entityId: string | null) => void;
  setCameraView: (preset: CameraViewPreset) => void;
  dispose: () => void;
}

interface CameraTransition {
  startTime: number;
  durationMs: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

const CAMERA_TRANSITION_MS = 380;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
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
 * frame-rate-normalized damping, distance-adaptive panning, automatic entity pivot detection,
 * CAD standard camera angles, eager shader warm-up, capture-phase touch/pinch tracking,
 * static shadow maps, and full disposal.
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

  let entities: SceneEntity[] = [];
  let sceneSize: THREE.Vector3 | null = null;
  let activeEntityId: string | null = null;
  let activeView: CameraViewPreset = 'iso';
  let transition: CameraTransition | null = null;

  let lastWidth = Math.round(Math.max(container.clientWidth, 1));
  let lastHeight = Math.round(Math.max(container.clientHeight, 1));
  let lastDpr = Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio);

  const activeTouchIds = new Set<number>();
  const activePointerIds = new Set<number>();
  applyTouchNavMode(engine, callbacks.getTouchMode(), 0, false);

  const cancelTransition = () => {
    transition = null;
  };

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

    if (transition) {
      const rawT =
        transition.durationMs <= 0
          ? 1
          : Math.min(Math.max((timestamp - transition.startTime) / transition.durationMs, 0), 1);
      // Cubic ease-out for crisp CAD camera framing
      const eased = 1 - Math.pow(1 - rawT, 3);
      engine.camera.position.lerpVectors(transition.fromPos, transition.toPos, eased);
      engine.controls.target.lerpVectors(transition.fromTarget, transition.toTarget, eased);
      if (rawT >= 1) {
        transition = null;
      }
      syncAdaptivePanSpeed(engine);
      engine.controls.update();
      clampControlsTarget(engine);
    } else {
      engine.controls.dampingFactor = computeNormalizedDamping(dtSeconds);
      syncAdaptivePanSpeed(engine);
      engine.controls.update();
      clampControlsTarget(engine);
    }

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
    if (isInteracting || needsRender || moved || transition !== null) {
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

  const animateCameraTo = (toPos: THREE.Vector3, toTarget: THREE.Vector3) => {
    if (
      prefersReducedMotion() ||
      typeof engine.camera.position.clone !== 'function' ||
      typeof engine.controls.target.clone !== 'function' ||
      typeof engine.camera.position.lerpVectors !== 'function'
    ) {
      transition = null;
      engine.camera.position.copy(toPos);
      engine.controls.target.copy(toTarget);
      syncAdaptivePanSpeed(engine);
      engine.controls.update();
      clampControlsTarget(engine);
      requestRender();
      return;
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    transition = {
      startTime: now,
      durationMs: CAMERA_TRANSITION_MS,
      fromPos: engine.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: engine.controls.target.clone(),
      toTarget: toTarget.clone(),
    };
    requestRender();
  };

  const getActiveFramingTarget = (): {
    pivot: THREE.Vector3;
    size?: THREE.Vector3;
    radius: number;
    defaultDistance: number;
  } | null => {
    if (activeEntityId) {
      const entity = entities.find((e) => e.id === activeEntityId);
      if (entity) {
        return {
          pivot: entity.pivot,
          size: entity.size,
          radius: entity.radius,
          defaultDistance: entity.defaultDistance,
        };
      }
    }
    if (!engine.defaultPose) {
      return null;
    }
    const radius = sceneSize
      ? Math.max(sceneSize.length() * 0.5, 0.4)
      : Math.max(engine.defaultPose.defaultDistance * 0.4, 0.4);
    return {
      pivot: engine.defaultPose.target,
      size: sceneSize ?? undefined,
      radius,
      defaultDistance: engine.defaultPose.defaultDistance,
    };
  };

  const frameActiveTarget = (preset: CameraViewPreset) => {
    const framing = getActiveFramingTarget();
    if (!framing) {
      return;
    }
    const pose = computePresetCameraPose(
      framing.pivot,
      framing.radius,
      framing.defaultDistance,
      preset,
      {
        size: framing.size,
        aspect: engine.camera.aspect || 16 / 9,
        fovDeg: engine.camera.fov || 42,
        minDistance: engine.controls.minDistance,
      },
    );
    const poseDist = pose.position.distanceTo(pose.target);
    if (Number.isFinite(poseDist) && poseDist > engine.controls.maxDistance * 0.88) {
      engine.controls.maxDistance = poseDist * 1.6;
    }
    animateCameraTo(pose.position, pose.target);
  };

  const focusEntityInternal = (entityId: string | null) => {
    const matched = entityId ? entities.find((e) => e.id === entityId) ?? null : null;
    activeEntityId = matched ? matched.id : null;
    activeView = 'iso';
    callbacks.onActiveEntityChange?.(activeEntityId);
    frameActiveTarget('iso');
  };

  const setCameraViewInternal = (preset: CameraViewPreset) => {
    activeView = preset;
    frameActiveTarget(preset);
  };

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
    cancelTransition();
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

  const handleDoubleClick = (event: MouseEvent) => {
    if (
      !engine.modelRoot ||
      !('Raycaster' in THREE) ||
      typeof THREE.Raycaster !== 'function' ||
      !('Vector2' in THREE) ||
      typeof THREE.Vector2 !== 'function'
    ) {
      return;
    }
    const rect = engine.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, engine.camera);
    const hits = raycaster.intersectObject(engine.modelRoot, true);
    if (hits.length === 0) {
      return;
    }
    const hit = hits[0]!;
    notifyFirstInteraction();

    // If multiple entities exist and user double-clicked a different entity, focus its center pivot
    if (entities.length >= 2) {
      const hitEntity = entities.find((e) => e.meshes.has(hit.object));
      if (hitEntity && hitEntity.id !== activeEntityId) {
        focusEntityInternal(hitEntity.id);
        return;
      }
    }

    // Otherwise smoothly re-anchor orbit pivot onto the clicked point at a comfortable close-up distance
    const currentPos = engine.camera.position;
    const dir = currentPos.clone().sub(hit.point);
    const curDist = dir.length();
    if (curDist <= 1e-4) {
      return;
    }
    dir.normalize();
    const framing = getActiveFramingTarget();
    const desiredDist = Math.min(
      Math.max(curDist * 0.65, Math.max(engine.controls.minDistance ?? 0.12, 0.45)),
      framing ? framing.defaultDistance : 4.0,
    );
    const nextPos = hit.point.clone().addScaledVector(dir, desiredDist);
    nextPos.y = Math.max(nextPos.y, 0.12);
    animateCameraTo(nextPos, hit.point);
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

  const handleWheel = (event: WheelEvent) => {
    cancelTransition();
    if (event.deltaY !== 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    notifyFirstInteraction();
    gestureTracker.wheel();
    if (event.deltaY !== 0) {
      applySmartWheelZoom(engine, event);
    }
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
    cancelTransition();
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
  canvas.addEventListener('dblclick', handleDoubleClick);
  canvas.addEventListener('wheel', handleWheel, { capture: true, passive: false });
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
    const prevAspect = lastWidth / Math.max(lastHeight, 1);
    const nextAspect = nextWidth / nextHeight;
    lastWidth = nextWidth;
    lastHeight = nextHeight;
    lastDpr = nextDpr;
    engine.camera.aspect = nextAspect;
    engine.camera.updateProjectionMatrix();
    engine.renderer.setPixelRatio(nextDpr);
    engine.renderer.setSize(nextWidth, nextHeight, false);

    if (engine.modelRoot && !isInteracting) {
      const framing = getActiveFramingTarget();
      if (framing) {
        const refPos = transition ? transition.toPos : engine.camera.position;
        const refTarget = transition ? transition.toTarget : engine.controls.target;
        const adjustedPos = computeAspectAdjustedCameraPosition(
          refPos,
          refTarget,
          prevAspect,
          nextAspect,
          {
            size: framing.size,
            radius: framing.radius,
            fovDeg: engine.camera.fov,
            minDistance: engine.controls.minDistance,
            maxDistance: engine.controls.maxDistance,
          },
        );
        if (adjustedPos) {
          animateCameraTo(adjustedPos, refTarget);
        }
      }
    }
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
      if (
        'Box3' in THREE &&
        typeof THREE.Box3 === 'function' &&
        'Vector3' in THREE &&
        typeof THREE.Vector3 === 'function'
      ) {
        sceneSize = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
      }
      entities = detectSceneEntities(root, engine.camera.fov);
      activeEntityId = null;
      activeView = 'iso';
      callbacks.onEntitiesDetected?.(entities.map(({ id, label }) => ({ id, label })));
      callbacks.onActiveEntityChange?.(null);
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
      cancelTransition();
      activeEntityId = null;
      activeView = 'iso';
      callbacks.onActiveEntityChange?.(null);
      resetEngineCamera(engine);
      requestRender();
    },
    zoomIn() {
      cancelTransition();
      zoomEngineCamera(engine, 'in');
      requestRender();
    },
    zoomOut() {
      cancelTransition();
      zoomEngineCamera(engine, 'out');
      requestRender();
    },
    focusEntity(entityId) {
      focusEntityInternal(entityId);
    },
    setCameraView(preset) {
      setCameraViewInternal(preset);
    },
    dispose() {
      disposed = true;
      cancelTransition();
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
      resizeObserver.disconnect();
      controlsWithEvents.removeEventListener?.('change', handleControlsChange);
      canvas.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('lostpointercapture', handlePointerUp);
      canvas.removeEventListener('dblclick', handleDoubleClick);
      canvas.removeEventListener('wheel', handleWheel, { capture: true });
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      window.removeEventListener('pointerup', handlePointerUp, { capture: true });
      window.removeEventListener('pointercancel', handlePointerUp, { capture: true });
      window.removeEventListener('blur', handleWindowBlur);
      disposeViewerEngine(engine);
    },
  };
}
