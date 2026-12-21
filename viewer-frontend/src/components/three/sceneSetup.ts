import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type StudioBackdrop = 'dark' | 'light';
export type TouchNavMode = 'rotate' | 'pan';

export const ORBIT_DAMPING_FACTOR = 0.14;
export const ORBIT_ROTATE_SPEED = 1.05;
export const ORBIT_PAN_SPEED = 1.5;
export const ORBIT_ZOOM_SPEED = 1.45;
export const ORBIT_MIN_POLAR_ANGLE = 0.08;
export const ORBIT_MAX_POLAR_ANGLE = Math.PI * 0.56;
const MIN_CAMERA_FLOOR_Y = 0.04;

export function computeNormalizedDamping(dtSeconds: number): number {
  const clampedDt = Math.min(Math.max(dtSeconds, 1 / 240), 0.05);
  return 1 - Math.pow(1 - ORBIT_DAMPING_FACTOR, clampedDt * 60);
}

/**
 * Compensates OrbitControls' linear `targetDistance` pan scaling so panning stays
 * brisk when zoomed in close to details and calm when zoomed far out.
 */
export function computeAdaptivePanSpeed(
  currentDistance: number,
  referenceDistance: number,
): number {
  const safeDist = Math.max(currentDistance, 0.05);
  const safeRef = Math.max(referenceDistance, 0.4);
  const factor = Math.pow(safeRef / safeDist, 0.55);
  const clampedFactor = Math.min(Math.max(factor, 0.65), 4.5);
  return ORBIT_PAN_SPEED * clampedFactor;
}

export interface RenderPerformanceProfile {
  isMobile: boolean;
  isLowTier: boolean;
  maxPixelRatio: number;
  shadowMapSize: number;
  enableMeshReceiveShadow: boolean;
  enableRimLight: boolean;
}

export const BACKDROP_HEX: Record<StudioBackdrop, number> = {
  light: 0xf8f9fb,
  dark: 0x29353c,
};

interface StudioLightingPreset {
  envIntensity: number;
  hemiIntensity: number;
  hemiGroundHex: number;
  keyIntensity: number;
  fillIntensity: number;
  rimIntensity: number;
  shadowOpacity: number;
}

const BACKDROP_LIGHTING: Record<StudioBackdrop, StudioLightingPreset> = {
  light: {
    envIntensity: 0.36,
    hemiIntensity: 0.78,
    hemiGroundHex: 0xd9dde6,
    keyIntensity: 1.05,
    fillIntensity: 0.48,
    rimIntensity: 0.28,
    shadowOpacity: 0.16,
  },
  dark: {
    envIntensity: 0.45,
    hemiIntensity: 0.92,
    hemiGroundHex: 0x44576d,
    keyIntensity: 1.08,
    fillIntensity: 0.62,
    rimIntensity: 0.55,
    shadowOpacity: 0.34,
  },
};

const SKETCHUP_EDGE_COLOR = 0x222630;
const SKETCHUP_EDGE_THRESHOLD_DEG = 24;
const MAX_EDGE_VERTICES = 24_000;

export function detectPerformanceProfile(): RenderPerformanceProfile {
  const hasWindow = typeof window !== 'undefined';
  const isCoarsePointer =
    hasWindow && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  const isNarrowViewport = hasWindow ? window.innerWidth < 768 : false;
  const isMobile = isCoarsePointer || isNarrowViewport;
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 8) : 8;
  const memoryGb =
    typeof navigator !== 'undefined'
      ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8)
      : 8;
  const isLowTier = isMobile && (cores <= 4 || memoryGb <= 4);

  return {
    isMobile,
    isLowTier,
    maxPixelRatio: isMobile ? (isLowTier ? 1.15 : 1.5) : 2,
    shadowMapSize: isMobile ? 512 : 1024,
    enableMeshReceiveShadow: !isMobile,
    enableRimLight: !isMobile,
  };
}

