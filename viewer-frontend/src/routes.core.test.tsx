// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from './lib/api';
import { createMockApiClient } from './lib/mockApiClient';
import type { BlobStore } from './lib/protoStorage';
import { createAppQueryClient } from './lib/queryClient';
import { routes } from './routes';

const clerkSpy = vi.fn();

vi.mock('@clerk/react', () => ({
  ClerkProvider: () => {
    clerkSpy('ClerkProvider');
    throw new Error('ClerkProvider must not mount on public or prototype routes');
  },
  SignIn: () => {
    clerkSpy('SignIn');
    throw new Error('SignIn must not mount on public or prototype routes');
  },
  useAuth: () => {
    clerkSpy('useAuth');
    throw new Error('useAuth must not be called on public or prototype routes');
  },
}));

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

function createMemoryBlobStore(): BlobStore {
  const map = new Map<string, ArrayBuffer>();
  return {
    put: async (key, bytes) => {
      map.set(key, bytes.slice(0));
    },
    get: async (key) => map.get(key) ?? null,
    delete: async (key) => {
      map.delete(key);
    },
  };
}

function makeFakeGlbFile(name = 'closet.glb'): File {
  const bytes = new Uint8Array(64);
  bytes[0] = 0x67;
  bytes[1] = 0x6c;
  bytes[2] = 0x54;
  bytes[3] = 0x46;
  bytes.fill(0x2a, 4);
  return new File([bytes], name, { type: 'model/gltf-binary' });
}

function renderRoute(initialPath: string, apiClient = createMockApiClient({
  storage: createMemoryStorage(),
  blobStore: createMemoryBlobStore(),
  clock: () => Date.now(),
})) {
  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });

  return render(
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={apiClient}>
        <RouterProvider router={router} />
      </ApiProvider>
    </QueryClientProvider>,
  );
}

describe('application routes and Clerk isolation', () => {
  beforeEach(() => {
    clerkSpy.mockClear();
  });

  it('renders clean Spanish home hero, single highlighted Acceso al taller CTA, and 3D banner without touching Clerk', async () => {
    renderRoute('/');

    expect(
      await screen.findByRole('heading', {
        name: /Muebles,\s*visualizados\s*antes de fabricarlos\./i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: /Exhibición 3D del banco de carpintería/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Acceso al taller/i })).toHaveLength(1);
    expect(screen.queryByText(/Recibiste un enlace/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/01 · Enlace privado/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Acceso temporal cifrado/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Carpintería a medida · 3D cifrado en navegador/i),
    ).not.toBeInTheDocument();
    expect(clerkSpy).not.toHaveBeenCalled();
  });

  it('renders unavailable state for unknown public tokens without touching Clerk', async () => {
    renderRoute('/v/nope');
    expect(
      await screen.findByRole('heading', { name: 'No encontramos este enlace.' }),
    ).toBeInTheDocument();
    expect(clerkSpy).not.toHaveBeenCalled();
  });

  it('starts /admin/quotes empty, registers a client inline, creates a quote with .glb, filters, and updates /admin/clients', async () => {
    const user = userEvent.setup();
    const apiClient = createMockApiClient({
      storage: createMemoryStorage(),
      blobStore: createMemoryBlobStore(),
      clock: () => Date.now(),
    });
    renderRoute('/admin/quotes', apiClient);

    expect(await screen.findByRole('heading', { name: 'Presupuestos' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Aún no hay presupuestos' })).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /Nuevo presupuesto/i })[0]!);
    await user.click(screen.getByRole('button', { name: /\+ Nuevo cliente/i }));
    await user.type(screen.getByLabelText(/Nombre del nuevo cliente/i), 'Elena Vargas');
    await user.click(screen.getByRole('button', { name: 'Guardar cliente' }));

    await user.type(screen.getByLabelText(/Título del proyecto/i), 'Clóset Modular en Madera Oscura');
    await user.type(screen.getByLabelText(/Notas para el cliente/i), 'Acabado mate oscuro');
    await user.upload(screen.getByLabelText(/Modelo 3D/i), makeFakeGlbFile());
    expect(await screen.findByText('closet.glb')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Crear presupuesto' }));

    expect(await screen.findByText('Clóset Modular en Madera Oscura')).toBeInTheDocument();
    expect(screen.getByText('Elena Vargas')).toBeInTheDocument();
    expect(screen.getByText('Pendiente')).toBeInTheDocument();
    expect(screen.getByText('ENLACE ACTIVO')).toBeInTheDocument();
    const shareLink = screen.getByRole('link', { name: /\/v\//i });
    const href = shareLink.getAttribute('href')!;
    expect(href).toMatch(/^\/v\//);

    await user.click(screen.getByRole('button', { name: 'Aprobados' }));
    expect(screen.queryByText('Clóset Modular en Madera Oscura')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pendientes' }));
    expect(screen.getByText('Clóset Modular en Madera Oscura')).toBeInTheDocument();

    cleanup();
    renderRoute('/admin/clients', apiClient);
    expect(await screen.findByRole('heading', { name: 'Clientes' })).toBeInTheDocument();
    expect(await screen.findByText('Elena Vargas')).toBeInTheDocument();
    expect(clerkSpy).not.toHaveBeenCalled();
  });

  it('rejects a non-GLB file in CreateQuoteForm with a Spanish validation message', async () => {
    const user = userEvent.setup();
    renderRoute('/admin/quotes');

    expect(await screen.findByRole('heading', { name: 'Aún no hay presupuestos' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Nuevo presupuesto/i })[0]!);

    const badFile = new File([new Uint8Array([1, 2, 3, 4, 5])], 'nota.glb', {
      type: 'application/octet-stream',
    });
    await user.upload(screen.getByLabelText(/Modelo 3D/i), badFile);

    expect(
      await screen.findByText('El archivo seleccionado no es un modelo .glb válido.'),
    ).toBeInTheDocument();
    expect(clerkSpy).not.toHaveBeenCalled();
  });

  it('navigates from a newly created quote link to /v/:token with metadata, expiry pill, zero downloads/dimensions, and zero Clerk calls', async () => {
    const apiClient = createMockApiClient({
      storage: createMemoryStorage(),
      blobStore: createMemoryBlobStore(),
      clock: () => Date.now(),
    });
    const client = await apiClient.createClient({ name: 'Elena Vargas', phone: null, notes: null });
    const init = await apiClient.initUpload(64);
    await apiClient.uploadEncryptedBlob(init.uploadUrl, new ArrayBuffer(64));
    const quote = await apiClient.createQuote({
      clientId: client.id,
      clientName: null,
      title: 'Clóset Modular en Madera Oscura',
      quoteRef: null,
      notes: 'Con tiradores cepillados',
      internalNotes: null,
      r2Key: init.r2Key,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });

    renderRoute(`/v/${quote.shareToken}`, apiClient);

    expect(
      await screen.findByRole('heading', { name: 'Clóset Modular en Madera Oscura' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Elena Vargas')).toBeInTheDocument();
    expect(screen.getByText(/^Vence en /i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /descargar|exportar|download|export/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /descargar|exportar|download|export/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/\b(dimensiones?|medidas?|dimensions?)\b/i)).not.toBeInTheDocument();
    expect(clerkSpy).not.toHaveBeenCalled();
  });
});
