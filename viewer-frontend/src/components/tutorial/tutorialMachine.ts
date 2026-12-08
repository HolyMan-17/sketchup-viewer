import type { ViewerGesture } from '../three/gestureTracker';

export type TutorialStep = 'welcome' | 'rotate' | 'pan' | 'zoom' | 'done';

export interface TutorialState {
  step: TutorialStep;
  succeeded: boolean;
}

export type TutorialAction =
  | { type: 'START' }
  | { type: 'GESTURE'; gesture: ViewerGesture }
  | { type: 'NEXT' };

export function createInitialTutorialState(
  initialStep: 'welcome' | 'rotate' = 'welcome',
): TutorialState {
  return { step: initialStep, succeeded: false };
}

function stepMatchesGesture(step: TutorialStep, gesture: ViewerGesture): boolean {
  return (
    (step === 'rotate' && gesture === 'rotate') ||
    (step === 'pan' && gesture === 'pan') ||
    (step === 'zoom' && gesture === 'zoom')
  );
}

/** Pure state machine driving the interactive 3-step viewer walkthrough. */
export function tutorialReducer(
  state: TutorialState,
  action: TutorialAction,
): TutorialState {
  switch (action.type) {
    case 'START':
      return state.step === 'welcome' ? { step: 'rotate', succeeded: false } : state;

    case 'GESTURE':
      if (state.succeeded || !stepMatchesGesture(state.step, action.gesture)) {
        return state;
      }
      return { ...state, succeeded: true };

    case 'NEXT':
      if (state.step === 'rotate') {
        return { step: 'pan', succeeded: false };
      }
      if (state.step === 'pan') {
        return { step: 'zoom', succeeded: false };
      }
      if (state.step === 'zoom') {
        return { step: 'done', succeeded: false };
      }
      return state;
  }
}
