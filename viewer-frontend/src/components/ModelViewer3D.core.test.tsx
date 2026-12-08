// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelViewer3D, type ModelViewer3DHandle } from './ModelViewer3D';

const mockState = vi.hoisted(() => {
  const disposeCalls: string[] = [];
  let setPixelRatioSpy = vi.fn();
  let parseSpy = vi.fn();
  let setDecoderPathSpy = vi.fn();
  let controlsUpdateSpy = vi.fn();
  let updateProjectionMatrixSpy = vi.fn();
  let cancelRafSpy = vi.fn();
  let latestCanvas: HTMLCanvasElement | null = null;
  let latestSceneBg: { hex: number } | null = null;
  let latestRendererToneMapping = 0;
  let latestRendererExposure = 1;
  let woodMaterial: {
    metalness: number;
    roughness: number;
    envMapIntensity: number;
    polygonOffset: boolean;
  } | null = null;
  let metalMaterial: {
    metalness: number;
    roughness: number;
    envMapIntensity: number;
    polygonOffset: boolean;
  } | null = null;
  let edgeOutlineCount = 0;
  let latestControlsTarget = { x: 0, y: 0, z: 0 };
  let latestCameraPos = { x: 0, y: 0, z: 0 };
  let latestModelRootPos = { x: 0, y: 0, z: 0 };
  let boxBounds: { min: [number, number, number]; max: [number, number, number] } = {
    min: [-1, 0.5, -1],
    max: [3, 2.5, 1],
  };
  let latestCamera: {
    fov: number;
    aspect: number;
    near: number;
    far: number;
  } | null = null;
  let latestControls: {
    touches: { ONE: number; TWO: number };
    enableDamping: boolean;
    dampingFactor: number;
    enablePan: boolean;
    screenSpacePanning: boolean;
    rotateSpeed: number;
    panSpeed: number;
    zoomSpeed: number;
    zoomToCursor: boolean;
    minPolarAngle: number;
    maxPolarAngle: number;
    minDistance: number;
    maxDistance: number;
  } | null = null;
  let latestRenderer: {
    shadowMap: { enabled: boolean; type: number; autoUpdate: boolean; needsUpdate: boolean };
  } | null = null;
  let renderSpy = vi.fn();

  return {
    disposeCalls,
    get setPixelRatioSpy() {
      return setPixelRatioSpy;
    },
    get parseSpy() {
      return parseSpy;
    },
    get setDecoderPathSpy() {
      return setDecoderPathSpy;
    },
    get controlsUpdateSpy() {
      return controlsUpdateSpy;
    },
    get updateProjectionMatrixSpy() {
      return updateProjectionMatrixSpy;
    },
    get cancelRafSpy() {
      return cancelRafSpy;
    },
    get latestCanvas() {
      return latestCanvas;
    },
    set latestCanvas(v: HTMLCanvasElement | null) {
      latestCanvas = v;
    },
    get latestSceneBg() {
      return latestSceneBg;
    },
    set latestSceneBg(v: { hex: number } | null) {
      latestSceneBg = v;
    },
    get latestRendererToneMapping() {
      return latestRendererToneMapping;
    },
    set latestRendererToneMapping(v: number) {
      latestRendererToneMapping = v;
    },
    get latestRendererExposure() {
      return latestRendererExposure;
    },
    set latestRendererExposure(v: number) {
      latestRendererExposure = v;
    },
    get woodMaterial() {
      return woodMaterial;
    },
    set woodMaterial(v) {
      woodMaterial = v;
    },
    get metalMaterial() {
      return metalMaterial;
    },
    set metalMaterial(v) {
      metalMaterial = v;
    },
    get edgeOutlineCount() {
      return edgeOutlineCount;
    },
    set edgeOutlineCount(v: number) {
      edgeOutlineCount = v;
    },
    get boxBounds() {
      return boxBounds;
    },
    set boxBounds(v) {
      boxBounds = v;
    },
    get latestCamera() {
      return latestCamera;
    },
    set latestCamera(v) {
      latestCamera = v;
    },
    get latestControls() {
      return latestControls;
    },
    set latestControls(v) {
      latestControls = v;
    },
    get latestRenderer() {
      return latestRenderer;
    },
    set latestRenderer(v) {
      latestRenderer = v;
    },
    get renderSpy() {
      return renderSpy;
    },
    latestControlsTarget,
    latestCameraPos,
    latestModelRootPos,
    reset() {
      disposeCalls.length = 0;
      setPixelRatioSpy = vi.fn();
      parseSpy = vi.fn();
      setDecoderPathSpy = vi.fn();
      controlsUpdateSpy = vi.fn();
      updateProjectionMatrixSpy = vi.fn();
      cancelRafSpy = vi.fn();
      renderSpy = vi.fn();
      latestCanvas = null;
      latestSceneBg = null;
      latestRendererToneMapping = 0;
      latestRendererExposure = 1;
      woodMaterial = null;
      metalMaterial = null;
      edgeOutlineCount = 0;
      boxBounds = { min: [-1, 0.5, -1], max: [3, 2.5, 1] };
      latestCamera = null;
      latestControls = null;
      latestRenderer = null;
      latestControlsTarget = { x: 0, y: 0, z: 0 };
      latestCameraPos = { x: 0, y: 0, z: 0 };
      latestModelRootPos = { x: 0, y: 0, z: 0 };
    },
  };
});

