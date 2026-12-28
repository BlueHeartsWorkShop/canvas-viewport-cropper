# canvas-viewport-cropper

A zero-runtime-dependency TypeScript library for a 2D Canvas camera and non-destructive image cropping. It ships ESM and CommonJS builds with type declarations. [한국어](./README.ko.md)

```ts
import { CropperController, ViewportController, cropToBlob } from 'canvas-viewport-cropper';

const viewport = new ViewportController({ minZoom: 0.01, maxZoom: 100 });
viewport.fitRect({ x: 0, y: 0, width: 800, height: 600 }, { width: 960, height: 540 }, { padding: 24 });
viewport.zoomBy(1.2, { x: 480, y: 270 });

async function exportSquare(image: HTMLImageElement) {
  await image.decode();
  const cropper = new CropperController(
    { width: image.naturalWidth, height: image.naturalHeight },
    { aspectRatio: 1 },
  );
  cropper.rotateBy(15);
  return cropToBlob(image, cropper.getState(), { type: 'image/png' });
}
```

## Camera coordinates

`worldToScreen` applies `screen = world * zoom + translation`. The `x` and `y` in the camera state are screen-space offsets. Pass canvas-relative screen coordinates to `zoomAt(point, zoom)`, `zoomBy(factor, point)`, and `applyWheel(event, point, options)`. Positive wheel deltas pan content left or up in pan mode. Auto mode zooms when Ctrl or Meta is present and pans for ordinary wheel events. Both controllers' subscriptions fire on state changes and return a function to unsubscribe.

## Crop coordinates and export

The image rotates clockwise in degrees around its center. Crop coordinates start at the top-left of the rotated bounding box, and the crop rectangle remains axis-aligned. `resizeByHandle(handle, dx, dy)` takes deltas in those coordinates. It anchors the opposite corner for corner handles and the opposite edge midpoint for side handles. The image boundary takes priority when the requested minimum dimensions cannot fit. Use `setAspectRatio(null)` to unlock the ratio and `reset()` to restore the constructor settings for the current image size.

`cropToCanvas` returns a canvas immediately. `cropToBlob` and `cropToDataURL` are asynchronous. Supply `options.canvas` to reuse an HTML canvas or OffscreenCanvas as the destination. With automatic allocation, the library uses a DOM canvas in a page and OffscreenCanvas in a worker. The output dimensions are the crop dimensions multiplied by `options.scale` and rounded to positive integer pixels. Pass `options.imageSize` when the cropper uses a logical image size different from the input's intrinsic size.

## Development

Run `pnpm install` and `pnpm dev` for the demo. The CI checks are `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm build:demo`.