export interface PanBounds {
  min: THREE.Vector3;
  max: THREE.Vector3;
}

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  defaultDistance: number;
  panBounds: PanBounds;
}

export interface ViewerEngine {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  pmremGenerator: THREE.PMREMGenerator;
  pmremTarget: THREE.WebGLRenderTarget;
  roomEnvironment: RoomEnvironment;
  hemiLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  shadowPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  modelRoot: THREE.Object3D | null;
  defaultPose: CameraPose | null;
  panBounds: PanBounds | null;
}

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'envMap',
  'lightMap',
  'bumpMap',
  'displacementMap',
] as const;

function disposeMaterial(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (const slot of TEXTURE_SLOTS) {
    const candidate = matRecord[slot];
    if (candidate && typeof (candidate as THREE.Texture).dispose === 'function') {
      (candidate as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

/**
 * Normalizes SketchUp / SimLab glTF materials so dielectric wood & MDF surfaces
 * keep their true color instead of looking washed out or overly metallic.
 */
function normalizeSketchupMaterial(material: THREE.Material): void {
  material.polygonOffset = true;
  material.polygonOffsetFactor = 1;
  material.polygonOffsetUnits = 1;

  const stdMat = material as THREE.MeshStandardMaterial;
  if (typeof stdMat.metalness !== 'number' || typeof stdMat.roughness !== 'number') {
    return;
  }

  if (stdMat.map && stdMat.map.colorSpace !== THREE.SRGBColorSpace) {
    stdMat.map.colorSpace = THREE.SRGBColorSpace;
  }

  if (!stdMat.metalnessMap && !stdMat.roughnessMap && stdMat.metalness > 0 && stdMat.metalness <= 0.55) {
    stdMat.metalness = 0;
    stdMat.roughness = Math.max(stdMat.roughness, 0.85);
    stdMat.envMapIntensity = 0.28;
  } else if (stdMat.metalnessMap) {
    stdMat.envMapIntensity = 0.65;
  } else {
    stdMat.envMapIntensity = Math.min(stdMat.envMapIntensity ?? 1, 0.4);
  }
}

/** Recursively disposes every geometry, material, texture, and outline subtree (deduplicating shared assets). */
export function disposeObject3D(root: THREE.Object3D): void {
  if (typeof root.traverse !== 'function') {
    return;
  }
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();

  root.traverse((node) => {
    const renderable = node as THREE.Mesh & { isLineSegments?: boolean };
    if (!renderable.isMesh && !renderable.isLineSegments) {
      return;
    }
    if (renderable.geometry && !disposedGeometries.has(renderable.geometry)) {
      disposedGeometries.add(renderable.geometry);
      renderable.geometry.dispose?.();
    }
    if (Array.isArray(renderable.material)) {
      for (const mat of renderable.material) {
        if (mat && !disposedMaterials.has(mat)) {
          disposedMaterials.add(mat);
          disposeMaterial(mat);
        }
      }
    } else if (renderable.material && !disposedMaterials.has(renderable.material)) {
      disposedMaterials.add(renderable.material);
      disposeMaterial(renderable.material);
    }
  });
}

/**
 * Merges SketchUp edge outlines across all qualifying meshes into a single `LineSegments`
 * draw call when real `BufferGeometry` data is available; falls back to per-mesh outlines
 * in lightweight unit-test environments with mocked Three.js geometries.
 */
function attachSketchupOutlines(root: THREE.Object3D, meshes: THREE.Mesh[]): void {
  const canMerge =
    'BufferGeometry' in THREE &&
    'BufferAttribute' in THREE &&
    'Matrix4' in THREE &&
    typeof root.updateMatrixWorld === 'function' &&
    typeof root.add === 'function';

  let sharedEdgeMaterial: THREE.LineBasicMaterial | null = null;
  const mergedChunks: Float32Array[] = [];
  let totalFloats = 0;

  let invRootMatrix: THREE.Matrix4 | null = null;
  let relativeMatrix: THREE.Matrix4 | null = null;
  let scratchVec: THREE.Vector3 | null = null;

  if (canMerge) {
    root.updateMatrixWorld(true);
    if (root.matrixWorld && typeof root.matrixWorld.clone === 'function') {
      invRootMatrix = root.matrixWorld.clone().invert();
      relativeMatrix = new THREE.Matrix4();
      scratchVec = new THREE.Vector3();
    }
  }

  for (const mesh of meshes) {
    const vertexCount = mesh.geometry?.attributes?.position?.count ?? 0;
    if (!mesh.geometry || vertexCount > MAX_EDGE_VERTICES) {
      continue;
    }
    if (!sharedEdgeMaterial) {
      sharedEdgeMaterial = new THREE.LineBasicMaterial({
        color: SKETCHUP_EDGE_COLOR,
        transparent: false,
      });
    }

    const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, SKETCHUP_EDGE_THRESHOLD_DEG);
    const posAttr = edgeGeo.attributes?.position;

    if (canMerge && invRootMatrix && relativeMatrix && scratchVec && posAttr?.array && mesh.matrixWorld) {
      if (posAttr.array.length === 0) {
        edgeGeo.dispose();
        continue;
      }
      relativeMatrix.multiplyMatrices(invRootMatrix, mesh.matrixWorld);
      const chunk = new Float32Array(posAttr.array.length);
      for (let i = 0; i < posAttr.count; i += 1) {
        scratchVec.fromBufferAttribute(posAttr, i).applyMatrix4(relativeMatrix);
        const offset = i * 3;
        chunk[offset] = scratchVec.x;
        chunk[offset + 1] = scratchVec.y;
        chunk[offset + 2] = scratchVec.z;
      }
      mergedChunks.push(chunk);
      totalFloats += chunk.length;
      edgeGeo.dispose();
    } else {
      const outline = new THREE.LineSegments(edgeGeo, sharedEdgeMaterial);
      outline.userData.isEdgeOutline = true;
      outline.raycast = () => {};
      mesh.add(outline);
    }
  }

  if (mergedChunks.length > 0 && sharedEdgeMaterial) {
    const combined = new Float32Array(totalFloats);
    let offset = 0;
    for (const chunk of mergedChunks) {
      combined.set(chunk, offset);
      offset += chunk.length;
    }
    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(combined, 3));
    mergedGeo.computeBoundingSphere();

    const outline = new THREE.LineSegments(mergedGeo, sharedEdgeMaterial);
    outline.userData.isEdgeOutline = true;
    outline.frustumCulled = true;
    outline.raycast = () => {};
    root.add(outline);
  }
}

/** Parses an in-memory `.glb` `ArrayBuffer` using `GLTFLoader` + self-hosted `DRACOLoader`. */
export async function parseGlbBuffer(
  buffer: ArrayBuffer,
  profile: RenderPerformanceProfile = detectPerformanceProfile(),
): Promise<THREE.Object3D> {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/draco/');
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  try {
    return await new Promise<THREE.Object3D>((resolve, reject) => {
      gltfLoader.parse(
        buffer,
        '',
        (gltf) => {
          const meshes: THREE.Mesh[] = [];
          gltf.scene.traverse((node) => {
            const mesh = node as THREE.Mesh;
            if (mesh.isMesh) {
              meshes.push(mesh);
            }
          });

          for (const mesh of meshes) {
            mesh.castShadow = true;
            mesh.receiveShadow = profile.enableMeshReceiveShadow;

            if (Array.isArray(mesh.material)) {
              for (const mat of mesh.material) {
                normalizeSketchupMaterial(mat);
              }
            } else if (mesh.material) {
              normalizeSketchupMaterial(mesh.material);
            }
          }

          attachSketchupOutlines(gltf.scene, meshes);
          resolve(gltf.scene);
        },
        (err) => {
          reject(err instanceof Error ? err : new Error('No se pudo procesar el modelo 3D.'));
        },
      );
    });
  } finally {
    dracoLoader.dispose();
  }
}

/** Freezes world matrices of all static furniture nodes & edge outlines after framing. */
export function freezeStaticModelMatrices(root: THREE.Object3D): void {
  root.updateMatrixWorld?.(true);
  if (typeof root.traverse !== 'function') {
    return;
  }
  root.traverse((node) => {
    node.matrixAutoUpdate = false;
    node.updateMatrix?.();
  });
}

export function computeModelPanBounds(size: THREE.Vector3, radius: number): PanBounds {
  const limitXZ = Math.max(radius * 1.4, 1.5);
  const limitY = Math.max(size.y * 1.5, 1.5);
  return {
    min: new THREE.Vector3(-limitXZ, 0, -limitXZ),
    max: new THREE.Vector3(limitXZ, limitY, limitXZ),
  };
}

/**
 * Centers the loaded model horizontally (`x = 0, z = 0`) with `min.y = 0`
 * and frames the camera at a 3/4 woodworking elevation angle with close-up zoom support.
 */
export function frameModelToScene(
  root: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
): CameraPose {
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) {
    const fallbackPos = new THREE.Vector3(2.4, 1.6, 2.6);
    const fallbackTarget = new THREE.Vector3(0, 0.6, 0);
    const fallbackDist = Math.hypot(
      fallbackPos.x - fallbackTarget.x,
      fallbackPos.y - fallbackTarget.y,
      fallbackPos.z - fallbackTarget.z,
    );
    camera.position.copy(fallbackPos);
    controls.target.copy(fallbackTarget);
    controls.update();
    return {
      position: fallbackPos,
      target: fallbackTarget,
      defaultDistance: fallbackDist,
      panBounds: {
        min: new THREE.Vector3(-2, 0, -2),
        max: new THREE.Vector3(2, 2.5, 2),
      },
    };
  }

  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  root.position.set(-center.x, -box.min.y, -center.z);

  const radius = Math.max(size.length() * 0.5, 0.4);
  const halfFovRad = (camera.fov * Math.PI) / 360;
  const dist = (radius / Math.sin(halfFovRad)) * 0.95;

  const targetY = size.y * 0.45;
  const target = new THREE.Vector3(0, targetY, 0);
  const position = new THREE.Vector3(dist * 0.68, targetY + dist * 0.34, dist * 0.72);
  const defaultDistance = Math.hypot(
    position.x - target.x,
    position.y - target.y,
    position.z - target.z,
  );

  const minDistance = Math.min(Math.max(radius * 0.04, 0.05), 0.18);
  const maxDistance = Math.max(dist * 4.5, radius * 6, 8);

  camera.near = Math.min(Math.max(minDistance * 0.15, 0.005), 0.05);
  camera.far = Math.max(maxDistance + radius * 4, dist * 8, 50);
  camera.position.copy(position);
  camera.updateProjectionMatrix();

  controls.minDistance = minDistance;
  controls.maxDistance = maxDistance;
  controls.target.copy(target);
  controls.update();

  return {
    position,
    target,
    defaultDistance,
    panBounds: computeModelPanBounds(size, radius),
  };
}

/** Creates the WebGLRenderer, balanced studio lighting, static shadow map, shadow plane, and OrbitControls. */
export function createViewerEngine(
  container: HTMLElement,
  backdrop: StudioBackdrop,
  profile: RenderPerformanceProfile = detectPerformanceProfile(),
): ViewerEngine {
  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  const preset = BACKDROP_LIGHTING[backdrop];

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKDROP_HEX[backdrop]);
  scene.environmentIntensity = preset.envIntensity;

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.01, 100);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio));
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = profile.isMobile
    ? (THREE.PCFShadowMap ?? THREE.PCFSoftShadowMap)
    : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.domElement.className = 'block h-full w-full outline-none touch-none select-none';
  container.appendChild(renderer.domElement);

  const roomEnvironment = new RoomEnvironment();
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const pmremTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
  scene.environment = pmremTarget.texture;

  const hemiLight = new THREE.HemisphereLight(0xffffff, preset.hemiGroundHex, preset.hemiIntensity);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, preset.keyIntensity);
  keyLight.position.set(5, 9, 6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = profile.shadowMapSize;
  keyLight.shadow.mapSize.height = profile.shadowMapSize;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 35;
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -6;
  keyLight.updateMatrix?.();
  keyLight.matrixAutoUpdate = false;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xeef2fa, preset.fillIntensity);
  fillLight.position.set(-5, 4, 4);
  fillLight.updateMatrix?.();
  fillLight.matrixAutoUpdate = false;
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xf5f7fb, preset.rimIntensity);
  rimLight.position.set(-3.5, 6.5, -7);
  rimLight.updateMatrix?.();
  rimLight.matrixAutoUpdate = false;
  if (profile.enableRimLight) {
    scene.add(rimLight);
  }

  const planeGeometry = new THREE.PlaneGeometry(60, 60);
  const planeMaterial = new THREE.ShadowMaterial({ opacity: preset.shadowOpacity });
  const shadowPlane = new THREE.Mesh(planeGeometry, planeMaterial);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.001;
  shadowPlane.receiveShadow = true;
  shadowPlane.updateMatrix?.();
  shadowPlane.matrixAutoUpdate = false;
  scene.add(shadowPlane);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = ORBIT_DAMPING_FACTOR;
  controls.rotateSpeed = ORBIT_ROTATE_SPEED;
  controls.panSpeed = ORBIT_PAN_SPEED;
  controls.zoomSpeed = ORBIT_ZOOM_SPEED;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  controls.minPolarAngle = ORBIT_MIN_POLAR_ANGLE;
  controls.maxPolarAngle = ORBIT_MAX_POLAR_ANGLE;

  const engine: ViewerEngine = {
    scene,
    camera,
    renderer,
    controls,
    pmremGenerator,
    pmremTarget,
    roomEnvironment,
    hemiLight,
    keyLight,
    fillLight,
    rimLight,
    shadowPlane,
    modelRoot: null,
    defaultPose: null,
    panBounds: null,
  };

  applyStudioBackdrop(engine, backdrop);
  return engine;
}

