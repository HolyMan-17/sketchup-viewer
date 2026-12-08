// @vitest-environment node
import { webcrypto } from 'node:crypto';
import { LARGE_MODEL_WARNING_BYTES, MAX_MODEL_BYTES } from '@sketchup-viewer/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  bytesToBase64,
  base64ToBytes,
  decryptModel,
  encryptModel,
  fetchWithProgress,
  validateGlb,
} from './glbCrypto';

function makeGlbBytes(size: number): ArrayBuffer {
  const buf = new ArrayBuffer(size);
  const view = new Uint8Array(buf);
  if (size >= 4) {
    view[0] = 0x67; // g
    view[1] = 0x6c; // l
    view[2] = 0x54; // T
    view[3] = 0x46; // F
    for (let i = 4; i < size; i += 1) {
      view[i] = i % 251;
    }
  }
  return buf;
}

async function generateRandomKeyB64(): Promise<string> {
  const raw = webcrypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64(raw);
}

describe('validateGlb', () => {
  it('accepts valid glTF magic bytes within limit and flags >20 MiB warning', () => {
    const small = validateGlb(makeGlbBytes(128));
    expect(small).toEqual({ ok: true, isLargeMobileWarning: false });

    const atThreshold = validateGlb(makeGlbBytes(LARGE_MODEL_WARNING_BYTES));
    expect(atThreshold).toEqual({ ok: true, isLargeMobileWarning: false });

    const large = validateGlb(makeGlbBytes(LARGE_MODEL_WARNING_BYTES + 1));
    expect(large).toEqual({ ok: true, isLargeMobileWarning: true });
  });

  it('rejects empty, oversized, and non-glTF buffers', () => {
    expect(validateGlb(new ArrayBuffer(0))).toEqual({ ok: false, reason: 'empty' });
    expect(validateGlb(new ArrayBuffer(MAX_MODEL_BYTES + 1))).toEqual({
      ok: false,
      reason: 'too_large',
    });

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]).buffer;
    expect(validateGlb(png)).toEqual({ ok: false, reason: 'not_glb' });

    const short = new Uint8Array([0x67, 0x6c, 0x54]).buffer;
    expect(validateGlb(short)).toEqual({ ok: false, reason: 'not_glb' });
  });
});

describe('AES-256-GCM model crypto', () => {
  it('encrypts with [12B IV || ciphertext+tag] and decrypts back identically', async () => {
    const keyB64 = await generateRandomKeyB64();
    const plain = makeGlbBytes(256);

    const encrypted = await encryptModel(plain, keyB64);
    expect(encrypted.byteLength).toBe(plain.byteLength + 28);

    const decrypted = await decryptModel(encrypted, keyB64);
    expect(new Uint8Array(decrypted)).toEqual(new Uint8Array(plain));
  });

  it('rejects tampered payloads, short payloads, and wrong keys', async () => {
    const keyB64 = await generateRandomKeyB64();
    const otherKeyB64 = await generateRandomKeyB64();
    const encrypted = await encryptModel(makeGlbBytes(64), keyB64);

    const tampered = new Uint8Array(encrypted.slice(0));
    const lastIdx = tampered.length - 1;
    tampered[lastIdx] = (tampered[lastIdx] ?? 0) ^ 0xff;
    await expect(decryptModel(tampered.buffer, keyB64)).rejects.toThrow();

    await expect(decryptModel(encrypted, otherKeyB64)).rejects.toThrow();
    await expect(decryptModel(new ArrayBuffer(27), keyB64)).rejects.toThrow();
  });

  it('round-trips base64 conversions cleanly', () => {
    const source = new Uint8Array([0, 1, 127, 128, 255]);
    expect(base64ToBytes(bytesToBase64(source))).toEqual(source);
  });
});

describe('fetchWithProgress', () => {
  it('fetches with cache: no-store and reports monotonic 0..100 progress', async () => {
    const chunkA = new Uint8Array([1, 2, 3, 4]);
    const chunkB = new Uint8Array([5, 6, 7, 8, 9, 10]);
    const total = chunkA.byteLength + chunkB.byteLength;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunkA);
        controller.enqueue(chunkB);
        controller.close();
      },
    });

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { 'Content-Length': String(total) },
      }),
    );

    const progressValues: number[] = [];
    const result = await fetchWithProgress(
      'https://r2.example.com/model.enc',
      (pct) => progressValues.push(pct),
      mockFetch,
    );

    expect(mockFetch).toHaveBeenCalledWith('https://r2.example.com/model.enc', {
      cache: 'no-store',
    });
    expect(new Uint8Array(result)).toEqual(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));
    expect(progressValues.length).toBeGreaterThanOrEqual(2);
    expect(progressValues[0]).toBe(0);
    expect(progressValues[progressValues.length - 1]).toBe(100);
    for (let i = 1; i < progressValues.length; i += 1) {
      expect(progressValues[i]!).toBeGreaterThanOrEqual(progressValues[i - 1]!);
    }
  });
});
