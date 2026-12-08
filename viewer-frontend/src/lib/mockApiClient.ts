import {
  approveQuoteSchema,
  createClientSchema,
  createQuoteSchema,
  extendLinkSchema,
  initUploadRequestSchema,
  publicViewerResponseSchema,
  replaceModelSchema,
  updateClientSchema,
  updateQuoteSchema,
  type ClientSummary,
  type LinkState,
  type QuoteSummary,
} from '@sketchup-viewer/shared';
import type { ApiClient } from './apiClient';
import { ApiError } from './apiError';
import { bytesToBase64 } from './glbCrypto';
import {
  createBlobStore,
  createProtoStore,
  type BlobStore,
  type ProtoState,
  type StorageLike,
  type StoredQuote,
  type StoredShareLink,
} from './protoStorage';

const MOCK_ENCRYPTION_SECRET = 'proto-dev-secret-not-for-production';
const HKDF_SALT = 'sketchup-viewer-model-v1';
const PROTO_BLOB_SCHEME = 'proto-blob://';
const TOKEN_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-';

interface SafeParseSchema<T> {
  safeParse: (
    data: unknown,
  ) =>
    | { success: true; data: T }
    | { success: false; error: { issues: Array<{ message: string }> } };
}

function parseInput<T>(schema: SafeParseSchema<T>, rawInput: unknown): T {
  const result = schema.safeParse(rawInput);
  if (!result.success) {
    const message =
      result.error.issues[0]?.message ?? 'Los datos ingresados no son válidos.';
    throw new ApiError(400, 'VALIDATION_ERROR', message);
  }
  return result.data;
}

function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateShareToken(length = 21): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => TOKEN_ALPHABET[b % TOKEN_ALPHABET.length]!).join('');
}

async function deriveMockKeyB64(r2Key: string): Promise<string> {
  const encoder = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(MOCK_ENCRYPTION_SECRET),
    'HKDF',
    false,
    ['deriveBits'],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: encoder.encode(HKDF_SALT),
      info: encoder.encode(r2Key),
    },
    baseKey,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

function createEmptyState(): ProtoState {
  return {
    clients: [],
    quotes: [],
    models: [],
    shareLinks: [],
  };
}

function computeLinkState(link: StoredShareLink | undefined, now: number): LinkState {
  if (!link || link.revokedAt !== null) {
    return 'revoked';
  }
  return link.expiresAt > now ? 'active' : 'expired';
}

export interface MockApiClientOptions {
  storage?: StorageLike;
  blobStore?: BlobStore;
  clock?: () => number;
}

