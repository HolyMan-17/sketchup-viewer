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
    latestControlsTarget,
    latestCameraPos,
    latestModelRootPos,
    reset() {
      disposeCalls.length = 0;
      setPixelRatioSpy = vi.fn();
      parseSpy = vi.fn();
      setDecoderPathSpy = vi.fn();
      controlsUpdateSpy = vi.fn();
      cancelRafSpy = vi.fn();
      latestCanvas = null;
      latestSceneBg = null;
      latestRendererToneMapping = 0;
      latestRendererExposure = 1;
      woodMaterial = null;
      metalMaterial = null;
      edgeOutlineCount = 0;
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
    min = new Vector3(-1, 0.5, -1);
    max = new Vector3(3, 2.5, 1);
    setFromObject() {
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
    near = 0.05;
    far = 200;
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
    constructor(fov: number, aspect: number) {
      this.fov = fov;
      this.aspect = aspect;
    }
    updateProjectionMatrix() {}
  }

  class WebGLRenderer {
    domElement: HTMLCanvasElement;
    _toneMapping = 0;
    _toneMappingExposure = 1;
    shadowMap = { enabled: false, type: 0 };
    constructor() {
      this.domElement = document.createElement('canvas');
      mockState.latestCanvas = this.domElement;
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
    render() {}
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

  class HemisphereLight {}
  class DirectionalLight {
    position = new Vector3();
    castShadow = false;
    shadow = {
      mapSize: { width: 0, height: 0 },
      camera: { near: 0, far: 0, left: 0, right: 0, top: 0, bottom: 0 },
    };
  }
  class PlaneGeometry {
    dispose() {
      mockState.disposeCalls.push('shadowPlaneGeometry');
    }
  }
  class ShadowMaterial {
    dispose() {
      mockState.disposeCalls.push('shadowPlaneMaterial');
    }
  }
  class Mesh {
    geometry: { dispose: () => void };
    material: { dispose: () => void };
    rotation = { x: 0 };
    position = new Vector3();
    receiveShadow = false;
    constructor(geometry: { dispose: () => void }, material: { dispose: () => void }) {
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
    PCFSoftShadowMap: 2,
    SRGBColorSpace: 'srgb',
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
    minDistance = 0.5;
    maxDistance = 50;
    maxPolarAngle = Math.PI;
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

  it('uses NeutralToneMapping, normalizes dielectric wood materials, adds SketchUp outlines, and disposes on unmount', async () => {
    const buffer = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 1, 2, 3, 4]).buffer;
    const viewerRef = createRef<ModelViewer3DHandle>();
    const onFirstInteraction = vi.fn();

    const { container, unmount, rerender } = render(
      <div className="h-[600px] w-[800px]">
        <ModelViewer3D
          ref={viewerRef}
          buffer={buffer}
          backdrop="dark"
          onFirstInteraction={onFirstInteraction}
        />
      </div>,
    );

    await waitFor(() => {
      expect(mockState.parseSpy).toHaveBeenCalledWith(buffer, '');
    });

    expect(mockState.setDecoderPathSpy).toHaveBeenCalledWith('/draco/');
    expect(mockState.setPixelRatioSpy).toHaveBeenCalledWith(2);
    expect(mockState.latestRendererToneMapping).toBe(6);
    expect(mockState.latestRendererExposure).toBeLessThanOrEqual(0.95);
    expect(mockState.latestModelRootPos).toEqual({ x: -1, y: -0.5, z: -0 });
    expect(mockState.latestSceneBg?.hex).toBe(0x0d1a33);

    // SimLab dielectric wood material normalized to matte non-metallic + polygonOffset
    expect(mockState.woodMaterial?.metalness).toBe(0);
    expect(mockState.woodMaterial?.roughness).toBeGreaterThanOrEqual(0.78);
    expect(mockState.woodMaterial?.envMapIntensity).toBeLessThanOrEqual(0.4);
    expect(mockState.woodMaterial?.polygonOffset).toBe(true);

    // True metallic hardware with metalnessMap keeps its metalness
    expect(mockState.metalMaterial?.metalness).toBe(0.9);
    expect(mockState.metalMaterial?.polygonOffset).toBe(true);

    // SketchUp edge outlines attached to meshes
    expect(mockState.edgeOutlineCount).toBe(2);

    // Light backdrop toggle updates scene background cleanly
    rerender(
      <div className="h-[600px] w-[800px]">
        <ModelViewer3D
          ref={viewerRef}
          buffer={buffer}
          backdrop="light"
          onFirstInteraction={onFirstInteraction}
        />
      </div>,
    );
    expect(mockState.latestSceneBg?.hex).toBe(0xe8eaf0);

    // Imperative resetCamera invokes OrbitControls.update
    const updatesBefore = mockState.controlsUpdateSpy.mock.calls.length;
    viewerRef.current?.resetCamera();
    expect(mockState.controlsUpdateSpy.mock.calls.length).toBeGreaterThan(updatesBefore);

    // Right-click context menu is prevented on viewer container
    const canvas = mockState.latestCanvas!;
    const contextEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    canvas.dispatchEvent(contextEvent);
    expect(contextEvent.defaultPrevented).toBe(true);

    // First interaction fires once
    fireEvent.pointerDown(canvas);
    fireEvent.pointerDown(canvas);
    expect(onFirstInteraction).toHaveBeenCalledTimes(1);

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

  it('recovers gracefully when WebGL context is lost and restored or reloaded', async () => {
    const user = userEvent.setup();
    const buffer = new Uint8Array([0x67, 0x6c, 0x54, 0x46]).buffer;

    render(<ModelViewer3D buffer={buffer} backdrop="dark" />);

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
});
