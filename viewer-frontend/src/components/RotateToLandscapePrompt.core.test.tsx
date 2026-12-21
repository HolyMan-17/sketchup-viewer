// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../lib/apiClient';
import { ApiProvider } from '../lib/api';
import { bytesToBase64, encryptModel } from '../lib/glbCrypto';
import { createAppQueryClient } from '../lib/queryClient';
import { PublicViewerPage } from '../pages/PublicViewerPage';

vi.mock('./ModelViewer3D', () => ({
  ModelViewer3D: forwardRef(function MockModelViewer3D(
    props: { onModelReady?: () => void },
    ref,
  ) {
    useImperativeHandle(ref, () => ({
      resetCamera: vi.fn(),
      zoomIn: vi.fn(),
      zoomOut: vi.fn(),
      focusEntity: vi.fn(),
      setCameraView: vi.fn(),
    }));
    useEffect(() => {
      props.onModelReady?.();
    }, [props]);
    return <div data-testid="mock-model-viewer" />;
  }),
}));

function makeFakeGlb(): ArrayBuffer {
  const bytes = new Uint8Array(64);
  bytes[0] = 0x67;
  bytes[1] = 0x6c;
  bytes[2] = 0x54;
  bytes[3] = 0x46;
  return bytes.buffer;
}

function createPortraitMediaController(initialPortrait: boolean) {
  let portrait = initialPortrait;
  const listeners = new Map<string, Set<(event: MediaQueryListEvent) => void>>();

  const getMatches = (query: string) => {
    if (query.includes('orientation: portrait')) return portrait;
    if (query.includes('max-height: 520px')) return !portrait;
    if (query.includes('min-width: 768px')) return false;
    return false;
  };

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      get matches() {
        return getMatches(query);
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
        if (!listeners.has(query)) listeners.set(query, new Set());
        listeners.get(query)!.add(cb);
      },
      removeEventListener: (_type: string, cb: (event: MediaQueryListEvent) => void) => {
        listeners.get(query)?.delete(cb);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });

  return {
    setPortrait(next: boolean) {
      portrait = next;
      for (const [query, cbs] of listeners.entries()) {
        const event = { matches: getMatches(query), media: query } as MediaQueryListEvent;
        cbs.forEach((cb) => cb(event));
      }
    },
  };
}

async function createQuoteApi(): Promise<ApiClient> {
  const rawKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const encKeyB64 = bytesToBase64(rawKey);
  const encrypted = await encryptModel(makeFakeGlb(), encKeyB64);
  const notImplemented = () => Promise.reject(new Error('Not implemented'));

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
    getPublicQuote: async () => ({
      title: 'Vestier Modular',
      clientName: 'Alberto',
      quoteRef: null,
      notes: null,
      expiresAt: Date.now() + 60 * 60 * 1000,
      downloadUrl: 'proto-blob://models/vestier.glb.enc',
      encKeyB64,
    }),
    downloadEncryptedBlob: async () => encrypted,
  };
}

function renderViewer(api: ApiClient) {
  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(
    [{ path: '/v/:token', element: <PublicViewerPage /> }],
    { initialEntries: ['/v/demo-token'] },
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={api}>
        <RouterProvider router={router} />
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe('<RotateToLandscapePrompt /> integration', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  });

  it('shows on initial portrait mobile entry, auto-dismisses when rotated to landscape, and never reappears', async () => {
    const media = createPortraitMediaController(true);
    const api = await createQuoteApi();
    renderViewer(api);

    await screen.findByTestId('mock-model-viewer');

    // Prompt is visible and tutorial waits behind it
    expect(screen.getByTestId('rotate-landscape-prompt')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gira tu teléfono' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Hola, Alberto\./i })).not.toBeInTheDocument();

    // Rotate to landscape -> prompt auto-dismisses and tutorial opens
    act(() => {
      media.setPortrait(false);
    });
    expect(screen.queryByTestId('rotate-landscape-prompt')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Hola, Alberto\./i })).toBeInTheDocument();

    // Rotate back to portrait -> does NOT reappear in the same session
    act(() => {
      media.setPortrait(true);
    });
    expect(screen.queryByTestId('rotate-landscape-prompt')).not.toBeInTheDocument();
  });

  it('can be skipped to continue in portrait and does not show if user joins in landscape', async () => {
    const user = userEvent.setup();
    createPortraitMediaController(true);
    const api = await createQuoteApi();
    renderViewer(api);

    await screen.findByTestId('mock-model-viewer');
    expect(screen.getByTestId('rotate-landscape-prompt')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continuar en vertical' }));
    expect(screen.queryByTestId('rotate-landscape-prompt')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Hola, Alberto\./i })).toBeInTheDocument();

    // Fresh mount in landscape -> never shown
    cleanup();
    createPortraitMediaController(false);
    renderViewer(api);
    await screen.findByTestId('mock-model-viewer');
    expect(screen.queryByTestId('rotate-landscape-prompt')).not.toBeInTheDocument();
  });
});
