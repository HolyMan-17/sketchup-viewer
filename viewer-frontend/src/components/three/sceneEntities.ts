import * as THREE from 'three';

export type CameraViewPreset = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top';

export interface SceneEntitySummary {
  id: string;
  label: string;
}

export interface SceneEntity extends SceneEntitySummary {
  pivot: THREE.Vector3;
  size: THREE.Vector3;
  radius: number;
  defaultDistance: number;
  meshes: Set<THREE.Object3D>;
}

interface MeshEntry {
  mesh: THREE.Mesh;
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

interface ClusterBox {
  meshes: THREE.Mesh[];
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

function boxDistanceSq(a: ClusterBox, b: ClusterBox): number {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX);
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY);
  const dz = Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ);
  return dx * dx + dy * dy + dz * dz;
}

function clusterDiag(c: ClusterBox): number {
  return Math.hypot(c.maxX - c.minX, c.maxY - c.minY, c.maxZ - c.minZ);
}

/**
 * Automatically detects distinct spatial furniture entities inside any SketchUp / glTF scene
 * using 3D AABB-proximity clustering (Union-Find), independent of manual naming or hierarchy.
 * Each detected entity receives an exact center pivot point and optimal camera framing distance.
 */
export function detectSceneEntities(root: THREE.Object3D, fovDeg = 42): SceneEntity[] {
  if (
    !root ||
    typeof root.traverse !== 'function' ||
    !('Box3' in THREE) ||
    typeof THREE.Box3 !== 'function' ||
    !('Vector3' in THREE) ||
    typeof THREE.Vector3 !== 'function'
  ) {
    return [];
  }

  root.updateMatrixWorld?.(true);

  const entries: MeshEntry[] = [];
  const scratchBox = new THREE.Box3();
  let sceneMinX = Infinity;
  let sceneMinY = Infinity;
  let sceneMinZ = Infinity;
  let sceneMaxX = -Infinity;
  let sceneMaxY = -Infinity;
  let sceneMaxZ = -Infinity;

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData?.isEdgeOutline) {
      return;
    }
    scratchBox.setFromObject(mesh);
    if (scratchBox.isEmpty()) {
      return;
    }
    const { min, max } = scratchBox;
    entries.push({
      mesh,
      minX: min.x,
      minY: min.y,
      minZ: min.z,
      maxX: max.x,
      maxY: max.y,
      maxZ: max.z,
    });
    if (min.x < sceneMinX) sceneMinX = min.x;
    if (min.y < sceneMinY) sceneMinY = min.y;
    if (min.z < sceneMinZ) sceneMinZ = min.z;
    if (max.x > sceneMaxX) sceneMaxX = max.x;
    if (max.y > sceneMaxY) sceneMaxY = max.y;
    if (max.z > sceneMaxZ) sceneMaxZ = max.z;
  });

  if (entries.length === 0) {
    return [];
  }

  const sceneDiag = Math.hypot(
    sceneMaxX - sceneMinX,
    sceneMaxY - sceneMinY,
    sceneMaxZ - sceneMinZ,
  );
  // Bridges door/drawer reveals and adjacent panels while cleanly separating distinct furniture units
  const gap = Math.min(Math.max(sceneDiag * 0.02, 0.12), 0.28);

  const n = entries.length;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    parent[i] = i;
  }

  const find = (x: number): number => {
    let cur = x;
    while (parent[cur] !== cur) {
      parent[cur] = parent[parent[cur]!]!;
      cur = parent[cur]!;
    }
    return cur;
  };

  for (let i = 0; i < n; i += 1) {
    const a = entries[i]!;
    for (let j = i + 1; j < n; j += 1) {
      const b = entries[j]!;
      if (
        a.minX - gap <= b.maxX &&
        a.maxX + gap >= b.minX &&
        a.minY - gap <= b.maxY &&
        a.maxY + gap >= b.minY &&
        a.minZ - gap <= b.maxZ &&
        a.maxZ + gap >= b.minZ
      ) {
        const ra = find(i);
        const rb = find(j);
        if (ra !== rb) {
          parent[ra] = rb;
        }
      }
    }
  }

  const groupMap = new Map<number, ClusterBox>();
  for (let i = 0; i < n; i += 1) {
    const r = find(i);
    const e = entries[i]!;
    const existing = groupMap.get(r);
    if (existing) {
      existing.meshes.push(e.mesh);
      if (e.minX < existing.minX) existing.minX = e.minX;
      if (e.minY < existing.minY) existing.minY = e.minY;
      if (e.minZ < existing.minZ) existing.minZ = e.minZ;
      if (e.maxX > existing.maxX) existing.maxX = e.maxX;
      if (e.maxY > existing.maxY) existing.maxY = e.maxY;
      if (e.maxZ > existing.maxZ) existing.maxZ = e.maxZ;
    } else {
      groupMap.set(r, {
        meshes: [e.mesh],
        minX: e.minX,
        minY: e.minY,
        minZ: e.minZ,
        maxX: e.maxX,
        maxY: e.maxY,
        maxZ: e.maxZ,
      });
    }
  }

  const rawClusters = Array.from(groupMap.values());
  const minSignificantDiag = Math.max(sceneDiag * 0.06, 0.18);
  const majorClusters: ClusterBox[] = [];
  const minorClusters: ClusterBox[] = [];

  for (const c of rawClusters) {
    if (clusterDiag(c) >= minSignificantDiag) {
      majorClusters.push(c);
    } else {
      minorClusters.push(c);
    }
  }

  const finalClusters = majorClusters.length > 0 ? majorClusters : rawClusters;

  // Absorb nearby small accessories/handles into their closest major assembly
  if (majorClusters.length > 0 && minorClusters.length > 0) {
    const maxAbsorbDistSq = 0.6 * 0.6;
    for (const minor of minorClusters) {
      let bestIdx = -1;
      let bestDistSq = maxAbsorbDistSq;
      for (let i = 0; i < finalClusters.length; i += 1) {
        const dSq = boxDistanceSq(minor, finalClusters[i]!);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1) {
        const target = finalClusters[bestIdx]!;
        target.meshes.push(...minor.meshes);
        if (minor.minX < target.minX) target.minX = minor.minX;
        if (minor.minY < target.minY) target.minY = minor.minY;
        if (minor.minZ < target.minZ) target.minZ = minor.minZ;
        if (minor.maxX > target.maxX) target.maxX = minor.maxX;
        if (minor.maxY > target.maxY) target.maxY = minor.maxY;
        if (minor.maxZ > target.maxZ) target.maxZ = minor.maxZ;
      }
    }
  }

  // Sort deterministically left-to-right (X), then front-to-back (Z)
  finalClusters.sort((a, b) => {
    const ax = (a.minX + a.maxX) * 0.5;
    const bx = (b.minX + b.maxX) * 0.5;
    if (Math.abs(ax - bx) > 0.25) {
      return ax - bx;
    }
    const az = (a.minZ + a.maxZ) * 0.5;
    const bz = (b.minZ + b.maxZ) * 0.5;
    return az - bz;
  });

  const halfFovRad = (fovDeg * Math.PI) / 360;
  const sinHalfFov = Math.max(Math.sin(halfFovRad), 0.1);

  return finalClusters.map((c, idx) => {
    const sx = c.maxX - c.minX;
    const sy = c.maxY - c.minY;
    const sz = c.maxZ - c.minZ;
    const size = new THREE.Vector3(sx, sy, sz);
    const radius = Math.max(size.length() * 0.5, 0.4);
    const defaultDistance = (radius / sinHalfFov) * 1.05;
    const pivot = new THREE.Vector3(
      (c.minX + c.maxX) * 0.5,
      c.minY + sy * 0.46,
      (c.minZ + c.maxZ) * 0.5,
    );

    return {
      id: `entity-${idx + 1}`,
      label: `Módulo ${idx + 1}`,
      pivot,
      size,
      radius,
      defaultDistance,
      meshes: new Set<THREE.Object3D>(c.meshes),
    };
  });
}

