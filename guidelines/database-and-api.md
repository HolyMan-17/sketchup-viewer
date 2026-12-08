# Database & Backend API Guidelines

## 1. Locked SQLite Schema (5 Tables)

All timestamps (`created_at`, `updated_at`, `expires_at`, `revoked_at`) MUST be stored as **UTC Unix epoch milliseconds** (`INTEGER`).
Every SQLite connection MUST execute:
```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

### Canonical DDL

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id          TEXT    PRIMARY KEY,                                     -- Clerk user ID (user_...)
  name        TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  role        TEXT    NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin')),
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at  INTEGER NOT NULL
);

CREATE TABLE clients (
  id          TEXT    PRIMARY KEY,                                     -- UUID
  name        TEXT    NOT NULL CHECK (length(trim(name)) > 0),
  phone       TEXT             CHECK (phone IS NULL OR length(trim(phone)) > 0),
  notes       TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL CHECK (updated_at >= created_at)
);

CREATE TABLE quotes (
  id             TEXT    PRIMARY KEY,                                  -- UUID
  client_id      TEXT    NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  created_by     TEXT    NOT NULL REFERENCES users(id)   ON DELETE RESTRICT,
  title          TEXT    NOT NULL CHECK (length(trim(title)) > 0),
  quote_ref      TEXT    UNIQUE   CHECK (quote_ref IS NULL OR length(trim(quote_ref)) > 0),
  notes          TEXT,                                                 -- Client-visible in 3D viewer HUD
  internal_notes TEXT,                                                 -- Admin-only (never exposed publicly)
  status         TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL CHECK (updated_at >= created_at)
);

CREATE TABLE models (
  quote_id    TEXT    PRIMARY KEY REFERENCES quotes(id) ON DELETE CASCADE,
  r2_key      TEXT    NOT NULL UNIQUE,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE share_links (
  id          TEXT    PRIMARY KEY,                                     -- UUID
  quote_id    TEXT    NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  token       TEXT    NOT NULL UNIQUE CHECK (length(token) >= 16),     -- 21-char nanoid
  expires_at  INTEGER NOT NULL CHECK (expires_at > created_at),
  revoked_at  INTEGER          CHECK (revoked_at IS NULL OR revoked_at >= created_at),
  created_at  INTEGER NOT NULL
);

CREATE INDEX idx_clients_name           ON clients(name);
CREATE INDEX idx_quotes_client_id       ON quotes(client_id);
CREATE INDEX idx_quotes_status          ON quotes(status);
CREATE INDEX idx_share_links_quote_id   ON share_links(quote_id);
CREATE INDEX idx_share_links_expires_at ON share_links(expires_at);
```

### Schema Invariants
- Keep Drizzle ORM definitions (`viewer-backend/src/db/schema.ts`) and SQL migrations 100% identical to the DDL above, including every `CHECK` constraint, `ON DELETE` clause, and index.
- Do NOT add extra columns to any table without an explicit plan update. Keep strictly to the canonical columns above: no extra contact/PII fields beyond `clients.phone`, no view tracking columns, and no stored keys, IVs, or file-size/revision columns on `models`.
- Normalize empty strings on optional text inputs (`phone`, `quote_ref`, `notes`, `internal_notes`) to `null` before inserting/updating so `CHECK (... IS NULL OR length(trim(...)) > 0)` constraints behave cleanly.

---

## 2. Transaction & Lifecycle Rules

- **Create Quote (`POST /api/admin/quotes`):** Must wrap `quotes` insert + `models` insert + initial `share_links` insert in a single SQLite transaction (`db.transaction(...)`). Generate `token` using `nanoid(21)` (126+ bits of entropy).
- **Replace Model (`PUT /api/admin/quotes/:id/model`):** Verify quote exists and is not `rejected`. Capture `oldR2Key`, update/upsert `models` inside a transaction (`updated_at = now`), bump `quotes.updated_at`, then delete `oldR2Key` from R2 (if R2 delete fails, log structured warning for manual sweep without failing the replacement).
- **Reject Quote (`POST /api/admin/quotes/:id/reject`):**
  1. Look up quote + `models` row.
  2. Inside a SQLite transaction: set `quotes.status = 'rejected'`, `quotes.updated_at = now`; revoke all unrevoked `share_links` (`revoked_at = now`); delete the `models` row.
  3. Delete `r2_key` from R2 storage. (If R2 deletion fails, roll back or fail cleanly so orphaned objects are not silently lost, or retry cleanly—test both paths!) Prefer deleting R2 object first or safely handling missing keys (`NoSuchKey` treated as idempotent success) so retries always converge cleanly.
