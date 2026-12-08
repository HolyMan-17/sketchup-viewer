// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/apiError';
import type { ApiClient } from '../lib/apiClient';
import { ApiProvider } from '../lib/api';
import type { ViewerGesture } from '../components/ModelViewer3D';
import { bytesToBase64, encryptModel } from '../lib/glbCrypto';
import { createAppQueryClient } from '../lib/queryClient';
import { PublicViewerPage } from './PublicViewerPage';

const viewerMock = vi.hoisted(() => ({
  resetCameraSpy: vi.fn(),
  zoomInSpy: vi.fn(),
  zoomOutSpy: vi.fn(),
  lastBuffer: null as ArrayBuffer | null,
  lastBackdrop: 'light' as 'dark' | 'light',
  lastTouchNavMode: 'rotate' as 'rotate' | 'pan',
  triggerInteraction: null as (() => void) | null,
  triggerGesture: null as ((gesture: 'rotate' | 'pan' | 'zoom') => void) | null,
}));

vi.mock('../components/ModelViewer3D', () => ({
  ModelViewer3D: forwardRef(function MockModelViewer3D(
    props: {
      buffer: ArrayBuffer;
      backdrop?: 'dark' | 'light';
      touchNavMode?: 'rotate' | 'pan';
      onFirstInteraction?: () => void;
      onGesture?: (gesture: ViewerGesture) => void;
      onModelReady?: () => void;
    },
    ref,
  ) {
    viewerMock.lastBuffer = props.buffer;
    viewerMock.lastBackdrop = props.backdrop ?? 'light';
    viewerMock.lastTouchNavMode = props.touchNavMode ?? 'rotate';
    viewerMock.triggerInteraction = props.onFirstInteraction ?? null;
    viewerMock.triggerGesture = props.onGesture ?? null;

    useImperativeHandle(ref, () => ({
      resetCamera: viewerMock.resetCameraSpy,
      zoomIn: viewerMock.zoomInSpy,
      zoomOut: viewerMock.zoomOutSpy,
    }));

    useEffect(() => {
      props.onModelReady?.();
    }, [props]);

    return (
      <div
        data-testid="mock-model-viewer"
        data-backdrop={props.backdrop ?? 'light'}
        data-touch-mode={props.touchNavMode ?? 'rotate'}
        data-byte-length={props.buffer.byteLength}
      />
    );
  }),
}));

function makeFakeGlb(): ArrayBuffer {
  const bytes = new Uint8Array(64);
  bytes[0] = 0x67;
  bytes[1] = 0x6c;
  bytes[2] = 0x54;
  bytes[3] = 0x46;
  bytes.fill(0x33, 4);
  return bytes.buffer;
}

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

function createFakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
  const notImplemented = () => Promise.reject(new Error('Not implemented in test'));
  return {
    listClients: notImplemented,
    getClient: notImplemented,
    createClient: notImplemented,
    updateClient: notImplemented,
    deleteClient: notImplemented,
    listQuotes: notImplemented,
    getQuote: notImplemented,
    initUpload: notImplemented,
    uploadEncryptedBlob: notImplemented,
    createQuote: notImplemented,
    updateQuote: notImplemented,
    replaceModel: notImplemented,
    extendLink: notImplemented,
    revokeLink: notImplemented,
    approveQuote: notImplemented,
    rejectQuote: notImplemented,
    deleteQuote: notImplemented,
    getPublicQuote: notImplemented,
    downloadEncryptedBlob: notImplemented,
    ...overrides,
  };
}