const PRESET_DIRS: Record<CameraViewPreset, readonly [number, number, number]> = {
  iso: [0.68, 0.34, 0.72],
  front: [0, 0.08, 1],
  back: [0, 0.08, -1],
  left: [-1, 0.08, 0],
  right: [1, 0.08, 0],
  top: [0, 0.99, 0.12],
};

export interface PresetCameraOptions {
  /** Exact 3D bounding-box dimensions (width, height, depth) of the focused entity or scene. */
  size?: THREE.Vector3;
  /** Live viewport aspect ratio (width / height). Defaults to 16 / 9. */
  aspect?: number;
  /** Camera vertical FOV in degrees. Defaults to 42. */
  fovDeg?: number;
  /** Optional minimum camera distance floor. */
  minDistance?: number;
  /** Optional maximum camera distance ceiling. */
  maxDistance?: number;
}

/**
 * Computes an aspect-aware CAD/SketchUp-style camera pose orbiting cleanly around `pivot`.
 * Projects the entity's exact 3D bounding box onto the camera's view plane (both horizontal
 * and vertical FOV) so narrow/portrait screens never clip wide modules and landscape screens
 * never pull unreasonably far away.
 */
export function computePresetCameraPose(
  pivot: THREE.Vector3,
  radius: number,
  distance: number,
  preset: CameraViewPreset,
  options?: PresetCameraOptions,
): { position: THREE.Vector3; target: THREE.Vector3 } {
  const [dx, dy, dz] = PRESET_DIRS[preset];
  const len = Math.hypot(dx, dy, dz) || 1;
  const fx = dx / len;
  const fy = dy / len;
  const fz = dz / len;

  const aspect = Math.min(Math.max(options?.aspect ?? 16 / 9, 0.35), 3.0);
  const fovDeg = options?.fovDeg ?? 42;
  const tanHalfV = Math.max(Math.tan((fovDeg * Math.PI) / 360), 0.1);
  const tanHalfH = tanHalfV * aspect;

  let effectiveDist: number;
  if (options?.size) {
    // Camera right = normalize(worldUp x forward), where worldUp = (0, 1, 0)
    const rxRaw = fz;
    const rzRaw = -fx;
    const rLen = Math.hypot(rxRaw, rzRaw) || 1;
    const rx = rxRaw / rLen;
    const ry = 0;
    const rz = rzRaw / rLen;

    // Camera up = forward x right
    const ux = fy * rz - fz * ry;
    const uy = fz * rx - fx * rz;
    const uz = fx * ry - fy * rx;

    const sx = Math.max(options.size.x, 0.1);
    const sy = Math.max(options.size.y, 0.1);
    const sz = Math.max(options.size.z, 0.1);

    const halfW = 0.5 * (Math.abs(rx) * sx + Math.abs(ry) * sy + Math.abs(rz) * sz);
    const halfH = 0.5 * (Math.abs(ux) * sx + Math.abs(uy) * sy + Math.abs(uz) * sz);
    const halfD = 0.5 * (Math.abs(fx) * sx + Math.abs(fy) * sy + Math.abs(fz) * sz);

    // Extra vertical breathing room on portrait screens to stay clear of top/bottom HUD bars
    const isPortrait = aspect < 1;
    const padX = isPortrait ? 1.24 : 1.22;
    const padY = isPortrait ? 1.44 : 1.28;

    const distForWidth = (halfW * padX) / tanHalfH + halfD;
    const distForHeight = (halfH * padY) / tanHalfV + halfD;
    const idealDist = Math.max(distForWidth, distForHeight);

    const minSafe = Math.max(options.minDistance ?? 0.6, halfD + 0.35, radius * 1.15);
    const maxSafe = options.maxDistance ? Math.max(options.maxDistance * 0.92, minSafe) : Infinity;
    effectiveDist = Math.min(Math.max(idealDist, minSafe), maxSafe);
  } else {
    const distMultiplier = preset === 'top' ? 1.12 : 1.0;
    const narrowBoost = aspect < 1 ? 1 / Math.max(aspect, 0.45) : 1;
    effectiveDist = Math.max(distance * distMultiplier * narrowBoost, radius * 1.25, 0.6);
  }

  const px = pivot.x + fx * effectiveDist;
  const py = Math.max(pivot.y + fy * effectiveDist, 0.12);
  const pz = pivot.z + fz * effectiveDist;

  return {
    position: new THREE.Vector3(px, py, pz),
    target: pivot.clone(),
  };
}

