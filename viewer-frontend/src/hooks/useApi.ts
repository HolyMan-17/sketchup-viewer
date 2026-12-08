import { useContext } from 'react';
import type { ApiClient } from '../lib/apiClient';
import { ApiContext } from '../lib/apiContext';

export function useApi(): ApiClient {
  const client = useContext(ApiContext);
  if (!client) {
    throw new Error('useApi must be used within an ApiProvider.');
  }
  return client;
}
