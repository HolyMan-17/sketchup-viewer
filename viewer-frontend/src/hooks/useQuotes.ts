import type { ApproveQuoteInput, UpdateQuoteInput } from '@sketchup-viewer/shared';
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
  clientId: string | null;
  clientName?: string | null;
  title: string;
  quoteRef?: string | null;
  notes: string | null;
  internalNotes?: string | null;
  expiresAt?: number;
  expiresInHours?: number;
  modelBuffer: ArrayBuffer;
}

/**
 * Cifra el modelo .glb en memoria, sube los bytes cifrados directamente al almacenamiento
 * y registra el presupuesto (asociado a un cliente registrado o como presupuesto rápido sin registro).
 */
export function useCreateQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateAdminQuoteInput) => {
      const trimmedTitle = input.title.trim();
      const trimmedQuoteRef = input.quoteRef?.trim() || null;
      const trimmedNotes = input.notes?.trim() || null;
      const trimmedInternalNotes = input.internalNotes?.trim() || null;
      const unregisteredName = input.clientId ? null : input.clientName?.trim() || null;

      const init = await api.initUpload(input.modelBuffer.byteLength);
      const encrypted = await encryptModel(input.modelBuffer, init.encKeyB64);
      await api.uploadEncryptedBlob(init.uploadUrl, encrypted);

      const expiresAt =
        input.expiresAt ?? Date.now() + (input.expiresInHours ?? 48) * 60 * 60 * 1000;

      return api.createQuote({
        clientId: input.clientId,
        clientName: unregisteredName,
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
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
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
    },
  });
}

export function useRevokeLink() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.revokeLink(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
    },
  });
}

export function useApproveQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input?: ApproveQuoteInput }) =>
      api.approveQuote(id, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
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

export function useDeleteQuote() {
  const api = useApi();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.deleteQuote(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['quotes'] }),
        queryClient.invalidateQueries({ queryKey: ['clients'] }),
      ]);
    },
  });
}
