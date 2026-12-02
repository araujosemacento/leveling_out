---
name: liquid-glass-refraction
description: >-
  Implements refractive liquid-glass surfaces (SDF rounded-rect bevel, Snell's law
  bending, RGB chromatic aberration, Single-Context Shared WebGL shader and Chromium
  SVG feDisplacementMap engines, plus recessed CSS glass wells and frosted pill
  overlays) modeled after getumbrel/umbrel packages/ui and enhanced for production
  performance. Use when building, porting, or tuning refractive glass or
  liquid-glass UI surfaces in web apps.
---

# Liquid Glass Refraction

Production recipe for refractive liquid-glass surfaces combining a physical border bevel lens (SDF + Snell's law + RGB chromatic dispersion) with recessed CSS inner wells and frosted overlays.

## Architecture Selection

1. **Composable Single-Context Shared WebGL2 + WebGL1 Fallback (`src/lib/glass/`):**
   - Allocate **1 shared WebGL2 context** with `powerPreference: 'low-power'` (no extra probe context, clean fallback to WebGL1) via `<GlassStage>` + `<GlassSurface preset="hud|panel|dock|pill">` and a backend-agnostic `GlassBackdropScene` contract (`canvas2d` or pluggable `gpu` scenes such as `createBubblesScene()`).
   - **Instanced Rendering & Mipmaps (Up to 3 Draw Calls):** Pass 0 renders GPU scenes into an exclusive reduced-scale FBO (`0.5x..0.75x`, default `0.65x`, freed when switching to static scenes) with hardware mipmaps (`textureLod`) + continuous phase accumulation (`dt * speed`); Pass 1 blits the backdrop; Pass 2 renders all glass quads in **1 `drawArraysInstanced`** call using a **1D Snell LUT texture** (`128px`, zero `pow`/`atan`/`asin` per fragment) and single-fetch flat interior.
   - **Exclusive Static Memory:** Static Canvas2D textures paint at capped `1.5x` DPR into a temporary scratch canvas that is immediately shrunk (`0x0`) right after `texImage2D` upload.
   - **Zero-Reflow Dragging:** call `setSurfaceOffset(el, dx, dy)` against a cached `baseRect` instead of querying `getBoundingClientRect()` on every `pointermove`.
   - **Lifecycle & Idle Power:** drive rendering on demand via coalesced `requestAnimationFrame` (`0%` idle GPU), pause via `IntersectionObserver` + `document.visibilitychange`, and recover `webglcontextlost`/`webglcontextrestored`.
   - **Sibling Hotpath Rule:** never disable demand-driven WebGL when dragging sibling controls (e.g., an adjacent slider): steady-state glass draws `0` WebGL frames during sibling updates, whereas toggling WebGL off causes visual flicker and 2 extra redraws (`pauseOnDrag` anti-pattern).
2. **Universal CSS Fallback (`Ótica CSS`) & Accessibility (`prefers-reduced-transparency`):**
   - When WebGL is unavailable or disabled, degrade to warm `color-mix` translucent tints + `backdrop-filter: blur(...) saturate(...) brightness(...)` + asymmetric inset highlights.
   - Under `@media (prefers-reduced-transparency: reduce)` and `(prefers-contrast: more)`, strip `backdrop-filter` / WebGL glass passes and render opaque surface tokens.
3. **Why SVG `<feDisplacementMap>` Is Secondary:**
   - Avoid using a single fixed-size `filterUnits="userSpaceOnUse"` SVG filter across panels of varying dimensions: it introduces clipping seams, 8-bit PNG displacement banding, washed-out Light-mode edges from `<feBlend mode="screen">`, and lacks Safari/Firefox support.

## Layer Stack (`position: relative; isolation: isolate`)

1. Shared stage WebGL `<canvas>` (`z-0`, DPR capped at `2`) OR per-element CSS optical backdrop (`-z-10`).
2. Transparent passthrough (WebGL mode) or CSS blur/tint layer (`-z-10`) with permanent `transition: none` to prevent global CSS transition leaks.
3. Specular rim (`shine`): `0.5px solid` highlight border plus asymmetric inset highlights.
4. Foreground content (`children`).
5. Inner sub-surfaces and static stage labels: use pure CSS recessed glass wells (`.glass-well`) or opaque `.glass-stage-label` without `backdrop-filter`, avoiding nested compositor readbacks above the WebGL canvas.

## Production Performance & Lifecycle Checklist

- **1 shared WebGL context:** Register/unregister DOM elements via `ResizeObserver`; never create per-card WebGL contexts.
- **Zero-reflow translation:** Cache `baseRect` and apply `applySurfaceOffset` on pointer drag.
- **Zero nested compositor readbacks:** Keep static labels and inner wells free of `backdrop-filter` while WebGL is active.
- **Target budgets:** `1` shared WebGL context (0% idle GPU), `< 4 KB` gzipped added JS/CSS, `INP <= 50ms`, `CLS = 0.00`, frame render `< 2 ms`.

## Accessibility & Project Constraints

- Support `@media (prefers-reduced-transparency: reduce)`, `@media (prefers-contrast: more)`, and `@media (prefers-reduced-motion: reduce)`.
- Verify WCAG AA contrast (`4.5:1` body text, `3:1` large text and UI borders).
- Respect project-specific material boundaries (in `leveling_out`, preserve `.btn-soft-elevated` on action buttons, keep `SpectrumCard.svelte` crisp opaque cardstock with `rounded-none`, and never introduce generic decorative cards, emojis, decorative circular bullets, or em-dash separators).

## Reference Code & Adaptation Matrix

Read [umbrel-extraction.md](./references/umbrel-extraction.md) for:

- Complete file map from `getumbrel/umbrel/packages/ui`
- Exact SDF + Snell's law math and GLSL vertex/fragment shaders
- Composable `<GlassStage>` / `<GlassSurface>` upgrades and shader optimizations
- Production adaptation matrix and performance budgets for `leveling_out`
