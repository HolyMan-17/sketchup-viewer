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
import { bytesToBase64, encryptModel } from '../lib/glbCrypto';
import { createAppQueryClient } from '../lib/queryClient';
import { PublicViewerPage } from './PublicViewerPage';

const viewerMock = vi.hoisted(() => ({
  resetCameraSpy: vi.fn(),
  lastBuffer: null as ArrayBuffer | null,
  lastBackdrop: 'dark' as 'dark' | 'light',
  triggerInteraction: null as (() => void) | null,
}));

vi.mock('../components/ModelViewer3D', () => ({
  ModelViewer3D: forwardRef(function MockModelViewer3D(
    props: {
      buffer: ArrayBuffer;
      backdrop?: 'dark' | 'light';
      onFirstInteraction?: () => void;
      onModelReady?: () => void;
    },
    ref,
  ) {
    viewerMock.lastBuffer = props.buffer;
    viewerMock.lastBackdrop = props.backdrop ?? 'dark';
    viewerMock.triggerInteraction = props.onFirstInteraction ?? null;

    useImperativeHandle(ref, () => ({
      resetCamera: viewerMock.resetCameraSpy,
    }));

    useEffect(() => {
      props.onModelReady?.();
    }, [props]);

    return (
      <div
        data-testid="mock-model-viewer"
        data-backdrop={props.backdrop ?? 'dark'}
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
    viewerMock.lastBuffer = null;
    viewerMock.lastBackdrop = 'dark';
    viewerMock.triggerInteraction = null;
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

  it('downloads encrypted bytes, decrypts in memory, passes buffer to ModelViewer3D, and handles desktop shortcuts', async () => {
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

    // Light/Dark backdrop toggle
    await user.click(screen.getByRole('button', { name: /Cambiar a estudio claro/i }));
    expect(screen.getByTestId('mock-model-viewer')).toHaveAttribute('data-backdrop', 'light');

    // Strictly zero download/export or dimensions UI
    expect(
      screen.queryByRole('button', { name: /descargar|exportar|download|export/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /descargar|exportar|download|export/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/\b(dimensiones?|medidas?|dimensions?)\b/i)).not.toBeInTheDocument();
  });

  it('starts Project Info collapsed on mobile, dismisses gesture hint on interaction, and hides unsupported fullscreen', async () => {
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

    // Gesture hint visible until first interaction
    expect(screen.getByText(/Arrastra para rotar/i)).toBeInTheDocument();
    act(() => {
      viewerMock.triggerInteraction?.();
    });
    expect(screen.queryByText(/Arrastra para rotar/i)).not.toBeInTheDocument();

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
