# Testing & Verification Guidelines

## 1. Strict TDD Discipline

Every piece of functionality follows **Red -> Green -> Refactor**:
1. **Red:** Write the test first against the contract in `PLAN/implementation-plan.md` and `guidelines/*`. Run it and confirm it fails because the behavior is missing (not due to syntax/setup errors).
2. **Green:** Implement the simplest working code that makes the test pass.
3. **Refactor:** Remove duplication, split oversized functions, verify type safety, and re-run tests.

---

## 2. Two-Class Test Classification

### A. Core Tests (`*.core.test.ts` / `*.core.test.tsx`)
Core tests form the permanent regression safety net and MUST ALWAYS run and pass (`pnpm test` / `pnpm test:core`).

**What belongs in Core:**
- Shared Zod schema validation (`packages/shared`)
- SQLite DDL constraint tests (`CHECK`, `UNIQUE`, `ON DELETE RESTRICT`, `ON DELETE CASCADE`, `PRAGMA foreign_keys = ON`)
- HKDF key derivation & AES-256-GCM encrypt/decrypt round-trip + tamper rejection (`[12B IV || ciphertext]`)
- Express security boundaries: unauthenticated `401`, non-allowlisted `403`, inactive user `403`, rate limiting, `Cache-Control: no-store`, `internal_notes` omission on public routes
- Full quote/model/link lifecycle: create, replace `.glb` (same token, old R2 object deleted), approve (retained during cleanup), reject (immediate R2 delete + `models` deleted + link revoked + quote row kept), extend/re-open, expired grace-period cleanup (`EXPIRED_GRACE_DAYS=7`)
- Browser `.glb` magic-byte validation (`"glTF"` header) & 50 MiB cap enforcement
- Three.js `<ModelViewer3D />` behavior & safety guarantees: no download button/UI, right-click prevented, no dimensions rendered, disposal of geometries/materials/textures/renderer on unmount, WebGL context-loss recovery UI, mobile/desktop HUD toggle behavior
- Every regression test written from a real bug (Bug-to-Test rule)

**Core Test Quality Rules:**
- Deterministic: inject `clock` instead of `setTimeout` sleeps; mock WebGL context cleanly in jsdom/happy-dom for unit/component tests; use `:memory:` SQLite and an in-memory `ModelStorage` implementation.
- Fast: the entire Core suite must execute in seconds so developers and agents run it constantly.

### B. Temporary Tests (`*.temp.test.ts` / `*.temp.test.tsx`)
Temporary tests exist ONLY while building a feature (e.g., probing an edge case, scaffolding a helper, testing an intermediate sub-step before higher-level integration exists).

**Rules for Temporary Tests:**
- Explicitly suffix filenames with `.temp.test.ts` or `.temp.test.tsx`.
- Run them via `pnpm test:temp` or `pnpm test:all`.
- **Mandatory Cleanup Before Step Completion:**
  1. Review every `*.temp.test.*` file created during the step.
  2. If its coverage is now completely superseded by Core tests, **delete it**.
  3. If it tests a valuable edge case not yet covered in Core, **promote it** by merging it into or renaming it to `*.core.test.*`.
- Run `pnpm check:no-temp-tests`. Any remaining `*.temp.test.*` file fails the check and blocks step sign-off.

---

## 3. Bug-to-Test Protocol

When a bug surfaces at any stage:
1. Write a failing test reproducing the bug first (in `*.core.test.*` directly, or initially `*.temp.test.*` and immediately promoted upon fix).
2. Confirm the test fails before changing production code.
3. Implement the fix and confirm the test passes alongside the entire Core suite.
4. Keep the test permanently in Core (`*.core.test.*`) with a clear test name referencing the failure mode.

---

## 4. Separate Verification Agent Charter

Execution agents implement code; **separate verification agents** validate it. An agent MUST NOT be the sole verifier of code it wrote.

### When to Invoke
- At the end of **every step** (Step 0 through Step 11) in `PLAN/implementation-plan.md`.
- After any bug fix or refactor.

### Verification Agent Checklist
A verification agent runs in a fresh context and MUST check every item below:
1. **Temporary Test Cleanup:** Run `pnpm check:no-temp-tests` -> MUST report 0 files.
2. **Core Suite:** Run `pnpm test:core` -> 100% pass, zero skipped (`it.skip`) or relaxed assertions.
3. **Static Checks & Builds:** Run `pnpm typecheck` and `pnpm build` -> clean exit `0`.
4. **Bundle Isolation Check (Steps 1+):** Inspect built client bundle manifest/chunks for `/v/:token` to confirm Clerk SDK (`@clerk/react`) is NOT eagerly bundled into the public viewer entry chunk.
5. **Diff & Guideline Audit:**
   - Verify no stale/forbidden features crept in (no dimensions, no download UI, no encryption keys, IVs, or unapproved PII columns in SQLite, no 3D binaries hitting Express).
   - Verify every acceptance criterion for the step in `PLAN/implementation-plan.md`.
   - Verify code quality (no duplicated logic, small clean helpers, clean resource disposal).
6. **Verdict Format:** Return a structured report with:
   - `VERDICT: PASS` or `VERDICT: FAIL`
   - Exact commands executed and observed outputs/counts
   - Specific file/line findings for any failure

If `VERDICT: FAIL`, the execution agent fixes the findings (adding a Core regression test for any bug found), cleans any temp tests, and spawns a new verification agent pass.
