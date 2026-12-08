import { z } from 'zod';
import { MAX_MODEL_BYTES, QUOTE_STATUSES } from './constants';

const requiredTrimmedString = (fieldName: string) =>
  z.string().trim().min(1, `${fieldName} is required`);

const nullableTrimmedString = z
  .string()
  .transform((value) => {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .nullable();

const optionalNullableTrimmedString = nullableTrimmedString.optional();

const epochMsSchema = z.number().int().positive();

export const quoteStatusSchema = z.enum(QUOTE_STATUSES);

export const createClientSchema = z.object({
  name: requiredTrimmedString('Client name'),
  phone: nullableTrimmedString.optional().default(null),
  notes: nullableTrimmedString.optional().default(null),
});

export const updateClientSchema = z
  .object({
    name: requiredTrimmedString('Client name').optional(),
    phone: optionalNullableTrimmedString,
    notes: optionalNullableTrimmedString,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const createQuoteSchema = z
  .object({
    clientId: nullableTrimmedString.optional().default(null),
    clientName: nullableTrimmedString.optional().default(null),
    title: requiredTrimmedString('Project title'),
    quoteRef: nullableTrimmedString.optional().default(null),
    notes: nullableTrimmedString.optional().default(null),
    internalNotes: nullableTrimmedString.optional().default(null),
    r2Key: requiredTrimmedString('Storage object key'),
    expiresAt: epochMsSchema,
  })
  .refine((data) => Boolean(data.clientId || data.clientName), {
    message: 'Either a registered clientId or an unregistered clientName is required',
  });

export const approveQuoteSchema = z
  .object({
    clientId: requiredTrimmedString('Client ID').optional(),
    client: createClientSchema.optional(),
  })
  .optional();

export const updateQuoteSchema = z
  .object({
    title: requiredTrimmedString('Project title').optional(),
    quoteRef: optionalNullableTrimmedString,
    notes: optionalNullableTrimmedString,
    internalNotes: optionalNullableTrimmedString,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const replaceModelSchema = z.object({
  r2Key: requiredTrimmedString('Storage object key'),
});

export const extendLinkSchema = z.object({
  expiresAt: epochMsSchema,
});

export const initUploadRequestSchema = z.object({
  byteLength: z.number().int().min(1).max(MAX_MODEL_BYTES),
});

/**
 * Public viewer DTO returned by `GET /api/public/quotes/:token`.
 * Strictly excludes `internalNotes`, `r2Key`, and admin identifiers.
 */
export const publicViewerResponseSchema = z
  .object({
    title: requiredTrimmedString('Project title'),
    clientName: requiredTrimmedString('Client name'),
    quoteRef: z.string().nullable(),
    notes: z.string().nullable(),
    expiresAt: epochMsSchema,
    downloadUrl: requiredTrimmedString('Download URL'),
    encKeyB64: requiredTrimmedString('Encryption key'),
  })
  .strict();

export type CreateClientInput = z.infer<typeof createClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;
export type CreateQuoteInput = z.input<typeof createQuoteSchema>;
export type ApproveQuoteInput = z.input<typeof approveQuoteSchema>;
export type UpdateQuoteInput = z.infer<typeof updateQuoteSchema>;
export type ReplaceModelInput = z.infer<typeof replaceModelSchema>;
export type ExtendLinkInput = z.infer<typeof extendLinkSchema>;
export type InitUploadRequest = z.infer<typeof initUploadRequestSchema>;
export type PublicViewerResponse = z.infer<typeof publicViewerResponseSchema>;
