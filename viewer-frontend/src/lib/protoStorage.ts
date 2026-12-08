import type { QuoteStatus } from '@sketchup-viewer/shared';

export const PROTO_STATE_STORAGE_KEY = 'sketchup_viewer_proto_v2';
const BLOB_DB_NAME = 'sketchup_viewer_proto_blobs_v1';
const BLOB_STORE_NAME = 'encrypted_models';

export interface StoredClient {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface StoredQuote {
  id: string;
  clientId: string | null;
  clientName?: string | null;
  title: string;
  quoteRef: string | null;
  notes: string | null;
  internalNotes: string | null;
  status: QuoteStatus;
  createdAt: number;
  updatedAt: number;
}

export interface StoredModel {
  quoteId: string;
  r2Key: string;
  updatedAt: number;
}

export interface StoredShareLink {
  id: string;
  quoteId: string;
  token: string;
  expiresAt: number;
  revokedAt: number | null;
  createdAt: number;
}

export interface ProtoState {
  clients: StoredClient[];
  quotes: StoredQuote[];
  models: StoredModel[];
  shareLinks: StoredShareLink[];
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface ProtoStore {
  read: () => ProtoState | null;
  write: (state: ProtoState) => void;
}

/** Reads and writes serialized prototype entities to `localStorage`. */
export function createProtoStore(storage: StorageLike = globalThis.localStorage): ProtoStore {
  return {
    read() {
      const raw = storage.getItem(PROTO_STATE_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      try {
        const parsed = JSON.parse(raw) as ProtoState;
        if (
          Array.isArray(parsed.clients) &&
          Array.isArray(parsed.quotes) &&
          Array.isArray(parsed.models) &&
          Array.isArray(parsed.shareLinks)
        ) {
          return parsed;
        }
        return null;
      } catch {
        return null;
      }
    },
    write(state) {
      storage.setItem(PROTO_STATE_STORAGE_KEY, JSON.stringify(state));
    },
  };
}

export interface BlobStore {
  put: (r2Key: string, bytes: ArrayBuffer) => Promise<void>;
  get: (r2Key: string) => Promise<ArrayBuffer | null>;
  delete: (r2Key: string) => Promise<void>;
}

function openBlobDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = globalThis.indexedDB.open(BLOB_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(BLOB_STORE_NAME)) {
        req.result.createObjectStore(BLOB_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error('No se pudo abrir el almacenamiento local IndexedDB.'));
  });
}

function runIdbTransaction<T>(
  mode: IDBTransactionMode,
  op: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openBlobDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(BLOB_STORE_NAME, mode);
        const store = tx.objectStore(BLOB_STORE_NAME);
        const request = op(store);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () =>
          reject(request.error ?? new Error('Falló la operación en IndexedDB.'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      }),
  );
}

/**
 * Stores encrypted `.glb` blobs in IndexedDB (avoiding the 5 MiB `localStorage` limit),
 * falling back cleanly to an in-memory `Map` in non-browser test environments.
 */
export function createBlobStore(): BlobStore {
  if (typeof globalThis.indexedDB === 'undefined') {
    const memory = new Map<string, ArrayBuffer>();
    return {
      async put(r2Key, bytes) {
        memory.set(r2Key, bytes.slice(0));
      },
      async get(r2Key) {
        return memory.get(r2Key) ?? null;
      },
      async delete(r2Key) {
        memory.delete(r2Key);
      },
    };
  }

  return {
    async put(r2Key, bytes) {
      await runIdbTransaction('readwrite', (store) => store.put(bytes.slice(0), r2Key));
    },
    async get(r2Key) {
      const result = await runIdbTransaction<ArrayBuffer | undefined>('readonly', (store) =>
        store.get(r2Key),
      );
      return result ?? null;
    },
    async delete(r2Key) {
      await runIdbTransaction('readwrite', (store) => store.delete(r2Key));
    },
  };
}
