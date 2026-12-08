import { useQuery } from '@tanstack/react-query';
import { useApi } from './useApi';

export function usePublicQuote(token: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: ['publicQuote', token],
    queryFn: () => api.getPublicQuote(token ?? ''),
    enabled: Boolean(token),
  });
}
