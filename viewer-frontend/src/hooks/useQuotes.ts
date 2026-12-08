import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { encryptModel } from '../lib/glbCrypto';
import { useApi } from './useApi';

export function useQuotes() {
  const api = useApi();
  return useQuery({
    queryKey: ['quotes'],
    queryFn: () => api.listQuotes(),
  });
}

export interface CreateSimpleQuoteInput {
  clientName: string;
  title: string;
  notes: string | null;
  expiresInHours: number;
  modelBuffer: ArrayBuffer;
}

/**
 * Crea un cliente (si no existe por nombre), cifra el modelo .glb en memoria,
 * sube los bytes cifrados y registra el presupuesto en un solo paso.
 */
export function useCreateQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateSimpleQuoteInput) => {
      const trimmedClientName = input.clientName.trim();
      const trimmedTitle = input.title.trim();
      const trimmedNotes = input.notes?.trim() || null;

      const clients = await api.listClients();
      const matched = clients.find(
        (c) => c.name.trim().toLowerCase() === trimmedClientName.toLowerCase(),
      );
      const client =
        matched ??
        (await api.createClient({
          name: trimmedClientName,
          phone: null,
          notes: null,
        }));

      const init = await api.initUpload(input.modelBuffer.byteLength);
      const encrypted = await encryptModel(input.modelBuffer, init.encKeyB64);
      await api.uploadEncryptedBlob(init.uploadUrl, encrypted);

      return api.createQuote({
        clientId: client.id,
        title: trimmedTitle,
        quoteRef: null,
        notes: trimmedNotes,
        internalNotes: null,
        r2Key: init.r2Key,
        expiresAt: Date.now() + input.expiresInHours * 60 * 60 * 1000,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
    },
  });
}
