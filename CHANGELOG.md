# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

[한국어](./CHANGELOG.ko.md)

## [Unreleased]

## [0.1.2] - 2026-12-28

### Fixed

- **Documentation & examples (`README.md`, `docs/`)**: guarded `camera.zoomBy` with `next.scale > 0` and added `lostpointercapture` cleanup in README and `attachCropView` recipes, added `.catch()` handling and early `return` on failed `image.decode()` in framework recipes, fixed `touchmove` pinch example in `docs/troubleshooting.md` (canvas-relative coordinates, `noUncheckedIndexedAccess` guard, `next.scale > 0`, `touchend`/`touchcancel` reset), and aligned `docs/api.md` `RangeError` semantics with implementation across EN/KO docs.
- **Tests (`tests/`)**: added regression tests in `tests/cropper.test.ts`, `tests/math.test.ts`, and `tests/viewport.test.ts`.

## [0.1.1] - 2026-12-28

Hardening, edge-case, accessibility, and release workflow fixes from multi-round red-team audits.

### Fixed

- **Geometry & numeric safety (`src/math.ts`)**: validate finite positive sizes/coordinates, reject negative rectangle dimensions in `isRectInsideRotatedImage`, guard against floating-point overflow to `NaN`/`Infinity` in `getRotatedBounds`, `getMaxInscribedRect`, and `clampRectToRotatedImage`, and copy `Point`/`Rect` fields explicitly so prototype-getter objects (`DOMRect`, `DOMPoint`) work reliably.
- **Controller robustness (`src/viewport.ts`, `src/cropper.ts`)**: guard against `scale === 0` in pinch calculations and invalid numeric inputs, prevent out-of-order stale notifications when listeners trigger re-entrant updates via revision tracking, and copy `Size`/`Rect` fields explicitly so prototype-getter DOM objects (`HTMLImageElement`, `ImageBitmap`, `HTMLCanvasElement`, `DOMRect`) are preserved.
- **Export pipeline (`src/export.ts`)**: save/restore canvas context state when reusing `targetCanvas`, reject canvas dimensions `>= 2 ** 31`, and throw `Error('Canvas encoding failed')` when `cropToDataURL` returns `"data:,"` or an empty string.
- **Interactive demo & accessibility (`demo/`)**: ignore `Ctrl`/`Meta`/`Alt` modifier shortcuts in canvas `keydown`, add `WASD` keyboard crop resizing (including aspect-ratio-locked corner fallback), keep an accessible inner `move` zone for small crop boxes in `hitTest`, make wheel/pinch zoom monotonic without a discontinuity at `deltaY = 50`, re-render on `devicePixelRatio` changes, preserve keyboard focus during downloads via `aria-disabled`, prevent duplicate downloads, and add proper ARIA roles (`group`, `application`, `img`).
- **Release workflow (`.github/workflows/release.yml`)**: verify existing remote tag commit SHA matches `GITHUB_SHA` before manual `workflow_dispatch` publishing.

## [0.1.0] - 2026-12-28

Initial release.

### Added

- `ViewportController`: 2D camera with pan, anchored zoom with limits, wheel handling, rectangle fitting, reset, screen/world conversion, and change subscriptions.
- `normalizeWheel` and `computePinch` input helpers.
- `CropperController`: non-destructive crop selection with 8 resize handles, aspect-ratio locking, arbitrary-angle rotation, horizontal and vertical flip, and boundary clamping inside the rotated image.
- Geometry helpers: `clamp`, `degToRad`, `radToDeg`, `normalizeAngle`, `getRotatedBounds`, `isPointInsideRotatedImage`, `isRectInsideRotatedImage`, `clampRectToRotatedImage`, `getMaxInscribedRect`.
- Export helpers `cropToCanvas`, `cropToBlob`, and `cropToDataURL` for HTML canvas and `OffscreenCanvas`.
- ESM and CommonJS builds with TypeScript declarations and no runtime dependencies.
- Interactive Vite demo.

[Unreleased]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.2...HEAD
[0.1.2]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/releases/tag/v0.1.0