function renderPublicViewer(token: string, api: ApiClient) {
  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(
    [{ path: '/v/:token', element: <PublicViewerPage /> }],
    { initialEntries: [`/v/${token}`] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={api}>
        <RouterProvider router={router} />
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe('<PublicViewerPage />', () => {
  const originalMatchMedia = window.matchMedia;
  const originalFullscreenEnabled = Object.getOwnPropertyDescriptor(
    document,
    'fullscreenEnabled',
  );

  beforeEach(() => {
    viewerMock.resetCameraSpy.mockClear();
    viewerMock.zoomInSpy.mockClear();
    viewerMock.zoomOutSpy.mockClear();
    viewerMock.lastBuffer = null;
    viewerMock.lastBackdrop = 'light';
    viewerMock.lastTouchNavMode = 'rotate';
    viewerMock.triggerInteraction = null;
    viewerMock.triggerGesture = null;
    setDesktopViewport(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
    if (originalFullscreenEnabled) {
      Object.defineProperty(document, 'fullscreenEnabled', originalFullscreenEnabled);
    }
  });

  it('defaults to white studio backdrop, decrypts in memory, passes buffer to ModelViewer3D, and handles desktop shortcuts', async () => {
    const user = userEvent.setup();
    const rawKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const encKeyB64 = bytesToBase64(rawKey);
    const plainGlb = makeFakeGlb();
    const encrypted = await encryptModel(plainGlb, encKeyB64);

    const requestFullscreen = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
    HTMLElement.prototype.requestFullscreen = requestFullscreen;

    const api = createFakeApi({
      getPublicQuote: async () => ({
        title: 'Clóset Modular en Madera Oscura',
        clientName: 'Elena Vargas',
        quoteRef: 'LC-2026-041',
        notes: 'Acabado aceitado en madera oscura con tiradores cepillados.',
        expiresAt: Date.now() + 2 * 60 * 60 * 1000,
        downloadUrl: 'proto-blob://models/demo-closet.glb.enc',
        encKeyB64,
      }),
      downloadEncryptedBlob: async (_url, onProgress) => {
        onProgress?.(40);
        onProgress?.(100);
        return encrypted;
      },
    });

    renderPublicViewer('demo-active', api);

    const viewer = await screen.findByTestId('mock-model-viewer');
    expect(viewer).toHaveAttribute('data-byte-length', String(plainGlb.byteLength));
    expect(viewer).toHaveAttribute('data-backdrop', 'light');
    expect(new Uint8Array(viewerMock.lastBuffer!)).toEqual(new Uint8Array(plainGlb));

    expect(screen.getByText('Luis Carballo - Carpinteria')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Clóset Modular en Madera Oscura' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Elena Vargas')).toBeInTheDocument();
    expect(screen.getByText('LC-2026-041')).toBeInTheDocument();
    expect(
      screen.getByText('Acabado aceitado en madera oscura con tiradores cepillados.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Vence en /i)).toBeInTheDocument();

    // Keyboard shortcuts: R (reset), I (toggle info), F (fullscreen)
    fireEvent.keyDown(window, { key: 'r' });
    expect(viewerMock.resetCameraSpy).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'i' });
    expect(
      screen.queryByText('Acabado aceitado en madera oscura con tiradores cepillados.'),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'i' });
    expect(
      screen.getByText('Acabado aceitado en madera oscura con tiradores cepillados.'),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'f' });
    expect(requestFullscreen).toHaveBeenCalledTimes(1);

    // Light -> Dark studio backdrop toggle
    await user.click(screen.getByRole('button', { name: /Cambiar a estudio oscuro/i }));
    expect(screen.getByTestId('mock-model-viewer')).toHaveAttribute('data-backdrop', 'dark');

    // Strictly zero download/export or dimensions UI
    expect(
      screen.queryByRole('button', { name: /descargar|exportar|download|export/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /descargar|exportar|download|export/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/\b(dimensiones?|medidas?|dimensions?)\b/i)).not.toBeInTheDocument();
  });

  it('starts Project Info collapsed on mobile, keeps interactive tutorial until dismissed/completed, and hides unsupported fullscreen', async () => {
    const user = userEvent.setup();
    setDesktopViewport(false);
    Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true });

    const rawKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const encKeyB64 = bytesToBase64(rawKey);
    const plainGlb = makeFakeGlb();
    const encrypted = await encryptModel(plainGlb, encKeyB64);

    const api = createFakeApi({
      getPublicQuote: async () => ({
        title: 'Clóset Modular en Madera Oscura',
        clientName: 'Elena Vargas',
        quoteRef: null,
        notes: 'Oculto hasta tocar en móvil.',
        expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        downloadUrl: 'proto-blob://models/demo-closet.glb.enc',
        encKeyB64,
      }),
      downloadEncryptedBlob: async () => encrypted,
    });

    renderPublicViewer('demo-active', api);

    await screen.findByTestId('mock-model-viewer');

    // Collapsed on mobile: notes hidden initially
    expect(screen.queryByText('Oculto hasta tocar en móvil.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pantalla completa/i })).not.toBeInTheDocument();

    // Welcome dialog visible; passive interaction no longer hides tutorial
    expect(screen.getByRole('heading', { name: /Hola, Elena\./i })).toBeInTheDocument();
    act(() => {
      viewerMock.triggerInteraction?.();
    });
    expect(screen.getByRole('heading', { name: /Hola, Elena\./i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Comenzar guía' }));
    expect(screen.getByText('Paso 1 de 3')).toBeInTheDocument();

    // Mobile touch mode pill + zoom buttons render with >= 44px touch classes
    const rotateToggle = screen.getByRole('button', { name: 'Girar' });
    const panToggle = screen.getByRole('button', { name: 'Mover' });
    const zoomInBtn = screen.getByRole('button', { name: 'Acercar' });
    const zoomOutBtn = screen.getByRole('button', { name: 'Alejar' });
    expect(rotateToggle).toHaveAttribute('aria-pressed', 'true');
    expect(panToggle).toHaveAttribute('aria-pressed', 'false');
    expect(rotateToggle.className).toMatch(/\bmin-h-11\b/);
    expect(panToggle.className).toMatch(/\bmin-h-11\b/);
    expect(zoomInBtn.className).toMatch(/\bsize-11\b/);
    expect(zoomOutBtn.className).toMatch(/\bsize-11\b/);

    act(() => {
      viewerMock.triggerGesture?.('rotate');
    });
    expect(screen.getByText(/¡Muy bien!/i)).toBeInTheDocument();

    // Advance to Step 2 (Mover), switch to Mover mode, and complete pan gesture
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText('Paso 2 de 3')).toBeInTheDocument();
    await user.click(panToggle);
    expect(panToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mock-model-viewer')).toHaveAttribute('data-touch-mode', 'pan');
    act(() => {
      viewerMock.triggerGesture?.('pan');
    });
    expect(screen.getByText(/¡Muy bien!/i)).toBeInTheDocument();

    // Advance to Step 3 (Zoom), tap Acercar (+) -> zoomIn called + Step 3 succeeds
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText('Paso 3 de 3')).toBeInTheDocument();
    expect(screen.getByTestId('mock-model-viewer')).toHaveAttribute('data-touch-mode', 'rotate');
    await user.click(zoomInBtn);
    expect(viewerMock.zoomInSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/¡Muy bien!/i)).toBeInTheDocument();

    await user.click(zoomOutBtn);
    expect(viewerMock.zoomOutSpy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Cerrar guía' }));
    expect(screen.queryByTestId('viewer-tutorial')).not.toBeInTheDocument();

    // Reopening tutorial via ? resets touch mode back to 'Girar' for Paso 1
    await user.click(panToggle);
    expect(panToggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Mostrar guía de navegación' }));
    expect(screen.getByText('Paso 1 de 3')).toBeInTheDocument();
    expect(rotateToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mock-model-viewer')).toHaveAttribute('data-touch-mode', 'rotate');
    await user.click(screen.getByRole('button', { name: 'Cerrar guía' }));

    // Tap info pill to expand notes
    await user.click(screen.getByRole('button', { name: /Clóset Modular en Madera Oscura/i }));
    expect(screen.getByText('Oculto hasta tocar en móvil.')).toBeInTheDocument();
  });

  it('renders LinkUnavailableView with +58414666703 WhatsApp CTA for 410/404 and flips when expired live', async () => {
    const downloadSpy = vi.fn();
    const expiredApi = createFakeApi({
      getPublicQuote: async () => {
        throw new ApiError(410, 'LINK_UNAVAILABLE', 'Vencido', 'expired');
      },
      downloadEncryptedBlob: downloadSpy,
    });

    renderPublicViewer('demo-expired', expiredApi);
    expect(
      await screen.findByRole('heading', { name: 'Esta vista previa ha vencido.' }),
    ).toBeInTheDocument();
    const waLink = screen.getByRole('link', { name: /Escribir al taller por WhatsApp/i });
    expect(waLink.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/58414666703\?text=/);
    expect(downloadSpy).not.toHaveBeenCalled();

    // Live expiration while viewer is open
    cleanup();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const now = 1_760_000_000_000;
    vi.setSystemTime(now);

    const rawKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const encKeyB64 = bytesToBase64(rawKey);
    const encrypted = await encryptModel(makeFakeGlb(), encKeyB64);

    const soonExpiringApi = createFakeApi({
      getPublicQuote: async () => ({
        title: 'Clóset por Vencer',
        clientName: 'Elena Vargas',
        quoteRef: null,
        notes: null,
        expiresAt: now + 10_000,
        downloadUrl: 'proto-blob://models/soon.glb.enc',
        encKeyB64,
      }),
      downloadEncryptedBlob: async () => encrypted,
    });

    renderPublicViewer('demo-soon', soonExpiringApi);
    await waitFor(() => {
      expect(screen.getByText('Clóset por Vencer')).toBeInTheDocument();
    });

    act(() => {
      vi.advanceTimersByTime(16_000);
    });

    expect(
      screen.getByRole('heading', { name: 'Esta vista previa ha vencido.' }),
    ).toBeInTheDocument();
  });
});
