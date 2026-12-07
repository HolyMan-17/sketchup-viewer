# Architecture Guidelines

## 1. System Topology

The system is intentionally split so the public frontend and heavy 3D asset transfers put **zero bandwidth or compute load** on the VPS hosting existing services.

```text
+-------------------------------------------------------------------+
|  Browser (Admin on Desktop  /  Client via WhatsApp Mobile & Web)  |
|  https://quotes.<domain>  (Cloudflare Pages - Static SPA + 3D)    |
+------------------------+-------------------------+----------------+
                         |                         |
       HTTPS JSON API    |                         | Direct HTTPS PUT/GET
       (no 3D payloads)  |                         | (AES-256-GCM encrypted .glb)
                         v                         v
+--------------------------------+   +------------------------------+
|  VPS: Isolated Nginx Block     |   |  Cloudflare R2 Bucket        |
|  https://api.quotes.<domain>   |   |  (10 GB free, $0 egress)     |
|        | proxy_pass            |   |  Stores [12B IV||ciphertext] |
|        v                       |   +------------------------------+
|  127.0.0.1:4100                |
|  Standalone Docker Container   |
|  • Express + @clerk/express    |   +------------------------------+
|  • SQLite (WAL) in volume      |<->|  Clerk (Auth Service)        |
|  • Hourly cleanup job          |   |  Invite-Only, JWT + JWKS     |
+--------------------------------+   +------------------------------+
```

---

## 2. Repository Structure

```text
sketchup-viewer/
├── agent.md
├── PLAN/
│   └── implementation-plan.md
├── guidelines/
│   ├── architecture.md
│   ├── database-and-api.md
│   ├── testing-and-verification.md
│   └── frontend-and-3d.md
├── apps/
│   ├── api/                         # Express + Drizzle SQLite + @clerk/express + R2/HKDF + cleanup
│   └── web/                         # Vite + React + Tailwind + Three.js + lazy Clerk + CF Pages
├── packages/
│   └── shared/                      # Shared Zod schemas, DTOs, constants (50 MiB limit, statuses)
├── deploy/
│   ├── docker-compose.yml           # Standalone VPS container (127.0.0.1:4100 + sqlite volume)
│   └── nginx.api.conf.example       # Isolated Nginx server block for api.quotes.<domain>
├── package.json                     # pnpm workspaces + unified test/typecheck/build scripts
└── README.md
```

---

## 3. End-to-End Data & Encryption Flow

### 3.1 Key Derivation (`HKDF-SHA256`)
- No encryption keys or IVs are stored in SQLite.
- The Express API holds a high-entropy `MODEL_ENCRYPTION_SECRET` in environment configuration.
- For any R2 object key (`r2_key`), the 256-bit AES-GCM key is derived deterministically via:
  `HKDF-SHA256(ikm = MODEL_ENCRYPTION_SECRET, salt = "sketchup-viewer-model-v1", info = r2_key, length = 32 bytes)`
- The random 12-byte IV is generated in the admin browser per upload and prepended directly to the encrypted binary payload: `[12-byte IV || ciphertext + 16-byte GCM tag]`.

### 3.2 Admin Upload & Revision Flow
1. Admin selects or drags a `.glb` file (`<= 52,428,800` bytes / 50 MiB; soft UI warning above 20 MiB).
2. Browser verifies the first 4 bytes match the binary glTF magic header (`0x67 0x6C 0x54 0x46` = `"glTF"`) and loads a local Three.js preview.
3. Admin requests upload initialization from Express (`POST /api/admin/uploads/init`).
4. Express creates a fresh UUID-based `r2_key`, derives `encKeyB64` via HKDF, and creates a short-lived presigned R2 `PUT` URL capped at `52,428,800` bytes plaintext (`+ 28` bytes IV/GCM tag).
5. Admin browser generates a random 12-byte IV, encrypts the `.glb` in memory using Web Crypto `AES-GCM`, prepends the 12-byte IV, and uploads directly to R2.
6. Admin submits `POST /api/admin/quotes` (new quote) or `PUT /api/admin/quotes/:id/model` (replace `.glb` on existing quote). On replacement, Express updates `models` (`r2_key`, `updated_at`) and deletes the superseded R2 object.

### 3.3 Client Public View Flow (`/v/:token`)
1. Client opens `https://quotes.<domain>/v/<token>` (commonly from WhatsApp mobile or desktop browser).
2. The SPA loads with **zero Clerk JavaScript** and calls `GET https://api.quotes.<domain>/api/public/quotes/<token>`.
3. Express runs a **read-only** SQLite lookup verifying:
   - `share_links.token` exists
   - `share_links.revoked_at IS NULL`
   - `share_links.expires_at > now`
   - `quotes.status != 'rejected'`
   - `models` row exists for the quote
4. If valid, Express derives `encKeyB64` from `models.r2_key`, generates a **60-second presigned R2 `GET` URL**, and responds with `Cache-Control: no-store` containing `{ title, clientName, quoteRef, notes, expiresAt, downloadUrl, encKeyB64 }` (never returning `internal_notes` or `r2_key`).
5. Client browser downloads the encrypted blob directly from R2 (tracking progress via `ReadableStream`), slices bytes `[0..12)` as the IV, decrypts bytes `[12..]` in memory via Web Crypto `AES-GCM`, and hands the `ArrayBuffer` straight to Three.js `GLTFLoader.parse()`.

---

## 4. Quote Lifecycle State Machine

```text
  [Create Quote] ──▶ status = 'pending' + models row + share_links row (default 48h)
                          │
       ┌──────────────────┼───────────────────────┐
       ▼                  ▼                       ▼
 [Admin Approves]   [Expires Naturally]    [Admin Rejects]
 status='approved'  status stays 'pending'  status='rejected'
  • R2 retained      • After 7-day grace:    • Immediate R2 delete
    indefinitely       hourly job deletes    • Delete models row
  • Link obeys         R2 + models row       • Revoke active links
    expires_at         (keeps quote row)     • Keeps quote history
  • Can extend/edit
```

---

## 5. VPS Isolation & Storage Adapters

- **Port Binding:** Docker Compose publishes Express strictly to `127.0.0.1:4100:4100`. Nothing binds to `0.0.0.0`.
- **Reverse Proxy:** Existing host Nginx proxies `https://api.quotes.<domain>` to `http://127.0.0.1:4100` in one self-contained `server` block.
- **Same Root Domain:** `quotes.<domain>` and `api.quotes.<domain>` share a root domain. CORS allows `https://quotes.<domain>` explicitly (plus local Vite origin in dev).
- **Storage Adapter Pattern:** Express uses an injectable `ModelStorage` interface (`createUploadUrl`, `createDownloadUrl`, `deleteObject`, plus local dev PUT/GET routes when `STORAGE_MODE=local`) so all tests and offline local development work without real R2 credentials, while production uses `@aws-sdk/client-s3` against R2.

---

## 6. Explicit Non-Goals & Anti-Patterns

Agents MUST NOT introduce any of the following:
- Do NOT add PaaS orchestrators or extra containers (DB, Redis, queues) on the VPS. Keep it to one lightweight Express + SQLite container.
- Do NOT attempt server-side `.skp` file parsing or conversion. Input format is `.glb` only.
- Do NOT proxy `.glb` uploads or downloads through Express or Nginx in production. Always transfer directly between browser and R2.
- Do NOT bundle or mount `@clerk/react` on the public viewer route (`/v/:token`).
- Do NOT add a download button, export feature, or dimension/measurement overlay to the client 3D viewer.
- Do NOT store encryption keys, IVs, extra PII/contact columns beyond `clients.phone`, or view analytics in SQLite.
