// @vitest-environment jsdom
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeAspectAdjustedCameraPosition,
  computePresetCameraPose,
  detectSceneEntities,
  type CameraViewPreset,
} from './sceneEntities';

function makeBoxMesh(w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial(),
  );
  mesh.position.set(x, y, z);
  return mesh;
}

describe('sceneEntities auto-detection and CAD camera presets', () => {
  it('clusters spatially separated furniture assemblies into distinct entities with accurate pivots', () => {
    const root = new THREE.Group();

    // Closet 1 on the left: two touching panels at x ≈ -4
    root.add(makeBoxMesh(1.8, 2.2, 0.6, -4.0, 1.1, 0));
    root.add(makeBoxMesh(1.8, 0.04, 0.6, -4.0, 2.22, 0));

    // Closet 2 in the middle: two touching panels at x ≈ 0
    root.add(makeBoxMesh(2.0, 2.2, 0.6, 0.0, 1.1, 0));
    root.add(makeBoxMesh(0.04, 2.2, 0.6, 1.02, 1.1, 0));

    // Closet 3 on the right: separate walk-in unit at x ≈ 5
    root.add(makeBoxMesh(2.4, 2.2, 2.0, 5.0, 1.1, 0.4));

    // Edge outline should be ignored by entity detection
    const outline = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial(),
    );
    outline.userData.isEdgeOutline = true;
    root.add(outline);

    const entities = detectSceneEntities(root, 42);

    expect(entities).toHaveLength(3);
    expect(entities.map((e) => e.label)).toEqual(['Módulo 1', 'Módulo 2', 'Módulo 3']);

    // Sorted left-to-right by pivot.x
    expect(entities[0]!.pivot.x).toBeCloseTo(-4.0, 1);
    expect(entities[1]!.pivot.x).toBeCloseTo(0.0, 1);
    expect(entities[2]!.pivot.x).toBeCloseTo(5.0, 1);

    // Every cluster has a positive radius, framing distance, and mesh membership set
    for (const entity of entities) {
      expect(entity.radius).toBeGreaterThan(0.5);
      expect(entity.defaultDistance).toBeGreaterThan(entity.radius);
      expect(entity.meshes.size).toBeGreaterThan(0);
    }
  });

  it('keeps a single connected cabinet as one entity', () => {
    const root = new THREE.Group();
    root.add(makeBoxMesh(0.6, 2.0, 0.55, 0, 1.0, 0));
    root.add(makeBoxMesh(0.6, 2.0, 0.55, 0.62, 1.0, 0));

    const entities = detectSceneEntities(root, 42);
    expect(entities).toHaveLength(1);
    expect(entities[0]!.meshes.size).toBe(2);
  });

  it('computes distinct, floor-safe CAD camera presets around any entity pivot', () => {
    const pivot = new THREE.Vector3(3.5, 1.1, -1.2);
    const radius = 1.6;
    const defaultDistance = 4.2;

    const presets: CameraViewPreset[] = ['iso', 'front', 'back', 'left', 'right', 'top'];
    const poses = Object.fromEntries(
      presets.map((p) => [p, computePresetCameraPose(pivot, radius, defaultDistance, p)]),
    ) as Record<CameraViewPreset, ReturnType<typeof computePresetCameraPose>>;

    // All presets target the exact entity pivot and stay above floor
    for (const preset of presets) {
      expect(poses[preset].target.distanceTo(pivot)).toBeCloseTo(0, 5);
      expect(poses[preset].position.y).toBeGreaterThanOrEqual(0.12);
    }

    // Directional semantics relative to pivot
    expect(poses.front.position.z).toBeGreaterThan(pivot.z);
    expect(poses.back.position.z).toBeLessThan(pivot.z);
    expect(poses.left.position.x).toBeLessThan(pivot.x);
    expect(poses.right.position.x).toBeGreaterThan(pivot.x);
    expect(poses.top.position.y).toBeGreaterThan(pivot.y + defaultDistance * 0.8);
  });

  it('fits every bounding-box corner inside the viewport on narrow portrait screens without clipping', () => {
    const pivot = new THREE.Vector3(0, 1.2, 0);
    const size = new THREE.Vector3(4.0, 2.4, 0.6);
    const radius = size.length() * 0.5;
    const portraitAspect = 390 / 844;
    const fovDeg = 42;

    const presets: CameraViewPreset[] = ['iso', 'front', 'back', 'left', 'right', 'top'];
    for (const preset of presets) {
      const pose = computePresetCameraPose(pivot, radius, 5.0, preset, {
        size,
        aspect: portraitAspect,
        fovDeg,
      });

      const cam = new THREE.PerspectiveCamera(fovDeg, portraitAspect, 0.05, 500);
      cam.position.copy(pose.position);
      cam.lookAt(pose.target);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();

      // Verify all 8 corners of the 4.0m x 2.4m x 0.6m closet project strictly inside NDC [-0.92, 0.92]
      for (const sx of [-0.5, 0.5]) {
        for (const sy of [-0.5, 0.5]) {
          for (const sz of [-0.5, 0.5]) {
            const corner = new THREE.Vector3(
              pivot.x + sx * size.x,
              pivot.y + sy * size.y,
              pivot.z + sz * size.z,
            ).project(cam);
            expect(Math.abs(corner.x)).toBeLessThan(0.92);
            expect(Math.abs(corner.y)).toBeLessThan(0.92);
            expect(corner.z).toBeGreaterThan(-1);
            expect(corner.z).toBeLessThan(1);
          }
        }
      }
    }
  });

  it('pulls back further on narrow portrait than desktop landscape, and frames slim side views snugly', () => {
    const pivot = new THREE.Vector3(0, 1.2, 0);
    const size = new THREE.Vector3(4.0, 2.4, 0.6);
    const radius = size.length() * 0.5;

    const frontPortrait = computePresetCameraPose(pivot, radius, 5.0, 'front', {
      size,
      aspect: 390 / 844,
      fovDeg: 42,
    });
    const frontDesktop = computePresetCameraPose(pivot, radius, 5.0, 'front', {
      size,
      aspect: 16 / 9,
      fovDeg: 42,
    });
    const sidePortrait = computePresetCameraPose(pivot, radius, 5.0, 'left', {
      size,
      aspect: 390 / 844,
      fovDeg: 42,
    });

    const dFrontPortrait = frontPortrait.position.distanceTo(pivot);
    const dFrontDesktop = frontDesktop.position.distanceTo(pivot);
    const dSidePortrait = sidePortrait.position.distanceTo(pivot);

    // Narrow portrait needs significantly more distance for a 4m wide front view
    expect(dFrontPortrait).toBeGreaterThan(dFrontDesktop * 1.4);
    // Slim 0.6m side view on portrait should be closer than the wide 4m front view (never over-zoomed-out)
    expect(dSidePortrait).toBeLessThan(dFrontPortrait * 0.85);
  });

  it('pulls camera smoothly back on landscape -> portrait rotation while preserving orbit direction', () => {
    const target = new THREE.Vector3(0, 1, 0);
    const currentPos = new THREE.Vector3(4, 2.5, 4);
    const size = new THREE.Vector3(4.2, 2.4, 1.4);

    const adjusted = computeAspectAdjustedCameraPosition(currentPos, target, 16 / 9, 9 / 16, {
      size,
      radius: 2.6,
      fovDeg: 42,
      minDistance: 0.6,
      maxDistance: 30,
    });

    expect(adjusted).not.toBeNull();
    const prevDist = currentPos.distanceTo(target);
    const nextDist = adjusted!.distanceTo(target);
    expect(nextDist).toBeGreaterThan(prevDist * 1.25);

    const prevDir = currentPos.clone().sub(target).normalize();
    const nextDir = adjusted!.clone().sub(target).normalize();
    expect(prevDir.dot(nextDir)).toBeGreaterThan(0.999);
  });

  it('brings camera closer on portrait -> landscape rotation and ignores minor address-bar resizes', () => {
    const target = new THREE.Vector3(0, 1, 0);
    const currentPos = new THREE.Vector3(6, 3, 6);
    const size = new THREE.Vector3(4.2, 2.4, 1.4);

    const landscapePos = computeAspectAdjustedCameraPosition(currentPos, target, 9 / 16, 16 / 9, {
      size,
      radius: 2.6,
      fovDeg: 42,
      minDistance: 0.6,
      maxDistance: 30,
    });
    expect(landscapePos).not.toBeNull();
    expect(landscapePos!.distanceTo(target)).toBeLessThan(currentPos.distanceTo(target) * 0.85);

    // Minor mobile address-bar height shift (same orientation, <18% delta) -> no camera jump
    const minor = computeAspectAdjustedCameraPosition(currentPos, target, 390 / 800, 390 / 844, {
      size,
      radius: 2.6,
      fovDeg: 42,
    });
    expect(minor).toBeNull();
  });
});
