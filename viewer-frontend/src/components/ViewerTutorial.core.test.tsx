// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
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
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  });

  it('renders the desktop mouse animation tutorial on desktop viewports, meets 44x44px touch target, and dismisses on click', async () => {
    const user = userEvent.setup();
    setDesktopViewport(true);
    const onDismiss = vi.fn();

    render(<ViewerTutorial backdrop="dark" onDismiss={onDismiss} />);

    const container = screen.getByTestId('viewer-tutorial');
    expect(container).toHaveAttribute('data-tutorial-mode', 'desktop');
    expect(screen.getByText(/Arrastra para rotar/i)).toBeInTheDocument();
    expect(screen.getByText(/Rueda para acercar/i)).toBeInTheDocument();
    expect(screen.getByText(/Clic derecho para mover/i)).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-desktop-mouse')).toBeInTheDocument();
    expect(screen.queryByTestId('tutorial-mobile-touch')).not.toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /Entendido|Cerrar guía/i });
    expect(closeBtn.className).toMatch(/\bsize-11\b/);
    await user.click(closeBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders the mobile touch & pinch animation tutorial on mobile viewports', async () => {
    const user = userEvent.setup();
    setDesktopViewport(false);
    const onDismiss = vi.fn();

    render(<ViewerTutorial backdrop="light" onDismiss={onDismiss} />);

    const container = screen.getByTestId('viewer-tutorial');
    expect(container).toHaveAttribute('data-tutorial-mode', 'mobile');
    expect(screen.getByText(/Arrastra para rotar/i)).toBeInTheDocument();
    expect(screen.getByText(/Pellizca para acercar/i)).toBeInTheDocument();
    expect(screen.getByText(/Dos dedos para mover/i)).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-mobile-touch')).toBeInTheDocument();
    expect(screen.queryByTestId('tutorial-desktop-mouse')).not.toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /Entendido|Cerrar guía/i });
    expect(closeBtn.className).toMatch(/\bsize-11\b/);
    await user.click(closeBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
