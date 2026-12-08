# Agent Operating Manual (`sketchup-viewer`)

This document is the binding operating manual for every AI agent (execution or verification) working in `/home/manu0ak/Projects/sketchup-viewer`.

---

## 1. Required Context Reading Order

Before planning, editing, or reviewing code, every agent MUST read:
1. [`agent.md`](./agent.md) (this file)
2. [`PLAN/implementation-plan.md`](./PLAN/implementation-plan.md)
3. All project development guidelines:
   - [`guidelines/architecture.md`](./guidelines/architecture.md)
   - [`guidelines/database-and-api.md`](./guidelines/database-and-api.md)
   - [`guidelines/testing-and-verification.md`](./guidelines/testing-and-verification.md)
   - [`guidelines/frontend-and-3d.md`](./guidelines/frontend-and-3d.md)

---

## 2. Mandatory TDD Workflow (Red -> Green -> Refactor)

Every feature, endpoint, UI component, utility, and bug fix MUST follow strict Test-Driven Development:

1. **Red:** Write failing test(s) specifying the exact contract, edge cases, and failure modes BEFORE writing production code. Run the test suite to verify the new test(s) fail for the expected reason.
2. **Green:** Write the minimal, clean production code needed to make the failing test(s) pass.
3. **Refactor:** Eliminate duplication, clarify naming, and enforce guideline compliance while keeping every test green.

Never write production feature code first and backfill tests afterward.

---

## 3. Bug-to-Test Rule

Whenever a bug is discovered (during development, manual testing, verification, or production):
1. Do NOT patch the code directly first.
2. Write a failing reproduction test that isolates the exact root cause.
3. Fix the bug until the reproduction test passes.
4. Keep that test permanently in the **Core** test suite (`*.core.test.*`) as a regression guard so the bug can never reoccur.

---

## 4. Two-Class Test Policy

All tests in this repository belong to strictly one of two classes:

### Class 1: Core Tests (`*.core.test.ts` / `*.core.test.tsx` / `*.core.spec.ts`)
- **Purpose:** Permanent, fast, deterministic tests protecting schemas, constraints, crypto, storage contracts, auth & access control, quote/model/link lifecycle invariants, 3D viewer safety rules, UI workflows, and bug regressions.
- **Execution:** MUST ALWAYS run and pass as part of `pnpm test` / `pnpm test:core` (and `pnpm test:e2e` for Playwright UI specs).
- **Rules:** Use in-memory SQLite (`:memory:`), injectable storage/Clerk test doubles, and deterministic clocks so Core tests run reliably offline and in CI/Docker builds.

### Class 2: Temporary Tests (`*.temp.test.ts` / `*.temp.test.tsx` / `*.temp.spec.ts`)
- **Purpose:** Short-lived scaffolding, exploratory, or intermediate step-level TDD tests used while iterating on a feature before final integration/refactor.
- **Execution:** Run during active development via `pnpm test:temp` or `pnpm test:all` (or targeted Playwright invocation for `.temp.spec.ts`).
- **Mandatory Cleanup Policy:** Temporary tests MUST NEVER stay in the repository once the feature/step is complete. Before declaring a step done:
  - **Delete** temporary tests whose assertions are already covered by Core tests, OR
  - **Promote** any temporary test that protects a lasting invariant or edge case by renaming it to `*.core.test.ts(x)` (or `*.core.spec.ts`) and integrating it cleanly.
- **Automated Gate:** `pnpm check:no-temp-tests` MUST exit `0` (zero `*.temp.test.*` or `*.temp.spec.*` files present) before any step can pass verification.

---

## 5. Separate Verification Agent Protocol (Mandatory)

Execution agents MUST NEVER self-certify their own work. After every execution step or feature implementation:

1. **Launch a separate verification agent** with a fresh context (read-only verification role whenever supported by the harness; never the same agent instance that authored the implementation).
2. The verification agent MUST independently:
   - Read the modified/created files and git diff.
   - Run `pnpm test:core`, `pnpm check:no-temp-tests`, `pnpm typecheck`, and `pnpm build` (plus `pnpm test:e2e` and `pnpm react:doctor` on UI/frontend steps).
   - Verify every acceptance criterion for the current step in [`PLAN/implementation-plan.md`](./PLAN/implementation-plan.md).
   - Audit compliance against all documents in `guidelines/` and the Hard Project Guardrails below.
   - Return an explicit **PASS** or **FAIL** verdict with observed command outputs and file references.
3. **Failure Loop:**
   - If the verification agent returns **FAIL**, report every finding to the execution agent.
   - Any defect or missed edge case uncovered by verification MUST first be converted into a failing test (see Section 3: Bug-to-Test Rule), fixed, and promoted to Core (`*.core.test.*`).
   - Clean up any temporary tests, then invoke a **fresh verification agent** pass until it returns **PASS**.

---

## 6. Hard Project Guardrails (Non-Negotiable)

Every agent must preserve these locked architectural and product decisions unless explicitly changed by the project owner:

