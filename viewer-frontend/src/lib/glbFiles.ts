import type { GlbValidationResult } from './glbCrypto';

export interface SelectedGlb {
  name: string;
  buffer: ArrayBuffer;
  isLargeMobileWarning: boolean;
}

type GlbInvalidReason = Extract<GlbValidationResult, { ok: false }>['reason'];

export function getGlbErrorMessage(reason: GlbInvalidReason): string {
  switch (reason) {
    case 'empty':
      return 'El archivo seleccionado está vacío.';
    case 'too_large':
      return 'El archivo supera el límite máximo de 50 MB.';
    case 'not_glb':
      return 'El archivo seleccionado no es un modelo .glb válido.';
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function readFileBytes(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo seleccionado.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo.'));
    reader.readAsArrayBuffer(file);
  });
}
