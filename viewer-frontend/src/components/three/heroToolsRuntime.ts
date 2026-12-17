import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  detectPerformanceProfile,
  disposeObject3D,
  freezeStaticModelMatrices,
  type RenderPerformanceProfile,
} from './sceneSetup';

export const HERO_TOOLS_MODEL_URL = '/models/woodworking_tools.glb';
export const HERO_STUDIO_BG_HEX = 0xffffff;
export const HERO_DEFAULT_AZIMUTH = 0.56;
export const HERO_DEFAULT_ELEVATION = 0.4;
export const HERO_MIN_ELEVATION = 0.22;
export const HERO_MAX_ELEVATION = 0.78;

const HERO_CAMERA_FOV_DEG = 36;
const HERO_TURNTABLE_RAD_PER_SEC = 0.1;
const HERO_FRAME_INTERVAL_MS = 33;

export interface HeroToolsCallbacks {
  onReady: () => void;
  onError: (message: string) => void;
}

export interface HeroToolsHandle {
  dispose: () => void;
}

export interface HeroRenderBudget {
  maxPixelRatio: number;
  antialias: boolean;
  powerPreference: WebGLPowerPreference;
  allowTurntable: boolean;
}

/** Derives lightweight GPU budgets for the decorative welcome banner per device class. */
export function computeHeroRenderBudget(profile: RenderPerformanceProfile): HeroRenderBudget {
  if (profile.isLowTier) {
    return {
      maxPixelRatio: 1.0,
      antialias: false,
      powerPreference: 'low-power',
      allowTurntable: false,
    };
  }
  if (profile.isMobile) {
    return {
      maxPixelRatio: 1.25,
      antialias: false,
      powerPreference: 'low-power',
      allowTurntable: true,
    };
  }
  return {
    maxPixelRatio: 1.5,
    antialias: true,
    powerPreference: 'high-performance',
    allowTurntable: true,
  };
}

function clampElevation(elevation: number): number {
  return Math.min(Math.max(elevation, HERO_MIN_ELEVATION), HERO_MAX_ELEVATION);
}

/** Computes a spherical camera position around `target` with clamped elevation. */
export function computeHeroCameraPosition(
  azimuth: number,
  elevation: number,
  distance: number,
  target: THREE.Vector3,
): THREE.Vector3 {
  const safeElevation = clampElevation(elevation);
  const cosElev = Math.cos(safeElevation);
  return new THREE.Vector3(
    target.x + distance * cosElev * Math.sin(azimuth),
    target.y + distance * Math.sin(safeElevation),
    target.z + distance * cosElev * Math.cos(azimuth),
  );
}

function convertStandardMaterial(mat: THREE.Material): THREE.Material {
  const stdMat = mat as THREE.MeshStandardMaterial;
  if (typeof stdMat.metalness !== 'number' || !('isMeshStandardMaterial' in stdMat)) {
    return mat;
  }

  if (stdMat.map && stdMat.map.colorSpace !== THREE.SRGBColorSpace) {
    stdMat.map.colorSpace = THREE.SRGBColorSpace;
  }

  const baseColor = stdMat.color ? stdMat.color.clone() : new THREE.Color(0xffffff);
  const map = stdMat.map ?? null;
  const side = stdMat.side;

  if (stdMat.metalness >= 0.25) {
    const isBrass = stdMat.metalness >= 0.78;
    const isPolishedSteel = stdMat.metalness >= 0.65;
    return new THREE.MeshPhongMaterial({
      color: baseColor,
      map,
      side,
      specular: new THREE.Color(isBrass ? 0xdcc084 : 0x9aa6ba),
      shininess: isPolishedSteel ? 54 : 28,
    });
  }

  return new THREE.MeshLambertMaterial({
    color: baseColor,
    map,
    side,
  });
}

/**
 * Replaces expensive Cook-Torrance `MeshStandardMaterial` shaders on the decorative
 * workbench with lightweight Lambert/Phong materials, disposing old PBR materials
 * while preserving transferred color maps.
 */
export function downgradeHeroMaterials(root: THREE.Object3D): void {
  if (typeof root.traverse !== 'function') {
    return;
  }
  const replacementMap = new Map<THREE.Material, THREE.Material>();

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) {
      return;
    }

    const swap = (orig: THREE.Material): THREE.Material => {
      const cached = replacementMap.get(orig);
      if (cached) {
        return cached;
      }
      const next = convertStandardMaterial(orig);
      replacementMap.set(orig, next);
      if (next !== orig) {
        orig.dispose();
      }
      return next;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(swap);
    } else {
      mesh.material = swap(mesh.material);
    }
  });
}