vi.mock('three', () => {
  class Vector3 {
    x: number;
    y: number;
    z: number;
    constructor(x = 0, y = 0, z = 0) {
      this.x = x;
      this.y = y;
      this.z = z;
    }
    set(x: number, y: number, z: number) {
      this.x = x;
      this.y = y;
      this.z = z;
      return this;
    }
    copy(v: Vector3) {
      this.x = v.x;
      this.y = v.y;
      this.z = v.z;
      return this;
    }
    clone() {
      return new Vector3(this.x, this.y, this.z);
    }
    sub(v: Vector3) {
      this.x -= v.x;
      this.y -= v.y;
      this.z -= v.z;
      return this;
    }
    length() {
      return Math.hypot(this.x, this.y, this.z) || 2;
    }
  }

  class Color {
    hex: number;
    constructor(hex: number) {
      this.hex = hex;
    }
    setHex(hex: number) {
      this.hex = hex;
      mockState.latestSceneBg = this;
      return this;
    }
  }

  class Box3 {
    min = new Vector3(...mockState.boxBounds.min);
    max = new Vector3(...mockState.boxBounds.max);
    setFromObject() {
      this.min.set(...mockState.boxBounds.min);
      this.max.set(...mockState.boxBounds.max);
      return this;
    }
    isEmpty() {
      return false;
    }
    getCenter(target: Vector3) {
      return target.set(
        (this.min.x + this.max.x) / 2,
        (this.min.y + this.max.y) / 2,
        (this.min.z + this.max.z) / 2,
      );
    }
    getSize(target: Vector3) {
      return target.set(
        this.max.x - this.min.x,
        this.max.y - this.min.y,
        this.max.z - this.min.z,
      );
    }
  }

  class Scene {
    _bg: Color | null = null;
    environment: unknown = null;
    environmentIntensity = 1;
    children: unknown[] = [];
    set background(v: Color | null) {
      this._bg = v;
      mockState.latestSceneBg = v;
    }
    get background() {
      return this._bg;
    }
    add(obj: unknown) {
      this.children.push(obj);
    }
    remove(obj: unknown) {
      this.children = this.children.filter((item) => item !== obj);
    }
  }

  class PerspectiveCamera {
    fov: number;
    aspect: number;
    near: number;
    far: number;
    position = {
      x: 0,
      y: 0,
      z: 0,
      set(x: number, y: number, z: number) {
        this.x = x;
        this.y = y;
        this.z = z;
        mockState.latestCameraPos = { x, y, z };
      },
      copy(v: { x: number; y: number; z: number }) {
        this.set(v.x, v.y, v.z);
      },
    };
    constructor(fov: number, aspect: number, near = 0.05, far = 200) {
      this.fov = fov;
      this.aspect = aspect;
      this.near = near;
      this.far = far;
      mockState.latestCamera = this;
    }
    updateProjectionMatrix() {
      mockState.updateProjectionMatrixSpy();
    }
  }

  class WebGLRenderer {
    domElement: HTMLCanvasElement;
    _toneMapping = 0;
    _toneMappingExposure = 1;
    shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
    constructor() {
      this.domElement = document.createElement('canvas');
      mockState.latestCanvas = this.domElement;
      mockState.latestRenderer = this;
    }
    set toneMapping(v: number) {
      this._toneMapping = v;
      mockState.latestRendererToneMapping = v;
    }
    get toneMapping() {
      return this._toneMapping;
    }
    set toneMappingExposure(v: number) {
      this._toneMappingExposure = v;
      mockState.latestRendererExposure = v;
    }
    get toneMappingExposure() {
      return this._toneMappingExposure;
    }
    setPixelRatio(ratio: number) {
      mockState.setPixelRatioSpy(ratio);
    }
    setSize() {}
    render() {
      mockState.renderSpy();
    }
    dispose() {
      mockState.disposeCalls.push('renderer');
    }
  }

  class PMREMGenerator {
    fromScene() {
      return {
        texture: {
          dispose() {
            mockState.disposeCalls.push('pmremTexture');
          },
        },
        dispose() {
          mockState.disposeCalls.push('pmremTarget');
        },
      };
    }
    dispose() {
      mockState.disposeCalls.push('pmremGenerator');
    }
  }

  class HemisphereLight {
    intensity: number;
    constructor(_sky?: number, _ground?: number, intensity = 1) {
      this.intensity = intensity;
    }
  }
  class DirectionalLight {
    intensity: number;
    position = new Vector3();
    castShadow = false;
    shadow = {
      mapSize: { width: 0, height: 0 },
      camera: { near: 0, far: 0, left: 0, right: 0, top: 0, bottom: 0 },
    };
    constructor(_color?: number, intensity = 1) {
      this.intensity = intensity;
    }
  }
  class PlaneGeometry {
    dispose() {
      mockState.disposeCalls.push('shadowPlaneGeometry');
    }
  }
  class ShadowMaterial {
    opacity: number;
    constructor(params?: { opacity?: number }) {
      this.opacity = params?.opacity ?? 0.2;
    }
    dispose() {
      mockState.disposeCalls.push('shadowPlaneMaterial');
    }
  }
  class Mesh {
    geometry: { dispose: () => void };
    material: { dispose: () => void; opacity?: number };
    rotation = { x: 0 };
    position = new Vector3();
    receiveShadow = false;
    constructor(geometry: { dispose: () => void }, material: { dispose: () => void; opacity?: number }) {
      this.geometry = geometry;
      this.material = material;
    }
  }
  class EdgesGeometry {
    dispose() {
      mockState.disposeCalls.push('edgeGeometry');
    }
  }
  class LineBasicMaterial {
    dispose() {
      mockState.disposeCalls.push('edgeMaterial');
    }
  }
  class LineSegments {
    isLineSegments = true;
    geometry: { dispose: () => void };
    material: { dispose: () => void };
    userData: Record<string, unknown> = {};
    raycast = () => {};
    constructor(geometry: { dispose: () => void }, material: { dispose: () => void }) {
      this.geometry = geometry;
      this.material = material;
    }
  }

  return {
    ACESFilmicToneMapping: 4,
    NeutralToneMapping: 6,
    PCFShadowMap: 1,
    PCFSoftShadowMap: 2,
    SRGBColorSpace: 'srgb',
    TOUCH: {
      ROTATE: 0,
      PAN: 1,
      DOLLY_PAN: 2,
      DOLLY_ROTATE: 3,
    },
    Vector3,
    Color,
    Box3,
    Scene,
    PerspectiveCamera,
    WebGLRenderer,
    PMREMGenerator,
    HemisphereLight,
    DirectionalLight,
    PlaneGeometry,
    ShadowMaterial,
    Mesh,
    EdgesGeometry,
    LineBasicMaterial,
    LineSegments,
  };
});

