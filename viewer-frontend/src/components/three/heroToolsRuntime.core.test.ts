// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const spy = vi.hoisted(() => ({
  rendererCtorOptions: null as Record<string, unknown> | null,
  rendererDispose: vi.fn(),
  rendererRender: vi.fn(),
  rendererCompile: vi.fn(),
  rendererSetPixelRatio: vi.fn(),
  rendererSetSize: vi.fn(),
  rendererSetClearColor: vi.fn(),
  meshGeoDispose: vi.fn(),
  meshTexDispose: vi.fn(),
  glParse: vi.fn(),
}));

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');

  class MockWebGLRenderer {
    domElement = document.createElement('canvas');
    shadowMap = { enabled: true, type: actual.PCFSoftShadowMap, autoUpdate: true, needsUpdate: false };
    toneMapping = actual.NoToneMapping;
    toneMappingExposure = 1;
    constructor(options: Record<string, unknown> = {}) {
      spy.rendererCtorOptions = options;
    }
    setPixelRatio = spy.rendererSetPixelRatio;
    setSize = spy.rendererSetSize;
    setClearColor = spy.rendererSetClearColor;
    render = spy.rendererRender;
    compile = spy.rendererCompile;
    dispose = spy.rendererDispose;
  }

  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
  };
});

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class MockGLTFLoader {
    parse(
      buffer: ArrayBuffer,
      path: string,
      onLoad: (gltf: { scene: unknown }) => void,
      onError: (err: unknown) => void,
    ) {
      spy.glParse(buffer, path, onLoad, onError);
    }
  },
}));

import * as THREE from 'three';
import {
  computeHeroCameraPosition,
  computeHeroRenderBudget,
  downgradeHeroMaterials,
  HERO_DEFAULT_AZIMUTH,
  HERO_DEFAULT_ELEVATION,
  HERO_MAX_ELEVATION,
  HERO_MIN_ELEVATION,
  HERO_STUDIO_BG_HEX,
  HERO_TOOLS_MODEL_URL,
  mountHeroToolsRuntime,
} from './heroToolsRuntime';