function createHeroLights(scene: THREE.Scene): void {
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xdfe3eb, 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff8ee, 1.35);
  keyLight.position.set(3.6, 5.2, 3.8);
  keyLight.castShadow = false;
  keyLight.updateMatrix?.();
  keyLight.matrixAutoUpdate = false;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xeef3fc, 0.58);
  fillLight.position.set(-3.8, 2.6, 2.4);
  fillLight.castShadow = false;
  fillLight.updateMatrix?.();
  fillLight.matrixAutoUpdate = false;
  scene.add(fillLight);
}

interface ContactShadowQuad {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  dispose: () => void;
}

function createContactShadowQuad(footprintX: number, footprintZ: number): ContactShadowQuad | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 64;
  texCanvas.height = 64;
  const ctx = texCanvas.getContext?.('2d');
  if (!ctx) {
    return null;
  }

  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  grad.addColorStop(0, 'rgba(15, 24, 42, 0.22)');
  grad.addColorStop(0.58, 'rgba(15, 24, 42, 0.08)');
  grad.addColorStop(1, 'rgba(15, 24, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(texCanvas);
  const geometry = new THREE.PlaneGeometry(footprintX * 1.32, footprintZ * 1.55);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.002;
  mesh.updateMatrix?.();
  mesh.matrixAutoUpdate = false;

  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      texture.dispose();
      material.dispose();
    },
  };
}