/** Rebuilds PMREM environment reflections and re-flags the static shadow map after WebGL context restore. */
export function recoverViewerEngineContext(engine: ViewerEngine): void {
  engine.pmremTarget.texture?.dispose?.();
  engine.pmremTarget.dispose();
  engine.pmremGenerator.dispose();

  const nextGenerator = new THREE.PMREMGenerator(engine.renderer);
  const nextTarget = nextGenerator.fromScene(engine.roomEnvironment, 0.04);
  engine.pmremGenerator = nextGenerator;
  engine.pmremTarget = nextTarget;
  engine.scene.environment = nextTarget.texture;

  if (engine.renderer.shadowMap) {
    engine.renderer.shadowMap.needsUpdate = true;
  }
}

export function applyStudioBackdrop(engine: ViewerEngine, backdrop: StudioBackdrop): void {
  const preset = BACKDROP_LIGHTING[backdrop];

  if (engine.scene.background instanceof THREE.Color) {
    engine.scene.background.setHex(BACKDROP_HEX[backdrop]);
  } else {
    engine.scene.background = new THREE.Color(BACKDROP_HEX[backdrop]);
  }

  engine.scene.environmentIntensity = preset.envIntensity;
  engine.hemiLight.intensity = preset.hemiIntensity;
  engine.hemiLight.groundColor?.setHex?.(preset.hemiGroundHex);
  engine.keyLight.intensity = preset.keyIntensity;
  engine.fillLight.intensity = preset.fillIntensity;
  engine.rimLight.intensity = preset.rimIntensity;
  engine.shadowPlane.material.opacity = preset.shadowOpacity;
  if (engine.renderer.shadowMap) {
    engine.renderer.shadowMap.needsUpdate = true;
  }
}

