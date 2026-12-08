import { describe, expect, it, vi } from 'vitest';
import type { TouchNavMode } from './sceneSetup';
import { createGestureTracker, type TrackerPointerEvent, type ViewerGesture } from './gestureTracker';

function makeMouseEvent(
  overrides: Partial<TrackerPointerEvent> = {},
): TrackerPointerEvent {
  return {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    clientX: 100,
    clientY: 100,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...overrides,
  };
}

function makeTouchEvent(
  pointerId: number,
  clientX: number,
  clientY: number,
): TrackerPointerEvent {
  return {
    pointerId,
    pointerType: 'touch',
    button: 0,
    clientX,
    clientY,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
  };
}

describe('createGestureTracker', () => {
  it('emits rotate once on left mouse drag >= 12px and ignores small jitter', () => {
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture);

    tracker.pointerDown(makeMouseEvent({ clientX: 100, clientY: 100 }));
    tracker.pointerMove(makeMouseEvent({ clientX: 104, clientY: 103 })); // 5px jitter
    expect(onGesture).not.toHaveBeenCalled();

    tracker.pointerMove(makeMouseEvent({ clientX: 120, clientY: 100 })); // 20px
    tracker.pointerMove(makeMouseEvent({ clientX: 150, clientY: 110 })); // still same press
    expect(onGesture).toHaveBeenCalledTimes(1);
    expect(onGesture).toHaveBeenCalledWith('rotate');

    // Resets after release
    tracker.pointerUp(makeMouseEvent({ clientX: 150, clientY: 110 }));
    tracker.pointerDown(makeMouseEvent({ clientX: 200, clientY: 200 }));
    tracker.pointerMove(makeMouseEvent({ clientX: 220, clientY: 200 }));
    expect(onGesture).toHaveBeenCalledTimes(2);
  });

  it('emits pan on right mouse drag and shift/ctrl/meta + left mouse drag', () => {
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture);

    // Right click drag
    tracker.pointerDown(makeMouseEvent({ button: 2, clientX: 100, clientY: 100 }));
    tracker.pointerMove(makeMouseEvent({ button: 2, clientX: 120, clientY: 100 }));
    tracker.pointerUp(makeMouseEvent({ button: 2, clientX: 120, clientY: 100 }));

    // Shift + left drag
    tracker.pointerDown(makeMouseEvent({ button: 0, shiftKey: true, clientX: 100, clientY: 100 }));
    tracker.pointerMove(makeMouseEvent({ button: 0, shiftKey: true, clientX: 100, clientY: 120 }));
    tracker.pointerUp(makeMouseEvent({ button: 0, shiftKey: true, clientX: 100, clientY: 120 }));

    expect(onGesture).toHaveBeenCalledTimes(2);
    expect(onGesture).toHaveBeenNthCalledWith(1, 'pan');
    expect(onGesture).toHaveBeenNthCalledWith(2, 'pan');
  });

  it('emits zoom on wheel (throttled across rapid scroll bursts) and middle mouse drag', () => {
    let clockMs = 1_000;
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture, {
      wheelCooldownMs: 250,
      now: () => clockMs,
    });

    // Rapid trackpad wheel burst within 50ms emits only once
    for (let i = 0; i < 8; i += 1) {
      tracker.wheel();
      clockMs += 5;
    }
    expect(onGesture).toHaveBeenCalledTimes(1);
    expect(onGesture).toHaveBeenCalledWith('zoom');

    // After cooldown expires, wheel emits again
    clockMs += 260;
    tracker.wheel();
    expect(onGesture).toHaveBeenCalledTimes(2);

    tracker.pointerDown(makeMouseEvent({ button: 1, clientX: 100, clientY: 100 }));
    tracker.pointerMove(makeMouseEvent({ button: 1, clientX: 100, clientY: 120 }));
    tracker.pointerUp(makeMouseEvent({ button: 1, clientX: 100, clientY: 120 }));
    expect(onGesture).toHaveBeenCalledTimes(3);
    expect(onGesture).toHaveBeenNthCalledWith(3, 'zoom');
  });

  it('emits rotate in rotate mode and pan in pan mode for single-finger touch drag >= 12px', () => {
    let mode: TouchNavMode = 'rotate';
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture, { getTouchMode: () => mode });

    // Rotate mode
    tracker.pointerDown(makeTouchEvent(1, 50, 50));
    tracker.pointerMove(makeTouchEvent(1, 54, 52));
    expect(onGesture).not.toHaveBeenCalled();

    tracker.pointerMove(makeTouchEvent(1, 70, 50));
    tracker.pointerMove(makeTouchEvent(1, 90, 55));
    expect(onGesture).toHaveBeenCalledTimes(1);
    expect(onGesture).toHaveBeenCalledWith('rotate');
    tracker.pointerUp(makeTouchEvent(1, 90, 55));

    // Switch to pan mode
    mode = 'pan';
    tracker.pointerDown(makeTouchEvent(2, 50, 50));
    tracker.pointerMove(makeTouchEvent(2, 70, 50));
    expect(onGesture).toHaveBeenCalledTimes(2);
    expect(onGesture).toHaveBeenNthCalledWith(2, 'pan');
  });

  it('emits zoom on two-finger pinch spread >= 18px without emitting pan or rotate', () => {
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture);

    tracker.pointerDown(makeTouchEvent(1, 100, 100));
    tracker.pointerDown(makeTouchEvent(2, 140, 100)); // initial dist = 40px
    tracker.pointerMove(makeTouchEvent(1, 90, 100));
    tracker.pointerMove(makeTouchEvent(2, 150, 100)); // new dist = 60px (delta 20 >= 18)
    tracker.pointerMove(makeTouchEvent(1, 70, 100));
    tracker.pointerMove(makeTouchEvent(2, 170, 100));

    expect(onGesture).toHaveBeenCalledTimes(1);
    expect(onGesture).toHaveBeenCalledWith('zoom');
  });

  it('does NOT emit pan or rotate on two-finger parallel move', () => {
    let mode: TouchNavMode = 'pan';
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture, { getTouchMode: () => mode });

    tracker.pointerDown(makeTouchEvent(1, 100, 100));
    tracker.pointerDown(makeTouchEvent(2, 140, 100));
    tracker.pointerMove(makeTouchEvent(1, 115, 100));
    tracker.pointerMove(makeTouchEvent(2, 155, 100));
    tracker.pointerMove(makeTouchEvent(1, 130, 100));
    tracker.pointerMove(makeTouchEvent(2, 170, 100));

    expect(onGesture).not.toHaveBeenCalled();

    // Even in rotate mode, two-finger parallel move stays silent
    tracker.pointerUp(makeTouchEvent(1, 130, 100));
    tracker.pointerUp(makeTouchEvent(2, 170, 100));
    mode = 'rotate';
    tracker.pointerDown(makeTouchEvent(3, 100, 100));
    tracker.pointerDown(makeTouchEvent(4, 140, 100));
    tracker.pointerMove(makeTouchEvent(3, 115, 100));
    tracker.pointerMove(makeTouchEvent(4, 155, 100));
    tracker.pointerMove(makeTouchEvent(3, 130, 100));
    tracker.pointerMove(makeTouchEvent(4, 170, 100));
    expect(onGesture).not.toHaveBeenCalled();
  });

  it('suppresses stray single-finger gesture when lifting one finger after a pinch until all pointers lift', () => {
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture);

    tracker.pointerDown(makeTouchEvent(1, 100, 100));
    tracker.pointerDown(makeTouchEvent(2, 140, 100));
    // Lift finger 2 without even reaching zoom threshold, then drag finger 1
    tracker.pointerUp(makeTouchEvent(2, 140, 100));
    tracker.pointerMove(makeTouchEvent(1, 140, 100));
    expect(onGesture).not.toHaveBeenCalled();

    // Lift finger 1 -> session resets -> fresh single-finger drag works
    tracker.pointerUp(makeTouchEvent(1, 140, 100));
    tracker.pointerDown(makeTouchEvent(3, 50, 50));
    tracker.pointerMove(makeTouchEvent(3, 75, 50));
    expect(onGesture).toHaveBeenCalledTimes(1);
    expect(onGesture).toHaveBeenCalledWith('rotate');
  });

  it('clears leaked pointers on reset() so subsequent single-finger drags work cleanly', () => {
    const onGesture = vi.fn<(g: ViewerGesture) => void>();
    const tracker = createGestureTracker(onGesture);

    // Simulate OS interruption dropping a finger without pointerup
    tracker.pointerDown(makeTouchEvent(1, 100, 100));
    tracker.pointerDown(makeTouchEvent(2, 140, 100));
    tracker.reset();

    tracker.pointerDown(makeTouchEvent(3, 50, 50));
    tracker.pointerMove(makeTouchEvent(3, 80, 50));
    expect(onGesture).toHaveBeenCalledTimes(1);
    expect(onGesture).toHaveBeenCalledWith('rotate');
  });
});
