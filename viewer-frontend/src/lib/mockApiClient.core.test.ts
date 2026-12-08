// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ApiError } from './apiClient';
import { decryptModel, encryptModel } from './glbCrypto';
import { createMockApiClient } from './mockApiClient';
import type { BlobStore } from './protoStorage';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

function createMemoryBlobStore(): BlobStore & { size: () => number } {
  const map = new Map<string, ArrayBuffer>();
  return {
    put: async (key, bytes) => {
      map.set(key, bytes.slice(0));
    },
    get: async (key) => map.get(key) ?? null,
    delete: async (key) => {
      map.delete(key);
    },
    size: () => map.size,
  };
}

function makeGlb(fill: number): ArrayBuffer {
  const bytes = new Uint8Array(64);
  bytes[0] = 0x67;
  bytes[1] = 0x6c;
  bytes[2] = 0x54;
  bytes[3] = 0x46;
  bytes.fill(fill, 4);
  return bytes.buffer;
}

describe('createMockApiClient', () => {
  const baseNow = 1_750_000_000_000;

  it('starts with empty clients and quotes on initial empty storage and persists across instances', async () => {
    const storage = createMemoryStorage();
    const blobStore = createMemoryBlobStore();
    const api1 = createMockApiClient({ storage, blobStore, clock: () => baseNow });

    expect(await api1.listClients()).toEqual([]);
    expect(await api1.listQuotes()).toEqual([]);

    const created = await api1.createClient({
      name: 'Clara Thornton',
      phone: '+1 555 234 5678',
      notes: 'Custom oak study',
    });

    const api2 = createMockApiClient({ storage, blobStore, clock: () => baseNow });
    const persistedClients = await api2.listClients();
    expect(persistedClients.some((c) => c.id === created.id && c.name === 'Clara Thornton')).toBe(
      true,
    );
  });

  it('supports unregistered quick quotes without creating a client, and registers the client upon approval', async () => {
    const storage = createMemoryStorage();
    const blobStore = createMemoryBlobStore();
    const api = createMockApiClient({ storage, blobStore, clock: () => baseNow });

    const init = await api.initUpload(64);
    await api.uploadEncryptedBlob(init.uploadUrl, await encryptModel(makeGlb(0x19), init.encKeyB64));

    const quickQuote = await api.createQuote({
      clientId: null,
      clientName: 'Visitante Exprés',
      title: 'Mueble TV Flotante',
      quoteRef: null,
      notes: 'Madera nogal',
      internalNotes: null,
      r2Key: init.r2Key,
      expiresAt: baseNow + 24 * 60 * 60 * 1000,
    });

    expect(quickQuote.clientId).toBeNull();
    expect(quickQuote.clientName).toBe('Visitante Exprés');
    expect(await api.listClients()).toEqual([]);

    // Public viewer still shows the unregistered client's name
    const publicView = await api.getPublicQuote(quickQuote.shareToken);
    expect(publicView.clientName).toBe('Visitante Exprés');

    // Approving without client details requires registration first
    await expect(api.approveQuote(quickQuote.id)).rejects.toMatchObject({
      status: 400,
      code: 'CLIENT_REGISTRATION_REQUIRED',
    });

    // Approving with client details registers the persistent client and links the quote
    const approved = await api.approveQuote(quickQuote.id, {
      client: {
        name: 'Visitante Exprés',
        phone: '+58 414-777-8899',
        notes: 'Aprobó con pago inicial',
      },
    });

    expect(approved.status).toBe('approved');
    expect(approved.clientId).not.toBeNull();
    const clients = await api.listClients();
    expect(clients).toHaveLength(1);
    expect(clients[0]).toMatchObject({
      id: approved.clientId,
      name: 'Visitante Exprés',
      phone: '+58 414-777-8899',
      notes: 'Aprobó con pago inicial',
      quoteCount: 1,
    });
  });

  it('allows deleting rejected quotes so associated clients can subsequently be deleted cleanly', async () => {
    const storage = createMemoryStorage();
    const blobStore = createMemoryBlobStore();
    const api = createMockApiClient({ storage, blobStore, clock: () => baseNow });

    const client = await api.createClient({ name: 'Raúl Castillo', phone: null, notes: null });
    const init = await api.initUpload(64);
    await api.uploadEncryptedBlob(init.uploadUrl, await encryptModel(makeGlb(0x12), init.encKeyB64));
    const quote = await api.createQuote({
      clientId: client.id,
      clientName: null,
      title: 'Credenza Descartada',
      quoteRef: null,
      notes: null,
      internalNotes: null,
      r2Key: init.r2Key,
      expiresAt: baseNow + 60_000,
    });

    // Cannot delete pending quote before rejecting
    await expect(api.deleteQuote(quote.id)).rejects.toMatchObject({
      status: 409,
      code: 'QUOTE_NOT_REJECTED',
    });

    // Reject -> still blocks deleteClient until the rejected quote is cleaned up
    await api.rejectQuote(quote.id);
    await expect(api.deleteClient(client.id)).rejects.toMatchObject({ status: 409 });

    // Deleting the rejected quote removes it and frees the client to be deleted
    await api.deleteQuote(quote.id);
    expect(await api.listQuotes()).toEqual([]);

    await api.deleteClient(client.id);
    expect(await api.listClients()).toEqual([]);
  });

  it('supports client CRUD and blocks deleting clients with quotes (409)', async () => {
    const storage = createMemoryStorage();
    const blobStore = createMemoryBlobStore();
    const api = createMockApiClient({
      storage,
      blobStore,
      clock: () => baseNow,
    });

    const owner = await api.createClient({ name: 'Elena Vargas', phone: null, notes: null });
    const init = await api.initUpload(64);
    await api.uploadEncryptedBlob(init.uploadUrl, await encryptModel(makeGlb(0x11), init.encKeyB64));
    await api.createQuote({
      clientId: owner.id,
      clientName: null,
      title: 'Clóset Modular',
      quoteRef: null,
      notes: null,
      internalNotes: null,
      r2Key: init.r2Key,
      expiresAt: baseNow + 60_000,
    });

    await expect(api.deleteClient(owner.id)).rejects.toMatchObject({
      status: 409,
    });

    const fresh = await api.createClient({ name: 'Disposable Client', phone: null, notes: null });
    const updated = await api.updateClient(fresh.id, { notes: 'Updated note' });
    expect(updated.notes).toBe('Updated note');

    const detail = await api.getClient(fresh.id);
    expect(detail.quotes).toEqual([]);

    await api.deleteClient(fresh.id);
    await expect(api.getClient(fresh.id)).rejects.toMatchObject({ status: 404 });
  });

  it('runs upload, create quote, public view decrypt round-trip without leaking internal fields', async () => {
    const storage = createMemoryStorage();
    const blobStore = createMemoryBlobStore();
    const api = createMockApiClient({ storage, blobStore, clock: () => baseNow });

    const client = await api.createClient({ name: 'Nora Bell', phone: null, notes: null });
    const plainGlb = makeGlb(0x2a);

    const init = await api.initUpload(plainGlb.byteLength);
    const encrypted = await encryptModel(plainGlb, init.encKeyB64);
    await api.uploadEncryptedBlob(init.uploadUrl, encrypted);

    const quote = await api.createQuote({
      clientId: client.id,
      clientName: null,
      title: 'Cherry Bookcase',
      quoteRef: 'Q-777',
      notes: 'Visible to client',
      internalNotes: 'Private cost margin',
      r2Key: init.r2Key,
      expiresAt: baseNow + 24 * 60 * 60 * 1000,
    });

    const publicData = await api.getPublicQuote(quote.shareToken);
    expect(publicData.title).toBe('Cherry Bookcase');
    expect(publicData.clientName).toBe('Nora Bell');
    expect(publicData.notes).toBe('Visible to client');
    expect('internalNotes' in publicData).toBe(false);
    expect('r2Key' in publicData).toBe(false);

    const progress: number[] = [];
    const downloaded = await api.downloadEncryptedBlob(publicData.downloadUrl, (pct) =>
      progress.push(pct),
    );
    expect(progress[progress.length - 1]).toBe(100);

    const decrypted = await decryptModel(downloaded, publicData.encKeyB64);
    expect(new Uint8Array(decrypted)).toEqual(new Uint8Array(plainGlb));
  });

  it('replaces model keeping token, approves, extends, revokes, and rejects cleanly', async () => {
    const storage = createMemoryStorage();
    const blobStore = createMemoryBlobStore();
    let now = baseNow;
    const api = createMockApiClient({ storage, blobStore, clock: () => now });

    const client = await api.createClient({ name: 'Owen Shaw', phone: null, notes: null });
    const init1 = await api.initUpload(64);
    await api.uploadEncryptedBlob(init1.uploadUrl, await encryptModel(makeGlb(1), init1.encKeyB64));

    const quote = await api.createQuote({
      clientId: client.id,
      clientName: null,
      title: 'Maple Credenza',
      quoteRef: null,
      notes: null,
      internalNotes: null,
      r2Key: init1.r2Key,
      expiresAt: now + 60_000,
    });

    // Replace model: token stays identical, old blob is removed
    const init2 = await api.initUpload(64);
    await api.uploadEncryptedBlob(init2.uploadUrl, await encryptModel(makeGlb(2), init2.encKeyB64));
    const replaced = await api.replaceModel(quote.id, { r2Key: init2.r2Key });
    expect(replaced.shareToken).toBe(quote.shareToken);
    expect(await blobStore.get(init1.r2Key)).toBeNull();
    expect(await blobStore.get(init2.r2Key)).not.toBeNull();

    // Approve retains model
    const approved = await api.approveQuote(quote.id);
    expect(approved.status).toBe('approved');

    // Expire -> 410 expired -> extend -> active again
    now += 120_000;
    await expect(api.getPublicQuote(quote.shareToken)).rejects.toMatchObject({
      status: 410,
      reason: 'expired',
    });

    const extended = await api.extendLink(quote.id, { expiresAt: now + 600_000 });
    expect(extended.linkState).toBe('active');
    const fetched = await api.getPublicQuote(quote.shareToken);
    expect(fetched.title).toBe('Maple Credenza');

    // Revoke -> 410 revoked
    await api.revokeLink(quote.id);
    await expect(api.getPublicQuote(quote.shareToken)).rejects.toMatchObject({
      status: 410,
      reason: 'revoked',
    });

    // Reject deletes blob + model and preserves quote row
    const rejected = await api.rejectQuote(quote.id);
    expect(rejected.status).toBe('rejected');
    expect(rejected.hasModel).toBe(false);
    expect(await blobStore.get(init2.r2Key)).toBeNull();
    await expect(api.approveQuote(quote.id)).rejects.toBeInstanceOf(ApiError);
    await expect(api.getPublicQuote(quote.shareToken)).rejects.toMatchObject({
      status: 410,
      reason: 'rejected',
    });

    // Unknown token -> 404
    await expect(api.getPublicQuote('non-existent-token-123')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('emits Spanish error messages for client, quote, and public link errors', async () => {
    const storage = createMemoryStorage();
    const blobStore = createMemoryBlobStore();
    let now = baseNow;
    const api = createMockApiClient({ storage, blobStore, clock: () => now });

    await expect(api.getClient('missing-client')).rejects.toMatchObject({
      status: 404,
      message: expect.stringMatching(/Cliente no encontrado/i),
    });

    await expect(api.getQuote('missing-quote')).rejects.toMatchObject({
      status: 404,
      message: expect.stringMatching(/Presupuesto no encontrado/i),
    });

    await expect(api.getPublicQuote('missing-token')).rejects.toMatchObject({
      status: 404,
      message: expect.stringMatching(/Enlace no encontrado/i),
    });

    const client = await api.createClient({ name: 'Marcos Reyes', phone: null, notes: null });

    const initExp = await api.initUpload(64);
    await api.uploadEncryptedBlob(
      initExp.uploadUrl,
      await encryptModel(makeGlb(1), initExp.encKeyB64),
    );
    const expQuote = await api.createQuote({
      clientId: client.id,
      clientName: null,
      title: 'Vestidor Temporal',
      quoteRef: null,
      notes: null,
      internalNotes: null,
      r2Key: initExp.r2Key,
      expiresAt: now + 30_000,
    });

    const initRej = await api.initUpload(64);
    await api.uploadEncryptedBlob(
      initRej.uploadUrl,
      await encryptModel(makeGlb(2), initRej.encKeyB64),
    );
    const rejQuote = await api.createQuote({
      clientId: client.id,
      clientName: null,
      title: 'Consola Descartada',
      quoteRef: null,
      notes: null,
      internalNotes: null,
      r2Key: initRej.r2Key,
      expiresAt: now + 30_000,
    });
    await api.rejectQuote(rejQuote.id);

    now += 60_000;

    await expect(api.getPublicQuote(expQuote.shareToken)).rejects.toMatchObject({
      status: 410,
      message: expect.stringMatching(/vencido/i),
    });

    await expect(api.getPublicQuote(rejQuote.shareToken)).rejects.toMatchObject({
      status: 410,
      message: expect.stringMatching(/disponible/i),
    });
  });
});
