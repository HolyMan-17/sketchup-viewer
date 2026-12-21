// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ViewerTutorial } from './ViewerTutorial';

function setDesktopViewport(isDesktop: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('768px') ? isDesktop : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

describe('<ViewerTutorial />', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  });

  it('shows interactive welcome dialog greeting the client with project title and dismisses on skip', async () => {
    const user = userEvent.setup();
    setDesktopViewport(true);
    const onDismiss = vi.fn();

    render(
      <ViewerTutorial
        backdrop="light"
        clientName="Elena Vargas"
        title="Clóset Modular"
        lastGesture={null}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Hola, Elena\./i })).toBeInTheDocument();
    expect(screen.getByText('Clóset Modular')).toBeInTheDocument();
    expect(screen.getByText('Girar')).toBeInTheDocument();
    expect(screen.getByText('Mover')).toBeInTheDocument();
    expect(screen.getByText('Acercar')).toBeInTheDocument();

    const startBtn = screen.getByRole('button', { name: 'Comenzar guía' });
    const skipBtn = screen.getByRole('button', { name: 'Explorar por mi cuenta' });
    expect(startBtn.className).toMatch(/\bmin-h-11\b/);
    expect(skipBtn.className).toMatch(/\bmin-h-11\b/);

    await user.click(skipBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('advances steps only on matching gestures, auto-advances to done, and auto-dismisses', () => {
    vi.useFakeTimers();
    setDesktopViewport(true);
    const onDismiss = vi.fn();
    const onStepChange = vi.fn();

    const { rerender } = render(
      <ViewerTutorial
        backdrop="dark"
        clientName="Elena Vargas"
        title="Clóset Modular"
        lastGesture={null}
        onStepChange={onStepChange}
        onDismiss={onDismiss}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Comenzar guía' }));
    expect(onStepChange).toHaveBeenCalledWith('rotate');

    expect(screen.getByTestId('viewer-tutorial')).toHaveAttribute('data-tutorial-mode', 'desktop');
    expect(screen.getByTestId('tutorial-desktop-mouse')).toBeInTheDocument();
    expect(screen.getByText('Paso 1 de 4')).toBeInTheDocument();
    expect(screen.getByText(/clic izquierdo/i)).toBeInTheDocument();

    // Mismatched gesture ignored during rotate step
    rerender(
      <ViewerTutorial
        backdrop="dark"
        clientName="Elena Vargas"
        title="Clóset Modular"
        lastGesture={{ gesture: 'zoom', id: 1 }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.queryByText(/¡Muy bien!/i)).not.toBeInTheDocument();
    expect(screen.getByText('Paso 1 de 4')).toBeInTheDocument();

    // Matching rotate gesture shows success and auto-advances after 900ms
    rerender(
      <ViewerTutorial
        backdrop="dark"
        clientName="Elena Vargas"
        title="Clóset Modular"
        lastGesture={{ gesture: 'rotate', id: 2 }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/¡Muy bien!/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByText('Paso 2 de 4')).toBeInTheDocument();
    expect(screen.getByText(/clic derecho/i)).toBeInTheDocument();

    // Siguiente button skips to step 3 (zoom)
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText('Paso 3 de 4')).toBeInTheDocument();
    expect(screen.getByText(/rueda del ratón/i)).toBeInTheDocument();

    // Bug-to-Test regression: desktop zoom wheel indicator uses unidirectional roll, arrows stay static
    const wheelIndicator = screen.getByTestId('tutorial-wheel-indicator');
    const wheelArrows = screen.getByTestId('tutorial-wheel-arrows');
    expect(wheelIndicator.getAttribute('class') ?? '').toContain('animate-tut-wheel-roll');
    expect(wheelArrows.getAttribute('class') ?? '').not.toMatch(/animate-/);
    for (const child of Array.from(wheelArrows.querySelectorAll('*'))) {
      expect(child.getAttribute('class') ?? '').not.toMatch(/animate-/);
    }

    // Complete zoom -> done -> auto-dismisses after 3.5s
    rerender(
      <ViewerTutorial
        backdrop="dark"
        clientName="Elena Vargas"
        title="Clóset Modular"
        lastGesture={{ gesture: 'zoom', id: 3 }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/¡Muy bien!/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByText('Paso 4 de 4')).toBeInTheDocument();
    expect(screen.getByText(/3\/4, Frente, Atrás/i)).toBeInTheDocument();

    // Complete views -> done -> auto-dismisses after 3.5s
    rerender(
      <ViewerTutorial
        backdrop="dark"
        clientName="Elena Vargas"
        title="Clóset Modular"
        lastGesture={{ gesture: 'zoom', id: 3 }}
        lastTutorialEvent={{ type: 'view', id: 1 }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/¡Muy bien!/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByText(/¡Listo! Ya puedes explorar tu proyecto\./i)).toBeInTheDocument();
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(3500);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders mobile instructions explicitly mentioning «Girar» and «Mover» buttons, adapts copy to touchNavMode, calls onStepChange, size-11 close button, and Escape key', async () => {
    const user = userEvent.setup();
    setDesktopViewport(false);
    const onDismiss = vi.fn();
    const onStepChange = vi.fn();

    const { rerender } = render(
      <ViewerTutorial
        backdrop="light"
        clientName="  "
        title="Credenza Nogal"
        initialStep="rotate"
        touchNavMode="rotate"
        lastGesture={null}
        onStepChange={onStepChange}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByTestId('viewer-tutorial')).toHaveAttribute('data-tutorial-mode', 'mobile');
    expect(screen.getByTestId('tutorial-mobile-touch')).toBeInTheDocument();
    expect(screen.getByText('Paso 1 de 4')).toBeInTheDocument();
    expect(screen.getByText(/botón «Girar»/i)).toBeInTheDocument();

    // Step 2: explicitly tells the user to pick the «Mover» button below
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(onStepChange).toHaveBeenCalledWith('pan');
    expect(screen.getByText(/Elige el botón «Mover» abajo/i)).toBeInTheDocument();

    // Switching touchNavMode to 'pan' updates copy immediately while still referencing «Mover»
    rerender(
      <ViewerTutorial
        backdrop="light"
        clientName="  "
        title="Credenza Nogal"
        initialStep="rotate"
        touchNavMode="pan"
        lastGesture={null}
        onStepChange={onStepChange}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/Con el botón «Mover» elegido abajo/i)).toBeInTheDocument();

    // Step 3: mobile zoom mentions pinch + buttons
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(onStepChange).toHaveBeenCalledWith('zoom');
    expect(screen.getByText(/Pellizca con dos dedos o usa los botones \+ y −/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(onStepChange).toHaveBeenCalledWith('views');
    expect(screen.getByText('Paso 4 de 4')).toBeInTheDocument();
    expect(screen.getByText(/3\/4, Frente, Atrás/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Terminar' })).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: 'Cerrar guía' });
    expect(closeBtn.className).toMatch(/\bsize-11\b/);
    await user.click(closeBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it('adds a 5th module-switching step when hasMultipleModules is true on desktop and mobile', async () => {
    const user = userEvent.setup();
    setDesktopViewport(false);
    const onDismiss = vi.fn();
    const onStepChange = vi.fn();

    render(
      <ViewerTutorial
        backdrop="light"
        clientName="Alberto"
        title="Vestier"
        hasMultipleModules={true}
        lastGesture={null}
        onStepChange={onStepChange}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByText(/5 pasos/i)).toBeInTheDocument();
    expect(screen.getByText('Módulos')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Comenzar guía' }));
    expect(screen.getByText('Paso 1 de 5')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Siguiente' })); // pan
    await user.click(screen.getByRole('button', { name: 'Siguiente' })); // zoom
    await user.click(screen.getByRole('button', { name: 'Siguiente' })); // views
    expect(screen.getByText('Paso 4 de 5')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Siguiente' })); // modules
    expect(onStepChange).toHaveBeenCalledWith('modules');
    expect(screen.getByText('Paso 5 de 5')).toBeInTheDocument();
    expect(screen.getByText(/Módulo 1/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Terminar' })).toBeInTheDocument();
  });
});
