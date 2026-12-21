import type { ViewerGesture } from '../three/gestureTracker';

export type TutorialStep = 'welcome' | 'rotate' | 'pan' | 'zoom' | 'views' | 'modules' | 'done';

export interface TutorialState {
  step: TutorialStep;
  succeeded: boolean;
  hasMultipleModules: boolean;
}

export type TutorialAction =
  | { type: 'START' }
  | { type: 'GESTURE'; gesture: ViewerGesture }
  | { type: 'VIEW_CHANGED' }
  | { type: 'MODULE_SWITCHED' }
  | { type: 'SYNC_MODULES'; hasMultipleModules: boolean }
  | { type: 'NEXT' };

export function createInitialTutorialState(
  initialStep: 'welcome' | 'rotate' = 'welcome',
  hasMultipleModules = false,
): TutorialState {
  return { step: initialStep, succeeded: false, hasMultipleModules };
}

function stepMatchesGesture(step: TutorialStep, gesture: ViewerGesture): boolean {
  return (
    (step === 'rotate' && gesture === 'rotate') ||
    (step === 'pan' && gesture === 'pan') ||
    (step === 'zoom' && gesture === 'zoom')
  );
}

/** Pure state machine driving the interactive viewer walkthrough (4 steps, or 5 with multiple modules). */
export function tutorialReducer(
  state: TutorialState,
  action: TutorialAction,
): TutorialState {
  switch (action.type) {
    case 'START':
      return state.step === 'welcome'
        ? { ...state, step: 'rotate', succeeded: false }
        : state;

    case 'SYNC_MODULES':
      if (state.hasMultipleModules === action.hasMultipleModules) {
        return state;
      }
      return { ...state, hasMultipleModules: action.hasMultipleModules };

    case 'GESTURE':
      if (state.succeeded || !stepMatchesGesture(state.step, action.gesture)) {
        return state;
      }
      return { ...state, succeeded: true };

    case 'VIEW_CHANGED':
      if (state.succeeded || state.step !== 'views') {
        return state;
      }
      return { ...state, succeeded: true };

    case 'MODULE_SWITCHED':
      if (state.succeeded || state.step !== 'modules') {
        return state;
      }
      return { ...state, succeeded: true };

    case 'NEXT':
      if (state.step === 'rotate') {
        return { ...state, step: 'pan', succeeded: false };
      }
      if (state.step === 'pan') {
        return { ...state, step: 'zoom', succeeded: false };
      }
      if (state.step === 'zoom') {
        return { ...state, step: 'views', succeeded: false };
      }
      if (state.step === 'views') {
        return {
          ...state,
          step: state.hasMultipleModules ? 'modules' : 'done',
          succeeded: false,
        };
      }
      if (state.step === 'modules') {
        return { ...state, step: 'done', succeeded: false };
      }
      return state;
  }
}
