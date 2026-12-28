# Troubleshooting

English | [한국어](./troubleshooting.ko.md) · [README](../README.md)

- [Tainted canvas and crop export](#tainted-canvas-and-crop-export)
- [HiDPI, DPR changes, and pointer offsets](#hidpi-dpr-changes-and-pointer-offsets)
- [Crop box drift during handle drag](#crop-box-drift-during-handle-drag)
- [Unexpected coordinates after rotation](#unexpected-coordinates-after-rotation)
- [Invalid dimensions and numerical limits](#invalid-dimensions-and-numerical-limits)
- [Canvas encoding failures](#canvas-encoding-failures)
- [DOM objects and prototype getters](#dom-objects-and-prototype-getters)
- [Wheel and touch page scrolling or zoom](#wheel-and-touch-page-scrolling-or-zoom)
- [Node.js, SSR, and Vitest](#nodejs-ssr-and-vitest)

## Tainted canvas and crop export

A `crossOrigin = 'anonymous'` image request is a separate concern from export: setting it after assigning `img.src` can be too late. Set it before the source URL, and serve `Access-Control-Allow-Origin` for the image response.

```ts
import { cropToBlob, type CropState } from 'canvas-viewport-cropper';

const img = new Image();
img.crossOrigin = 'anonymous';
img.decoding = 'async';
img.src = 'https://example.com/image.jpg';
await img.decode();

const state: CropState = {
  rect: { x: 0, y: 0, width: 320, height: 180 },
  aspectRatio: 16 / 9,
  rotation: 0,
  flipX: false,
  flipY: false,
};

try {
  const blob = await cropToBlob(img, state);
  console.log(blob.type, blob.size);
} catch (error) {
  // A tainted canvas can make toBlob/toDataURL fail or throw a SecurityError.
  console.error(error);
}
```

The server must permit the origin; browser cache/CDN rules can also affect which CORS response is reused. `cropToCanvas` requires a `CanvasImageSource`; for `cropToDataURL`, the output is a data URL unless OffscreenCanvas is being used and it is converted through `Blob`.

## HiDPI, DPR changes, and pointer offsets

Keep CSS pixels for `ViewportController` coordinates and pointer geometry, and keep backing-store pixels for the canvas bitmap. Use `width = cssWidth * dpr` and `height = cssHeight * dpr`, set the backing store, then scale the drawing context. `worldToScreen` and `screenToWorld` use the controller state you maintain; the application is responsible for converting pointer coordinates relative to the canvas.

```ts
import { ViewportController, type Point } from 'canvas-viewport-cropper';

const canvas = document.querySelector<HTMLCanvasElement>('canvas')!;
const viewport = new ViewportController();

function resizeForDpr() {
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function pointerPoint(event: PointerEvent): Point {
  const bounds = canvas.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

resizeForDpr();
window.addEventListener('resize', resizeForDpr);

const monitorQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
monitorQuery.addEventListener('change', resizeForDpr, { once: true });

// Repeat the matchMedia call after a change so a later monitor change is observed:
const world = viewport.screenToWorld(pointerPoint(new PointerEvent('pointermove')));
```

Do not multiply `PointerEvent.clientX` or `PointerEvent.clientY` by DPR; they are CSS-pixel positions. Do not add DPR to controller state or crop rectangles.

## Crop box drift during handle drag

`resizeByHandle(handle, dx, dy)` interprets `dx` and `dy` as a total drag delta from the rectangle passed to `setRect(rectAtDragStart)`. It does not maintain an implicit drag-start baseline. Calling `setRect` with the live rectangle for every event can change the anchor and cause drift.

```ts
import { CropperController, type CropHandle, type Rect } from 'canvas-viewport-cropper';

const cropper = new CropperController({ width: 1600, height: 900 });
let handle: CropHandle | null = null;
let rectAtDragStart: Rect;
let pointerAtDragStart = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (event) => {
  handle = 'se'; // replace with hit-test result
  rectAtDragStart = cropper.getState().rect;
  pointerAtDragStart = { x: event.clientX, y: event.clientY };
  cropper.setRect(rectAtDragStart);
});

canvas.addEventListener('pointermove', (event) => {
  if (!handle) return;
  cropper.setRect(rectAtDragStart);
  cropper.resizeByHandle(
    handle,
    event.clientX - pointerAtDragStart.x,
    event.clientY - pointerAtDragStart.y,
  );
});

canvas.addEventListener('pointerup', () => { handle = null; });
```

Before each move, restore the same drag-start rectangle, then pass the cumulative pointer delta.

## Unexpected coordinates after rotation

A `CropState.rect` is axis-aligned in the rotated image bounding-box coordinate system. The bounding box starts at `(0, 0)`, and `CropperController.setRotation` / `rotateBy` constrains the selection using that box.

```ts
import { CropperController, getRotatedBounds } from 'canvas-viewport-cropper';

const cropper = new CropperController(
  { width: 1600, height: 900 },
  { rect: { x: 640, y: 360, width: 320, height: 180 }, rotation: 30 },
);

cropper.setRotation(30);
const bounds = getRotatedBounds(cropper.getImageSize(), cropper.getState().rotation);
const rect = cropper.getState().rect;

console.log({ bounds, rect });
// rect has an origin in the (0,0)-based rotated bounding-box space,
// not the original image's top-left-pixel transform origin.
```

Use `getRotatedBounds(imageSize, rotation)` to define the coordinate-space size and `getState().rect` for drawing/export in that space. Do not use `rect.x + rect.width / 2` as an original unrotated image coordinate without applying the rotation transform.

## Invalid dimensions and numerical limits

The math and controller APIs reject non-finite values and invalid dimensions. `cropToCanvas` requires finite positive coordinates/dimensions and scale, and rejects output widths or heights greater than or equal to `2 ** 31`. `getRotatedBounds` throws on finite-numeric overflow.

```ts
import {
  CropperController,
  cropToCanvas,
  getRotatedBounds,
} from 'canvas-viewport-cropper';

try {
  const bounds = getRotatedBounds({ width: 1e308, height: 1 }, 45);
  console.log(bounds);
} catch (error) {
  if (error instanceof RangeError) console.error('Invalid/overflowing dimensions:', error.message);
}

try {
  const cropper = new CropperController({ width: 1600, height: 900 });
  cropper.setRect({ x: 0, y: 0, width: Number.NaN, height: 100 });
} catch (error) {
  if (error instanceof RangeError) console.error(error.message);
}

try {
  cropToCanvas(new Image(), {
    rect: { x: 0, y: 0, width: 1600, height: 900 },
    rotation: 0,
    flipX: false,
    flipY: false,
  }, { scale: 2_000_000 });
} catch (error) {
  // RangeError: Export dimensions exceed the canvas range
  console.error(error);
}
```

Validate source dimensions and scale before export, and cap output dimensions below `2 ** 31`; browser-specific pixel-area limits may be lower.

## Canvas encoding failures

`cropToDataURL` throws `Error('Canvas encoding failed')` for an empty/`data:,` URL. `cropToBlob` returns or rejects with `Error('Canvas encoding failed')` when `HTMLCanvasElement.toBlob` supplies `null`. Offscreen canvas uses `convertToBlob`, and unsupported MIME types or browser limits can cause encoding failure.

```ts
import { cropToBlob, cropToDataURL, type CropState } from 'canvas-viewport-cropper';

const image = new Image();
const state: CropState = {
  rect: { x: 0, y: 0, width: 100, height: 100 },
  aspectRatio: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
};

try {
  const png = await cropToBlob(image, state, { type: 'image/png' });
  if (!png || png.size === 0) throw new Error('Empty PNG blob');

  const url = await cropToDataURL(image, state, { type: 'image/jpeg', quality: 0.92 });
  console.log(url.slice(0, 23));
} catch (error) {
  console.error(error);
}
```

Prefer `image/png` or a MIME type the browser documents as supported. `quality` must be a finite number from `0` to `1`. Reduce `scale` or split very large exports; the browser can fail even when `cropToCanvas` allocated dimensions below `2 ** 31`.

## DOM objects and prototype getters

A prior prototype-getter copy risk is removed: the library's field-copy paths read concrete fields rather than spreading arbitrary objects. Copyable sources include `HTMLImageElement`, `ImageBitmap`, `HTMLCanvasElement`, `DOMRect`, and `DOMPoint` when passed through APIs that accept their shape. Use source-provided intrinsic fields: `naturalWidth` / `naturalHeight` for `HTMLImageElement`, and `width` / `height` for a canvas or bitmap. Do not substitute rendered CSS size unless you explicitly pass `imageSize`.

```ts
import { cropToCanvas, type CropState } from 'canvas-viewport-cropper';

const image = document.querySelector<HTMLImageElement>('img')!;
const bitmap = await createImageBitmap(image);
const state: CropState = {
  rect: { x: 0, y: 0, width: 640, height: 360 },
  aspectRatio: 16 / 9,
  rotation: 0,
  flipX: false,
  flipY: false,
};

const fromImage = cropToCanvas(image, state, {
  imageSize: { width: image.naturalWidth, height: image.naturalHeight },
});
const fromBitmap = cropToCanvas(bitmap, state, {
  imageSize: { width: bitmap.width, height: bitmap.height },
});

const rect = document.querySelector('canvas')!.getBoundingClientRect();
const point = new DOMPoint(rect.left + 100, rect.top + 50);
console.log(fromImage.width, fromBitmap.width, rect.width, point.x);
```

`sourceSize` is concrete-field based: `naturalWidth` first for an image, then video/display fields, then `width` and `height`. Pass `options.imageSize` when the source has no unambiguous intrinsic size, especially for SVG or custom canvas-source wrappers.

## Wheel and touch page scrolling or zoom

For a Canvas editor, use passive wheel/pointer/touch listeners only if browser zoom/pan behavior is acceptable. A wheel listener that calls `preventDefault()` must be `{ passive: false }`. Set `canvas.style.touchAction = 'none'` for custom pinch handling, and call `preventDefault()` when handling the gesture. `WheelApplyOptions.mode` supports `'auto'`, `'zoom'`, and `'pan'`; in `auto`, Ctrl/Meta wheel input is recognized as pinch/zoom.

```ts
import { ViewportController, normalizeWheel, computePinch } from 'canvas-viewport-cropper';

const canvas = document.querySelector<HTMLCanvasElement>('canvas')!;
const viewport = new ViewportController({ minZoom: 0.1, maxZoom: 10 });
canvas.style.touchAction = 'none';

canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  viewport.applyWheel(event, {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  }, { mode: 'auto' });
}, { passive: false });

window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  // Handle application keys here.
});

let previous: ReturnType<typeof computePinch> | undefined;
canvas.addEventListener('touchmove', (event) => {
  if (event.touches.length !== 2) return;
  event.preventDefault();
  const [a, b] = [...event.touches];
  if (!a || !b) return;
  const rect = canvas.getBoundingClientRect();
  const next = computePinch(
    { x: a.clientX - rect.left, y: a.clientY - rect.top },
    { x: b.clientX - rect.left, y: b.clientY - rect.top },
    previous,
  );
  if (next.scale > 0) viewport.zoomBy(next.scale, next.center);
  previous = next;
}, { passive: false });

const resetPinch = () => { previous = undefined; };
canvas.addEventListener('touchend', resetPinch);
canvas.addEventListener('touchcancel', resetPinch);

console.log(normalizeWheel({ deltaX: 0, deltaY: -100, deltaMode: 0, ctrlKey: true }).isPinch);
```

When handling keyboard shortcuts, ignore `Ctrl`, `Meta`, and `Alt` so browser shortcuts retain their normal behavior. The package does not attach listeners; the application must opt in and must provide cancellation semantics.

## Node.js, SSR, and Vitest

`ViewportController`, `CropperController`, `normalizeWheel`, `computePinch`, and all math helpers do not require DOM globals. `cropToCanvas`, `cropToBlob`, and `cropToDataURL` require a browser `CanvasImageSource` and canvas context, or an `OffscreenCanvas`; Node/SSR/Vitest can test state and geometry without a DOM.

```ts
import { describe, expect, it } from 'vitest';
import {
  CropperController,
  ViewportController,
  normalizeWheel,
  computePinch,
  getRotatedBounds,
  getMaxInscribedRect,
  clampRectToRotatedImage,
} from 'canvas-viewport-cropper';

describe('DOM-free geometry', () => {
  it('tests viewport, crop, wheel, and pinch state', () => {
    const viewport = new ViewportController();
    viewport.panBy(20, 30);
    viewport.zoomBy(2, { x: 100, y: 100 });

    const cropper = new CropperController(
      { width: 800, height: 600 },
      { aspectRatio: 16 / 9, rotation: 30 },
    );

    const wheel = normalizeWheel({ deltaX: 0, deltaY: -100, ctrlKey: true });
    const pinch = computePinch({ x: 0, y: 0 }, { x: 100, y: 0 }, 50);

    expect(viewport.getState().zoom).toBeGreaterThan(1);
    expect(wheel.isPinch).toBe(true);
    expect(pinch.scale).toBe(2);
    expect(getRotatedBounds({ width: 800, height: 600 }, 30)).toBeTruthy();
    expect(getMaxInscribedRect({ width: 800, height: 600 }, 30, 16 / 9)).toBeTruthy();
    expect(clampRectToRotatedImage(
      { x: 100, y: 100, width: 200, height: 100 },
      { width: 800, height: 600 },
      30,
    ).width).toBeGreaterThan(0);
  });
});
```

Do not call export APIs during Node-only tests unless you provide a compatible canvas implementation such as a browser or `OffscreenCanvas` polyfill. If tests use JSDOM or another DOM shim, verify that it implements canvas 2D behavior; a DOM element alone is not a working export canvas.
