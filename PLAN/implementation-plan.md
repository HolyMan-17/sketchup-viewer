# Implementation Plan: 3D Woodwork Quote Viewer

> Follow [`agent.md`](../agent.md) and all documents in [`guidelines/`](../guidelines/) at every step.
> Every step follows strict **TDD (Red -> Green -> Refactor)**, uses **Core** (`*.core.test.*` / `*.core.spec.*`) vs. **Temporary** (`*.temp.test.*` / `*.temp.spec.*`) tests with mandatory cleanup, converts every bug into a permanent Core test, runs Playwright UI E2E (`pnpm test:e2e`) and React Doctor (`pnpm react:doctor`) on UI steps, and concludes with an independent **Verification Agent Gate** before moving on.

---

## 1. System Overview & Target Layout

- **Frontend (`viewer-frontend`):** React + Vite + TypeScript + Tailwind CSS + Three.js (`GLTFLoader`, `DRACOLoader`, `OrbitControls`, `RoomEnvironment`), deployed to **Cloudflare Pages** (`quotes.<domain>`). Clerk (`@clerk/react`) is lazy-loaded ONLY on `/admin/*` and `/sign-in`. Built **first** (with a dev-only pluggable `VITE_API_MODE=mock` adapter behind the typed `ApiClient`) so UI/UX and 3D interactions can be shaped before wiring Express.js.
- **Backend (`viewer-backend`):** Node.js 22 + **Express** + TypeScript + `@clerk/express` + `cors` + `helmet` + `express-rate-limit` + Zod + SQLite (`better-sqlite3`, WAL mode, `PRAGMA foreign_keys = ON`) + Drizzle ORM, deployed as a **standalone Docker Compose container** on the VPS (`127.0.0.1:4100`) behind an isolated **Nginx** `server` block (`api.quotes.<domain>`).
- **Storage & Encryption:** **Cloudflare R2** storing client-side **AES-256-GCM encrypted** `.glb` blobs (`[12-byte IV || ciphertext]`). Keys are derived on demand via **`HKDF-SHA256(MODEL_ENCRYPTION_SECRET, r2_key)`** (zero keys stored in SQLite). Direct browser <-> R2 uploads/downloads keep VPS bandwidth at zero.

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
├── viewer-frontend/
├── viewer-backend/
├── packages/
│   └── shared/
├── deploy/
│   ├── docker-compose.yml
│   └── nginx.api.conf.example
├── package.json
└── README.md
```

---

## 2. Step-by-Step TDD Execution Plan

---

## Phase A — Workspace & Shared Contracts

### Step 0: Workspace, Test Harness & Shared Contracts
- **Objective:** Initialize the pnpm monorepo (`viewer-backend`, `viewer-frontend`, `packages/shared`), strict TypeScript configuration, Vitest multi-class test scripts (`test:core`, `test:temp`, `test:all`, `check:no-temp-tests`), UI verification scripts (`test:e2e`, `react:doctor` wired for `viewer-frontend` in Step 1), and shared Zod DTOs/constants (`MAX_MODEL_BYTES = 52_428_800`, quote statuses, expiry defaults, public viewer response DTO `{ title, clientName, quoteRef, notes, expiresAt, downloadUrl, encKeyB64 }`).
- **Files / Modules:**
  - `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitignore`
  - `scripts/check-no-temp-tests.mjs` (fails with non-zero exit if any `*.temp.test.*` or `*.temp.spec.*` file exists)
  - `packages/shared/package.json`, `packages/shared/src/constants.ts`, `packages/shared/src/schemas.ts`, `packages/shared/src/index.ts`
  - `packages/shared/src/schemas.core.test.ts`
- **Core Tests (TDD First):**
  - `packages/shared/src/schemas.core.test.ts`: validates client creation/update DTOs, quote creation/edit DTOs, expiry bounds (`expiresAt > now`), status enum (`pending | approved | rejected`), blank-string rejection, public viewer response shape, and `MAX_MODEL_BYTES` (`52_428_800` / 50 MiB) boundary checks.
- **Temporary Tests & Cleanup:**
  - Any `*.temp.test.ts` probes written while shaping Zod transforms MUST be folded into `schemas.core.test.ts` or deleted before finishing Step 0.
- **Acceptance Criteria:**
  - `pnpm test:core` runs only `*.core.test.*` files and passes.
  - `pnpm test:temp` targets `*.temp.test.*` cleanly.
  - `pnpm check:no-temp-tests` passes (`0` temp test files).
  - `pnpm typecheck` and `pnpm build` succeed.
- **Verification Agent Gate:** Separate verification agent audits workspace scripts, verifies `check:no-temp-tests` catches a temporary `.temp.test.ts` probe and exits `0` once removed, and runs `pnpm test:core && pnpm check:no-temp-tests && pnpm typecheck && pnpm build`.

---

## Phase B — Frontend First (`viewer-frontend`)

### Step 1: Frontend Foundation, Lazy Clerk Boundary, Browser Crypto/GLB Utils & Pluggable API Client
- **Objective:** Scaffold `viewer-frontend` (Vite + React + Tailwind + React Router), WhatsApp static OG tags, Cloudflare Pages `_redirects`, lazy-loaded Clerk admin shell (strictly absent from public viewer chunks), `.glb` magic-byte validator, Web Crypto AES-256-GCM encrypt/decrypt + streaming progress utilities, and a typed `ApiClient` interface with an in-memory mock adapter (`VITE_API_MODE=mock`) for interactive frontend-first development before Express is wired.
- **Files / Modules:**
  - `viewer-frontend/package.json`, `viewer-frontend/vite.config.ts`, `viewer-frontend/playwright.config.ts`, `viewer-frontend/index.html`, `viewer-frontend/public/_redirects`
  - `viewer-frontend/public/og-preview.png` (or static branded shop OG asset)
  - `viewer-frontend/public/draco/*` (self-hosted Draco decoders copied from `three/examples/jsm/libs/draco/`)
  - `viewer-frontend/src/App.tsx`, `viewer-frontend/src/admin/AdminRoot.tsx` (lazy boundary mounting `<ClerkProvider>`)
  - `viewer-frontend/src/lib/glbCrypto.ts` (magic-byte `"glTF"` check, 50 MiB limit, >20 MiB warning flag, AES-GCM encrypt/decrypt with 12B IV prefix, streaming fetch with progress callback)
  - `viewer-frontend/src/lib/apiClient.ts` (`ApiClient` contract + HTTP implementation)
  - `viewer-frontend/src/lib/mockApiClient.ts` (dev-only `VITE_API_MODE=mock` in-memory implementation supporting clients, quotes, encrypted `.glb` upload/download simulation, expiry, approve/reject)
  - `viewer-frontend/src/lib/glbCrypto.core.test.ts`
  - `viewer-frontend/src/routes.core.test.tsx`
  - `viewer-frontend/e2e/routes.core.spec.ts` (Playwright smoke check verifying `/v/:token` loads with zero Clerk network requests and zero uncaught page errors)
- **Core Tests (TDD First):**
  - `glbCrypto.core.test.ts`:
    - Accepts valid `"glTF"` magic-byte buffer `<= 52_428_800` bytes; flags `isLargeMobileWarning: true` when `> 20 MiB`.
    - Rejects non-`.glb` magic bytes (e.g., ZIP/PNG/text renamed `.glb`), empty buffers, and files `> 50 MiB`.
    - Encrypts `.glb` bytes (`[12B IV || ciphertext]`) and decrypts back identically using Web Crypto; rejects corrupted ciphertext or wrong key.
    - Verifies streaming fetch reader reports monotonic `0..100` progress and uses `cache: 'no-store'`.
  - `routes.core.test.tsx`: renders `/v/:token` without mounting `ClerkProvider` or calling Clerk hooks; renders `/admin/*` inside lazy `AdminRoot`; verifies `mockApiClient` satisfies the `ApiClient` contract.
  - `routes.core.spec.ts` (Playwright): verifies `/v/:token` renders cleanly in a real browser with zero Clerk network requests, while `/admin` routes mount the lazy admin shell.
- **Temporary Tests & Cleanup:** Clean up all `*.temp.test.ts(x)` and `*.temp.spec.ts` files.
- **Acceptance Criteria:**
  - Production `vite build` places `@clerk/*` strictly in lazy admin chunk(s) and NOT in the entry/public viewer bundle.
  - Self-hosted Draco decoder files exist in `viewer-frontend/public/draco/`.
  - `pnpm test:e2e` and `pnpm react:doctor` (targeting `viewer-frontend`) pass cleanly with zero errors.
- **Verification Agent Gate:** Separate verification agent inspects `vite build` output manifest (`dist/`) to prove zero Clerk code in public entry chunks, checks `index.html` OG tags & `_redirects`, and runs `pnpm test:core && pnpm test:e2e && pnpm react:doctor && pnpm check:no-temp-tests && pnpm typecheck && pnpm build`.

---

### Step 2: Reusable Three.js `<ModelViewer3D />` Component
- **Objective:** Build the wood-focused, mobile-first & desktop-grade `<ModelViewer3D />` component used identically by Admin Live Preview and Public Client Viewer.
- **Files / Modules:**
  - `viewer-frontend/src/components/ModelViewer3D.tsx`
  - `viewer-frontend/src/components/three/sceneSetup.ts` (`RoomEnvironment`, shadow floor, `Box3` auto-centering & camera fit, disposal helper)
  - `viewer-frontend/src/components/ModelViewer3D.core.test.tsx`
  - `viewer-frontend/e2e/modelViewer3D.core.spec.ts` (Playwright check for canvas render, right-click context-menu blocking, backdrop toggle, keyboard shortcuts, and zero download/dimension overlays)
- **Core Tests (TDD First):**
  - `ModelViewer3D.core.test.tsx` (with clean Three.js/WebGL mock in test environment):
    - Parses in-memory `ArrayBuffer` via `GLTFLoader.parse` + self-hosted `DRACOLoader` path `/draco/`.
    - Auto-centers model horizontally (`x=0, z=0`) with `min.y = 0` and frames camera to bounding sphere.
    - Caps `devicePixelRatio` at `<= 2`.
    - Prevents context menu (`onContextMenu` calls `preventDefault()`).
    - Supports backdrop toggle (`light` / `dark`) and camera reset action + keyboard shortcuts (`R`, `F`, `I`).
    - Disposes every `BufferGeometry`, `Material`, `Texture`, `PMREMGenerator` render target, `OrbitControls`, and `WebGLRenderer` on unmount or buffer change.
    - Handles `webglcontextlost` gracefully with visible recovery message.
    - Asserts ZERO download buttons, ZERO export links, and ZERO dimension/measurement overlays exist in DOM.
  - `modelViewer3D.core.spec.ts` (Playwright): verifies real-browser `<canvas>` rendering, `touch-action: none` / `overscroll-behavior: none` CSS, context-menu suppression, and zero console/page errors.
- **Temporary Tests & Cleanup:** Clean up any `*.temp.test.tsx` and `*.temp.spec.ts` files.
- **Acceptance Criteria:**
  - Touch styles enforce `touch-action: none`, `overscroll-behavior: none`, `user-select: none`.
  - Clean unmount leaves zero animation loops or leaked listeners.
- **Verification Agent Gate:** Separate verification agent audits Three.js disposal logic, verifies no dimensions/downloads exist anywhere, and runs `pnpm test:core && pnpm test:e2e && pnpm react:doctor && pnpm check:no-temp-tests && pnpm typecheck`.

---

### Step 3: Public Client Viewer Page (`/v/:token`) & Expired Fallback
- **Objective:** Build the mobile-first WhatsApp & desktop client experience at `/v/:token`: fetch metadata, stream encrypted blob from storage URL with progress indicator, decrypt in memory, render `<ModelViewer3D />` with minimal HUD, and render the branded Expired/Rejected/Unavailable view.
- **Files / Modules:**
  - `viewer-frontend/src/pages/PublicViewerPage.tsx`
  - `viewer-frontend/src/components/ViewerHud.tsx` (minimal HUD: shop brand, Expiry Countdown, Project Title, Client Name, Quote Ref, Notes; mobile bottom collapsed pill vs. desktop bottom-left card; `44x44px` controls: Reset View, Light/Dark, Fullscreen where supported; interactive guided tutorial)
  - `viewer-frontend/src/components/LinkUnavailableView.tsx` (branded expired/revoked/rejected/404 page with shop contact/WhatsApp CTA)
  - `viewer-frontend/src/pages/PublicViewerPage.core.test.tsx`
  - `viewer-frontend/e2e/publicViewer.core.spec.ts` (Playwright E2E across `390x844` mobile touch and `1280x800` desktop viewports)
- **Core Tests (TDD First):**
  - `PublicViewerPage.core.test.tsx`:
    - Displays download progress, decrypts encrypted payload in memory, and passes decrypted `.glb` bytes to `<ModelViewer3D />`.
    - Displays Project Title, Client Name, Quote Ref, Notes, and live Expiry Countdown (`Expires in ...`).
    - Mobile viewport behavior: info drawer starts collapsed and toggles open on tap; interactive tutorial welcomes the client, advances when matching gestures occur, and remains open until skipped, completed, or closed.
    - Desktop shortcuts (`R`, `F`, `I`) trigger camera reset, fullscreen (when `fullscreenEnabled`), and info toggle.
    - Expired (`410`) and invalid (`404`) responses render `<LinkUnavailableView />` without attempting R2 fetch or crashing.
    - Strictly asserts ZERO dimensions/measurements and ZERO download controls in rendered DOM.
  - `publicViewer.core.spec.ts` (Playwright): verifies mobile (`390x844`) collapsed pill & `44x44px` hit targets, desktop (`1280x800`) HUD & shortcuts, zero Clerk network requests, and `404`/`410` unavailable fallback in a real browser.
- **Temporary Tests & Cleanup:** Clean up all `*.temp.test.tsx` and `*.temp.spec.ts` files.
- **Acceptance Criteria:**
  - Root viewer container uses `h-[100dvh]`, safe-area padding, and `overscroll-behavior: none`.
  - Live countdown flips cleanly to unavailable state if the link expires while open.
- **Verification Agent Gate:** Separate verification agent reviews mobile responsiveness, HUD field completeness, absence of forbidden features, and runs `pnpm test:core && pnpm test:e2e && pnpm react:doctor && pnpm check:no-temp-tests && pnpm typecheck && pnpm build`.

---

### Step 4: Admin UI (Clerk Sign-In, Clients, Quotes, Revisions & WhatsApp Share)
- **Objective:** Build the complete lazy-loaded Admin Portal (`/sign-in`, `/admin/quotes`, `/admin/clients`) supporting client directory management, quote creation with inline "+ New Client" & live 3D `.glb` preview, `.glb` replacement (revisions), link extension/re-opening/revocation, Approve/Reject actions, and 1-tap direct WhatsApp share (`wa.me/<phone>?text=...`). At completion of Step 4, the full frontend is interactive against the mock adapter for UI/UX review before shaping Express.js.
- **Files / Modules:**
  - `viewer-frontend/src/admin/AdminLayout.tsx`
  - `viewer-frontend/src/admin/SignInPage.tsx`
  - `viewer-frontend/src/admin/ClientsPage.tsx`
  - `viewer-frontend/src/admin/QuotesPage.tsx`
  - `viewer-frontend/src/admin/components/CreateQuoteModal.tsx` (drag/drop `.glb`, >20 MiB soft warning, live `<ModelViewer3D />` preview, inline client creator, expiry presets `24h / 48h / 7d / 30d` + custom datetime)
  - `viewer-frontend/src/admin/components/QuoteDetailModal.tsx` (edit metadata, replace `.glb`, extend/re-open/revoke link, Approve, Reject with confirmation, Copy URL, WhatsApp share)
  - `viewer-frontend/src/lib/whatsapp.ts` (phone sanitizer + `wa.me` URL builder)
  - `viewer-frontend/src/lib/whatsapp.core.test.ts`
  - `viewer-frontend/src/admin/adminWorkflows.core.test.tsx`
  - `viewer-frontend/e2e/adminWorkflows.core.spec.ts` (Playwright E2E against `VITE_API_MODE=mock` covering client creation/edit, quote creation + live preview, `.glb` replacement, link extend/revoke, Approve/Reject, and WhatsApp share URL)
- **Core Tests (TDD First):**
  - `whatsapp.core.test.ts`: phone normalization (strips spaces/dashes/parens, handles `+`), builds `https://wa.me/<digits>?text=...` when phone exists and `https://wa.me/?text=...` fallback when null, encodes client name, title, share URL, and expiry cleanly.
  - `adminWorkflows.core.test.tsx`:
    - Create quote flow: rejects invalid `.glb`, warns >20 MiB, encrypts client-side, uploads to presigned PUT URL, commits quote, and exposes Copy Link + WhatsApp share.
    - Inline client creation inside Create Quote modal selects the new client automatically.
    - Replace `.glb` on existing quote retains same URL and updates preview.
    - Extend/re-open expired link, Approve quote (shows retained badge), Reject quote (updates status to `rejected` and shows model purged state).
    - Clients page lists clients, allows editing, and blocks deleting clients with existing quotes cleanly.
  - `adminWorkflows.core.spec.ts` (Playwright): executes the interactive admin flows in a real browser against `VITE_API_MODE=mock` and verifies zero uncaught errors.
- **Temporary Tests & Cleanup:** Clean up all `*.temp.test.ts(x)` and `*.temp.spec.ts` files.
- **Acceptance Criteria:**
  - All admin API calls attach Clerk Bearer JWT from `useAuth().getToken()` (when running against real API mode).
  - Public `/v/:token` bundle remains completely isolated from `@clerk/react`.
  - `pnpm test:e2e` and `pnpm react:doctor` pass cleanly across `viewer-frontend`.
- **Verification Agent Gate:** Separate verification agent checks bundle split again, tests admin state flows, and runs `pnpm test:core && pnpm test:e2e && pnpm react:doctor && pnpm check:no-temp-tests && pnpm typecheck && pnpm build`.

---

## Phase C — Express.js Backend & SQLite (`viewer-backend`)

### Step 5: SQLite Database, Drizzle Schema & Migrations
- **Objective:** Implement the exact 5-table SQLite schema (`users`, `clients`, `quotes`, `models`, `share_links`), initial SQL migration, connection factory enforcing WAL + `PRAGMA foreign_keys = ON`, and `:memory:` test DB helper.
- **Files / Modules:**
  - `viewer-backend/package.json`, `viewer-backend/drizzle.config.ts`
  - `viewer-backend/src/db/schema.ts`
  - `viewer-backend/src/db/migrations/0001_initial.sql`
  - `viewer-backend/src/db/client.ts` (connection & migration runner)
  - `viewer-backend/src/db/schema.core.test.ts`
- **Core Tests (TDD First):**
  - `schema.core.test.ts`: tests against a fresh `:memory:` DB migrated via `0001_initial.sql`:
    - Verifies exact table names and column sets (asserting no unauthorized columns exist).
    - `users`: rejects blank `name`, invalid `role`, invalid `is_active`.
    - `clients`: rejects blank `name`, blank non-null `phone`, and `updated_at < created_at`.
    - `quotes`: enforces `ON DELETE RESTRICT` for `client_id` & `created_by`, unique non-null `quote_ref` (while allowing multiple `NULL`s), status check constraint (`pending | approved | rejected`), and `updated_at >= created_at`.
    - `models`: enforces 1:1 `PRIMARY KEY` on `quote_id`, unique `r2_key`, and `ON DELETE CASCADE` when parent quote is deleted.
    - `share_links`: enforces `length(token) >= 16`, unique `token`, `expires_at > created_at`, `revoked_at >= created_at`, and `ON DELETE CASCADE`.
- **Temporary Tests & Cleanup:** Remove/promote any `*.temp.test.ts` migration scratch tests before sign-off.
- **Acceptance Criteria:**
  - `schema.core.test.ts` exercises every constraint and index in the canonical DDL.
  - WAL mode and `PRAGMA foreign_keys = ON` verified programmatically.
- **Verification Agent Gate:** Separate verification agent compares `0001_initial.sql` and `schema.ts` column-for-column against `guidelines/database-and-api.md` and runs `pnpm test:core && pnpm check:no-temp-tests && pnpm typecheck`.

---

### Step 6: HKDF Crypto & Storage Adapters (R2 + Local Dev + Memory)
- **Objective:** Implement backend HKDF-SHA256 key derivation (`MODEL_ENCRYPTION_SECRET` + `r2_key`), Node Web Crypto/native AES-256-GCM test helper matching browser `[12-byte IV || ciphertext]` format, and `ModelStorage` adapters for Cloudflare R2 (`@aws-sdk/client-s3`) plus local filesystem / in-memory adapters.
- **Files / Modules:**
  - `viewer-backend/src/crypto/hkdf.ts`
  - `viewer-backend/src/storage/types.ts` (`ModelStorage` interface)
  - `viewer-backend/src/storage/r2Storage.ts` (presigned PUT/GET with 300s/60s TTL & size checks `<= 52_428_800 + 28`, delete handling `NoSuchKey`)
  - `viewer-backend/src/storage/localStorage.ts` (signed HMAC local dev URLs + disk storage for offline dev)
  - `viewer-backend/src/storage/memoryStorage.ts` (deterministic test double)
  - `viewer-backend/src/crypto/hkdf.core.test.ts`
  - `viewer-backend/src/storage/storage.core.test.ts`
- **Core Tests (TDD First):**
  - `hkdf.core.test.ts`: deterministic 32-byte key derivation per `r2_key`, distinct keys for distinct `r2_key`s, distinct keys for distinct secrets, full AES-256-GCM encrypt/decrypt round-trip with `[12B IV || ciphertext]`, failure on tampered ciphertext or wrong `r2_key`.
  - `storage.core.test.ts`: verifies presigned PUT/GET TTL contracts, `NoSuchKey` idempotency on `deleteObject`, local filesystem storage round-trip + traversal protection (rejecting `..` keys), and R2 client command construction (mocked S3 signer).
- **Temporary Tests & Cleanup:** Clean up any `*.temp.test.ts` experiments after Core tests pass.
- **Acceptance Criteria:**
  - Zero keys stored anywhere on disk/DB; HKDF matches browser Web Crypto `AES-GCM` byte-for-byte.
  - Local dev storage adapter prevents path traversal and cleans temp files in test teardown.
- **Verification Agent Gate:** Separate verification agent audits crypto primitives, confirms IV prepending + GCM tag verification, and runs `pnpm test:core && pnpm check:no-temp-tests && pnpm typecheck`.

---

### Step 7: Express API Foundation & `@clerk/express` Auth Middleware
- **Objective:** Build `createApp(deps)` in Express with `helmet`, strict `cors`, JSON body limit (`128kb`), `/api/health`, consistent Zod error handling, and Clerk admin auth middleware (`@clerk/express` + `ALLOWED_ADMIN_USER_IDS` + auto-provisioning into SQLite `users`).
- **Files / Modules:**
  - `viewer-backend/src/config/env.ts` (Zod-parsed env config)
  - `viewer-backend/src/app.ts` (`createApp(deps)` factory)
  - `viewer-backend/src/server.ts` (entrypoint binding `127.0.0.1:PORT`)
  - `viewer-backend/src/middleware/errorHandler.ts`
  - `viewer-backend/src/middleware/requireAdmin.ts`
  - `viewer-backend/src/routes/health.ts`
  - `viewer-backend/src/routes/adminMe.ts` (`GET /api/admin/me`)
  - `viewer-backend/src/middleware/auth.core.test.ts`
- **Core Tests (TDD First):**
  - `auth.core.test.ts` (Supertest against `createApp`):
    - `/api/health` returns `200 { ok: true }` and checks SQLite connectivity.
    - Unauthenticated `/api/admin/me` returns `401`.
    - Authenticated Clerk user NOT in `ALLOWED_ADMIN_USER_IDS` returns `403`.
    - Authenticated allowlisted user not yet in `users` is auto-inserted into `users` and returns `200` with user record.
    - Existing user with `users.is_active = 0` returns `403`.
    - CORS allows `FRONTEND_ORIGIN` and rejects disallowed origins.
    - Oversized JSON payload (`> 128kb`) is rejected cleanly (`413`).
- **Temporary Tests & Cleanup:** Clean up all `*.temp.test.ts` files.
- **Acceptance Criteria:**
  - `@clerk/express` `clerkMiddleware` receives `authorizedParties: [FRONTEND_ORIGIN]` in production adapter.
  - Express app cleanly separates dependency wiring from `app.listen()`.
- **Verification Agent Gate:** Separate verification agent inspects middleware ordering, CORS/Helmet config, error sanitization, and runs `pnpm test:core && pnpm check:no-temp-tests && pnpm typecheck`.

---

### Step 8: Admin Clients Directory API (`/api/admin/clients`)
- **Objective:** Implement CRUD + search + client quote history listing for `clients` matching the frontend `ApiClient` contract.
- **Files / Modules:**
  - `viewer-backend/src/routes/adminClients.ts`
  - `viewer-backend/src/services/clientService.ts`
  - `viewer-backend/src/routes/adminClients.core.test.ts`
- **Core Tests (TDD First):**
  - Create client (with optional `phone` and `notes`, normalizing blank strings to `null`).
  - Reject invalid payloads (`400`) and unauthenticated callers (`401`).
  - List & case-insensitive search clients by `name` or `phone`, including quote counts summary.
  - Get single client detail with its associated `quotes` history (ordered newest first).
  - Update client metadata (`updated_at` bumps monotonically).
  - Delete client returns `204` when unused and `409 Conflict` when client has existing `quotes` (`ON DELETE RESTRICT`).
- **Temporary Tests & Cleanup:** Remove/promote any `*.temp.test.ts` files.
- **Acceptance Criteria:**
  - Only the canonical `clients` columns (`id`, `name`, `phone`, `notes`, `created_at`, `updated_at`) are stored; `phone` and `notes` preserve client history accurately.
- **Verification Agent Gate:** Separate verification agent validates Zod schemas, HTTP status codes (`409` on `RESTRICT`), and runs `pnpm test:core && pnpm check:no-temp-tests && pnpm typecheck`.

---

### Step 9: Admin Quotes, Models & Share Links API
- **Objective:** Implement the full admin backend workflow matching the frontend `ApiClient` contract: presigned upload init (`PUT`), atomic quote creation (`quotes` + `models` + `share_links`), quote listing/filtering/detail, metadata edits, `.glb` replacement (keeping the same `share_links.token` and deleting old R2 object), link extend/re-open/revoke, **Approve** (retain R2 indefinitely), and **Reject** (immediate R2 delete + `models` delete + link revoke + history kept).
- **Files / Modules:**
  - `viewer-backend/src/routes/adminUploads.ts` (`POST /api/admin/uploads/init`)
  - `viewer-backend/src/routes/adminQuotes.ts`
  - `viewer-backend/src/services/quoteService.ts`
  - `viewer-backend/src/routes/adminQuotes.core.test.ts`
- **Core Tests (TDD First):**
  - `POST /api/admin/uploads/init`: returns unique `r2Key`, `uploadUrl`, and HKDF-derived `encKeyB64`; rejects declared size `<= 0` or `> 52_428_800`.
  - `POST /api/admin/quotes`: atomically creates `quotes` (`status='pending'`), `models`, and `share_links` (default 48h or custom `expiresAt`); rejects duplicate `quote_ref` (`409`) or missing `client_id` (`404`/`400`); rolls back cleanly if DB insert fails.
  - `GET /api/admin/quotes`: supports status/client/search filters, returns computed link state (`active | expired | revoked`) and whether a model blob currently exists (`hasModel`).
  - `PATCH /api/admin/quotes/:id`: edits `title`, `quote_ref`, `notes`, `internal_notes`.
  - `PUT /api/admin/quotes/:id/model`: replaces `models.r2_key`, updates `updated_at`, keeps existing `share_links.token`, deletes old R2 object; rejects if `status === 'rejected'`.
  - `PATCH /api/admin/quotes/:id/link`: extends or re-opens an expired/revoked link (`revoked_at = null`, new `expires_at`), or revokes on `POST /api/admin/quotes/:id/link/revoke`.
  - `POST /api/admin/quotes/:id/approve`: sets `status = 'approved'`; fails cleanly if `models` row was already purged.
  - `POST /api/admin/quotes/:id/reject`: sets `status = 'rejected'`, deletes R2 object, deletes `models` row, revokes active `share_links`, and preserves `quotes` row for history. Verify idempotency if R2 key is already missing (`NoSuchKey`).
- **Temporary Tests & Cleanup:** Clean up all `*.temp.test.ts` files.
- **Acceptance Criteria:**
  - All multi-table mutations execute inside SQLite transactions.
  - Local dev storage endpoints (when `STORAGE_MODE=local`) also verified end-to-end.
- **Verification Agent Gate:** Separate verification agent audits transaction boundaries, R2 cleanup on reject/replace, and runs `pnpm test:core && pnpm check:no-temp-tests && pnpm typecheck`.

---

### Step 10: Public Viewer API & Hourly Expired-Model Cleanup Job
- **Objective:** Implement the unauthenticated rate-limited public viewer endpoint (`GET /api/public/quotes/:token`) and the hourly background job that purges expired unapproved models after `EXPIRED_GRACE_DAYS` (default `7`).
- **Files / Modules:**
  - `viewer-backend/src/routes/publicQuotes.ts`
  - `viewer-backend/src/jobs/expiredModelCleanup.ts`
  - `viewer-backend/src/routes/publicQuotes.core.test.ts`
  - `viewer-backend/src/jobs/expiredModelCleanup.core.test.ts`
- **Core Tests (TDD First):**
  - `publicQuotes.core.test.ts`:
    - Valid active `pending` OR `approved` link returns `200` with `Cache-Control: no-store, private`, `{ title, clientName, quoteRef, notes, expiresAt, downloadUrl, encKeyB64 }`.
    - Strictly asserts `internal_notes`, `r2_key`, and user/admin IDs are NEVER present in the response JSON.
    - Verifies SQLite sees zero writes during public view requests.
    - Unknown token -> `404`.
    - Expired (`expires_at <= now`), revoked (`revoked_at IS NOT NULL`), rejected (`status === 'rejected'`), or model-purged quote -> `410` with structured reason (`expired | revoked | rejected`) and NO `downloadUrl` or `encKeyB64`.
    - Rate limiter triggers `429` when threshold is exceeded.
  - `expiredModelCleanup.core.test.ts`:
    - `pending` quote expired `< EXPIRED_GRACE_DAYS` -> kept in R2 and `models`.
    - `pending` quote expired `>= EXPIRED_GRACE_DAYS` -> R2 object deleted + `models` row deleted, while `quotes` and `share_links` history rows remain intact.
    - `approved` quote expired `>= EXPIRED_GRACE_DAYS` (even 365 days old) -> **NEVER** deleted from R2 or `models`.
    - Partial R2 failure on one item logs error and continues cleaning other eligible items without crashing.
- **Temporary Tests & Cleanup:** Clean up all `*.temp.test.ts` files.
- **Acceptance Criteria:**
  - Zero Clerk middleware runs on `/api/public/*`.
  - Cleanup scheduler starts in `server.ts` and unregisters cleanly on `SIGTERM`/`SIGINT`.
- **Verification Agent Gate:** Separate verification agent audits public response payload fields, `no-store` headers, cleanup SQL predicate against `approved` retention, and runs `pnpm test:core && pnpm check:no-temp-tests && pnpm typecheck`.

---

## Phase D — Integration, Packaging & Final Verification

### Step 11: Frontend <-> Express Integration, Docker / Nginx Packaging & Final Verification
- **Objective:** Verify seamless Frontend <-> Express API integration end-to-end (browser crypto -> Express upload init -> storage -> Express quote CRUD -> public viewer fetch -> browser decrypt), create production deployment artifacts (`viewer-backend/Dockerfile`, `deploy/docker-compose.yml` bound to `127.0.0.1:4100`, `deploy/nginx.api.conf.example`, `.env.example` templates), and write `README.md` covering local dev, Cloudflare Pages/R2 + CORS, Clerk Invite-Only + allowlist, and VPS Nginx + Docker deployment.
- **Files / Modules:**
  - `viewer-backend/Dockerfile` (multi-stage Node 22 slim image running Express + SQLite volume `/data`)
  - `viewer-backend/.env.example`, `viewer-frontend/.env.example`
  - `deploy/docker-compose.yml` (`127.0.0.1:4100:4100`, persistent SQLite volume, healthcheck)
  - `deploy/nginx.api.conf.example` (isolated `server` block proxying `api.quotes.<domain>` to `127.0.0.1:4100`)
  - `README.md`
  - `viewer-backend/src/e2e.core.test.ts`
- **Core Tests (TDD First):**
  - `viewer-backend/src/e2e.core.test.ts`: verifies full lifecycle with Express + SQLite + browser-compatible Web Crypto encrypt/decrypt: create client -> init upload -> PUT encrypted `.glb` -> create quote -> public viewer GET + decrypt -> replace `.glb` -> verify new `.glb` & old R2 deleted -> approve -> expire link -> run cleanup (model retained) -> extend link -> public view works again -> reject -> R2 purged & public view returns `410`.
- **Temporary Tests & Cleanup:** Confirm zero `*.temp.test.*` and `*.temp.spec.*` files exist anywhere in the repository.
- **Acceptance Criteria:**
  - `viewer-frontend` switches cleanly between `VITE_API_MODE=mock` and live Express HTTP API via `VITE_API_BASE_URL`.
  - `deploy/docker-compose.yml` binds strictly to `127.0.0.1:4100` with no external PaaS labels/configs.
  - `pnpm check:no-temp-tests && pnpm test:core && pnpm test:e2e && pnpm react:doctor && pnpm typecheck && pnpm build` passes completely.
  - Docker image builds cleanly (`docker build` check if Docker daemon is available).
- **Verification Agent Gate:** Final independent verification agent runs the full command suite (`pnpm check:no-temp-tests && pnpm test:core && pnpm test:e2e && pnpm react:doctor && pnpm typecheck && pnpm build`), validates every guardrail in `agent.md` and `guidelines/*`, inspects `deploy/` and `README.md`, confirms zero Clerk JS in the public `/v/:token` bundle, and issues final **PASS** sign-off.
