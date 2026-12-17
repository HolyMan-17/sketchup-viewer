// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HeroToolsCallbacks, HeroToolsHandle } from '../three/heroToolsRuntime';

const runtimeState = vi.hoisted(() => ({
  mountSpy: vi.fn(),
  disposeSpy: vi.fn(),
  callbacks: null as HeroToolsCallbacks | null,
  shouldThrowOnMount: false,
}));

vi.mock('../three/heroToolsRuntime', () => ({
  mountHeroToolsRuntime: (container: HTMLElement, callbacks: HeroToolsCallbacks): HeroToolsHandle => {
    runtimeState.mountSpy(container, callbacks);
    if (runtimeState.shouldThrowOnMount) {
      throw new Error('WebGL no disponible');
    }
    runtimeState.callbacks = callbacks;
    return {
      dispose: runtimeState.disposeSpy,
    };
  },
}));

import { HeroToolsBanner } from './HeroToolsBanner';

describe('HeroToolsBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtimeState.callbacks = null;
    runtimeState.shouldThrowOnMount = false;
  });

  it('shows loading state until ready, omits viewer HUD controls, and disposes on unmount', () => {
    const { unmount } = render(<HeroToolsBanner />);

    expect(
      screen.getByRole('region', { name: /Exhibición 3D del banco de carpintería/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Cargando banco de taller 3D...')).toBeInTheDocument();

    act(() => {
      runtimeState.callbacks?.onReady();
    });

    expect(screen.queryByText('Cargando banco de taller 3D...')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(/Arrastra para girar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Banco de taller/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Oficio · Detalle real/i)).not.toBeInTheDocument();

    unmount();
    expect(runtimeState.disposeSpy).toHaveBeenCalledTimes(1);
  });

  it('renders graceful woodworking fallback if WebGL initialization fails', () => {
    runtimeState.shouldThrowOnMount = true;
    render(<HeroToolsBanner />);

    expect(screen.getByText(/Banco de carpintería/i)).toBeInTheDocument();
    expect(screen.queryByText('Cargando banco de taller 3D...')).not.toBeInTheDocument();
  });
});
