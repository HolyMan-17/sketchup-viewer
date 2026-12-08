import {
  LARGE_MODEL_WARNING_BYTES,
  MAX_ENCRYPTED_MODEL_BYTES,
  MAX_MODEL_BYTES,
} from '@sketchup-viewer/shared';

const GLTF_MAGIC = [0x67, 0x6c, 0x54, 0x46] as const;
const AES_KEY_BYTES = 32;
const AES_IV_BYTES = 12;
const AES_TAG_BYTES = 16;

export type GlbValidationResult =
  | { ok: true; isLargeMobileWarning: boolean }
  | { ok: false; reason: 'empty' | 'too_large' | 'not_glb' };

/** Validates `.glb` magic header (`glTF`) and the 50 MiB size cap. */
export function validateGlb(buf: ArrayBuffer): GlbValidationResult {
  if (buf.byteLength === 0) {
    return { ok: false, reason: 'empty' };
  }
  if (buf.byteLength > MAX_MODEL_BYTES) {
    return { ok: false, reason: 'too_large' };
  }
  if (buf.byteLength < GLTF_MAGIC.length) {
    return { ok: false, reason: 'not_glb' };
  }

  const header = new Uint8Array(buf, 0, GLTF_MAGIC.length);
  const isGlb = GLTF_MAGIC.every((byte, idx) => header[idx] === byte);
  if (!isGlb) {
    return { ok: false, reason: 'not_glb' };
  }

  return {
    ok: true,
    isLargeMobileWarning: buf.byteLength > LARGE_MODEL_WARNING_BYTES,
  };
}

/** Encodes raw bytes to base64 in chunks to avoid call-stack limits on large buffers. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/** Decodes a base64 string into a fresh `Uint8Array` backed by an `ArrayBuffer`. */
export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Imports a raw 256-bit base64 AES-GCM key via Web Crypto. */
export async function importAesKey(keyB64: string): Promise<CryptoKey> {
  const raw = base64ToBytes(keyB64);
  if (raw.byteLength !== AES_KEY_BYTES) {
    throw new Error('Clave de cifrado inválida: se requieren 256 bits.');
  }
  return globalThis.crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypts plaintext `.glb` bytes into `[12-byte IV || ciphertext + 16-byte GCM tag]`. */
export async function encryptModel(plain: ArrayBuffer, keyB64: string): Promise<ArrayBuffer> {
  const key = await importAesKey(keyB64);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(AES_IV_BYTES)));
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plain,
  );

  const out = new Uint8Array(AES_IV_BYTES + ciphertext.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(ciphertext), AES_IV_BYTES);
  return out.buffer;
}

/** Decrypts `[12-byte IV || ciphertext + tag]` back into raw `.glb` bytes. */
export async function decryptModel(payload: ArrayBuffer, keyB64: string): Promise<ArrayBuffer> {
  if (payload.byteLength < AES_IV_BYTES + AES_TAG_BYTES) {
    throw new Error('El archivo cifrado está truncado o es inválido.');
  }

  const key = await importAesKey(keyB64);
  const iv = new Uint8Array(payload.slice(0, AES_IV_BYTES));
  const ciphertext = payload.slice(AES_IV_BYTES);

  return globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
}

/** Streams an HTTP payload with `cache: 'no-store'`, size cap, and monotonic `0..100` progress. */
export async function fetchWithProgress(
  url: string,
  onProgress?: (percent: number) => void,
  fetchImpl: typeof fetch = fetch,
): Promise<ArrayBuffer> {
  const response = await fetchImpl(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`La descarga del modelo falló (código ${response.status}).`);
  }

  onProgress?.(0);

  if (!response.body) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_ENCRYPTED_MODEL_BYTES) {
      throw new Error('El archivo cifrado supera el tamaño máximo permitido.');
    }
    onProgress?.(100);
    return buffer;
  }

  const totalHeader = response.headers.get('Content-Length');
  const totalBytes = totalHeader ? Number.parseInt(totalHeader, 10) : 0;
  if (totalBytes > MAX_ENCRYPTED_MODEL_BYTES) {
    throw new Error('El archivo cifrado supera el tamaño máximo permitido.');
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  let lastPercent = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (!value || value.byteLength === 0) {
      continue;
    }
    received += value.byteLength;
    if (received > MAX_ENCRYPTED_MODEL_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new Error('El archivo cifrado supera el tamaño máximo permitido.');
    }
    chunks.push(value);

    if (totalBytes > 0) {
      const nextPercent = Math.min(99, Math.floor((received / totalBytes) * 100));
      if (nextPercent > lastPercent) {
        lastPercent = nextPercent;
        onProgress?.(nextPercent);
      }
    }
  }

  const combined = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  onProgress?.(100);
  return combined.buffer;
}
