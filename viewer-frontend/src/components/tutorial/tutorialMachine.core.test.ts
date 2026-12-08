import { describe, expect, it } from 'vitest';
import { createInitialTutorialState, tutorialReducer } from './tutorialMachine';

describe('tutorialReducer', () => {
  it('starts at welcome and transitions to rotate on START', () => {
    const initial = createInitialTutorialState('welcome');
    expect(initial).toEqual({ step: 'welcome', succeeded: false });

    const started = tutorialReducer(initial, { type: 'START' });
    expect(started).toEqual({ step: 'rotate', succeeded: false });
  });

  it('supports starting directly at rotate', () => {
    expect(createInitialTutorialState('rotate')).toEqual({
      step: 'rotate',
      succeeded: false,
    });
  });

  it('marks succeeded only for matching GESTURE and ignores mismatches or repeated triggers', () => {
    let state = createInitialTutorialState('rotate');

    // Non-matching gestures ignored
    expect(tutorialReducer(state, { type: 'GESTURE', gesture: 'pan' })).toBe(state);
    expect(tutorialReducer(state, { type: 'GESTURE', gesture: 'zoom' })).toBe(state);

    // Welcome and done ignore GESTURE
    const welcome = createInitialTutorialState('welcome');
    expect(tutorialReducer(welcome, { type: 'GESTURE', gesture: 'rotate' })).toBe(welcome);
    const done = { step: 'done' as const, succeeded: false };
    expect(tutorialReducer(done, { type: 'GESTURE', gesture: 'zoom' })).toBe(done);

    // Matching gesture marks succeeded
    state = tutorialReducer(state, { type: 'GESTURE', gesture: 'rotate' });
    expect(state).toEqual({ step: 'rotate', succeeded: true });

    // Already succeeded ignores further gestures
    expect(tutorialReducer(state, { type: 'GESTURE', gesture: 'rotate' })).toBe(state);
  });

  it('advances rotate -> pan -> zoom -> done on NEXT and resets succeeded', () => {
    let state = tutorialReducer(createInitialTutorialState('rotate'), {
      type: 'GESTURE',
      gesture: 'rotate',
    });
    state = tutorialReducer(state, { type: 'NEXT' });
    expect(state).toEqual({ step: 'pan', succeeded: false });

    state = tutorialReducer(state, { type: 'GESTURE', gesture: 'pan' });
    expect(state.succeeded).toBe(true);
    state = tutorialReducer(state, { type: 'NEXT' });
    expect(state).toEqual({ step: 'zoom', succeeded: false });

    state = tutorialReducer(state, { type: 'GESTURE', gesture: 'zoom' });
    expect(state.succeeded).toBe(true);
    state = tutorialReducer(state, { type: 'NEXT' });
    expect(state).toEqual({ step: 'done', succeeded: false });

    // NEXT on done stays done
    expect(tutorialReducer(state, { type: 'NEXT' })).toBe(state);
  });
});
