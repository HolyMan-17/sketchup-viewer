/** Maximum plaintext `.glb` file size (50 MiB). */
export const MAX_MODEL_BYTES = 52_428_800;

/** AES-256-GCM overhead: 12-byte IV prefix + 16-byte authentication tag. */
export const MODEL_ENCRYPTION_OVERHEAD_BYTES = 28;

/** Maximum encrypted payload size stored in R2 (`MAX_MODEL_BYTES + 28`). */
export const MAX_ENCRYPTED_MODEL_BYTES = MAX_MODEL_BYTES + MODEL_ENCRYPTION_OVERHEAD_BYTES;

/** Threshold (20 MiB) above which mobile cellular download warning is shown. */
export const LARGE_MODEL_WARNING_BYTES = 20 * 1024 * 1024;

/** Default share link lifetime (48 hours in milliseconds). */
export const DEFAULT_LINK_TTL_MS = 48 * 60 * 60 * 1000;

/** Days after link expiry before unapproved `pending` models are purged. */
export const EXPIRED_GRACE_DAYS = 7;

/** Canonical quote lifecycle statuses. */
export const QUOTE_STATUSES = ['pending', 'approved', 'rejected'] as const;

export type QuoteStatus = (typeof QUOTE_STATUSES)[number];
