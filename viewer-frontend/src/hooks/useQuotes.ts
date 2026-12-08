import type { UpdateQuoteInput } from '@sketchup-viewer/shared';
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

export interface CreateAdminQuoteInput {
  clientId?: string;
  clientName: string;
  title: string;
  quoteRef?: string | null;
  notes: string | null;
  internalNotes?: string | null;
  expiresAt?: number;
  expiresInHours?: number;
  modelBuffer: ArrayBuffer;
}

/**
 * Resuelve o crea el cliente, cifra el modelo .glb en memoria, sube los bytes cifrados
 * directamente al almacenamiento y registra el presupuesto en un solo paso.
 */
export function useCreateQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateAdminQuoteInput) => {
      const trimmedClientName = input.clientName.trim();
      const trimmedTitle = input.title.trim();
      const trimmedQuoteRef = input.quoteRef?.trim() || null;
      const trimmedNotes = input.notes?.trim() || null;
      const trimmedInternalNotes = input.internalNotes?.trim() || null;

      let clientId = input.clientId;
      if (!clientId) {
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
        clientId = client.id;
      }

      const init = await api.initUpload(input.modelBuffer.byteLength);
      const encrypted = await encryptModel(input.modelBuffer, init.encKeyB64);
      await api.uploadEncryptedBlob(init.uploadUrl, encrypted);

      const expiresAt =
        input.expiresAt ?? Date.now() + (input.expiresInHours ?? 48) * 60 * 60 * 1000;

      return api.createQuote({
        clientId,
        title: trimmedTitle,
        quoteRef: trimmedQuoteRef,
        notes: trimmedNotes,
        internalNotes: trimmedInternalNotes,
        r2Key: init.r2Key,
        expiresAt,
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

export function useUpdateQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateQuoteInput }) =>
      api.updateQuote(id, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function useReplaceModel() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, modelBuffer }: { id: string; modelBuffer: ArrayBuffer }) => {
      const init = await api.initUpload(modelBuffer.byteLength);
      const encrypted = await encryptModel(modelBuffer, init.encKeyB64);
      await api.uploadEncryptedBlob(init.uploadUrl, encrypted);
      return api.replaceModel(id, { r2Key: init.r2Key });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function useExtendLink() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, expiresAt }: { id: string; expiresAt: number }) =>
      api.extendLink(id, { expiresAt }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function useRevokeLink() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.revokeLink(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function useApproveQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.approveQuote(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['quotes'] });
    },
  });
}

export function useRejectQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.rejectQuote(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
    },
  });
}
