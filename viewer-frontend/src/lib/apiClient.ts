import type {
  ApproveQuoteInput,
  ClientSummary,
  CreateClientInput,
  CreateQuoteInput,
  ExtendLinkInput,
  PublicViewerResponse,
  QuoteSummary,
  ReplaceModelInput,
  UnavailableReason,
  UpdateClientInput,
  UpdateQuoteInput,
} from '@sketchup-viewer/shared';
import { ApiError } from './apiError';
import { fetchWithProgress } from './glbCrypto';

export { ApiError };

export interface ClientDetail extends ClientSummary {
  quotes: QuoteSummary[];
}

export interface UploadInitResult {
  r2Key: string;
  uploadUrl: string;
  encKeyB64: string;
}

export interface ApiClient {
  listClients: () => Promise<ClientSummary[]>;
  getClient: (id: string) => Promise<ClientDetail>;
  createClient: (input: CreateClientInput) => Promise<ClientSummary>;
  updateClient: (id: string, input: UpdateClientInput) => Promise<ClientSummary>;
  deleteClient: (id: string) => Promise<void>;
  listQuotes: () => Promise<QuoteSummary[]>;
  getQuote: (id: string) => Promise<QuoteSummary>;
  initUpload: (byteLength: number) => Promise<UploadInitResult>;
  uploadEncryptedBlob: (uploadUrl: string, bytes: ArrayBuffer) => Promise<void>;
  createQuote: (input: CreateQuoteInput) => Promise<QuoteSummary>;
  updateQuote: (id: string, input: UpdateQuoteInput) => Promise<QuoteSummary>;
  replaceModel: (id: string, input: ReplaceModelInput) => Promise<QuoteSummary>;
  extendLink: (id: string, input: ExtendLinkInput) => Promise<QuoteSummary>;
  revokeLink: (id: string) => Promise<QuoteSummary>;
  approveQuote: (id: string, input?: ApproveQuoteInput) => Promise<QuoteSummary>;
  rejectQuote: (id: string) => Promise<QuoteSummary>;
  deleteQuote: (id: string) => Promise<void>;
  getPublicQuote: (token: string) => Promise<PublicViewerResponse>;
  downloadEncryptedBlob: (url: string, onProgress?: (pct: number) => void) => Promise<ArrayBuffer>;
}

interface ErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    reason?: UnavailableReason;
  };
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as ErrorEnvelope;
    return new ApiError(
      response.status,
      body.error?.code ?? 'API_ERROR',
      body.error?.message ?? `Error en la solicitud (código ${response.status}).`,
      body.error?.reason,
    );
  } catch {
    return new ApiError(
      response.status,
      'API_ERROR',
      `Error en la solicitud (código ${response.status}).`,
    );
  }
}

export type TokenProvider = () => Promise<string | null>;

/** Thin HTTP `ApiClient` adapter used when `VITE_API_MODE=http`. */
export function createHttpApiClient(baseUrl: string, getToken?: TokenProvider): ApiClient {
  const normalizedBase = baseUrl.replace(/\/+$/, '');

  async function requestJson<T>(
    path: string,
    init: RequestInit = {},
    authenticated = true,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (authenticated && getToken) {
      const token = await getToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    const response = await fetch(`${normalizedBase}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
    });

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) {
      return undefined as T;
    }

    return JSON.parse(text) as T;
  }

  return {
    listClients: () => requestJson<ClientSummary[]>('/api/admin/clients'),
    getClient: (id) => requestJson<ClientDetail>(`/api/admin/clients/${encodeURIComponent(id)}`),
    createClient: (input) =>
      requestJson<ClientSummary>('/api/admin/clients', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    updateClient: (id, input) =>
      requestJson<ClientSummary>(`/api/admin/clients/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    deleteClient: (id) =>
      requestJson<void>(`/api/admin/clients/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    listQuotes: () => requestJson<QuoteSummary[]>('/api/admin/quotes'),
    getQuote: (id) => requestJson<QuoteSummary>(`/api/admin/quotes/${encodeURIComponent(id)}`),
    initUpload: (byteLength) =>
      requestJson<UploadInitResult>('/api/admin/uploads/init', {
        method: 'POST',
        body: JSON.stringify({ byteLength }),
      }),
    async uploadEncryptedBlob(uploadUrl, bytes) {
      const response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes,
      });
      if (!response.ok) {
        throw new ApiError(response.status, 'UPLOAD_FAILED', 'Falló la carga del modelo cifrado.');
      }
    },
    createQuote: (input) =>
      requestJson<QuoteSummary>('/api/admin/quotes', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    updateQuote: (id, input) =>
      requestJson<QuoteSummary>(`/api/admin/quotes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    replaceModel: (id, input) =>
      requestJson<QuoteSummary>(`/api/admin/quotes/${encodeURIComponent(id)}/model`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    extendLink: (id, input) =>
      requestJson<QuoteSummary>(`/api/admin/quotes/${encodeURIComponent(id)}/link`, {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    revokeLink: (id) =>
      requestJson<QuoteSummary>(`/api/admin/quotes/${encodeURIComponent(id)}/link/revoke`, {
        method: 'POST',
      }),
    approveQuote: (id, input) =>
      requestJson<QuoteSummary>(`/api/admin/quotes/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        ...(input ? { body: JSON.stringify(input) } : {}),
      }),
    rejectQuote: (id) =>
      requestJson<QuoteSummary>(`/api/admin/quotes/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
      }),
    deleteQuote: (id) =>
      requestJson<void>(`/api/admin/quotes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    getPublicQuote: (token) =>
      requestJson<PublicViewerResponse>(
        `/api/public/quotes/${encodeURIComponent(token)}`,
        {},
        false,
      ),
    downloadEncryptedBlob: (url, onProgress) => fetchWithProgress(url, onProgress),
  };
}
