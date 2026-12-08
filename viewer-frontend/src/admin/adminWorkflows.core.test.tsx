// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { forwardRef, useImperativeHandle } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../lib/api';
import { createMockApiClient } from '../lib/mockApiClient';
import type { BlobStore } from '../lib/protoStorage';
import { createAppQueryClient } from '../lib/queryClient';
import { routes } from '../routes';

vi.mock('../components/ModelViewer3D', () => ({
  ModelViewer3D: forwardRef(function MockModelViewer3D(
    props: { buffer: ArrayBuffer; backdrop?: 'dark' | 'light' },
    ref,
  ) {
    useImperativeHandle(ref, () => ({ resetCamera: vi.fn() }));
    return (
      <div
        data-testid="live-preview-3d"
        data-byte-length={props.buffer.byteLength}
        data-backdrop={props.backdrop ?? 'dark'}
      />
    );
  }),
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

function makeGlbFile(name = 'mueble.glb', size = 128): File {
  const bytes = new Uint8Array(size);
  bytes[0] = 0x67;
  bytes[1] = 0x6c;
  bytes[2] = 0x54;
  bytes[3] = 0x46;
  bytes.fill(0x21, 4);
  return new File([bytes], name, { type: 'model/gltf-binary' });
}

function renderAdminApp(initialPath: string, apiClient = createMockApiClient({
  storage: createMemoryStorage(),
  blobStore: createMemoryBlobStore(),
  clock: () => Date.now(),
})) {
  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });

  const view = render(
    <QueryClientProvider client={queryClient}>
      <ApiProvider client={apiClient}>
        <RouterProvider router={router} />
      </ApiProvider>
    </QueryClientProvider>,
  );

  return { ...view, apiClient };
}

describe('Admin UI workflows (Step 4)', () => {
  afterEach(() => {
    cleanup();
  });

  it('creates a quote with inline new client (phone & notes), live 3D preview, >20 MiB warning, and WhatsApp share', async () => {
    const user = userEvent.setup();
    renderAdminApp('/admin/quotes');

    expect(await screen.findByRole('heading', { name: 'Presupuestos' })).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Nuevo presupuesto/i })[0]!);

    // Inline "+ Nuevo cliente" inside CreateQuoteForm
    await user.click(screen.getByRole('button', { name: /\+ Nuevo cliente/i }));
    await user.type(screen.getByLabelText(/Nombre del nuevo cliente/i), 'Carlos Méndez');
    await user.type(screen.getByLabelText(/Teléfono \(WhatsApp\)/i), '+58 414-555-0199');
    await user.type(screen.getByLabelText(/Notas del cliente/i), 'Prefiere roble oscuro');
    await user.click(screen.getByRole('button', { name: 'Guardar cliente' }));

    expect(await screen.findByDisplayValue('Carlos Méndez')).toBeInTheDocument();

    // Fill quote details
    await user.type(screen.getByLabelText(/Título del proyecto/i), 'Cocina Integral en Roble');
    await user.type(screen.getByLabelText(/Referencia/i), 'LC-2026-101');
    await user.type(screen.getByLabelText(/Notas para el cliente/i), 'Herrajes cierre suave');
    await user.type(screen.getByLabelText(/Notas internas/i), 'Margen especial 15%');

    // Select 48 horas preset
    await user.click(screen.getByRole('button', { name: '48 horas' }));

    // Upload >20 MiB valid GLB to verify warning + live 3D preview
    const largeGlb = makeGlbFile('cocina-grande.glb', 21 * 1024 * 1024);
    const fileInput = screen.getByLabelText(/Modelo 3D/i);
    fireEvent.change(fileInput, { target: { files: [largeGlb] } });

    expect(await screen.findByText(/Archivo grande/i)).toBeInTheDocument();
    expect(await screen.findByTestId('live-preview-3d')).toHaveAttribute(
      'data-byte-length',
      String(21 * 1024 * 1024),
    );

    await user.click(screen.getByRole('button', { name: 'Crear presupuesto' }));

    expect(await screen.findByText('Cocina Integral en Roble')).toBeInTheDocument();
    expect(screen.getByText('LC-2026-101')).toBeInTheDocument();

    // Open QuoteDetailModal and verify it portals directly into document.body (outside .animate-rise)
    await user.click(screen.getByRole('button', { name: /Gestionar/i }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.closest('.animate-rise')).toBe(dialog);
    expect(dialog.parentElement?.parentElement).toBe(document.body);

    const waLink = within(dialog).getByRole('link', { name: /Enviar por WhatsApp/i });
    expect(waLink).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\/584145550199\?text=/));
  });

  it('manages full quote lifecycle in QuoteDetailModal: edit metadata, replace .glb keeping token, revoke/extend link, approve, and reject', async () => {
    const user = userEvent.setup();
    const apiClient = createMockApiClient({
      storage: createMemoryStorage(),
      blobStore: createMemoryBlobStore(),
      clock: () => Date.now(),
    });

    const client = await apiClient.createClient({
      name: 'Sofía Rojas',
      phone: '+58 412 000 1122',
      notes: null,
    });
    const init = await apiClient.initUpload(128);
    await apiClient.uploadEncryptedBlob(init.uploadUrl, new ArrayBuffer(128));
    const quote = await apiClient.createQuote({
      clientId: client.id,
      title: 'Biblioteca Nogal',
      quoteRef: 'LC-2026-200',
      notes: 'Notas iniciales',
      internalNotes: 'Costo base',
      r2Key: init.r2Key,
      expiresAt: Date.now() + 48 * 60 * 60 * 1000,
    });

    renderAdminApp('/admin/quotes', apiClient);

    expect(await screen.findByText('Biblioteca Nogal')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Gestionar/i }));
    const dialog = await screen.findByRole('dialog');

    // 1. Edit metadata
    const titleInput = within(dialog).getByLabelText(/Título del proyecto/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Biblioteca Nogal v2');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(dialog).findByText(/Cambios guardados/i)).toBeInTheDocument();

    // 2. Replace .glb and confirm token stays identical
    const newGlb = makeGlbFile('biblioteca-v2.glb', 256);
    const replaceInput = within(dialog).getByLabelText(/Reemplazar modelo 3D/i);
    fireEvent.change(replaceInput, { target: { files: [newGlb] } });
    const uploadNewBtn = await within(dialog).findByRole('button', { name: /Subir nuevo modelo/i });
    await user.click(uploadNewBtn);
    expect(await within(dialog).findByText(/Modelo 3D actualizado/i)).toBeInTheDocument();
    const updatedQuote = await apiClient.getQuote(quote.id);
    expect(updatedQuote.shareToken).toBe(quote.shareToken);

    // 3. Revoke then re-open/extend link
    await user.click(within(dialog).getByRole('button', { name: /Revocar enlace/i }));
    expect(await within(dialog).findByText('ENLACE REVOCADO')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Extender \/ reabrir/i }));
    expect(await within(dialog).findByText('ENLACE ACTIVO')).toBeInTheDocument();

    // 4. Approve quote -> retained badge visible
    await user.click(within(dialog).getByRole('button', { name: /Aprobar presupuesto/i }));
    expect(await within(dialog).findByText(/Modelo conservado/i)).toBeInTheDocument();

    // 5. Reject quote with confirmation -> status Rejected & model purged
    await user.click(within(dialog).getByRole('button', { name: /Rechazar presupuesto/i }));
    await user.click(within(dialog).getByRole('button', { name: /Confirmar rechazo/i }));
    expect(await within(dialog).findByText(/Modelo eliminado/i)).toBeInTheDocument();

    const rejected = await apiClient.getQuote(quote.id);
    expect(rejected.status).toBe('rejected');
    expect(rejected.hasModel).toBe(false);
  });

  it('supports client CRUD, search, quote history, and blocks deleting clients with quotes on ClientsPage', async () => {
    const user = userEvent.setup();
    const apiClient = createMockApiClient({
      storage: createMemoryStorage(),
      blobStore: createMemoryBlobStore(),
      clock: () => Date.now(),
    });

    const withQuote = await apiClient.createClient({
      name: 'Elena Vargas',
      phone: '+58 414 111 2222',
      notes: 'Cliente frecuente',
    });
    const init = await apiClient.initUpload(64);
    await apiClient.uploadEncryptedBlob(init.uploadUrl, new ArrayBuffer(64));
    await apiClient.createQuote({
      clientId: withQuote.id,
      title: 'Vestier Principal',
      quoteRef: null,
      notes: null,
      internalNotes: null,
      r2Key: init.r2Key,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    });

    renderAdminApp('/admin/clients', apiClient);

    expect(await screen.findByText('Elena Vargas')).toBeInTheDocument();

    // Create a new client without quotes
    await user.click(screen.getByRole('button', { name: /Nuevo cliente/i }));
    const createDialog = await screen.findByRole('dialog');
    await user.type(within(createDialog).getByLabelText(/^Nombre$/i), 'Mateo Silva');
    await user.type(within(createDialog).getByLabelText(/Teléfono/i), '+58 424 333 4444');
    await user.click(within(createDialog).getByRole('button', { name: 'Crear cliente' }));

    expect(await screen.findByText('Mateo Silva')).toBeInTheDocument();

    // Search filters list
    await user.type(screen.getByLabelText(/Buscar clientes/i), 'Mateo');
    expect(screen.getByText('Mateo Silva')).toBeInTheDocument();
    expect(screen.queryByText('Elena Vargas')).not.toBeInTheDocument();

    // Edit Mateo Silva
    await user.click(screen.getByRole('button', { name: /Editar/i }));
    const editDialog = await screen.findByRole('dialog');
    const nameField = within(editDialog).getByLabelText(/^Nombre$/i);
    await user.clear(nameField);
    await user.type(nameField, 'Mateo Silva Actualizado');
    await user.click(within(editDialog).getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Mateo Silva Actualizado')).toBeInTheDocument();

    // Delete unused client Mateo succeeds
    await user.click(screen.getByRole('button', { name: /Eliminar/i }));
    await waitFor(() => {
      expect(screen.queryByText('Mateo Silva Actualizado')).not.toBeInTheDocument();
    });

    // Clear search, inspect Elena's history, and verify delete is blocked cleanly
    await user.clear(screen.getByLabelText(/Buscar clientes/i));
    expect(await screen.findByText('Elena Vargas')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Historial/i }));
    expect(await screen.findByText('Vestier Principal')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Eliminar/i }));
    expect(
      await screen.findByText(/No se puede eliminar un cliente con presupuestos asociados/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Elena Vargas')).toBeInTheDocument();
  });
});
