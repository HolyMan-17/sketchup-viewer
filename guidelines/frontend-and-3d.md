# Frontend & 3D Viewer Guidelines

## 1. Mobile-First WhatsApp Experience & Desktop Parity

Links are primarily sent via **WhatsApp** and opened on mobile phones (iOS Safari, Android Chrome, and WhatsApp in-app browsers), while clients also inspect quotes on desktop monitors. Both must feel first-class.

### Mobile Requirements (WhatsApp Priority)
- **Viewport Stability:** Viewer root uses `h-[100dvh] w-full overflow-hidden` with CSS `overscroll-behavior: none` and `touch-action: none` on the 3D canvas container so orbiting or pinching never triggers browser pull-to-refresh or page scrolling.
- **Safe Areas:** Respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` so floating HUD controls never collide with iOS Home Indicator or Safari toolbars.
- **Touch Ergonomics:** All HUD buttons have a minimum `44x44px` hit target.
- **Uncluttered Canvas:** On narrow viewports (`< 768px`), keep the middle viewport 100% free of floating icons: place the **Project Info** pill (collapsed by default), `[Girar | Mover]` mode toggle, joined `[ − | + ]` zoom pill, and utility toolbar in a compact 2-row bottom dock, and subtly dim the dock (`opacity-30`) while actively dragging/pinching on the canvas outside the tutorial. Avoid `backdrop-blur-*` on mobile (`md:backdrop-blur-*` desktop-only) to prevent GPU compositor readbacks.
- **Mobile Touch Navigation & Zoom:**
  - Single-finger drag follows a `Girar` / `Mover` segmented mode toggle (`touchNavMode: 'rotate' | 'pan'`) in the mobile bottom dock (`>= 44px` buttons) so orbiting and panning never collide on touchscreens.
  - Two-finger pinch is locked to **pure zoom** (`OrbitControls.enablePan = false` during multi-touch and `touches.ONE = -1` while a single finger lingers after pinching until all fingers release) so pinching never drifts, snaps, or crashes `OrbitControls`, supplemented by the joined `[ − | + ]` zoom pill in the bottom dock (`44x44px`).
  - Camera pan target is clamped to model-proportional bounds so users can never pan away and lose the furniture.
- **Interactive Guided Tutorial:** Show an interactive, viewport-adapted walkthrough (welcome dialog greeting the client -> orbit -> move/pan -> zoom) that advances automatically when the user performs each matching gesture on the 3D canvas (or uses mobile `+`/`−` zoom buttons), highlights the `Mover` toggle during mobile Step 2, can be skipped or dismissed at any point, re-opens directly at step 1 via the `?` toolbar button, and respects `prefers-reduced-motion`.
- **WhatsApp Open Graph Preview:** `viewer-frontend/index.html` includes static, branded OG metadata (`og:title`, `og:description`, `og:type`, branded `og:image`) so pasted `/v/:token` links render a clean shop preview card in WhatsApp without exposing private client names to external link crawlers.
- **Admin Direct WhatsApp Share:**
  - If `client.phone` exists (normalized to digits with country code), generate `https://wa.me/<digits>?text=<encodedMessage>`.
  - Otherwise generate `https://wa.me/?text=<encodedMessage>` to open WhatsApp's contact picker.
  - Message template includes Client Name, Project Title, Share URL, and expiration timestamp.

### Desktop Parity
- **Controls:** Smooth left-drag Orbit, right-drag / Shift-drag Pan, scroll-wheel Zoom, plus `OrbitControls` damping (`enableDamping = true`, `dampingFactor = 0.07`).
- **Keyboard Shortcuts:**
  - `R` — Reset camera to optimal framed position
  - `F` — Toggle fullscreen (hidden on unsupported browsers such as iOS Safari)
  - `I` — Toggle Project Info card
- **Layout:** On desktop (`>= 768px`), display a crisp, non-intrusive floating **Project Info** card in the bottom-left (collapsible) and action bar in the bottom-right.

---

## 2. Minimal Client HUD Rules

### Included Elements
- Top bar: Shop brand name/mark + **Expiry Countdown** pill (e.g., `Expires in 1d 14h`, turns amber when `< 4h`).
- Info drawer/card: **Project Title**, **Client Name**, **Quote Ref** (if present), and client-visible **Notes**.
- Viewer Controls: **Reset View**, **Light/Dark Studio Backdrop Toggle** (helpful for contrasting light maple/oak vs. dark walnut finishes), and **Fullscreen** (where `document.fullscreenEnabled` is supported).

### Explicitly Prohibited Elements
- **NO download/export button** anywhere in the viewer or HUD.
- **NO dimensions, bounding-box measurements, rulers, or scale bars** anywhere in the viewer.
- **NO right-click context menu** on the 3D canvas (`onContextMenu={(e) => e.preventDefault()}`).
- **NO admin navigation or Clerk sign-in UI** on `/v/:token`.

---

## 3. Three.js `<ModelViewer3D />` Standards

This single reusable component powers both the Admin Upload Live Preview and the Public Client Viewer (`/v/:token`).

- **Loader & Compression:**
  - Use `GLTFLoader` paired with `DRACOLoader`.
  - Self-host Draco WASM/JS decoders inside `viewer-frontend/public/draco/` so client viewers never depend on external CDNs.
  - Parse decrypted `ArrayBuffer` in memory via `gltfLoader.parse(arrayBuffer, '', onLoad, onError)` (never pass raw file URLs into Three.js on the public viewer).
