import { createContext } from 'react';
import { createHttpApiClient, type ApiClient, type TokenProvider } from './apiClient';
import { IS_PROTOTYPE_MODE } from './config';
import { createMockApiClient } from './mockApiClient';

let cachedDefaultClient: ApiClient | null = null;

/** Returns the configured `ApiClient` (prototype `localStorage` mock by default). */
export function getApiClient(getToken?: TokenProvider): ApiClient {
  if (!IS_PROTOTYPE_MODE) {
    const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4100';
    return createHttpApiClient(baseUrl, getToken);
  }

  if (!cachedDefaultClient) {
    cachedDefaultClient = createMockApiClient();
  }
  return cachedDefaultClient;
}

export const ApiContext = createContext<ApiClient | null>(null);
