import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LINK_TTL_MS,
  EXPIRED_GRACE_DAYS,
  LARGE_MODEL_WARNING_BYTES,
  MAX_ENCRYPTED_MODEL_BYTES,
  MAX_MODEL_BYTES,
  QUOTE_STATUSES,
  approveQuoteSchema,
  createClientSchema,
  createQuoteSchema,
  extendLinkSchema,
  initUploadRequestSchema,
  publicViewerResponseSchema,
  quoteStatusSchema,
  updateClientSchema,
  updateQuoteSchema,
} from './index';

describe('shared constants', () => {
  it('locks canonical size, TTL, and retention constants', () => {
    expect(MAX_MODEL_BYTES).toBe(52_428_800);
    expect(MAX_ENCRYPTED_MODEL_BYTES).toBe(52_428_828);
    expect(LARGE_MODEL_WARNING_BYTES).toBe(20 * 1024 * 1024);
    expect(DEFAULT_LINK_TTL_MS).toBe(48 * 60 * 60 * 1000);
    expect(EXPIRED_GRACE_DAYS).toBe(7);
    expect(QUOTE_STATUSES).toEqual(['pending', 'approved', 'rejected']);
  });
});

describe('client schemas', () => {
  it('trims client name and normalizes blank optional fields to null', () => {
    const parsed = createClientSchema.parse({
      name: '  Elena Vance  ',
      phone: '   ',
      notes: '',
    });

    expect(parsed).toEqual({
      name: 'Elena Vance',
      phone: null,
      notes: null,
    });
  });

  it('rejects blank client names', () => {
    expect(() => createClientSchema.parse({ name: '   ' })).toThrow();
    expect(() => updateClientSchema.parse({ name: '' })).toThrow();
  });

  it('allows partial client updates while preserving nullable fields', () => {
    const parsed = updateClientSchema.parse({
      phone: ' +1 555 0142 ',
      notes: '  Kitchen island walnut  ',
    });

    expect(parsed).toEqual({
      phone: '+1 555 0142',
      notes: 'Kitchen island walnut',
    });
  });
});

describe('quote and link schemas', () => {
  it('validates quote creation with registered clientId and normalizes optional blank fields', () => {
    const parsed = createQuoteSchema.parse({
      clientId: 'client-123',
      title: '  Walnut Pantry & Island  ',
      quoteRef: '   ',
      notes: '  Soft-close hinges  ',
      internalNotes: '',
      r2Key: 'models/uuid-1.glb.enc',
      expiresAt: 1_800_000_000_000,
    });

    expect(parsed).toEqual({
      clientId: 'client-123',
      clientName: null,
      title: 'Walnut Pantry & Island',
      quoteRef: null,
      notes: 'Soft-close hinges',
      internalNotes: null,
      r2Key: 'models/uuid-1.glb.enc',
      expiresAt: 1_800_000_000_000,
    });
  });

  it('validates unregistered quick quotes with clientName only and rejects missing client identity', () => {
    const quick = createQuoteSchema.parse({
      clientId: null,
      clientName: '  Visitante Rápido  ',
      title: 'Mesa de Comedor',
      r2Key: 'models/uuid-2.glb.enc',
      expiresAt: 1_800_000_000_000,
    });

    expect(quick.clientId).toBeNull();
    expect(quick.clientName).toBe('Visitante Rápido');

    expect(() =>
      createQuoteSchema.parse({
        clientId: null,
        clientName: '   ',
        title: 'Mesa de Comedor',
        r2Key: 'models/uuid-2.glb.enc',
        expiresAt: 1_800_000_000_000,
      }),
    ).toThrow();
  });

  it('validates optional client registration payload when approving a quote', () => {
    expect(approveQuoteSchema.parse(undefined)).toBeUndefined();
    expect(
      approveQuoteSchema.parse({
        client: { name: '  Luis Pérez  ', phone: '+58 414 000 1111', notes: '' },
      }),
    ).toEqual({
      client: { name: 'Luis Pérez', phone: '+58 414 000 1111', notes: null },
    });
  });

  it('rejects blank quote titles and invalid statuses', () => {
    expect(() =>
      createQuoteSchema.parse({
        clientId: 'c1',
        title: '   ',
        r2Key: 'models/1.enc',
        expiresAt: 1_800_000_000_000,
      }),
    ).toThrow();

    expect(() => quoteStatusSchema.parse('archived')).toThrow();
    expect(quoteStatusSchema.parse('approved')).toBe('approved');
  });

  it('validates quote updates and link extension payloads', () => {
    expect(
      updateQuoteSchema.parse({
        title: '  Updated Kitchen  ',
        quoteRef: '',
      }),
    ).toEqual({
      title: 'Updated Kitchen',
      quoteRef: null,
    });

    expect(extendLinkSchema.parse({ expiresAt: 1_800_000_100_000 })).toEqual({
      expiresAt: 1_800_000_100_000,
    });
    expect(() => extendLinkSchema.parse({ expiresAt: 0 })).toThrow();
  });
});

describe('upload and public viewer schemas', () => {
  it('enforces the 50 MiB plaintext upload limit', () => {
    expect(initUploadRequestSchema.parse({ byteLength: 1 })).toEqual({ byteLength: 1 });
    expect(initUploadRequestSchema.parse({ byteLength: MAX_MODEL_BYTES })).toEqual({
      byteLength: MAX_MODEL_BYTES,
    });
    expect(() => initUploadRequestSchema.parse({ byteLength: 0 })).toThrow();
    expect(() => initUploadRequestSchema.parse({ byteLength: -5 })).toThrow();
    expect(() => initUploadRequestSchema.parse({ byteLength: MAX_MODEL_BYTES + 1 })).toThrow();
  });

  it('validates public viewer payload and strictly forbids internal fields', () => {
    const valid = publicViewerResponseSchema.parse({
      title: 'Oak Wardrobe',
      clientName: 'Elena Vance',
      quoteRef: 'Q-2026-01',
      notes: 'Natural matte lacquer',
      expiresAt: 1_800_000_000_000,
      downloadUrl: 'https://r2.example.com/presigned',
      encKeyB64: 'base64key==',
    });
    expect(valid.title).toBe('Oak Wardrobe');

    expect(() =>
      publicViewerResponseSchema.parse({
        ...valid,
        internalNotes: 'Cost margin 35%',
      }),
    ).toThrow();

    expect(() =>
      publicViewerResponseSchema.parse({
        ...valid,
        r2Key: 'models/secret-key.enc',
      }),
    ).toThrow();
  });
});