- **Woodwork-Friendly Lighting & Framing:**
  - Use `PMREMGenerator` + `RoomEnvironment` for balanced, natural studio reflections that bring out wood grain, veneer sheen, and brushed hardware without harsh blown-out highlights.
  - Supplement with a gentle directional key light casting subtle floor contact shadows onto a soft shadow-catching plane under the model's bounding-box `min.y`.
  - Automatically compute `Box3().setFromObject(root)` to center the model at `[0, 0, 0]` horizontally (`min.y = 0`) and position the camera + `OrbitControls` `minDistance` / `maxDistance` / `maxPolarAngle` so everything from a small chair to a full kitchen run frames cleanly on first load.
- **Mobile GPU & Memory Discipline:**
  - Adapt render quality via `detectPerformanceProfile()`: cap `renderer.setPixelRatio` at `2` on desktop, `1.5` on standard mobile, and `1.15` on low-tier/entry-level phones (`<= 4` cores or `<= 4 GB` RAM); scale shadow map to `512px` (`PCFShadowMap`) on mobile (`1024px` `PCFSoftShadowMap` on desktop); skip per-mesh `receiveShadow` and rim light passes on mobile.
  - Render **on demand** (stop scheduling `requestAnimationFrame` once `OrbitControls` damping settles) and use a **static baked shadow map** (`shadowMap.autoUpdate = false`) updated only on model load or backdrop change.
  - Share one opaque `LineBasicMaterial` across SketchUp `EdgesGeometry` outlines (skipping ultra-dense meshes `> 24,000` vertices) and freeze static model world matrices (`matrixAutoUpdate = false`) after framing.
  - Keep `toneMapping = THREE.NeutralToneMapping` with balanced exposure (`0.96`) and normalized non-metallic SketchUp/SimLab materials so wood tones match accurately.
  - On unmount or model replacement: cancel `requestAnimationFrame`, deduplicate and dispose every `BufferGeometry`, `Material`, `Texture`, `PMREM` target, `RoomEnvironment`, `OrbitControls`, and call `renderer.dispose()`.
  - Listen for `webglcontextlost` / `webglcontextrestored` events on the `<canvas>` and render a friendly recovery prompt if the mobile OS reclaims WebGL memory.

---

## 4. Browser Crypto & Upload Validation

- **Magic-Byte Check:** Before encrypting or previewing any dropped `.glb`, read the first 4 bytes (`Uint8Array`) and verify ASCII `"glTF"` (`[0x67, 0x6C, 0x54, 0x46]`), plus size `> 0` and `<= 52,428,800` bytes (50 MiB). Show a non-blocking amber notice if file size `> 20 MiB` reminding the admin about mobile cellular download time.
- **Client-Side Encryption:** Use `window.crypto.subtle` (`AES-GCM`, 256-bit key imported from API's `encKeyB64`, fresh `crypto.getRandomValues(new Uint8Array(12))` IV). Output buffer is `[12-byte IV || ciphertext]`.
- **Client-Side Decryption:** Fetch encrypted bytes from the 60s R2 presigned URL with `fetch(..., { cache: 'no-store' })`, read stream chunks to drive a smooth download `%` progress bar, split IV (`[0..12)`) and ciphertext (`[12..]`), decrypt via `crypto.subtle.decrypt`, and pass immediately to `GLTFLoader.parse()` without storing Blob URLs on disk or `localStorage`.

---

## 5. Strict Bundle Isolation for Clerk

- `@clerk/react` and all admin pages (`/admin/*`, `/sign-in`) MUST be loaded via `React.lazy()` under a dedicated admin route shell (`AdminRoot.tsx`) that mounts `<ClerkProvider publishableKey={...}>`.
- Public routes (`/v/:token`, `/`, expired fallback) MUST NOT import `@clerk/react` statically or transitively so WhatsApp mobile visitors never download Clerk auth bundles.

---

## 6. Frontend Code Consistency, React Quality & UI Verification

- **Single Source of Truth (Zero Duplication):** Never build separate or duplicate implementations for the same component, UI primitive, hook, or utility purpose (e.g., buttons, modals, form fields, status badges, loading/error states, `<ModelViewer3D />`, date/expiry formatters, crypto/API helpers). Always reuse or cleanly extend the existing shared component or helper instead.
- **Consistent Modular Structure:** Keep `viewer-frontend/src/` cleanly separated by responsibility (`components/` for shared UI & 3D primitives, `pages/` for public route views, `admin/` for lazy-loaded admin views/modules, `hooks/` for shared hooks when needed, `lib/` for pure domain/API/crypto utilities). Keep route pages lean by composing reusable modules rather than duplicating inline markup or logic.
- **Uniform Conventions:** Maintain consistent component prop APIs, Tailwind styling tokens/variants, and loading/error patterns across the entire frontend.
- **React Doctor Hygiene:** All React code in `viewer-frontend` MUST pass `pnpm react:doctor` (powered by `react-doctor`) with zero errors. Avoid unnecessary `useEffect` chains, redundant derived state, dead exports, and missing accessible labels; keep imperative Three.js lifecycle logic cleanly isolated inside `<ModelViewer3D />` and `components/three/`.
- **Playwright Browser Verification:** Every user-facing route and interactive flow in `viewer-frontend` MUST be covered by deterministic Playwright E2E specs (`*.core.spec.ts`) run via `pnpm test:e2e` across both mobile (`390x844`) and desktop (`1280x800`) viewports, verifying real-browser layout (`100dvh`, safe areas, `44x44px` touch targets), zero Clerk network requests on `/v/:token`, canvas context-menu blocking, and absence of download/dimension UI.
- See [`guidelines/testing-and-verification.md`](./testing-and-verification.md) for the full Playwright and React Doctor verification gates.