function computeHeroFraming(
  root: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): { target: THREE.Vector3; distance: number; size: THREE.Vector3 } {
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) {
    return {
      target: new THREE.Vector3(0, 0.65, 0),
      distance: 2.8,
      size: new THREE.Vector3(1.6, 1.0, 0.7),
    };
  }

  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  root.position.set(-center.x, -box.min.y, -center.z);

  const aspect = Math.max(width / Math.max(height, 1), 0.7);
  const radius = Math.max(size.length() * 0.5, 0.5);
  const halfV = (camera.fov * Math.PI) / 360;
  const halfH = Math.atan(Math.tan(halfV) * aspect);
  const limitingHalf = Math.min(halfV, halfH);
  const distance = (radius / Math.sin(limitingHalf)) * 0.94;

  camera.near = 0.05;
  camera.far = Math.max(distance * 6, 30);
  camera.updateProjectionMatrix();

  return {
    target: new THREE.Vector3(0, size.y * 0.62, 0),
    distance,
    size,
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Mounts an ultra-lightweight decorative 3D woodworking showcase with no interactive
 * viewer controls, no PMREM/shadow maps, downgraded Lambert/Phong shaders, 30fps
 * viewport-aware turntable, and static single-frame fallback on low-tier mobile.
 */
export function mountHeroToolsRuntime(
  container: HTMLElement,
  callbacks: HeroToolsCallbacks,
): HeroToolsHandle {
  const profile = detectPerformanceProfile();
  const budget = computeHeroRenderBudget(profile);
  const canTurntable = budget.allowTurntable && !prefersReducedMotion();

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HERO_STUDIO_BG_HEX);

  const camera = new THREE.PerspectiveCamera(HERO_CAMERA_FOV_DEG, width / height, 0.05, 30);

  const renderer = new THREE.WebGLRenderer({
    alpha: false,
    antialias: budget.antialias,
    stencil: false,
    powerPreference: budget.powerPreference,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio));
  renderer.setSize(width, height, false);
  renderer.setClearColor(HERO_STUDIO_BG_HEX, 1);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = false;

  const canvas = renderer.domElement;
  canvas.className = 'pointer-events-none block h-full w-full select-none';
  container.appendChild(canvas);

  createHeroLights(scene);

  let disposed = false;
  let contextLost = false;
  let isDocumentHidden =
    typeof document !== 'undefined' && document.visibilityState === 'hidden';
  let isInViewport = true;
  let modelRoot: THREE.Object3D | null = null;
  let contactShadow: ContactShadowQuad | null = null;

  let target = new THREE.Vector3(0, 0.65, 0);
  let framingDistance = 2.8;
  let azimuth = HERO_DEFAULT_AZIMUTH;

  let rafId = 0;
  let lastDrawTime: number | null = null;
  let dirtyRender = false;

  let lastWidth = Math.round(width);
  let lastHeight = Math.round(height);
  let lastDpr = Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio);

  const syncCamera = () => {
    camera.position.copy(
      computeHeroCameraPosition(azimuth, HERO_DEFAULT_ELEVATION, framingDistance, target),
    );
    camera.lookAt(target);
  };
  syncCamera();

  const canAnimateNow = () =>
    !disposed &&
    !contextLost &&
    modelRoot !== null &&
    canTurntable &&
    !isDocumentHidden &&
    isInViewport;

  const cancelScheduledFrame = () => {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const renderLoop = (timestamp: number) => {
    rafId = 0;
    if (disposed || contextLost) {
      lastDrawTime = null;
      return;
    }

    const animate = canAnimateNow();
    if (!dirtyRender && !animate) {
      lastDrawTime = null;
      return;
    }

    if (!dirtyRender && animate && lastDrawTime !== null) {
      const elapsedMs = timestamp - lastDrawTime;
      if (elapsedMs < HERO_FRAME_INTERVAL_MS) {
        rafId = requestAnimationFrame(renderLoop);
        return;
      }
      const dtSeconds = Math.min(elapsedMs / 1000, 0.1);
      azimuth += HERO_TURNTABLE_RAD_PER_SEC * dtSeconds;
      syncCamera();
    }

    dirtyRender = false;
    lastDrawTime = timestamp;
    renderer.render(scene, camera);

    if (canAnimateNow()) {
      rafId = requestAnimationFrame(renderLoop);
    } else {
      lastDrawTime = null;
    }
  };

  const requestFrame = () => {
    dirtyRender = true;
    if (!disposed && !contextLost && rafId === 0) {
      rafId = requestAnimationFrame(renderLoop);
    }
  };

  const onVisibilityChange = () => {
    isDocumentHidden = document.visibilityState === 'hidden';
    if (isDocumentHidden) {
      cancelScheduledFrame();
      lastDrawTime = null;
    } else if (canAnimateNow()) {
      requestFrame();
    }
  };

  const onContextLost = (event: Event) => {
    event.preventDefault();
    contextLost = true;
    cancelScheduledFrame();
    lastDrawTime = null;
  };

  const onContextRestored = () => {
    contextLost = false;
    requestFrame();
  };

  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const resizeObserver = new ResizeObserver(() => {
    const nextWidth = Math.round(container.clientWidth);
    const nextHeight = Math.round(container.clientHeight);
    const nextDpr = Math.min(window.devicePixelRatio || 1, budget.maxPixelRatio);
    if (nextWidth <= 0 || nextHeight <= 0) {
      return;
    }
    if (nextWidth === lastWidth && nextHeight === lastHeight && nextDpr === lastDpr) {
      return;
    }
    lastWidth = nextWidth;
    lastHeight = nextHeight;
    lastDpr = nextDpr;

    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    if (modelRoot) {
      const framing = computeHeroFraming(modelRoot, camera, nextWidth, nextHeight);
      target = framing.target;
      framingDistance = framing.distance;
      syncCamera();
    }
    renderer.setPixelRatio(nextDpr);
    renderer.setSize(nextWidth, nextHeight, false);
    requestFrame();
  });
  resizeObserver.observe(container);

  const intersectionObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          const entry = entries[0];
          if (!entry) {
            return;
          }
          isInViewport = entry.isIntersecting;
          if (!isInViewport) {
            cancelScheduledFrame();
            lastDrawTime = null;
          } else if (canAnimateNow()) {
            requestFrame();
          }
        })
      : null;
  intersectionObserver?.observe(container);

  const abortController = new AbortController();
  const gltfLoader = new GLTFLoader();

  void fetch(HERO_TOOLS_MODEL_URL, { signal: abortController.signal })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`No se pudo descargar el modelo (${response.status}).`);
      }
      return response.arrayBuffer();
    })
    .then(
      (buffer) =>
        new Promise<THREE.Object3D>((resolve, reject) => {
          if (disposed) {
            reject(new Error('Aborted'));
            return;
          }
          gltfLoader.parse(
            buffer,
            '',
            (gltf) => resolve(gltf.scene),
            (err) =>
              reject(err instanceof Error ? err : new Error('No se pudo procesar el modelo 3D.')),
          );
        }),
    )
    .then((root) => {
      if (disposed) {
        disposeObject3D(root);
        return;
      }

      downgradeHeroMaterials(root);
      modelRoot = root;
      scene.add(root);

      const framing = computeHeroFraming(root, camera, lastWidth, lastHeight);
      target = framing.target;
      framingDistance = framing.distance;
      freezeStaticModelMatrices(root);

      contactShadow = createContactShadowQuad(framing.size.x, framing.size.z);
      if (contactShadow) {
        scene.add(contactShadow.mesh);
      }

      syncCamera();
      if (typeof renderer.compile === 'function') {
        renderer.compile(scene, camera);
      }

      requestFrame();
      callbacks.onReady();
    })
    .catch((err: unknown) => {
      if (disposed || abortController.signal.aborted) {
        return;
      }
      callbacks.onError(
        err instanceof Error ? err.message : 'No se pudo cargar el banco de herramientas 3D.',
      );
    });

  return {
    dispose() {
      disposed = true;
      abortController.abort();
      cancelScheduledFrame();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      if (modelRoot) {
        scene.remove(modelRoot);
        disposeObject3D(modelRoot);
        modelRoot = null;
      }

      if (contactShadow) {
        scene.remove(contactShadow.mesh);
        contactShadow.dispose();
        contactShadow = null;
      }

      renderer.dispose();
      canvas.remove();
    },
  };
}
