// @vitest-environment jsdom
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applySmartWheelZoom,
  applyTouchNavMode,
  computeAdaptivePanSpeed,
  detectPerformanceProfile,
  disposeObject3D,
  ORBIT_PAN_SPEED,
  zoomEngineCamera,
  type TouchNavMode,
  type ViewerEngine,
} from './sceneSetup';

function makePointerEvent(
  type: string,
  pointerId: number,
  x: number,
  y: number,
  pointerType = 'touch',
): PointerEvent {
  const event = new Event(type, { bubbles: true, cancelable: true });
  return Object.assign(event, {
    pointerId,
    pointerType,
    button: 0,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    isPrimary: pointerId === 1,
  }) as unknown as PointerEvent;
}

describe('sceneSetup real OrbitControls touch safety, performance profile & disposal', () => {
  const disposables: Array<() => void> = [];
  const originalMatchMedia = window.matchMedia;
  const originalHardwareConcurrency = Object.getOwnPropertyDescriptor(
    navigator,
    'hardwareConcurrency',
  );
  const originalDeviceMemory = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory');
  const originalInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');

  afterEach(() => {
    while (disposables.length > 0) {
      disposables.pop()?.();
    }
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
    if (originalHardwareConcurrency) {
      Object.defineProperty(navigator, 'hardwareConcurrency', originalHardwareConcurrency);
    }
    if (originalDeviceMemory) {
      Object.defineProperty(navigator, 'deviceMemory', originalDeviceMemory);
    } else {
      delete (navigator as { deviceMemory?: number }).deviceMemory;
    }
    if (originalInnerWidth) {
      Object.defineProperty(window, 'innerWidth', originalInnerWidth);
    }
  });

  function runPinchLiftMoveSequence(mode: TouchNavMode) {
    const uncaughtErrors: unknown[] = [];
    const onWindowError = (event: ErrorEvent) => {
      uncaughtErrors.push(event.error ?? event.message);
    };
    window.addEventListener('error', onWindowError);

    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { value: 390, configurable: true });
    Object.defineProperty(canvas, 'clientHeight', { value: 844, configurable: true });
    canvas.setPointerCapture = () => {};
    canvas.releasePointerCapture = () => {};
    document.body.appendChild(canvas);

    const camera = new THREE.PerspectiveCamera(42, 390 / 844, 0.05, 300);
    camera.position.set(2, 2, 2);
    const controls = new OrbitControls(camera, canvas);

    const engine = {
      controls,
      camera,
      panBounds: null,
    } as unknown as ViewerEngine;

    const activeTouchIds = new Set<number>();
    let suppressPanAfterPinch = false;

    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') {
        activeTouchIds.add(event.pointerId);
        if (activeTouchIds.size >= 2) {
          suppressPanAfterPinch = true;
        }
        applyTouchNavMode(engine, mode, activeTouchIds.size, suppressPanAfterPinch);
      }
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || activeTouchIds.has(event.pointerId)) {
        activeTouchIds.delete(event.pointerId);
        if (activeTouchIds.size === 0) {
          suppressPanAfterPinch = false;
        }
        applyTouchNavMode(engine, mode, activeTouchIds.size, suppressPanAfterPinch);
      }
    };

    canvas.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    window.addEventListener('pointerup', onUp, { capture: true, passive: true });
    window.addEventListener('pointercancel', onUp, { capture: true, passive: true });

    disposables.push(() => {
      window.removeEventListener('error', onWindowError);
      canvas.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('pointerup', onUp, { capture: true });
      window.removeEventListener('pointercancel', onUp, { capture: true });
      controls.dispose();
      canvas.remove();
    });

    applyTouchNavMode(engine, mode, 0, false);

    // 2 fingers pinch -> lift finger 2 -> move remaining finger 1 -> lift finger 1
    canvas.dispatchEvent(makePointerEvent('pointerdown', 1, 150, 300));
    canvas.dispatchEvent(makePointerEvent('pointerdown', 2, 230, 300));
    canvas.dispatchEvent(makePointerEvent('pointermove', 1, 130, 300));
    canvas.dispatchEvent(makePointerEvent('pointermove', 2, 250, 300));
    canvas.dispatchEvent(makePointerEvent('pointerup', 2, 250, 300));
    canvas.dispatchEvent(makePointerEvent('pointermove', 1, 145, 315));
    canvas.dispatchEvent(makePointerEvent('pointerup', 1, 145, 315));

    expect(uncaughtErrors).toEqual([]);
    expect(controls.enablePan).toBe(true);
    expect(controls.touches.ONE).toBe(mode === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE);
  }

  it('never throws or leaves OrbitControls stuck after pinch -> 1-finger lift -> move in pan mode', () => {
    runPinchLiftMoveSequence('pan');
  });

  it('never throws or leaves OrbitControls stuck after pinch -> 1-finger lift -> move in rotate mode', () => {
    runPinchLiftMoveSequence('rotate');
  });

  it('detects entry-level mobile vs desktop render performance profiles', () => {
    // Desktop environment
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: () => ({ matches: false }),
    });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8, configurable: true });
    Object.defineProperty(navigator, 'deviceMemory', { value: 16, configurable: true });

    expect(detectPerformanceProfile()).toEqual({
      isMobile: false,
      isLowTier: false,
      maxPixelRatio: 2,
      shadowMapSize: 1024,
      enableMeshReceiveShadow: true,
      enableRimLight: true,
    });

    // Entry-level mobile environment
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: (q: string) => ({ matches: q.includes('coarse') }),
    });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4, configurable: true });
    Object.defineProperty(navigator, 'deviceMemory', { value: 2, configurable: true });

    expect(detectPerformanceProfile()).toEqual({
      isMobile: true,
      isLowTier: true,
      maxPixelRatio: 1.15,
      shadowMapSize: 512,
      enableMeshReceiveShadow: false,
      enableRimLight: false,
    });
  });

  it('disposeObject3D deduplicates shared geometries and materials across meshes/outlines', () => {
    const sharedMat = new THREE.LineBasicMaterial({ color: 0x222630 });
    const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
    const matDisposeSpy = vi.spyOn(sharedMat, 'dispose');
    const geoDisposeSpy = vi.spyOn(sharedGeo, 'dispose');

    const lineA = new THREE.LineSegments(sharedGeo, sharedMat);
    const lineB = new THREE.LineSegments(sharedGeo, sharedMat);
    const group = new THREE.Group();
    group.add(lineA, lineB);

    disposeObject3D(group);

    expect(matDisposeSpy).toHaveBeenCalledTimes(1);
    expect(geoDisposeSpy).toHaveBeenCalledTimes(1);
  });

  it('boosts panSpeed when zoomed in and calms it when zoomed out to prevent sluggish close-up panning', () => {
    const refDist = 4.5;

    // At default framing distance, panSpeed equals ORBIT_PAN_SPEED
    expect(computeAdaptivePanSpeed(refDist, refDist)).toBeCloseTo(ORBIT_PAN_SPEED, 4);

    // Zoomed in 4x and 10x: panSpeed scales up smoothly so close-up traversal stays brisk
    const mediumClose = computeAdaptivePanSpeed(refDist / 4, refDist);
    const closeUp = computeAdaptivePanSpeed(refDist / 10, refDist);
    expect(mediumClose).toBeGreaterThan(ORBIT_PAN_SPEED * 1.8);
    expect(closeUp).toBeGreaterThan(mediumClose);

    // Macro close-up is capped so panning never becomes uncontrollable
    const macro = computeAdaptivePanSpeed(0.05, refDist);
    expect(macro).toBeLessThanOrEqual(ORBIT_PAN_SPEED * 4.5 + 1e-6);

    // Zoomed far out: panSpeed calms down below base so panning isn't overly fast
    const zoomedOut = computeAdaptivePanSpeed(refDist * 2.5, refDist);
    expect(zoomedOut).toBeLessThan(ORBIT_PAN_SPEED);
    expect(zoomedOut).toBeGreaterThanOrEqual(ORBIT_PAN_SPEED * 0.65 - 1e-6);
  });

  it('keeps a healthy orbit pivot radius and brisk zoom-out after deep close-up wheel zoom', () => {
    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { value: 1280, configurable: true });
    Object.defineProperty(canvas, 'clientHeight', { value: 720, configurable: true });
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 1280,
        height: 720,
        right: 1280,
        bottom: 720,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.appendChild(canvas);

    const camera = new THREE.PerspectiveCamera(42, 1280 / 720, 0.01, 100);
    camera.position.set(0, 1.4, 5.5);
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 1.0, 0);
    controls.minDistance = 0.09;
    controls.maxDistance = 25;
    controls.update();

    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.2, 0.6),
      new THREE.MeshBasicMaterial(),
    );
    cabinet.position.set(0, 1.1, 0);
    cabinet.updateMatrixWorld(true);

    const engine = {
      camera,
      controls,
      renderer: { domElement: canvas },
      modelRoot: cabinet,
      defaultPose: {
        position: camera.position.clone(),
        target: controls.target.clone(),
        defaultDistance: camera.position.distanceTo(controls.target),
        panBounds: {
          min: new THREE.Vector3(-4, 0, -4),
          max: new THREE.Vector3(4, 4, 4),
        },
      },
      panBounds: {
        min: new THREE.Vector3(-4, 0, -4),
        max: new THREE.Vector3(4, 4, 4),
      },
    } as unknown as ViewerEngine;

    disposables.push(() => {
      controls.dispose();
      cabinet.geometry.dispose();
      (cabinet.material as THREE.Material).dispose();
      canvas.remove();
    });

    // Zoom in deeply (45 wheel ticks toward center)
    for (let i = 0; i < 45; i += 1) {
      applySmartWheelZoom(engine, {
        deltaY: -120,
        deltaMode: 0,
        clientX: 640,
        clientY: 360,
      });
    }

    const deepOrbitRadius = camera.position.distanceTo(controls.target);
    // Orbit pivot must never collapse to the raw 9 cm minDistance air point
    expect(deepOrbitRadius).toBeGreaterThanOrEqual(0.35);

    const posBeforeZoomOut = camera.position.clone();
    // Zooming out just 8 ticks from deep zoom must back out briskly (>= 1.5 m), never crawl
    for (let i = 0; i < 8; i += 1) {
      applySmartWheelZoom(engine, {
        deltaY: 120,
        deltaMode: 0,
        clientX: 640,
        clientY: 360,
      });
    }
    const backoutTravel = camera.position.distanceTo(posBeforeZoomOut);
    expect(backoutTravel).toBeGreaterThanOrEqual(1.5);
    expect(camera.position.distanceTo(controls.target)).toBeLessThanOrEqual(
      controls.maxDistance + 1e-4,
    );
  });

  it('escapes close-up distance briskly when using imperative zoomOut button', () => {
    const canvas = document.createElement('canvas');
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.01, 100);
    camera.position.set(0, 1.0, 0.12);
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 1.0, 0);
    controls.minDistance = 0.09;
    controls.maxDistance = 25;
    controls.update();

    const engine = {
      camera,
      controls,
      defaultPose: {
        position: new THREE.Vector3(0, 1.4, 5.5),
        target: new THREE.Vector3(0, 1.0, 0),
        defaultDistance: 5.5,
        panBounds: {
          min: new THREE.Vector3(-4, 0, -4),
          max: new THREE.Vector3(4, 4, 4),
        },
      },
    } as unknown as ViewerEngine;

    disposables.push(() => {
      controls.dispose();
    });

    zoomEngineCamera(engine, 'out');
    const afterOneClick = camera.position.distanceTo(controls.target);
    // Floor step ensures a single zoomOut click from 12 cm moves meaningfully (> 35 cm), not just 15 cm
    expect(afterOneClick).toBeGreaterThanOrEqual(0.35);
  });
});