/**
 * Applies single-finger touch mode (`rotate` vs `pan`) while enforcing pure 2-finger pinch zoom.
 * Setting `touches.ONE = -1` whenever `suppressPanAfterPinch` is true prevents OrbitControls from
 * leaving `state = TOUCH_DOLLY_PAN` if `enablePan` is disabled when a finger lifts after pinching.
 */
export function applyTouchNavMode(
  engine: ViewerEngine,
  mode: TouchNavMode,
  activeTouchCount: number,
  suppressPanAfterPinch = false,
): void {
  const { controls } = engine;
  if (controls.touches && THREE.TOUCH) {
    controls.touches.ONE = suppressPanAfterPinch
      ? (-1 as THREE.TOUCH)
      : mode === 'pan'
        ? THREE.TOUCH.PAN
        : THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  }

  if (activeTouchCount >= 2 || suppressPanAfterPinch) {
    controls.enablePan = false;
  } else if (activeTouchCount === 1) {
    controls.enablePan = mode === 'pan';
  } else {
    controls.enablePan = true;
  }
}

/** Dynamically updates `controls.panSpeed` based on current zoom distance vs. default framing distance. */
export function syncAdaptivePanSpeed(engine: ViewerEngine): void {
  if (!engine.defaultPose) {
    return;
  }
  const pos = engine.camera.position;
  const target = engine.controls.target;
  const currentDist = Math.hypot(pos.x - target.x, pos.y - target.y, pos.z - target.z);
  engine.controls.panSpeed = computeAdaptivePanSpeed(
    currentDist,
    engine.defaultPose.defaultDistance,
  );
}