vi.mock('three/examples/jsm/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: class {
    dispose() {
      mockState.disposeCalls.push('roomEnvironment');
    }
  },
}));

vi.mock('three/examples/jsm/controls/OrbitControls.js', () => ({
  OrbitControls: class {
    enableDamping = false;
    dampingFactor = 0.05;
    enablePan = true;
    screenSpacePanning = false;
    rotateSpeed = 1;
    panSpeed = 1;
    zoomSpeed = 1;
    zoomToCursor = false;
    minPolarAngle = 0;
    maxPolarAngle = Math.PI;
    minDistance = 0.5;
    maxDistance = 50;
    touches = { ONE: 0, TWO: 2 };
    target = {
      x: 0,
      y: 0,
      z: 0,
      set(x: number, y: number, z: number) {
        this.x = x;
        this.y = y;
        this.z = z;
        mockState.latestControlsTarget = { x, y, z };
      },
      copy(v: { x: number; y: number; z: number }) {
        this.set(v.x, v.y, v.z);
      },
    };
    constructor() {
      mockState.latestControls = this;
    }
    update() {
      mockState.controlsUpdateSpy();
    }
    dispose() {
      mockState.disposeCalls.push('orbitControls');
    }
  },
}));

vi.mock('three/examples/jsm/loaders/DRACOLoader.js', () => ({
  DRACOLoader: class {
    setDecoderPath(path: string) {
      mockState.setDecoderPathSpy(path);
    }
    dispose() {
      mockState.disposeCalls.push('dracoLoader');
    }
  },
}));

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    setDRACOLoader() {}
    parse(
      buffer: ArrayBuffer,
      path: string,
      onLoad: (gltf: { scene: unknown }) => void,
    ) {
      mockState.parseSpy(buffer, path);
      const texture = {
        colorSpace: '',
        dispose() {
          mockState.disposeCalls.push('modelTexture');
        },
      };
      const woodMat = {
        isMeshStandardMaterial: true,
        metalness: 0.5,
        roughness: 0.5,
        envMapIntensity: 1,
        polygonOffset: false,
        polygonOffsetFactor: 0,
        polygonOffsetUnits: 0,
        map: texture,
        metalnessMap: null,
        roughnessMap: null,
        dispose() {
          mockState.disposeCalls.push('modelMaterial');
        },
      };
      const metalMat = {
        isMeshStandardMaterial: true,
        metalness: 0.9,
        roughness: 0.3,
        envMapIntensity: 1,
        polygonOffset: false,
        polygonOffsetFactor: 0,
        polygonOffsetUnits: 0,
        map: null,
        metalnessMap: { dispose() {} },
        roughnessMap: null,
        dispose() {
          mockState.disposeCalls.push('metalMaterial');
        },
      };
      mockState.woodMaterial = woodMat;
      mockState.metalMaterial = metalMat;

      const woodGeometry = {
        dispose() {
          mockState.disposeCalls.push('modelGeometry');
        },
      };
      const metalGeometry = {
        dispose() {
          mockState.disposeCalls.push('metalGeometry');
        },
      };

      const childNodes: unknown[] = [];
      const woodMesh = {
        isMesh: true,
        castShadow: false,
        receiveShadow: false,
        geometry: woodGeometry,
        material: woodMat,
        add(child: unknown) {
          childNodes.push(child);
          mockState.edgeOutlineCount += 1;
        },
      };
      const metalMesh = {
        isMesh: true,
        castShadow: false,
        receiveShadow: false,
        geometry: metalGeometry,
        material: metalMat,
        add(child: unknown) {
          childNodes.push(child);
          mockState.edgeOutlineCount += 1;
        },
      };

      const fakeRoot = {
        position: {
          x: 0,
          y: 0,
          z: 0,
          set(x: number, y: number, z: number) {
            this.x = x;
            this.y = y;
            this.z = z;
            mockState.latestModelRootPos = { x, y, z };
          },
        },
        traverse(cb: (node: unknown) => void) {
          cb(woodMesh);
          cb(metalMesh);
          for (const extra of childNodes) {
            cb(extra);
          }
        },
      };
      onLoad({ scene: fakeRoot });
    }
  },
}));

