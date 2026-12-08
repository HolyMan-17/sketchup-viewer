import type { TouchNavMode } from './sceneSetup';

export type ViewerGesture = 'rotate' | 'pan' | 'zoom';

export interface TrackerPointerEvent {
  pointerId: number;
  pointerType: string;
  button: number;
  clientX: number;
  clientY: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

export interface GestureTrackerOptions {
  getTouchMode?: () => TouchNavMode;
  wheelCooldownMs?: number;
  now?: () => number;
}

interface ActivePointer {
  pointerId: number;
  pointerType: string;
  button: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

const SINGLE_POINTER_THRESHOLD_SQ = 12 * 12;
const PINCH_ZOOM_THRESHOLD_PX = 18;
const DEFAULT_WHEEL_COOLDOWN_MS = 250;

const BIT_ROTATE = 1;
const BIT_PAN = 2;
const BIT_ZOOM = 4;

function gestureBit(gesture: ViewerGesture): number {
  if (gesture === 'rotate') return BIT_ROTATE;
  if (gesture === 'pan') return BIT_PAN;
  return BIT_ZOOM;
}

function computeTwoPointerDistance(a: ActivePointer, b: ActivePointer): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Pure gesture classifier aligned with mode-toggled mobile touch + OrbitControls desktop inputs.
 * Uses a flat pointer array and bitmask for zero per-move allocations, plus wheel cooldown throttling.
 */
export function createGestureTracker(
  onGesture: (gesture: ViewerGesture) => void,
  options?: GestureTrackerOptions,
) {
  const pointers: ActivePointer[] = [];
  const wheelCooldownMs = options?.wheelCooldownMs ?? DEFAULT_WHEEL_COOLDOWN_MS;
  const now =
    options?.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));

  let emittedMask = 0;
  let initialTwoPointerDist: number | null = null;
  let hadMultiTouchInSession = false;
  let lastWheelEmitTime = -Infinity;

  const findPointerIndex = (pointerId: number): number => {
    for (let i = 0; i < pointers.length; i += 1) {
      if (pointers[i]!.pointerId === pointerId) {
        return i;
      }
    }
    return -1;
  };

  const emitOnce = (gesture: ViewerGesture) => {
    const bit = gestureBit(gesture);
    if ((emittedMask & bit) !== 0) {
      return;
    }
    emittedMask |= bit;
    onGesture(gesture);
  };

  const syncTwoPointerBaseline = () => {
    if (pointers.length === 2) {
      initialTwoPointerDist = computeTwoPointerDistance(pointers[0]!, pointers[1]!);
    } else {
      initialTwoPointerDist = null;
    }
  };

  const reset = () => {
    pointers.length = 0;
    emittedMask = 0;
    initialTwoPointerDist = null;
    hadMultiTouchInSession = false;
    lastWheelEmitTime = -Infinity;
  };

  return {
    pointerDown(event: TrackerPointerEvent) {
      const idx = findPointerIndex(event.pointerId);
      if (idx !== -1) {
        const existing = pointers[idx]!;
        existing.pointerType = event.pointerType;
        existing.button = event.button;
        existing.startX = event.clientX;
        existing.startY = event.clientY;
        existing.x = event.clientX;
        existing.y = event.clientY;
        existing.ctrlKey = event.ctrlKey;
        existing.metaKey = event.metaKey;
        existing.shiftKey = event.shiftKey;
      } else {
        pointers.push({
          pointerId: event.pointerId,
          pointerType: event.pointerType,
          button: event.button,
          startX: event.clientX,
          startY: event.clientY,
          x: event.clientX,
          y: event.clientY,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
        });
      }

      if (pointers.length >= 2) {
        hadMultiTouchInSession = true;
      }
      syncTwoPointerBaseline();
    },

    pointerMove(event: TrackerPointerEvent) {
      const idx = findPointerIndex(event.pointerId);
      if (idx === -1) {
        return;
      }

      const pointer = pointers[idx]!;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.ctrlKey = event.ctrlKey;
      pointer.metaKey = event.metaKey;
      pointer.shiftKey = event.shiftKey;

      if (pointers.length === 1) {
        if (pointer.pointerType === 'mouse') {
          let gesture: ViewerGesture | null = null;
          if (pointer.button === 1) {
            gesture = 'zoom';
          } else if (
            pointer.button === 2 ||
            (pointer.button === 0 && (pointer.ctrlKey || pointer.metaKey || pointer.shiftKey))
          ) {
            gesture = 'pan';
          } else if (pointer.button === 0) {
            gesture = 'rotate';
          }
          if (!gesture || (emittedMask & gestureBit(gesture)) !== 0) {
            return;
          }
          const dx = pointer.x - pointer.startX;
          const dy = pointer.y - pointer.startY;
          if (dx * dx + dy * dy < SINGLE_POINTER_THRESHOLD_SQ) {
            return;
          }
          emitOnce(gesture);
          return;
        }

        if (hadMultiTouchInSession) {
          return;
        }

        const gesture: ViewerGesture = options?.getTouchMode?.() === 'pan' ? 'pan' : 'rotate';
        if ((emittedMask & gestureBit(gesture)) !== 0) {
          return;
        }
        const dx = pointer.x - pointer.startX;
        const dy = pointer.y - pointer.startY;
        if (dx * dx + dy * dy < SINGLE_POINTER_THRESHOLD_SQ) {
          return;
        }
        emitOnce(gesture);
        return;
      }

      if (pointers.length === 2) {
        if ((emittedMask & BIT_ZOOM) !== 0) {
          return;
        }
        if (initialTwoPointerDist === null) {
          syncTwoPointerBaseline();
          return;
        }

        const dist = computeTwoPointerDistance(pointers[0]!, pointers[1]!);
        if (Math.abs(dist - initialTwoPointerDist) >= PINCH_ZOOM_THRESHOLD_PX) {
          emitOnce('zoom');
        }
      }
    },

    pointerUp(event: TrackerPointerEvent) {
      const idx = findPointerIndex(event.pointerId);
      if (idx !== -1) {
        pointers.splice(idx, 1);
      }
      if (pointers.length === 1) {
        const remaining = pointers[0]!;
        remaining.startX = remaining.x;
        remaining.startY = remaining.y;
      }
      syncTwoPointerBaseline();
      if (pointers.length === 0) {
        emittedMask = 0;
        hadMultiTouchInSession = false;
      }
    },

    wheel() {
      const t = now();
      if (t - lastWheelEmitTime < wheelCooldownMs) {
        return;
      }
      lastWheelEmitTime = t;
      onGesture('zoom');
    },

    reset,
  };
}