/** Clamps OrbitControls target inside model pan bounds and keeps camera above the studio floor. */
export function clampControlsTarget(engine: ViewerEngine): void {
  const bounds = engine.panBounds;
  const pos = engine.camera.position;

  if (bounds) {
    const { target } = engine.controls;
    const tx = target.x;
    const ty = target.y;
    const tz = target.z;

    const nx = Math.min(Math.max(tx, bounds.min.x), bounds.max.x);
    const ny = Math.min(Math.max(ty, bounds.min.y), bounds.max.y);
    const nz = Math.min(Math.max(tz, bounds.min.z), bounds.max.z);

    if (nx !== tx || ny !== ty || nz !== tz) {
      const dx = nx - tx;
      const dy = ny - ty;
      const dz = nz - tz;
      target.set(nx, ny, nz);
      pos.set(pos.x + dx, pos.y + dy, pos.z + dz);
    }
  }

  if (pos.y < MIN_CAMERA_FLOOR_Y) {
    pos.set(pos.x, MIN_CAMERA_FLOOR_Y, pos.z);
    engine.camera.lookAt?.(engine.controls.target);
  }
}

export interface SmartWheelInput {
  deltaY: number;
  deltaMode?: number;
  clientX: number;
  clientY: number;
}

let wheelRaycaster: THREE.Raycaster | null | undefined;
let wheelNdc: THREE.Vector2 | null | undefined;
let wheelCenterNdc: THREE.Vector2 | null | undefined;
let wheelForward: THREE.Vector3 | null | undefined;
let wheelCursorDir: THREE.Vector3 | null | undefined;

