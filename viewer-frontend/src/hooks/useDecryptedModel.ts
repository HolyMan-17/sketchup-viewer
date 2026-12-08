import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { decryptModel } from '../lib/glbCrypto';
import { useApi } from './useApi';

export type ModelLoadPhase = 'downloading' | 'decrypting' | 'ready' | 'error';

export function useDecryptedModel(
  downloadUrl: string | undefined,
  encKeyB64: string | undefined,
) {
  const api = useApi();
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<ModelLoadPhase>('downloading');

  const query = useQuery({
    queryKey: ['decryptedModel', downloadUrl, encKeyB64],
    enabled: Boolean(downloadUrl && encKeyB64),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      setProgress(0);
      setPhase('downloading');
      const encrypted = await api.downloadEncryptedBlob(downloadUrl!, (pct) => {
        setProgress(pct);
      });
      setPhase('decrypting');
      const decrypted = await decryptModel(encrypted, encKeyB64!);
      setPhase('ready');
      return decrypted;
    },
  });

  const resolvedPhase: ModelLoadPhase = query.isError ? 'error' : query.data ? 'ready' : phase;

  return {
    buffer: query.data,
    progress,
    phase: resolvedPhase,
    error: query.error,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
