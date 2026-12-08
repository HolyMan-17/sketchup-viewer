import { useQuery } from '@tanstack/react-query';
import { useApi } from './useApi';

export function useClients() {
  const api = useApi();
  return useQuery({
    queryKey: ['clients'],
    queryFn: () => api.listClients(),
  });
}