function ensureWheelScratch(): void {
  if (wheelForward !== undefined) {
    return;
  }
  const hasVec3 = 'Vector3' in THREE && typeof THREE.Vector3 === 'function';
  const hasVec2 = 'Vector2' in THREE && typeof THREE.Vector2 === 'function';
  const hasRaycaster = 'Raycaster' in THREE && typeof THREE.Raycaster === 'function';
  wheelForward = hasVec3 ? new THREE.Vector3() : null;
  wheelCursorDir = hasVec3 ? new THREE.Vector3() : null;
  wheelNdc = hasVec2 ? new THREE.Vector2() : null;
  wheelCenterNdc = hasVec2 ? new THREE.Vector2(0, 0) : null;
  wheelRaycaster = hasRaycaster ? new THREE.Raycaster() : null;
}

/**
 * SketchUp-style surface-aware wheel dolly that prevents OrbitControls' built-in
 * `zoomToCursor` from collapsing `controls.target` down to `minDistance` (5?18 cm)
 * in mid-air, which otherwise stalls close-up zoom-in/out and makes orbiting feel clunky.
 */
export function applySmartWheelZoom(
  engine: ViewerEngine,
  input: SmartWheelInput,
): boolean {
  const deltaMode = input.deltaMode ?? 0;
  const pixelDelta =
    deltaMode === 1
      ? input.deltaY * 32
      : deltaMode === 2
        ? input.deltaY * 240
        : input.deltaY;

  if (!Number.isFinite(pixelDelta) || pixelDelta === 0) {
    return false;
  }

  const pos = engine.camera.position;
  const target = engine.controls.target;
  const dist = Math.hypot(pos.x - target.x, pos.y - target.y, pos.z - target.z);
  const defaultDist = engine.defaultPose?.defaultDistance ?? Math.max(dist, 2.5);
  const minDistance = Math.max(engine.controls.minDistance ?? 0.05, 0.05);
  const maxDistance = Math.max(engine.controls.maxDistance ?? 25, defaultDist * 2);
  const minOrbitRadius = Math.max(minDistance, Math.min(defaultDist * 0.14, 0.45));

  const zoomingIn = pixelDelta < 0;
  const normalizedTicks = Math.min(Math.abs(pixelDelta) / 100, 2.2);

  engine.camera.updateMatrixWorld?.();

  ensureWheelScratch();
  if (!wheelForward || !wheelCursorDir) {
    zoomEngineCamera(engine, zoomingIn ? 'in' : 'out');
    return true;
  }

  wheelForward.set(0, 0, -1).applyQuaternion(engine.camera.quaternion).normalize();
  wheelCursorDir.copy(wheelForward);

  let cursorHitDist: number | null = null;
  let centerHitDist: number | null = null;

  const domEl = engine.renderer?.domElement;
  if (wheelRaycaster && wheelNdc && wheelCenterNdc && domEl) {
    const rect = domEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      wheelNdc.set(
        ((input.clientX - rect.left) / rect.width) * 2 - 1,
        -((input.clientY - rect.top) / rect.height) * 2 + 1,
      );
      wheelRaycaster.setFromCamera(wheelNdc, engine.camera);
      wheelCursorDir.copy(wheelRaycaster.ray.direction).normalize();

      if (engine.modelRoot) {
        const cursorHits = wheelRaycaster.intersectObject(engine.modelRoot, true);
        if (cursorHits.length > 0 && cursorHits[0]!.distance > 1e-4) {
          cursorHitDist = cursorHits[0]!.distance;
        }
        wheelRaycaster.setFromCamera(wheelCenterNdc, engine.camera);
        const centerHits = wheelRaycaster.intersectObject(engine.modelRoot, true);
        if (centerHits.length > 0 && centerHits[0]!.distance > 1e-4) {
          centerHitDist = centerHits[0]!.distance;
        }
      }
    }
  }

  if (zoomingIn) {
    const surfaceClearance = Math.max(minDistance, 0.14);
    const refDist = cursorHitDist ?? Math.max(dist, minOrbitRadius);
    const zoomFraction = 1 - Math.pow(0.86, normalizedTicks);
    const minStep = Math.max(defaultDist * 0.032, 0.04) * normalizedTicks;
    let step = Math.max(refDist * zoomFraction, minStep);

    if (cursorHitDist !== null) {
      // Stop smoothly at surfaceClearance in front of the surface instead of clipping through
      const maxAdvance = Math.max(cursorHitDist - surfaceClearance, 0);
      if (maxAdvance <= 1e-4) {
        return false;
      }
      step = Math.min(step, maxAdvance);
    } else {
      // Over empty space, dolly smoothly up to minOrbitRadius without flying out the back of the model
      const maxAdvance = Math.max(dist - minOrbitRadius, 0);
      if (maxAdvance <= 1e-4) {
        return false;
      }
      step = Math.min(step, maxAdvance);
    }

    pos.addScaledVector(wheelCursorDir, step);

    const projForward = step * wheelCursorDir.dot(wheelForward);
    let nextOrbitDist: number;
    if (centerHitDist !== null) {
      const remainingSurfaceDist = centerHitDist - projForward;
      nextOrbitDist = Math.min(Math.max(remainingSurfaceDist, minOrbitRadius), maxDistance);
    } else {
      nextOrbitDist = Math.min(Math.max(dist - projForward, minOrbitRadius), maxDistance);
    }

    target.copy(pos).addScaledVector(wheelForward, nextOrbitDist);
  } else {
    const zoomOutFraction = Math.pow(1 / 0.86, normalizedTicks) - 1;
    const minStep = Math.max(defaultDist * 0.055, 0.06) * normalizedTicks;
    const step = Math.max(dist * zoomOutFraction, minStep);
    const nextDist = Math.min(dist + step, maxDistance);
    const actualStep = Math.max(nextDist - dist, 0);
    if (actualStep <= 1e-6) {
      return false;
    }

    pos.addScaledVector(wheelCursorDir, -actualStep);
    target.copy(pos).addScaledVector(wheelForward, nextDist);
  }

  clampControlsTarget(engine);
  syncAdaptivePanSpeed(engine);
  engine.controls.update();
  return true;
}

