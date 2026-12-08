import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type StudioBackdrop = 'dark' | 'light';

export const BACKDROP_HEX: Record<StudioBackdrop, number> = {
  dark: 0x0d1a33,
  light: 0xe8eaf0,
};

const SKETCHUP_EDGE_COLOR = 0x161920;
const SKETCHUP_EDGE_THRESHOLD_DEG = 24;

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

export interface ViewerEngine {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  pmremGenerator: THREE.PMREMGenerator;
  pmremTarget: THREE.WebGLRenderTarget;
  roomEnvironment: RoomEnvironment;
  shadowPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  modelRoot: THREE.Object3D | null;
  defaultPose: CameraPose | null;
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

/** Recursively disposes every geometry, material, texture, and outline subtree. */
export function disposeObject3D(root: THREE.Object3D): void {
  if (typeof root.traverse !== 'function') {
    return;
  }
  root.traverse((node) => {
    const renderable = node as THREE.Mesh & { isLineSegments?: boolean };
    if (!renderable.isMesh && !renderable.isLineSegments) {
      return;
    }
    renderable.geometry?.dispose?.();
    if (Array.isArray(renderable.material)) {
      for (const mat of renderable.material) {
        disposeMaterial(mat);
      }
    } else if (renderable.material) {
      disposeMaterial(renderable.material);
    }
  });
}

/** Parses an in-memory `.glb` `ArrayBuffer` using `GLTFLoader` + self-hosted `DRACOLoader`. */
export async function parseGlbBuffer(buffer: ArrayBuffer): Promise<THREE.Object3D> {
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
            mesh.receiveShadow = true;

            if (Array.isArray(mesh.material)) {
              for (const mat of mesh.material) {
                normalizeSketchupMaterial(mat);
              }
            } else if (mesh.material) {
              normalizeSketchupMaterial(mesh.material);
            }

            if (mesh.geometry) {
              const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, SKETCHUP_EDGE_THRESHOLD_DEG);
              const edgeMat = new THREE.LineBasicMaterial({
                color: SKETCHUP_EDGE_COLOR,
                transparent: true,
                opacity: 0.78,
              });
              const outline = new THREE.LineSegments(edgeGeo, edgeMat);
              outline.userData.isEdgeOutline = true;
              outline.raycast = () => {};
              mesh.add(outline);
            }
          }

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

/**
 * Centers the loaded model horizontally (`x = 0, z = 0`) with `min.y = 0`
 * and frames the camera at a 3/4 woodworking elevation angle.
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
    camera.position.copy(fallbackPos);
    controls.target.copy(fallbackTarget);
    controls.update();
    return { position: fallbackPos, target: fallbackTarget };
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

  camera.near = Math.max(radius * 0.01, 0.01);
  camera.far = Math.max(dist * 12, 200);
  camera.position.copy(position);
  camera.updateProjectionMatrix();

  controls.minDistance = Math.max(radius * 0.35, 0.15);
  controls.maxDistance = Math.max(radius * 8, 25);
  controls.target.copy(target);
  controls.update();

  return { position, target };
}

/** Creates the WebGLRenderer, balanced studio lighting, shadow plane, and OrbitControls. */
export function createViewerEngine(
  container: HTMLElement,
  backdrop: StudioBackdrop,
): ViewerEngine {
  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BACKDROP_HEX[backdrop]);
  scene.environmentIntensity = 0.32;

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 300);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'block h-full w-full outline-none';
  container.appendChild(renderer.domElement);

  const roomEnvironment = new RoomEnvironment();
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const pmremTarget = pmremGenerator.fromScene(roomEnvironment, 0.04);
  scene.environment = pmremTarget.texture;

  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xbec4d0, 0.55);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 0.95);
  keyLight.position.set(5, 9, 6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 35;
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -6;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xeef2fa, 0.32);
  fillLight.position.set(-5, 4, -5);
  scene.add(fillLight);

  const planeGeometry = new THREE.PlaneGeometry(60, 60);
  const planeMaterial = new THREE.ShadowMaterial({ opacity: 0.2 });
  const shadowPlane = new THREE.Mesh(planeGeometry, planeMaterial);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.001;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.495;

  return {
    scene,
    camera,
    renderer,
    controls,
    pmremGenerator,
    pmremTarget,
    roomEnvironment,
    shadowPlane,
    modelRoot: null,
    defaultPose: null,
  };
}

export function applyStudioBackdrop(engine: ViewerEngine, backdrop: StudioBackdrop): void {
  if (engine.scene.background instanceof THREE.Color) {
    engine.scene.background.setHex(BACKDROP_HEX[backdrop]);
  } else {
    engine.scene.background = new THREE.Color(BACKDROP_HEX[backdrop]);
  }
}

export function resetEngineCamera(engine: ViewerEngine): void {
  if (!engine.defaultPose) {
    return;
  }
  engine.camera.position.copy(engine.defaultPose.position);
  engine.controls.target.copy(engine.defaultPose.target);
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
