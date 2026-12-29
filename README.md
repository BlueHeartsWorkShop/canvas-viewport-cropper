# canvas-viewport-cropper

[![CI](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/actions/workflows/ci.yml/badge.svg)](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/canvas-viewport-cropper?label=npm)](https://www.npmjs.com/package/canvas-viewport-cropper)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/LICENSE)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg)

English | [한국어](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/README.ko.md) · **[Live Demo](https://blueheartsworkshop.github.io/canvas-viewport-cropper/)**

A zero-runtime-dependency TypeScript library for an infinite 2D Canvas camera and non-destructive image cropping. It manages state and geometry; you keep full control of rendering and input.

**Guides:** [API reference](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/api.md) · [YAML Preset Spec](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/yaml-spec.md) · [Geometry](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/geometry.md) · [Recipes](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/recipes.md) · [Releasing](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/releasing.md) · [Comparison](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/comparison.md) · [Troubleshooting](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/troubleshooting.md) · [Changelog](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/CHANGELOG.md)

## Features

- Infinite pan and anchored zoom with configurable limits
- Wheel and two-finger pinch helpers
- Crop selection with 8 handles and optional aspect-ratio lock
- Arbitrary-angle rotation and horizontal/vertical flip
- The selection always stays inside the rotated image
- Export to HTML canvas, `OffscreenCanvas`, `Blob`, or data URL
- Declarative JSON/YAML preset validation and resolution via `canvas-viewport-cropper/spec` ([YAML Preset Spec](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/yaml-spec.md), [JSON Schema](https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json))
- Framework-agnostic, ESM and CommonJS builds, type declarations included

## Quick start

```sh
pnpm add canvas-viewport-cropper
# or
npm install canvas-viewport-cropper
```

```ts
import { CropperController, cropToBlob } from 'canvas-viewport-cropper';

async function exportSquare(image: HTMLImageElement): Promise<Blob> {
  await image.decode();
  const cropper = new CropperController(
    { width: image.naturalWidth, height: image.naturalHeight },
    { aspectRatio: 1 },
  );
  cropper.rotateBy(15);
  return cropToBlob(image, cropper.getState(), { type: 'image/png' });
}
```

## Usage

### 1. Infinite zoom/pan viewport with wheel and pinch

The camera maps `screen = world * zoom + (x, y)`. All input points are canvas-relative CSS pixels. This example assumes the canvas is displayed at its `width`/`height` size; for HiDPI rendering see the [recipes](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/recipes.md).

```ts
import { ViewportController, computePinch } from 'canvas-viewport-cropper';
import type { PinchState, Point } from 'canvas-viewport-cropper';

const canvas = document.querySelector('canvas')!;
const camera = new ViewportController({ minZoom: 0.05, maxZoom: 40 });
const pointers = new Map<number, Point>();
let pinch: PinchState | undefined;

const toCanvas = (event: MouseEvent): Point => {
  const box = canvas.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
};

const unsubscribe = camera.subscribe(({ x, y, zoom }) => {
  const context = canvas.getContext('2d')!;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.setTransform(zoom, 0, 0, zoom, x, y);
  context.fillRect(0, 0, 100, 100); // draw your world here
});

canvas.style.touchAction = 'none';

canvas.addEventListener('wheel', event => {
  event.preventDefault();
  // Ctrl/Meta (including trackpad pinch) zooms, a plain wheel pans.
  camera.applyWheel(event, toCanvas(event), { mode: 'auto' });
}, { passive: false });

canvas.addEventListener('pointerdown', event => {
  if (pointers.size >= 2) return;
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, toCanvas(event));
  const [a, b] = [...pointers.values()];
  pinch = a && b ? computePinch(a, b) : undefined;
});

canvas.addEventListener('pointermove', event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const point = toCanvas(event);
  pointers.set(event.pointerId, point);
  const [a, b] = [...pointers.values()];
  if (a && b && pinch) {
    const next = computePinch(a, b, pinch);
    camera.panBy(next.center.x - pinch.center.x, next.center.y - pinch.center.y);
    if (next.scale > 0) camera.zoomBy(next.scale, next.center);
    pinch = next;
  } else {
    camera.panBy(point.x - previous.x, point.y - previous.y);
  }
});

const release = (event: PointerEvent) => {
  pointers.delete(event.pointerId);
  pinch = undefined;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);

camera.fitRect({ x: 0, y: 0, width: 100, height: 100 }, { width: canvas.width, height: canvas.height }, { padding: 24 });
// Call unsubscribe() when you tear the view down.
```

### 2. Non-destructive cropper: 8 handles, rotation, flip

The crop rectangle is axis-aligned, in image pixels, with the origin at the top-left of the **rotated bounding box**. The source image is never modified.

```ts
import { CropperController } from 'canvas-viewport-cropper';

const cropper = new CropperController(
  { width: 4000, height: 3000 },
  { minSize: 32, aspectRatio: null },
);
const stop = cropper.subscribe(({ rect, rotation, flipX, flipY }) => {
  console.log(rect, rotation, flipX, flipY);
});

cropper.setRect({ x: 500, y: 500, width: 2000, height: 1500 });
cropper.moveBy(100, -50);
cropper.resizeByHandle('se', -200, -100); // 'n' 'ne' 'e' 'se' 's' 'sw' 'w' 'nw'
cropper.setAspectRatio(16 / 9);
cropper.setRotation(12.5);
cropper.rotateBy(90);
cropper.toggleFlipX();
cropper.setFlip(false, true);
cropper.reset();
stop();
```

`resizeByHandle` deltas are relative to the current rectangle. When dragging, call `setRect(rectAtDragStart)` and then apply the total offset so clamping does not accumulate drift.

### 3. Canvas and OffscreenCanvas export

```ts
import { CropperController, cropToBlob, cropToCanvas, cropToDataURL } from 'canvas-viewport-cropper';

async function exportAll(image: HTMLImageElement) {
  await image.decode();
  const imageSize = { width: image.naturalWidth, height: image.naturalHeight };
  const state = new CropperController(imageSize).getState();

  // Reuse a canvas of your own, for example as a live preview.
  const preview = cropToCanvas(image, state, { canvas: document.createElement('canvas'), scale: 0.25 });

  // OffscreenCanvas works the same way.
  const offscreen = cropToCanvas(image, state, { canvas: new OffscreenCanvas(1, 1) });

  const jpeg = await cropToBlob(image, state, { type: 'image/jpeg', quality: 0.9 });
  const dataUrl = await cropToDataURL(image, state);
  return { preview, offscreen, jpeg, dataUrl };
}
```

### 4. Declarative YAML/JSON presets

1. Save `src/cropper.yaml`
2. `resolveCropperPresetFromSpec(cropperYaml)` (zero extra deps)

Presets are validated and parsed with the built-in zero-dependency YAML parser (or passed as plain JS/JSON objects). Call `resolveCropperPresetFromSpec` directly from `canvas-viewport-cropper` or `canvas-viewport-cropper/spec`. The JSON Schema lives at `schema/cropper-preset.schema.json`.

```yaml
version: 1
name: Square avatar
viewport:
  minZoom: 0.1
  maxZoom: 8
  initialState: { x: 0, y: 0, zoom: 1 }
fit:
  padding: 24
aspectRatio: "1:1"   # or a positive number; "16:9" resolves to 16 / 9
export:
  format: image/webp
  quality: 0.85
  width: 1200
  height: 1200
```

```ts
import cropperYaml from './cropper.yaml?raw';
import {
  CropperController,
  ViewportController,
  cropToBlob,
  parseCropperPresetYaml,
  resolveCropperPresetFromSpec,
} from 'canvas-viewport-cropper';

// Pass raw YAML directly (zero extra deps):
const preset = resolveCropperPresetFromSpec(cropperYaml);

// Or inspect the un-resolved spec first:
const rawSpec = parseCropperPresetYaml(cropperYaml);
const camera = new ViewportController(preset.viewport);
const cropper = new CropperController(
  { width: image.naturalWidth, height: image.naturalHeight },
  { aspectRatio: preset.aspectRatio ?? null },
);
const blob = await cropToBlob(image, cropper.getState(), {
  type: preset.export.format ?? 'image/png',
  quality: preset.export.quality,
});
```

Invalid specs (unknown keys, prototype-pollution keys, non-finite numbers, bad ratios or export settings) throw `CropperSpecError` with per-field `issues`. `validateCropperPresetSpec` returns the cleaned spec without resolving ratios.

## API overview

| Export | Kind | Purpose |
| --- | --- | --- |
| `ViewportController` | class | `getState`, `panBy`, `zoomAt`, `zoomBy`, `applyWheel`, `fitRect`, `reset`, `screenToWorld`, `worldToScreen`, `subscribe` |
| `normalizeWheel` | function | Convert wheel events to pixel deltas and a zoom factor |
| `computePinch` | function | Center, distance, and scale of two pointers |
| `CropperController` | class | `getState`, `getImageSize`, `getRotatedBounds`, `setImageSize`, `setRect`, `moveBy`, `resizeByHandle`, `setAspectRatio`, `setRotation`, `rotateBy`, `setFlip`, `toggleFlipX`, `toggleFlipY`, `reset`, `subscribe` |
| `cropToCanvas` | function | Render the selection to a canvas (synchronous) |
| `cropToBlob` | function | Encode the selection as a `Blob` |
| `cropToDataURL` | function | Encode the selection as a data URL |
| `getRotatedBounds` | function | Bounding box of a rotated size |
| `getMaxInscribedRect` | function | Largest centered crop inside a rotated image |
| `clampRectToRotatedImage` | function | Fit a rectangle inside a rotated image |
| `isPointInsideRotatedImage`, `isRectInsideRotatedImage` | functions | Containment tests |
| `validateCropperPresetSpec`, `resolveCropperPresetFromSpec` | functions | Validate and resolve declarative YAML/JSON presets |
| `CropperSpecError` | class | Preset validation error exposing `issues` |
| `clamp`, `degToRad`, `radToDeg`, `normalizeAngle` | functions | Math helpers |
| `Point`, `Size`, `Rect`, `ViewportState`, `CropState`, `CropHandle`, … | types | See the [full API reference](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/api.md) |

## Interactive demo

Try the [live demo](https://blueheartsworkshop.github.io/canvas-viewport-cropper/): upload an image or use the sample, drag the handles, pick a ratio, rotate, flip, preview, and download a PNG. Run it locally with `pnpm install && pnpm dev`.

## Tests and build

Requires Node.js 20 or later.

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm build:demo
```

## Engineering Note

Read the full architecture deep dive and design trade-offs on the engineering blog:

- [Anchored Zoom & Rotated Inscribed-Rectangle Cropper Geometry](https://blueheartsworkshop.github.io/notes/canvas-viewport-cropper-geometry.html)

## License

[MIT](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/LICENSE)