describe('<ModelViewer3D />', () => {
  const originalDpr = window.devicePixelRatio;
  const originalResizeObserver = globalThis.ResizeObserver;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    mockState.reset();
    Object.defineProperty(window, 'devicePixelRatio', { value: 4, configurable: true });
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    globalThis.requestAnimationFrame = () => 99;
    globalThis.cancelAnimationFrame = (id: number) => mockState.cancelRafSpy(id);
  });

  afterEach(() => {
    Object.defineProperty(window, 'devicePixelRatio', { value: originalDpr, configurable: true });
    globalThis.ResizeObserver = originalResizeObserver;
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
  });

  it('defaults to crisp white studio backdrop, supports legible dark studio toggle, normalizes wood materials, adds SketchUp outlines, and disposes on unmount', async () => {
    const buffer = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 1, 2, 3, 4]).buffer;
    const viewerRef = createRef<ModelViewer3DHandle>();
    const onFirstInteraction = vi.fn();
    const onGesture = vi.fn();

    const { container, unmount, rerender } = render(
      <div className="h-[600px] w-[800px]">
        <ModelViewer3D
          ref={viewerRef}
          buffer={buffer}
          onFirstInteraction={onFirstInteraction}
          onGesture={onGesture}
        />
      </div>,
    );

    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledWith(buffer, '');
    });

    expect(mockState.setDecoderPathSpy).toHaveBeenCalledWith('/draco/');
    expect(mockState.setPixelRatioSpy).toHaveBeenCalledWith(2);
    expect(mockState.latestRendererToneMapping).toBe(6);
    expect(mockState.latestRendererExposure).toBeLessThanOrEqual(1.0);
    expect(mockState.latestModelRootPos).toEqual({ x: -1, y: -0.5, z: -0 });
    // Default backdrop is clean studio white
    expect(mockState.latestSceneBg?.hex).toBe(0xf8f9fb);

    // SimLab dielectric wood material normalized to matte non-metallic + polygonOffset
    expect(mockState.woodMaterial?.metalness).toBe(0);
    expect(mockState.woodMaterial?.roughness).toBeGreaterThanOrEqual(0.78);
    expect(mockState.woodMaterial?.envMapIntensity).toBeLessThanOrEqual(0.45);
    expect(mockState.woodMaterial?.polygonOffset).toBe(true);

    // True metallic hardware with metalnessMap keeps its metalness
    expect(mockState.metalMaterial?.metalness).toBe(0.9);
    expect(mockState.metalMaterial?.polygonOffset).toBe(true);

    // SketchUp edge outlines attached to meshes
    expect(mockState.edgeOutlineCount).toBe(2);

    // Dark backdrop toggle updates scene background to legible slate-charcoal
    rerender(
      <div className="h-[600px] w-[800px]">
        <ModelViewer3D
          ref={viewerRef}
          buffer={buffer}
          backdrop="dark"
          onFirstInteraction={onFirstInteraction}
          onGesture={onGesture}
        />
      </div>,
    );
    expect(mockState.latestSceneBg?.hex).toBe(0x263144);

    // Imperative resetCamera invokes OrbitControls.update
    const updatesBefore = mockState.controlsUpdateSpy.mock.calls.length;
    viewerRef.current?.resetCamera();
    expect(mockState.controlsUpdateSpy.mock.calls.length).toBeGreaterThan(updatesBefore);

    // Right-click context menu is prevented on viewer container
    const canvas = mockState.latestCanvas!;
    const contextEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    canvas.dispatchEvent(contextEvent);
    expect(contextEvent.defaultPrevented).toBe(true);

    // First interaction fires once, and wheel dispatches zoom gesture
    fireEvent.pointerDown(canvas);
    fireEvent.pointerDown(canvas);
    expect(onFirstInteraction).toHaveBeenCalledTimes(1);

    fireEvent.wheel(canvas);
    expect(onGesture).toHaveBeenCalledWith('zoom');

    // Strictly zero download/export or dimension overlays
    expect(container.querySelector('a[download]')).toBeNull();
    expect(screen.queryByRole('button', { name: /descargar|exportar|download|export/i })).toBeNull();
    expect(screen.queryByText(/\b(dimensiones?|medidas?|dimensions?)\b/i)).toBeNull();

    // Unmount cancels RAF and disposes all GPU resources including edge outlines
    unmount();
    expect(mockState.cancelRafSpy).toHaveBeenCalledWith(99);
    expect(mockState.disposeCalls).toEqual(
      expect.arrayContaining([
        'dracoLoader',
        'modelGeometry',
        'modelMaterial',
        'modelTexture',
        'edgeGeometry',
        'edgeMaterial',
        'shadowPlaneGeometry',
        'shadowPlaneMaterial',
        'pmremTarget',
        'pmremGenerator',
        'roomEnvironment',
        'orbitControls',
        'renderer',
      ]),
    );
  });

  it('configures crisp orbit ergonomics, responsive pan/zoom, cursor-targeted zoom, and close-up near-plane scaling across furniture sizes', async () => {
    const buffer = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 1, 2, 3, 4]).buffer;

    // 1. Closet-scale model (4 × 2 × 2 m default box)
    const { unmount } = render(<ModelViewer3D buffer={buffer} />);

    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledTimes(1);
    });

    const controls = mockState.latestControls!;
    const camera = mockState.latestCamera!;

    // Responsive, non-heavy orbit & pan/zoom physics
    expect(controls.enableDamping).toBe(true);
    expect(controls.dampingFactor).toBeGreaterThanOrEqual(0.12);
    expect(controls.dampingFactor).toBeLessThanOrEqual(0.18);
    expect(controls.rotateSpeed).toBeGreaterThanOrEqual(1.0);
    expect(controls.panSpeed).toBeGreaterThanOrEqual(1.4);
    expect(controls.zoomSpeed).toBeGreaterThanOrEqual(1.35);
    expect(controls.screenSpacePanning).toBe(true);
    expect(controls.zoomToCursor).toBe(true);

    // Polar angle bounds prevent zenith gimbal flip while allowing comfortable low-angle inspection
    expect(controls.minPolarAngle).toBeGreaterThanOrEqual(0.05);
    expect(controls.maxPolarAngle).toBeGreaterThan(Math.PI * 0.5);

    // Close-up zoom unlocked without near-plane clipping or z-fighting
    expect(controls.minDistance).toBeGreaterThanOrEqual(0.05);
    expect(controls.minDistance).toBeLessThanOrEqual(0.18);
    expect(camera.near).toBeGreaterThanOrEqual(0.005);
    expect(camera.near).toBeLessThanOrEqual(controls.minDistance * 0.25);
    expect(camera.far / camera.near).toBeLessThanOrEqual(10_000);
    expect(mockState.updateProjectionMatrixSpy).toHaveBeenCalled();

    unmount();

    // 2. Small nightstand model (0.5 × 0.55 × 0.45 m) scales minDistance down to ~5 cm
    mockState.reset();
    mockState.boxBounds = { min: [0, 0, 0], max: [0.5, 0.55, 0.45] };

    const { unmount: unmountSmall } = render(<ModelViewer3D buffer={buffer} />);
    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledTimes(1);
    });

    expect(mockState.latestControls!.minDistance).toBeCloseTo(0.05, 2);
    expect(mockState.latestCamera!.near).toBeLessThanOrEqual(0.01);
    expect(mockState.latestCamera!.far / mockState.latestCamera!.near).toBeLessThanOrEqual(10_000);
    unmountSmall();
  });

  it('recovers gracefully when WebGL context is lost and restored or reloaded', async () => {
    const user = userEvent.setup();
    const buffer = new Uint8Array([0x67, 0x6c, 0x54, 0x46]).buffer;

    render(<ModelViewer3D buffer={buffer} />);

    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledTimes(1);
    });

    const canvas = mockState.latestCanvas!;
    act(() => {
      const lostEvent = new Event('webglcontextlost', { cancelable: true });
      canvas.dispatchEvent(lostEvent);
      expect(lostEvent.defaultPrevented).toBe(true);
    });

    expect(screen.getByText(/La memoria gráfica se pausó/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Recargar vista 3D/i }));

    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('switches touch mode between rotate/pan, disables pan during 2-finger pinch until window release/blur, and zooms within bounds', async () => {
    const buffer = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 1, 2, 3, 4]).buffer;
    const viewerRef = createRef<ModelViewer3DHandle>();

    const { rerender } = render(
      <ModelViewer3D ref={viewerRef} buffer={buffer} touchNavMode="rotate" />,
    );

    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledTimes(1);
    });

    const controls = mockState.latestControls!;
    const canvas = mockState.latestCanvas!;
    expect(controls.touches.ONE).toBe(0); // TOUCH.ROTATE
    expect(controls.screenSpacePanning).toBe(true);

    // Switching to pan updates controls.touches.ONE to TOUCH.PAN
    rerender(<ModelViewer3D ref={viewerRef} buffer={buffer} touchNavMode="pan" />);
    expect(controls.touches.ONE).toBe(1); // TOUCH.PAN

    // 2-finger pinch disables enablePan (pure pinch zoom with zero pan drift)
    act(() => {
      canvas.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }),
      );
      Object.assign(canvas, {});
    });
    // Dispatch PointerEvent-compatible events with pointerId & pointerType
    const makeTouchPointer = (type: string, pointerId: number, x: number, y: number) =>
      Object.assign(new Event(type, { bubbles: true }), {
        pointerId,
        pointerType: 'touch',
        button: 0,
        clientX: x,
        clientY: y,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      });

    act(() => {
      window.dispatchEvent(new Event('blur'));
      canvas.dispatchEvent(makeTouchPointer('pointerdown', 10, 100, 100));
      canvas.dispatchEvent(makeTouchPointer('pointerdown', 11, 160, 100));
    });
    expect(controls.enablePan).toBe(false);

    // Lifting 1 finger keeps pan suppressed until second finger lifts on window
    act(() => {
      window.dispatchEvent(makeTouchPointer('pointerup', 11, 160, 100));
    });
    expect(controls.enablePan).toBe(false);

    act(() => {
      window.dispatchEvent(makeTouchPointer('pointerup', 10, 100, 100));
    });
    expect(controls.enablePan).toBe(true);

    // Window blur cleans leaked pointers and restores enablePan
    act(() => {
      canvas.dispatchEvent(makeTouchPointer('pointerdown', 12, 100, 100));
      canvas.dispatchEvent(makeTouchPointer('pointerdown', 13, 160, 100));
    });
    expect(controls.enablePan).toBe(false);
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(controls.enablePan).toBe(true);

    // Imperative zoomIn / zoomOut alters distance cleanly within [minDistance, maxDistance]
    const distFromTarget = () => {
      const p = mockState.latestCameraPos;
      const t = mockState.latestControlsTarget;
      return Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
    };
    const initialDist = distFromTarget();
    viewerRef.current?.zoomIn();
    const closerDist = distFromTarget();
    expect(closerDist).toBeLessThan(initialDist);
    expect(closerDist).toBeGreaterThanOrEqual(controls.minDistance - 1e-6);

    for (let i = 0; i < 40; i += 1) {
      viewerRef.current?.zoomOut();
    }
    const maxClampedDist = distFromTarget();
    expect(maxClampedDist).toBeLessThanOrEqual(controls.maxDistance + 1e-6);
    expect(maxClampedDist).toBeGreaterThan(closerDist);
  });

  it('uses static shadow maps, demand-driven rendering that idles when stationary, and emits onInteractionChange', async () => {
    const rafQueue: Array<{ id: number; cb: FrameRequestCallback }> = [];
    let nextRafId = 1;
    globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
      const id = nextRafId;
      nextRafId += 1;
      rafQueue.push({ id, cb });
      return id;
    };

    const flushRaf = (limit = 10) => {
      let ran = 0;
      while (rafQueue.length > 0 && ran < limit) {
        const next = rafQueue.shift()!;
        next.cb(performance.now());
        ran += 1;
      }
      return ran;
    };

    const buffer = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 1, 2, 3, 4]).buffer;
    const onInteractionChange = vi.fn();

    render(<ModelViewer3D buffer={buffer} onInteractionChange={onInteractionChange} />);

    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledTimes(1);
    });

    // Static shadow map enabled (no per-frame shadow depth pass)
    expect(mockState.latestRenderer?.shadowMap.autoUpdate).toBe(false);

    // Flush pending frames when stationary: should settle & stop scheduling rAF
    const framesRan = flushRaf(10);
    expect(framesRan).toBeGreaterThan(0);
    expect(framesRan).toBeLessThan(10);
    expect(rafQueue).toHaveLength(0);
    const rendersAtIdle = mockState.renderSpy.mock.calls.length;

    // Interacting wakes rendering & emits onInteractionChange(true) -> (false)
    const canvas = mockState.latestCanvas!;
    act(() => {
      canvas.dispatchEvent(
        Object.assign(new Event('pointerdown', { bubbles: true }), {
          pointerId: 1,
          pointerType: 'touch',
          button: 0,
          clientX: 100,
          clientY: 100,
          ctrlKey: false,
          metaKey: false,
          shiftKey: false,
        }),
      );
    });
    expect(onInteractionChange).toHaveBeenLastCalledWith(true);
    expect(rafQueue.length).toBeGreaterThan(0);

    flushRaf(2);
    expect(mockState.renderSpy.mock.calls.length).toBeGreaterThan(rendersAtIdle);

    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('pointerup', { bubbles: true }), {
          pointerId: 1,
          pointerType: 'touch',
          button: 0,
          clientX: 100,
          clientY: 100,
          ctrlKey: false,
          metaKey: false,
          shiftKey: false,
        }),
      );
    });
    expect(onInteractionChange).toHaveBeenLastCalledWith(false);
  });
});