export interface AspectAdjustOptions {
  /** Exact 3D bounding-box dimensions of the active entity or full scene. */
  size?: THREE.Vector3;
  /** Bounding sphere radius fallback when `size` is unavailable. */
  radius: number;
  /** Camera vertical FOV in degrees. Defaults to 42. */
  fovDeg?: number;
  /** OrbitControls minimum distance floor. */
  minDistance?: number;
  /** OrbitControls maximum distance ceiling. */
  maxDistance?: number;
}

function computeIdealDistanceForDirection(
  fx: number,
  fy: number,
  fz: number,
  aspect: number,
  options: AspectAdjustOptions,
): number {
  const clampedAspect = Math.min(Math.max(aspect, 0.35), 3.0);
  const fovDeg = options.fovDeg ?? 42;
  const tanHalfV = Math.max(Math.tan((fovDeg * Math.PI) / 360), 0.1);
  const tanHalfH = tanHalfV * clampedAspect;

  if (options.size) {
    const rxRaw = fz;
    const rzRaw = -fx;
    const rLen = Math.hypot(rxRaw, rzRaw);
    const rx = rLen > 1e-4 ? rxRaw / rLen : 1;
    const ry = 0;
    const rz = rLen > 1e-4 ? rzRaw / rLen : 0;

    const ux = fy * rz - fz * ry;
    const uy = fz * rx - fx * rz;
    const uz = fx * ry - fy * rx;

    const sx = Math.max(options.size.x, 0.1);
    const sy = Math.max(options.size.y, 0.1);
    const sz = Math.max(options.size.z, 0.1);

    const halfW = 0.5 * (Math.abs(rx) * sx + Math.abs(ry) * sy + Math.abs(rz) * sz);
    const halfH = 0.5 * (Math.abs(ux) * sx + Math.abs(uy) * sy + Math.abs(uz) * sz);
    const halfD = 0.5 * (Math.abs(fx) * sx + Math.abs(fy) * sy + Math.abs(fz) * sz);

    const isPortrait = clampedAspect < 1;
    const padX = isPortrait ? 1.24 : 1.22;
    const padY = isPortrait ? 1.44 : 1.28;

    return Math.max((halfW * padX) / tanHalfH + halfD, (halfH * padY) / tanHalfV + halfD);
  }

  const halfFovRad = (fovDeg * Math.PI) / 360;
  const sinHalfFov = Math.max(Math.sin(halfFovRad), 0.1);
  const narrowBoost = clampedAspect < 1 ? 1 / Math.max(clampedAspect, 0.45) : 1;
  return (Math.max(options.radius, 0.4) / sinHalfFov) * 1.05 * narrowBoost;
}

