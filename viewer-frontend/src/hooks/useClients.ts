import type { CreateClientInput, UpdateClientInput } from '@sketchup-viewer/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from './useApi';

export function useClients() {
  const api = useApi();
  return useQuery({
    queryKey: ['clients'],
    queryFn: () => api.listClients(),
  });
}

export function useClientDetail(clientId: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['clients', clientId],
    queryFn: () => api.getClient(clientId!),
    enabled: Boolean(clientId),
  });
}

export function useCreateClient() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClientInput) => api.createClient(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
  });
}

export function useUpdateClient() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateClientInput }) =>
      api.updateClient(id, input),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
        queryClient.invalidateQueries({ queryKey: ['clients', variables.id] }),
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
      ]);
    },
  });
}

export function useDeleteClient() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.deleteClient(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
    },
  });
}
