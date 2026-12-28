# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

[한국어](./CHANGELOG.ko.md)

## [Unreleased]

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

[Unreleased]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/releases/tag/v0.1.0