/**
 * Computes an angle-preserving camera position when the viewport aspect ratio changes
 * significantly (e.g. rotating a phone between portrait and landscape). Keeps the user's
 * current orbit direction and target intact while scaling distance by the exact AABB
 * framing ratio so the model neither clips in portrait nor shrinks excessively in landscape.
 * Returns `null` for minor resizes (such as mobile browser address-bar shifts).
 */
export function computeAspectAdjustedCameraPosition(
  currentPosition: THREE.Vector3,
  target: THREE.Vector3,
  prevAspect: number,
  nextAspect: number,
  options: AspectAdjustOptions,
): THREE.Vector3 | null {
  if (prevAspect <= 0 || nextAspect <= 0 || !Number.isFinite(prevAspect) || !Number.isFinite(nextAspect)) {
    return null;
  }

  const crossedOrientation = (prevAspect < 1) !== (nextAspect < 1);
  const aspectDelta = Math.abs(nextAspect / prevAspect - 1);
  if (!crossedOrientation && aspectDelta < 0.18) {
    return null;
  }

  const dx = currentPosition.x - target.x;
  const dy = currentPosition.y - target.y;
  const dz = currentPosition.z - target.z;
  const currentDist = Math.hypot(dx, dy, dz);
  if (currentDist < 1e-4) {
    return null;
  }

  const fx = dx / currentDist;
  const fy = dy / currentDist;
  const fz = dz / currentDist;

  const idealPrev = computeIdealDistanceForDirection(fx, fy, fz, prevAspect, options);
  const idealNext = computeIdealDistanceForDirection(fx, fy, fz, nextAspect, options);
  if (idealPrev <= 1e-4 || idealNext <= 1e-4) {
    return null;
  }

  const ratio = Math.min(Math.max(idealNext / idealPrev, 0.5), 2.0);
  if (Math.abs(ratio - 1) < 0.04) {
    return null;
  }

  const minSafe = Math.max(options.minDistance ?? 0.35, 0.35);
  const maxSafe = options.maxDistance && Number.isFinite(options.maxDistance)
    ? Math.max(options.maxDistance * 0.96, minSafe)
    : Infinity;
  const nextDist = Math.min(Math.max(currentDist * ratio, minSafe), maxSafe);

  return new THREE.Vector3(
    target.x + fx * nextDist,
    Math.max(target.y + fy * nextDist, 0.08),
    target.z + fz * nextDist,
  );
}