- **Approve Quote (`POST /api/admin/quotes/:id/approve`):** Set `quotes.status = 'approved'`, `quotes.updated_at = now`. Requires that a `models` row currently exists (cannot approve an already-purged/rejected quote without re-uploading).
- **Extend / Re-open Link (`PATCH /api/admin/quotes/:id/link`):** Requires quote status != `'rejected'` and a `models` row exists. Updates the active/latest `share_links` row (`expires_at = newExpiresAt`, `revoked_at = null`)—or creates a new `share_links` row if requested/none exists. Validate `newExpiresAt > existing.created_at` and `newExpiresAt > now`.
- **Hourly Expired-Model Cleanup Job:**
  - Runs at configurable interval (default `3600000` ms) and never crashes the Express process on transient storage errors.
  - Selects `models` where:
    - `quotes.status = 'pending'` (NEVER touches `'approved'`)
    - Every `share_links` row for that quote has `expires_at <= now - (EXPIRED_GRACE_DAYS * 86400000)` (or `revoked_at` does not rescue an expired unapproved quote past grace).
  - Deletes R2 object (treating missing key as success) and deletes the `models` row while preserving `quotes` and `clients`.

---

## 3. Express App & Security Conventions

### App Factory (`createApp(deps)`)
- Always export a `createApp(deps)` factory from `viewer-backend/src/app.ts` accepting injected `db`, `storage`, `env`, `verifyAdminAuth` (defaulting to `@clerk/express`), and `clock` (`() => Date.now()`).
- `viewer-backend/src/server.ts` creates production dependencies, runs migrations, starts the cleanup scheduler, and calls `app.listen(env.PORT, '127.0.0.1')`.
- Tests invoke `createApp(...)` directly with Supertest + `:memory:` SQLite + in-memory `ModelStorage` + stubbed auth verifier.

### Middleware Order
1. `helmet()` (with strict defaults; API serves JSON only).
2. `cors({ origin: [env.FRONTEND_ORIGIN], credentials: false, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Authorization'] })`.
3. `express.json({ limit: '128kb' })` (remember: 3D `.glb` binaries NEVER pass through Express!).
4. Health check: `GET /api/health` (verifies SQLite `SELECT 1` is responsive, returns `{ ok: true }`).
5. Public viewer route (`/api/public/quotes/:token`):
   - Protected by `express-rate-limit` (e.g., 60 req/min per IP in production; configurable for tests).
   - **Zero Clerk middleware or calls.**
   - Must always set `Cache-Control: no-store, private` and `Pragma: no-cache` on responses.
   - Must NEVER leak `internal_notes`, `r2_key`, or internal stack traces.
   - Returns structured statuses so the UI distinguishes unavailable/expired/rejected cleanly (`404` for unknown token, `410` for expired/revoked/rejected/purged with generic `{ error: { code: 'LINK_UNAVAILABLE', reason: 'expired' | 'revoked' | 'rejected' } }`—never leaking sensitive info).
6. Admin routes (`/api/admin/*`):
   - Protected by `@clerk/express` `clerkMiddleware({ authorizedParties: [env.FRONTEND_ORIGIN] })` + `requireAdmin(deps)`.
   - `requireAdmin` verifies `getAuth(req).userId` exists AND `ALLOWED_ADMIN_USER_IDS` includes `userId` (401 if unauthenticated, 403 if not allowlisted or `users.is_active === 0`).
   - On first authenticated request for an allowlisted `userId` not yet in `users`, upsert/insert the row into `users` (fetching display name from Clerk Backend API in production, or using injected user lookup).

### Validation & Error Envelope
- Validate every `req.params`, `req.query`, and `req.body` with shared Zod schemas from `packages/shared`.
- Return a consistent error envelope:
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable message",
      "details": {}
    }
  }
  ```
- Map SQLite `UNIQUE` / `FOREIGN KEY` / `CHECK` violations cleanly to `409` or `400` rather than exposing raw `500` SQLite driver errors.

---

## 4. HKDF & Cloudflare R2 Presign Spec

- **Key Derivation:** Node `crypto.hkdfSync('sha256', Buffer.from(MODEL_ENCRYPTION_SECRET, 'utf8'), Buffer.from('sketchup-viewer-model-v1', 'utf8'), Buffer.from(r2Key, 'utf8'), 32)` -> base64 encoded `encKeyB64`.
- **Upload Limit:** Enforce `MAX_MODEL_BYTES = 52_428_800` (50 MiB). Include `ContentLength` / size validation on presigned PUT URLs (or R2 bucket policy + `ContentLength` check). Note: encrypted blob size is `plaintext.byteLength + 12 (IV) + 16 (GCM tag) = plaintext + 28 bytes`; allow `MAX_ENCRYPTED_MODEL_BYTES = 52_428_800 + 28` on R2 PUT while enforcing `<= 52_428_800` on plaintext `.glb` in browser & Zod metadata if passed.
- **Presigned TTLs:**
  - Admin upload `PUT` URL: **300 seconds (5 minutes)**.
  - Client viewer `GET` URL: **60 seconds (1 minute)**.
- **R2 Bucket CORS Configuration (documented in `README.md`):**
  - `AllowedOrigins`: `[https://quotes.<domain>]` (plus dev origin during local R2 testing)
  - `AllowedMethods`: `["GET", "PUT", "HEAD"]`
  - `AllowedHeaders`: `["Content-Type", "Content-Length"]`
  - `ExposeHeaders`: `["Content-Length", "ETag"]`