async function flushMicrotasks(rounds = 14) {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

describe('heroToolsRuntime', () => {
  let container: HTMLDivElement;
  let rafCallbacks: Map<number, FrameRequestCallback>;
  let nextRafId = 1;
  let resizeObservers: Array<{ disconnect: ReturnType<typeof vi.fn> }> = [];
  let intersectionCallback: ((entries: Array<{ isIntersecting: boolean }>) => void) | null = null;
  let intersectionDisconnect: ReturnType<typeof vi.fn>;
  let reducedMotionMatches = false;
  let isHidden = false;

  const originalFetch = globalThis.fetch;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalIntersectionObserver = globalThis.IntersectionObserver;
  const originalMatchMedia = window.matchMedia;
  const originalVisibilityState = Object.getOwnPropertyDescriptor(document, 'visibilityState');
  const originalHardwareConcurrency = Object.getOwnPropertyDescriptor(
    navigator,
    'hardwareConcurrency',
  );
  const originalDeviceMemory = Object.getOwnPropertyDescriptor(navigator, 'deviceMemory');
  const originalInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');

  beforeEach(() => {
    vi.clearAllMocks();
    spy.rendererCtorOptions = null;
    reducedMotionMatches = false;
    isHidden = false;
    rafCallbacks = new Map();
    nextRafId = 1;
    resizeObservers = [];
    intersectionCallback = null;
    intersectionDisconnect = vi.fn();

    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8, configurable: true });
    Object.defineProperty(navigator, 'deviceMemory', { value: 8, configurable: true });

    container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 640, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 480, configurable: true });
    document.body.appendChild(container);

    globalThis.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.set(id, cb);
      return id;
    }) as unknown as typeof requestAnimationFrame;

    globalThis.cancelAnimationFrame = vi.fn((id: number) => {
      rafCallbacks.delete(id);
    });

    globalThis.ResizeObserver = vi.fn(() => {
      const obs = { observe: vi.fn(), disconnect: vi.fn(), unobserve: vi.fn() };
      resizeObservers.push(obs);
      return obs;
    }) as unknown as typeof ResizeObserver;

    globalThis.IntersectionObserver = vi.fn(
      (cb: (entries: Array<{ isIntersecting: boolean }>) => void) => {
        intersectionCallback = cb;
        return { observe: vi.fn(), disconnect: intersectionDisconnect, unobserve: vi.fn() };
      },
    ) as unknown as typeof IntersectionObserver;

    window.matchMedia = vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotionMatches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (isHidden ? 'hidden' : 'visible'),
    });

    const mockRoot = new THREE.Group();
    const benchGeo = new THREE.BoxGeometry(1.6, 0.9, 0.7);
    benchGeo.dispose = spy.meshGeoDispose;
    const benchTex = new THREE.Texture();
    benchTex.dispose = spy.meshTexDispose;
    const woodMat = new THREE.MeshStandardMaterial({ metalness: 0, map: benchTex });
    const steelMat = new THREE.MeshStandardMaterial({ metalness: 0.75 });
    mockRoot.add(new THREE.Mesh(benchGeo, woodMat));
    mockRoot.add(new THREE.Mesh(benchGeo, steelMat));

    spy.glParse.mockImplementation((_buf, _path, onLoad: (gltf: { scene: THREE.Object3D }) => void) => {
      onLoad({ scene: mockRoot });
    });

    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(32),
    })) as unknown as typeof fetch;
  });

  afterEach(() => {
    container.remove();
    globalThis.fetch = originalFetch;
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
    globalThis.ResizeObserver = originalResizeObserver;
    globalThis.IntersectionObserver = originalIntersectionObserver;
    window.matchMedia = originalMatchMedia;
    if (originalVisibilityState) {
      Object.defineProperty(document, 'visibilityState', originalVisibilityState);
    }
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

  it('computes spherical hero camera coordinates clamped within elevation bounds', () => {
    const target = new THREE.Vector3(0, 0.65, 0);
    const pos = computeHeroCameraPosition(HERO_DEFAULT_AZIMUTH, HERO_DEFAULT_ELEVATION, 2.5, target);
    expect(Math.hypot(pos.x - target.x, pos.y - target.y, pos.z - target.z)).toBeCloseTo(2.5, 4);

    const low = computeHeroCameraPosition(0, -1, 2, target);
    expect(low.y - target.y).toBeCloseTo(2 * Math.sin(HERO_MIN_ELEVATION), 4);

    const high = computeHeroCameraPosition(0, 3, 2, target);
    expect(high.y - target.y).toBeCloseTo(2 * Math.sin(HERO_MAX_ELEVATION), 4);
  });

  it('computes lightweight render budgets across low-tier mobile, mobile, and desktop', () => {
    expect(
      computeHeroRenderBudget({
        isMobile: true,
        isLowTier: true,
        maxPixelRatio: 1.15,
        shadowMapSize: 512,
        enableMeshReceiveShadow: false,
        enableRimLight: false,
      }),
    ).toEqual({
      maxPixelRatio: 1.0,
      antialias: false,
      powerPreference: 'low-power',
      allowTurntable: false,
    });

    expect(
      computeHeroRenderBudget({
        isMobile: true,
        isLowTier: false,
        maxPixelRatio: 1.5,
        shadowMapSize: 512,
        enableMeshReceiveShadow: false,
        enableRimLight: false,
      }),
    ).toEqual({
      maxPixelRatio: 1.25,
      antialias: false,
      powerPreference: 'low-power',
      allowTurntable: true,
    });

    expect(
      computeHeroRenderBudget({
        isMobile: false,
        isLowTier: false,
        maxPixelRatio: 2,
        shadowMapSize: 1024,
        enableMeshReceiveShadow: true,
        enableRimLight: true,
      }),
    ).toEqual({
      maxPixelRatio: 1.5,
      antialias: true,
      powerPreference: 'high-performance',
      allowTurntable: true,
    });
  });

  it('downgrades MeshStandardMaterial to Lambert/Phong while preserving textures and disposing old PBR materials', () => {
    const tex = new THREE.Texture();
    const texDispose = vi.fn();
    tex.dispose = texDispose;

    const woodStd = new THREE.MeshStandardMaterial({ map: tex, metalness: 0 });
    const metalStd = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.8 });
    const woodDispose = vi.spyOn(woodStd, 'dispose');
    const metalDispose = vi.spyOn(metalStd, 'dispose');

    const root = new THREE.Group();
    const woodMeshA = new THREE.Mesh(new THREE.BoxGeometry(), woodStd);
    const woodMeshB = new THREE.Mesh(new THREE.BoxGeometry(), woodStd);
    const metalMesh = new THREE.Mesh(new THREE.BoxGeometry(), metalStd);
    root.add(woodMeshA, woodMeshB, metalMesh);

    downgradeHeroMaterials(root);

    expect(woodMeshA.material).toBeInstanceOf(THREE.MeshLambertMaterial);
    expect(woodMeshB.material).toBe(woodMeshA.material);
    expect((woodMeshA.material as unknown as THREE.MeshLambertMaterial).map).toBe(tex);

    expect(metalMesh.material).toBeInstanceOf(THREE.MeshPhongMaterial);
    expect((metalMesh.material as unknown as THREE.MeshPhongMaterial).map).toBe(tex);

    expect(woodDispose).toHaveBeenCalledTimes(1);
    expect(metalDispose).toHaveBeenCalledTimes(1);
    expect(texDispose).not.toHaveBeenCalled();
  });

  it('mounts decorative non-interactive WebGL without shadow maps, downgrades materials, and compiles', async () => {
    const onReady = vi.fn();
    const onError = vi.fn();
    const handle = mountHeroToolsRuntime(container, { onReady, onError });

    await flushMicrotasks();

    expect(globalThis.fetch).toHaveBeenCalledWith(
      HERO_TOOLS_MODEL_URL,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(HERO_STUDIO_BG_HEX).toBe(0xffffff);
    expect(spy.rendererCtorOptions).toMatchObject({
      alpha: false,
      stencil: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    expect(spy.rendererSetClearColor).toHaveBeenCalledWith(HERO_STUDIO_BG_HEX, 1);
    expect(spy.rendererCompile).toHaveBeenCalledTimes(1);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();

    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.className).toContain('pointer-events-none');

    handle.dispose();
  });

  it('renders a single static frame with zero continuous rAF on low-tier mobile or prefers-reduced-motion', async () => {
    reducedMotionMatches = true;
    const reducedHandle = mountHeroToolsRuntime(container, {
      onReady: vi.fn(),
      onError: vi.fn(),
    });
    await flushMicrotasks();
    for (const [id, cb] of [...rafCallbacks.entries()]) {
      rafCallbacks.delete(id);
      cb(100);
    }
    expect(rafCallbacks.size).toBe(0);
    reducedHandle.dispose();

    // Now test low-tier mobile even without reduced-motion preference
    reducedMotionMatches = false;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2, configurable: true });
    Object.defineProperty(navigator, 'deviceMemory', { value: 2, configurable: true });

    const lowTierHandle = mountHeroToolsRuntime(container, {
      onReady: vi.fn(),
      onError: vi.fn(),
    });
    expect(spy.rendererCtorOptions).toMatchObject({
      antialias: false,
      powerPreference: 'low-power',
    });
    await flushMicrotasks();
    for (const [id, cb] of [...rafCallbacks.entries()]) {
      rafCallbacks.delete(id);
      cb(120);
    }
    expect(rafCallbacks.size).toBe(0);
    lowTierHandle.dispose();
  });

  it('pauses turntable when off-screen or tab hidden, and disposes cleanly', async () => {
    let capturedSignal: AbortSignal | undefined;
    const handle = mountHeroToolsRuntime(container, {
      onReady: vi.fn(),
      onError: vi.fn(),
    });

    await flushMicrotasks();
    const firstFrame = [...rafCallbacks.values()][0];
    rafCallbacks.clear();
    firstFrame?.(16);
    expect(rafCallbacks.size).toBeGreaterThan(0);

    intersectionCallback?.([{ isIntersecting: false }]);
    expect(rafCallbacks.size).toBe(0);

    intersectionCallback?.([{ isIntersecting: true }]);
    expect(rafCallbacks.size).toBeGreaterThan(0);

    isHidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(rafCallbacks.size).toBe(0);

    isHidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(rafCallbacks.size).toBeGreaterThan(0);

    handle.dispose();
    expect(container.querySelector('canvas')).toBeNull();
    expect(spy.rendererDispose).toHaveBeenCalledTimes(1);
    expect(spy.meshTexDispose).toHaveBeenCalledTimes(1);
    expect(intersectionDisconnect).toHaveBeenCalledTimes(1);
    expect(resizeObservers[0]?.disconnect).toHaveBeenCalledTimes(1);

    // Also confirm in-flight fetch is aborted on early dispose
    globalThis.fetch = vi.fn((_url, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise(() => {});
    }) as unknown as typeof fetch;

    const earlyHandle = mountHeroToolsRuntime(container, {
      onReady: vi.fn(),
      onError: vi.fn(),
    });
    earlyHandle.dispose();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