/** Zooms camera smoothly in or out along the target vector, clamped to min/max distance. */
export function zoomEngineCamera(engine: ViewerEngine, direction: 'in' | 'out'): void {
  const { target } = engine.controls;
  const pos = engine.camera.position;
  const dx = pos.x - target.x;
  const dy = pos.y - target.y;
  const dz = pos.z - target.z;
  const dist = Math.hypot(dx, dy, dz);

  if (dist <= 1e-6) {
    return;
  }

  const defaultDist = engine.defaultPose?.defaultDistance ?? Math.max(dist, 2.5);
  const minDistance = Math.max(engine.controls.minDistance ?? 0.05, 0.05);
  const maxDistance = Math.max(engine.controls.maxDistance ?? 25, minDistance);

  let nextDist: number;
  if (direction === 'in') {
    nextDist = Math.max(dist * 0.78, minDistance);
  } else {
    const minOutStep = Math.max(defaultDist * 0.06, 0.08);
    nextDist = Math.min(Math.max(dist / 0.78, dist + minOutStep), maxDistance);
  }

  const scale = nextDist / dist;
  pos.set(target.x + dx * scale, target.y + dy * scale, target.z + dz * scale);
  syncAdaptivePanSpeed(engine);
  engine.controls.update();
}

export function resetEngineCamera(engine: ViewerEngine): void {
  if (!engine.defaultPose) {
    return;
  }
  engine.camera.position.copy(engine.defaultPose.position);
  engine.controls.target.copy(engine.defaultPose.target);
  syncAdaptivePanSpeed(engine);
  engine.controls.update();
}

export function disposeViewerEngine(engine: ViewerEngine): void {
  if (engine.modelRoot) {
    engine.scene.remove(engine.modelRoot);
    disposeObject3D(engine.modelRoot);
    engine.modelRoot = null;
  }

  engine.shadowPlane.geometry.dispose();
  engine.shadowPlane.material.dispose();
  engine.pmremTarget.texture?.dispose?.();
  engine.pmremTarget.dispose();
  engine.pmremGenerator.dispose();
  engine.roomEnvironment.dispose();
  engine.controls.dispose();
  engine.renderer.dispose();
  engine.renderer.domElement.remove();
}
