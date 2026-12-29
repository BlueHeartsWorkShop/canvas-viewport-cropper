# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

[한국어](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/CHANGELOG.ko.md)

## [0.3.0] - 2026-12-29

### Added

- **Built-in zero-dependency YAML parser (`src/spec/yaml.ts`)**: added `parseCropperPresetYaml(yaml: string): CropperPresetSpec` exported from both `./spec` and the package root. No external `yaml` package required.
- **Direct YAML string input**: `validateCropperPresetSpec` and `resolveCropperPresetFromSpec` now accept raw YAML strings directly (`resolveCropperPresetFromSpec(cropperYaml)`).
- **Unit tests (`tests/spec.test.ts`)**: added coverage for `parseCropperPresetYaml`, raw YAML string resolution, `Object.create(null)` objects, prototype pollution keys, duplicate keys, tabs, empty documents, and syntax errors.

### Changed

- **Docs & demo (`docs/yaml-spec.md`, `docs/yaml-spec.ko.md`, `README.md`, `README.ko.md`, `demo/index.html`)**: removed all external `yaml` parser install instructions and led with the 2-step zero-dependency workflow.

## [0.2.0] - 2026-12-29

### Added

- declarative YAML/JSON cropper preset spec (`src/spec/`)
- `validateCropperPresetSpec`
- `resolveCropperPresetFromSpec`
- `CropperSpecError`
- aspectRatio string/number parsing
- JSON Schema Draft 2020-12 (`schema/cropper-preset.schema.json`)
- `./spec` export + root re-exports

## [Unreleased]

## [0.1.3] - 2026-12-28

### Fixed

- **Rotation geometry overflow guards (`src/math.ts`)**: `isRectInsideRotatedImage` and `isPointInsideRotatedImage` now return `false` when any rotated frame, extent, or center coordinate overflows to non-finite values; `clampRectToRotatedImage` now throws `RangeError('Dimensions overflow finite numeric bounds')` instead of propagating `NaN` when `rectCenter` or rotated coordinates overflow.
- **Viewport & pinch overflow guards (`src/viewport.ts`)**: `normalizeWheel` throws `RangeError` if scaled deltas overflow; `computePinch` computes the midpoint safely as `a/2 + b/2` and throws `RangeError` if `distance` or `scale` overflows.
- **Atomic export & MIME fallback (`src/export.ts`)**: `cropToCanvas` now validates `getRotatedBounds(size, rotation)` before creating or resizing a reused `options.canvas`, and `cropToDataURL` falls back to the requested MIME `type` when an `OffscreenCanvas` blob has an empty `blob.type`.
- **Changelog links (`CHANGELOG.md`, `CHANGELOG.ko.md`)**: switched language toggle links to absolute GitHub URLs.
- **Tests (`tests/`)**: added regression tests in `tests/math.test.ts`, `tests/viewport.test.ts`, and `tests/export.test.ts`.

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

[0.2.0]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.3...v0.2.0
[Unreleased]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.2.0...HEAD
[0.1.3]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/releases/tag/v0.1.0
