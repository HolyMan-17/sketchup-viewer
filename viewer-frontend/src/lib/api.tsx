import type { ReactNode } from 'react';
import type { ApiClient } from './apiClient';
import { ApiContext, getApiClient } from './apiContext';

export interface ApiProviderProps {
  client?: ApiClient;
  children: ReactNode;
}

export function ApiProvider({ client, children }: ApiProviderProps) {
  const value = client ?? getApiClient();
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
}