- **Frontend Hosting & Stack:** React + Vite + TypeScript + Tailwind CSS + Three.js (`GLTFLoader`, `DRACOLoader`, `OrbitControls`, `RoomEnvironment`) deployed to **Cloudflare Pages** (`quotes.<domain>`).
- **Frontend Consistency & Modularity:** `viewer-frontend` code MUST be modular, consistently structured, and reusable—never create separate or duplicate implementations for the same component, hook, or utility purpose. Reuse or cleanly extend shared modules (`components/`, `hooks/`, `lib/`).
- **Backend Hosting & Stack:** Node.js 22 + **Express** + TypeScript + **`@clerk/express`** + `cors` + `helmet` + `express-rate-limit` + Zod, running in a **standalone Docker Compose container** on the VPS (`127.0.0.1:4100`) behind one isolated **Nginx** `server` block (`api.quotes.<domain>`). No PaaS management layers on the VPS.
- **Database:** **SQLite** (`better-sqlite3`, WAL mode, `PRAGMA foreign_keys = ON`) + Drizzle ORM stored on a persistent VPS Docker volume.
- **Exact 5-Table Schema:** `users`, `clients`, `quotes`, `models`, `share_links` — with exact constraints defined in [`guidelines/database-and-api.md`](./guidelines/database-and-api.md). Never add unapproved columns beyond the canonical DDL (no view/analytics tracking, no stored encryption keys/IVs/file sizes in SQLite, and no extra PII fields beyond client `name`/`phone`/`notes`).
- **Auth Boundary:** Clerk (`@clerk/react`) MUST be lazy-loaded ONLY on `/admin/*` and `/sign-in`. Zero Clerk JS or Clerk network requests on `/v/:token`. Backend enforces `@clerk/express` JWT verification (`authorizedParties`), `ALLOWED_ADMIN_USER_IDS`, and `users.is_active = 1`.
- **Storage & Zero-VPS-Bandwidth Crypto:** `.glb` files (max 50 MiB / `52428800` bytes, `glTF` magic-byte validated) are encrypted client-side with AES-256-GCM (`[12-byte IV || ciphertext]`) using keys derived on demand via `HKDF-SHA256(MODEL_ENCRYPTION_SECRET, r2_key)` and transferred **directly between browser and Cloudflare R2**. Zero 3D bytes traverse the Express API or Nginx.
- **Client Viewer Hard Rules:**
  - **NO download UI** and right-click/context menu disabled on canvas; `Cache-Control: no-store` on public viewer responses; decrypted strictly in memory into `GLTFLoader.parse()`.
  - **NO dimensions or measurement overlays** displayed anywhere in the viewer.
  - **Mobile-first WhatsApp & Desktop parity:** `100dvh`, `overscroll-behavior: none`, `touch-action: none`, `44x44px` touch targets, static branded Open Graph tags, keyboard shortcuts (`R`, `F`, `I`), minimal HUD (Project Title, Client Name, Quote Ref, Notes, Expiry Countdown, Reset View, Light/Dark studio toggle, Fullscreen).
- **Quote Lifecycle & Retention:**
  - `pending`: active link until `expires_at` (default 48h, customizable). R2 blob purged after `EXPIRED_GRACE_DAYS=7` post-expiry; `quotes` & `clients` history preserved.
  - `approved`: `.glb` retained indefinitely in R2 (exempt from purge). Share link still obeys `expires_at`, can be extended/re-opened, and `.glb` can be replaced for edits anytime.
  - `rejected`: immediately deletes R2 object, deletes `models` row, and revokes active `share_links`; `quotes` & `clients` history preserved.

---

## 7. Windows Execution Notes (`pwsh` + `pnpm` 11 + Playwright)

Follow these environment rules on Windows (`pwsh`) to avoid unnecessary retries:

- **Shell Commands (`pwsh`):** `rg` is not installed; use PowerShell `Select-String` and `Get-ChildItem` instead of Unix `rg`/`grep`/`find`.
- **`pnpm` 11 Behavior:**
  - Configure native postinstall approvals under `allowBuilds:` in `pnpm-workspace.yaml` (not `pnpm.onlyBuiltDependencies` in `package.json`, which pnpm 11 ignores).
  - Package installs and mutations (`pnpm install`, `pnpm add`, `pnpm remove`, `pnpm approve-builds`) must run outside the sandbox (`BypassSandbox: true`).
  - Avoid `pnpm exec <bin>` inside the sandbox (`pnpm` 11 runs a store status check that hits `ERR_SQLITE_ERROR` opening the global store outside the workspace). Run root/workspace scripts (`pnpm test:core`, `pnpm react:doctor`, `pnpm typecheck`, `pnpm build`) or invoke `.\node_modules\.bin\<bin>.cmd` directly.
  - Ignore benign `[WARN] Issue while reading "...\.npmrc". EPERM` warnings in sandboxed `pnpm` runs when the command exits `0`.
- **Playwright (`pnpm test:e2e`):**
  - Install browsers using `.\viewer-frontend\node_modules\.bin\playwright.cmd install chromium` with `BypassSandbox: true`.
  - Run `pnpm test:e2e` with `BypassSandbox: true` on Windows because the sandbox blocks Chromium's local loopback connection (`ERR_CONNECTION_REFUSED` to `127.0.0.1:4173`).
- **React Doctor (`pnpm react:doctor`):**
  - Configured in root `package.json` with `--no-telemetry --no-supply-chain` so it runs cleanly offline inside the sandbox.
- **Dev Server (`pnpm dev:web`):**
  - Start outside the sandbox (`BypassSandbox: true`) or let the user run `pnpm dev:web` in their own terminal if opening it in a desktop browser.
