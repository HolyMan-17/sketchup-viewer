import { describe, expect, it } from 'vitest';
import { createInitialTutorialState, tutorialReducer } from './tutorialMachine';

describe('tutorialReducer', () => {
  it('starts at welcome and transitions to rotate on START', () => {
    const initial = createInitialTutorialState('welcome');
    expect(initial).toEqual({ step: 'welcome', succeeded: false, hasMultipleModules: false });

    const started = tutorialReducer(initial, { type: 'START' });
    expect(started).toEqual({ step: 'rotate', succeeded: false, hasMultipleModules: false });
  });

  it('supports starting directly at rotate with multi-module flag', () => {
    expect(createInitialTutorialState('rotate', true)).toEqual({
      step: 'rotate',
      succeeded: false,
      hasMultipleModules: true,
    });
  });

  it('marks succeeded only for matching actions and ignores mismatches or repeated triggers', () => {
    let state = createInitialTutorialState('rotate');

    // Non-matching gestures ignored
    expect(tutorialReducer(state, { type: 'GESTURE', gesture: 'pan' })).toBe(state);
    expect(tutorialReducer(state, { type: 'GESTURE', gesture: 'zoom' })).toBe(state);
    expect(tutorialReducer(state, { type: 'VIEW_CHANGED' })).toBe(state);
    expect(tutorialReducer(state, { type: 'MODULE_SWITCHED' })).toBe(state);

    // Welcome and done ignore GESTURE
    const welcome = createInitialTutorialState('welcome');
    expect(tutorialReducer(welcome, { type: 'GESTURE', gesture: 'rotate' })).toBe(welcome);
    const done = { step: 'done' as const, succeeded: false, hasMultipleModules: false };
    expect(tutorialReducer(done, { type: 'GESTURE', gesture: 'zoom' })).toBe(done);

    // Matching gesture marks succeeded
    state = tutorialReducer(state, { type: 'GESTURE', gesture: 'rotate' });
    expect(state).toEqual({ step: 'rotate', succeeded: true, hasMultipleModules: false });

    // Already succeeded ignores further gestures
    expect(tutorialReducer(state, { type: 'GESTURE', gesture: 'rotate' })).toBe(state);
  });

  it('advances rotate -> pan -> zoom -> views -> done for single-module scenes', () => {
    let state = tutorialReducer(createInitialTutorialState('rotate', false), {
      type: 'GESTURE',
      gesture: 'rotate',
    });
    state = tutorialReducer(state, { type: 'NEXT' });
    expect(state).toEqual({ step: 'pan', succeeded: false, hasMultipleModules: false });

    state = tutorialReducer(state, { type: 'GESTURE', gesture: 'pan' });
    expect(state.succeeded).toBe(true);
    state = tutorialReducer(state, { type: 'NEXT' });
    expect(state).toEqual({ step: 'zoom', succeeded: false, hasMultipleModules: false });

    state = tutorialReducer(state, { type: 'GESTURE', gesture: 'zoom' });
    expect(state.succeeded).toBe(true);
    state = tutorialReducer(state, { type: 'NEXT' });
    expect(state).toEqual({ step: 'views', succeeded: false, hasMultipleModules: false });

    state = tutorialReducer(state, { type: 'VIEW_CHANGED' });
    expect(state.succeeded).toBe(true);
    state = tutorialReducer(state, { type: 'NEXT' });
    expect(state).toEqual({ step: 'done', succeeded: false, hasMultipleModules: false });

    // NEXT on done stays done
    expect(tutorialReducer(state, { type: 'NEXT' })).toBe(state);
  });

  it('includes modules step after views when hasMultipleModules is true', () => {
    let state = createInitialTutorialState('rotate', true);
    state = tutorialReducer(state, { type: 'NEXT' }); // pan
    state = tutorialReducer(state, { type: 'NEXT' }); // zoom
    state = tutorialReducer(state, { type: 'NEXT' }); // views
    expect(state.step).toBe('views');

    state = tutorialReducer(state, { type: 'VIEW_CHANGED' });
    expect(state.succeeded).toBe(true);
    state = tutorialReducer(state, { type: 'NEXT' }); // modules
    expect(state).toEqual({ step: 'modules', succeeded: false, hasMultipleModules: true });

    // Non-matching action ignored on modules step
    expect(tutorialReducer(state, { type: 'VIEW_CHANGED' })).toBe(state);

    state = tutorialReducer(state, { type: 'MODULE_SWITCHED' });
    expect(state.succeeded).toBe(true);
    state = tutorialReducer(state, { type: 'NEXT' }); // done
    expect(state).toEqual({ step: 'done', succeeded: false, hasMultipleModules: true });
  });
});