/** Creates a `localStorage` + IndexedDB prototype `ApiClient` with HKDF key derivation. */
export function createMockApiClient(options: MockApiClientOptions = {}): ApiClient {
  const store = createProtoStore(options.storage);
  const blobStore = options.blobStore ?? createBlobStore();
  const clock = options.clock ?? (() => Date.now());

  function ensureState(): ProtoState {
    const existing = store.read();
    if (existing) {
      return existing;
    }
    const empty = createEmptyState();
    store.write(empty);
    return empty;
  }

  function latestLinkForQuote(state: ProtoState, quoteId: string): StoredShareLink | undefined {
    const matches = state.shareLinks.filter((l) => l.quoteId === quoteId);
    matches.sort((a, b) => b.createdAt - a.createdAt);
    return matches[0];
  }

  function resolveQuoteClientName(state: ProtoState, quote: StoredQuote): string {
    if (quote.clientId) {
      const client = state.clients.find((c) => c.id === quote.clientId);
      if (client) {
        return client.name;
      }
    }
    return quote.clientName ?? 'Cliente';
  }

  function toQuoteSummary(state: ProtoState, quote: StoredQuote, now: number): QuoteSummary {
    const model = state.models.find((m) => m.quoteId === quote.id);
    const link = latestLinkForQuote(state, quote.id);

    return {
      id: quote.id,
      clientId: quote.clientId,
      clientName: resolveQuoteClientName(state, quote),
      title: quote.title,
      quoteRef: quote.quoteRef,
      notes: quote.notes,
      internalNotes: quote.internalNotes,
      status: quote.status,
      createdAt: quote.createdAt,
      updatedAt: quote.updatedAt,
      hasModel: Boolean(model),
      shareToken: link?.token ?? '',
      expiresAt: link?.expiresAt ?? now,
      linkState: computeLinkState(link, now),
    };
  }

  function toClientSummary(state: ProtoState, client: ProtoState['clients'][number]): ClientSummary {
    const quoteCount = state.quotes.filter((q) => q.clientId === client.id).length;
    return { ...client, quoteCount };
  }

  function requireQuote(state: ProtoState, id: string): StoredQuote {
    const quote = state.quotes.find((q) => q.id === id);
    if (!quote) {
      throw new ApiError(404, 'NOT_FOUND', 'Presupuesto no encontrado.');
    }
    return quote;
  }

  return {
    async listClients() {
      const state = ensureState();
      return state.clients
        .map((c) => toClientSummary(state, c))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async getClient(id) {
      const state = ensureState();
      const now = clock();
      const client = state.clients.find((c) => c.id === id);
      if (!client) {
        throw new ApiError(404, 'NOT_FOUND', 'Cliente no encontrado.');
      }
      const quotes = state.quotes
        .filter((q) => q.clientId === id)
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((q) => toQuoteSummary(state, q, now));

      return { ...toClientSummary(state, client), quotes };
    },

    async createClient(rawInput) {
      const input = parseInput(createClientSchema, rawInput);
      const state = ensureState();
      const now = clock();
      const client = {
        id: generateId(),
        name: input.name,
        phone: input.phone,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };
      state.clients.push(client);
      store.write(state);
      return toClientSummary(state, client);
    },

    async updateClient(id, rawInput) {
      const input = parseInput(updateClientSchema, rawInput);
      const state = ensureState();
      const client = state.clients.find((c) => c.id === id);
      if (!client) {
        throw new ApiError(404, 'NOT_FOUND', 'Cliente no encontrado.');
      }
      if (input.name !== undefined) client.name = input.name;
      if (input.phone !== undefined) client.phone = input.phone;
      if (input.notes !== undefined) client.notes = input.notes;
      client.updatedAt = Math.max(clock(), client.createdAt);
      store.write(state);
      return toClientSummary(state, client);
    },

    async deleteClient(id) {
      const state = ensureState();
      const index = state.clients.findIndex((c) => c.id === id);
      if (index === -1) {
        throw new ApiError(404, 'NOT_FOUND', 'Cliente no encontrado.');
      }
      const hasQuotes = state.quotes.some((q) => q.clientId === id);
      if (hasQuotes) {
        throw new ApiError(
          409,
          'CLIENT_HAS_QUOTES',
          'No se puede eliminar un cliente con presupuestos asociados. Elimina primero sus presupuestos rechazados.',
        );
      }
      state.clients.splice(index, 1);
      store.write(state);
    },

    async listQuotes() {
      const state = ensureState();
      const now = clock();
      return state.quotes
        .map((q) => toQuoteSummary(state, q, now))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async getQuote(id) {
      const state = ensureState();
      const quote = requireQuote(state, id);
      return toQuoteSummary(state, quote, clock());
    },

    async initUpload(byteLength) {
      parseInput(initUploadRequestSchema, { byteLength });
      const r2Key = `models/${generateId()}.glb.enc`;
      const encKeyB64 = await deriveMockKeyB64(r2Key);
      return {
        r2Key,
        uploadUrl: `${PROTO_BLOB_SCHEME}${r2Key}`,
        encKeyB64,
      };
    },

    async uploadEncryptedBlob(uploadUrl, bytes) {
      if (!uploadUrl.startsWith(PROTO_BLOB_SCHEME)) {
        throw new ApiError(
          400,
          'INVALID_UPLOAD_URL',
          'URL de carga no compatible en modo prototipo.',
        );
      }
      const r2Key = uploadUrl.slice(PROTO_BLOB_SCHEME.length);
      await blobStore.put(r2Key, bytes);
    },

    async createQuote(rawInput) {
      const input = parseInput(createQuoteSchema, rawInput);
      const state = ensureState();
      const now = clock();

      if (input.expiresAt <= now) {
        throw new ApiError(400, 'INVALID_EXPIRY', 'La fecha de vigencia debe ser futura.');
      }

      if (input.clientId) {
        const clientExists = state.clients.some((c) => c.id === input.clientId);
        if (!clientExists) {
          throw new ApiError(404, 'CLIENT_NOT_FOUND', 'El cliente no existe.');
        }
      }
      if (input.quoteRef && state.quotes.some((q) => q.quoteRef === input.quoteRef)) {
        throw new ApiError(409, 'DUPLICATE_QUOTE_REF', 'La referencia del presupuesto ya existe.');
      }

      const quote: StoredQuote = {
        id: generateId(),
        clientId: input.clientId,
        clientName: input.clientId ? null : input.clientName,
        title: input.title,
        quoteRef: input.quoteRef,
        notes: input.notes,
        internalNotes: input.internalNotes,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      state.quotes.push(quote);
      state.models.push({ quoteId: quote.id, r2Key: input.r2Key, updatedAt: now });
      state.shareLinks.push({
        id: generateId(),
        quoteId: quote.id,
        token: generateShareToken(),
        expiresAt: input.expiresAt,
        revokedAt: null,
        createdAt: now,
      });

      store.write(state);
      return toQuoteSummary(state, quote, now);
    },

    async updateQuote(id, rawInput) {
      const input = parseInput(updateQuoteSchema, rawInput);
      const state = ensureState();
      const quote = requireQuote(state, id);

      if (
        input.quoteRef &&
        state.quotes.some((q) => q.id !== id && q.quoteRef === input.quoteRef)
      ) {
        throw new ApiError(409, 'DUPLICATE_QUOTE_REF', 'La referencia del presupuesto ya existe.');
      }

      if (input.title !== undefined) quote.title = input.title;
      if (input.quoteRef !== undefined) quote.quoteRef = input.quoteRef;
      if (input.notes !== undefined) quote.notes = input.notes;
      if (input.internalNotes !== undefined) quote.internalNotes = input.internalNotes;
      quote.updatedAt = Math.max(clock(), quote.createdAt);

      store.write(state);
      return toQuoteSummary(state, quote, clock());
    },

    async replaceModel(id, rawInput) {
      const input = parseInput(replaceModelSchema, rawInput);
      const state = ensureState();
      const quote = requireQuote(state, id);
      if (quote.status === 'rejected') {
        throw new ApiError(
          409,
          'QUOTE_REJECTED',
          'No se puede reemplazar el modelo de un presupuesto rechazado.',
        );
      }

      const now = clock();
      const existingIndex = state.models.findIndex((m) => m.quoteId === id);
      const oldKey = existingIndex !== -1 ? state.models[existingIndex]!.r2Key : null;

      if (existingIndex !== -1) {
        state.models[existingIndex] = { quoteId: id, r2Key: input.r2Key, updatedAt: now };
      } else {
        state.models.push({ quoteId: id, r2Key: input.r2Key, updatedAt: now });
      }
      quote.updatedAt = Math.max(now, quote.createdAt);
      store.write(state);

      if (oldKey && oldKey !== input.r2Key) {
        await blobStore.delete(oldKey);
      }
      return toQuoteSummary(state, quote, now);
    },

    async extendLink(id, rawInput) {
      const input = parseInput(extendLinkSchema, rawInput);
      const state = ensureState();
      const now = clock();
      const quote = requireQuote(state, id);

      if (quote.status === 'rejected') {
        throw new ApiError(409, 'QUOTE_REJECTED', 'No se pueden extender presupuestos rechazados.');
      }
      if (!state.models.some((m) => m.quoteId === id)) {
        throw new ApiError(
          409,
          'MODEL_PURGED',
          'Vuelve a subir un modelo antes de extender el enlace.',
        );
      }
      if (input.expiresAt <= now) {
        throw new ApiError(400, 'INVALID_EXPIRY', 'La nueva fecha de vigencia debe ser futura.');
      }

      const link = latestLinkForQuote(state, id);
      if (link) {
        link.expiresAt = input.expiresAt;
        link.revokedAt = null;
      } else {
        state.shareLinks.push({
          id: generateId(),
          quoteId: id,
          token: generateShareToken(),
          expiresAt: input.expiresAt,
          revokedAt: null,
          createdAt: now,
        });
      }

      store.write(state);
      return toQuoteSummary(state, quote, now);
    },

    async revokeLink(id) {
      const state = ensureState();
      const now = clock();
      const quote = requireQuote(state, id);

      for (const link of state.shareLinks) {
        if (link.quoteId === id && link.revokedAt === null) {
          link.revokedAt = now;
        }
      }
      store.write(state);
      return toQuoteSummary(state, quote, now);
    },

    async approveQuote(id, rawInput) {
      const input = parseInput(approveQuoteSchema, rawInput);
      const state = ensureState();
      const now = clock();
      const quote = requireQuote(state, id);

      if (!state.models.some((m) => m.quoteId === id)) {
        throw new ApiError(
          409,
          'MODEL_PURGED',
          'No se puede aprobar un presupuesto sin un modelo activo.',
        );
      }

      if (!quote.clientId) {
        if (input?.client) {
          const client = {
            id: generateId(),
            name: input.client.name,
            phone: input.client.phone,
            notes: input.client.notes,
            createdAt: now,
            updatedAt: now,
          };
          state.clients.push(client);
          quote.clientId = client.id;
          quote.clientName = null;
        } else if (input?.clientId) {
          const exists = state.clients.some((c) => c.id === input.clientId);
          if (!exists) {
            throw new ApiError(404, 'CLIENT_NOT_FOUND', 'El cliente no existe.');
          }
          quote.clientId = input.clientId;
          quote.clientName = null;
        } else {
          throw new ApiError(
            400,
            'CLIENT_REGISTRATION_REQUIRED',
            'Completa los datos del cliente para registrarlo antes de aprobar el presupuesto.',
          );
        }
      }

      quote.status = 'approved';
      quote.updatedAt = Math.max(now, quote.createdAt);
      store.write(state);
      return toQuoteSummary(state, quote, now);
    },

    async rejectQuote(id) {
      const state = ensureState();
      const now = clock();
      const quote = requireQuote(state, id);

      const modelIndex = state.models.findIndex((m) => m.quoteId === id);
      const r2Key = modelIndex !== -1 ? state.models[modelIndex]!.r2Key : null;
      if (modelIndex !== -1) {
        state.models.splice(modelIndex, 1);
      }

      for (const link of state.shareLinks) {
        if (link.quoteId === id && link.revokedAt === null) {
          link.revokedAt = now;
        }
      }
      quote.status = 'rejected';
      quote.updatedAt = Math.max(now, quote.createdAt);
      store.write(state);

      if (r2Key) {
        await blobStore.delete(r2Key);
      }
      return toQuoteSummary(state, quote, now);
    },

    async deleteQuote(id) {
      const state = ensureState();
      const quote = requireQuote(state, id);
      if (quote.status !== 'rejected') {
        throw new ApiError(
          409,
          'QUOTE_NOT_REJECTED',
          'Solo se pueden eliminar presupuestos rechazados.',
        );
      }

      const modelIndex = state.models.findIndex((m) => m.quoteId === id);
      const r2Key = modelIndex !== -1 ? state.models[modelIndex]!.r2Key : null;
      if (modelIndex !== -1) {
        state.models.splice(modelIndex, 1);
      }

      state.shareLinks = state.shareLinks.filter((l) => l.quoteId !== id);
      state.quotes = state.quotes.filter((q) => q.id !== id);
      store.write(state);

      if (r2Key) {
        await blobStore.delete(r2Key);
      }
    },

    async getPublicQuote(token) {
      const state = ensureState();
      const now = clock();
      const link = state.shareLinks.find((l) => l.token === token);
      if (!link) {
        throw new ApiError(404, 'LINK_NOT_FOUND', 'Enlace no encontrado.');
      }

      const quote = state.quotes.find((q) => q.id === link.quoteId);
      if (!quote || quote.status === 'rejected') {
        throw new ApiError(
          410,
          'LINK_UNAVAILABLE',
          'Este presupuesto ya no está disponible.',
          'rejected',
        );
      }
      if (link.revokedAt !== null) {
        throw new ApiError(410, 'LINK_UNAVAILABLE', 'Este enlace fue revocado.', 'revoked');
      }
      if (link.expiresAt <= now) {
        throw new ApiError(410, 'LINK_UNAVAILABLE', 'Este enlace ha vencido.', 'expired');
      }

      const model = state.models.find((m) => m.quoteId === quote.id);
      if (!model) {
        throw new ApiError(
          410,
          'LINK_UNAVAILABLE',
          'Esta vista previa ya no está disponible.',
          'expired',
        );
      }

      const encKeyB64 = await deriveMockKeyB64(model.r2Key);

      return publicViewerResponseSchema.parse({
        title: quote.title,
        clientName: resolveQuoteClientName(state, quote),
        quoteRef: quote.quoteRef,
        notes: quote.notes,
        expiresAt: link.expiresAt,
        downloadUrl: `${PROTO_BLOB_SCHEME}${model.r2Key}`,
        encKeyB64,
      });
    },

    async downloadEncryptedBlob(url, onProgress) {
      if (!url.startsWith(PROTO_BLOB_SCHEME)) {
        throw new ApiError(400, 'INVALID_DOWNLOAD_URL', 'URL de descarga no compatible en prototipo.');
      }
      const r2Key = url.slice(PROTO_BLOB_SCHEME.length);
      const cached = await blobStore.get(r2Key);
      if (cached) {
        onProgress?.(0);
        onProgress?.(100);
        return cached;
      }

      throw new ApiError(
        404,
        'MODEL_NOT_FOUND',
        'No se encontró el archivo 3D cifrado en el almacenamiento local.',
      );
    },
  };
}
