# Recipes

English | [한국어](./recipes.ko.md) · [README](../README.md)

- [Vanilla Canvas](#vanilla-canvas)
- [React](#react)
- [Vue 3](#vue-3)
- [Svelte 5](#svelte-5)
- [Web Worker](#web-worker-offscreencanvas)

## Vanilla Canvas

A complete editor in one module: move, resize, pan, wheel zoom, and cleanup. The framework recipes below reuse it. Give the canvas a CSS size; pinch handling is shown in the [README](../README.md#1-infinite-zoompan-viewport-with-wheel-and-pinch).

```ts
// crop-view.ts
import { CropperController, ViewportController, degToRad } from 'canvas-viewport-cropper';
import type { CropHandle, Point, Rect } from 'canvas-viewport-cropper';

export function attachCropView(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const size = { width: image.naturalWidth, height: image.naturalHeight };
  const cropper = new CropperController(size, { minSize: Math.min(16, size.width, size.height) });
  const camera = new ViewportController();
  const context = canvas.getContext('2d')!;

  const handles = (): [CropHandle, Point][] => {
    const { x, y, width, height } = cropper.getState().rect;
    const cx = x + width / 2, cy = y + height / 2, r = x + width, b = y + height;
    const points: [CropHandle, Point][] = [
      ['nw', { x, y }], ['ne', { x: r, y }], ['se', { x: r, y: b }], ['sw', { x, y: b }],
      ['n', { x: cx, y }], ['e', { x: r, y: cy }], ['s', { x: cx, y: b }], ['w', { x, y: cy }],
    ];
    return points.map(([name, point]) => [name, camera.worldToScreen(point)]);
  };

  const render = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    const { x, y, zoom } = camera.getState();
    const { rect, rotation, flipX, flipY } = cropper.getState();
    const bounds = cropper.getRotatedBounds();

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.translate(x, y);
    context.scale(zoom, zoom);
    context.save();
    context.translate(bounds.width / 2, bounds.height / 2);
    context.rotate(degToRad(rotation));
    context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    context.drawImage(image, -size.width / 2, -size.height / 2, size.width, size.height);
    context.restore();

    context.lineWidth = 2 / zoom;
    context.strokeStyle = '#08f';
    context.strokeRect(rect.x, rect.y, rect.width, rect.height);

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = '#08f';
    for (const [, point] of handles()) context.fillRect(point.x - 5, point.y - 5, 10, 10);
  };

  const fit = () => camera.fitRect(
    { x: 0, y: 0, ...cropper.getRotatedBounds() },
    { width: canvas.clientWidth, height: canvas.clientHeight },
    { padding: 16 },
  );

  const toCanvas = (event: MouseEvent): Point => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  let drag: { id: number; target: CropHandle | 'move' | 'pan'; last: Point; start: Point; rect: Rect } | undefined;

  const down = (event: PointerEvent) => {
    if (drag || event.button !== 0) return;
    const point = toCanvas(event);
    const world = camera.screenToWorld(point);
    const { rect } = cropper.getState();
    const handle = handles().find(([, p]) => Math.abs(p.x - point.x) <= 12 && Math.abs(p.y - point.y) <= 12);
    const inside = world.x >= rect.x && world.x <= rect.x + rect.width
      && world.y >= rect.y && world.y <= rect.y + rect.height;
    drag = { id: event.pointerId, target: handle?.[0] ?? (inside ? 'move' : 'pan'), last: point, start: world, rect };
    canvas.setPointerCapture(event.pointerId);
  };

  const move = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    const point = toCanvas(event);
    if (drag.target === 'pan') {
      camera.panBy(point.x - drag.last.x, point.y - drag.last.y);
    } else {
      const world = camera.screenToWorld(point);
      const dx = world.x - drag.start.x;
      const dy = world.y - drag.start.y;
      // Always apply the total offset to the starting rectangle to avoid drift.
      if (drag.target === 'move') {
        cropper.setRect({ ...drag.rect, x: drag.rect.x + dx, y: drag.rect.y + dy });
      } else {
        cropper.setRect(drag.rect);
        cropper.resizeByHandle(drag.target, dx, dy);
      }
    }
    drag.last = point;
  };

  const up = (event: PointerEvent) => {
    if (drag?.id === event.pointerId) drag = undefined;
  };

  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    camera.applyWheel(event, toCanvas(event));
  };

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  const stopCamera = camera.subscribe(render);
  const stopCropper = cropper.subscribe(render);
  const observer = new ResizeObserver(() => { fit(); render(); });
  observer.observe(canvas);

  return {
    camera,
    cropper,
    destroy() {
      observer.disconnect();
      stopCamera();
      stopCropper();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('lostpointercapture', up);
      canvas.removeEventListener('wheel', wheel);
    },
  };
}
```

## React

```tsx
import { useEffect, useRef, useState } from 'react';
import { cropToBlob } from 'canvas-viewport-cropper';
import { attachCropView } from './crop-view';

export function CropEditor({ src, onExport }: { src: string; onExport: (blob: Blob) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [editor, setEditor] = useState<{ view: ReturnType<typeof attachCropView>; image: HTMLImageElement }>();

  useEffect(() => {
    let cancelled = false;
    let view: ReturnType<typeof attachCropView> | undefined;
    const image = new Image();
    image.src = src;
    void image.decode().then(() => {
      if (cancelled || !canvasRef.current) return;
      view = attachCropView(canvasRef.current, image);
      setEditor({ view, image });
    }).catch((error) => {
      if (!cancelled) console.error(error);
    });
    return () => {
      cancelled = true;
      view?.destroy();
      setEditor(undefined);
    };
  }, [src]);

  return (
    <>
      <canvas ref={canvasRef} style={{ width: '100%', height: 480 }} />
      <button disabled={!editor} onClick={() => editor?.view.cropper.rotateBy(90)}>Rotate</button>
      <button
        disabled={!editor}
        onClick={async () => editor && onExport(await cropToBlob(editor.image, editor.view.cropper.getState()))}
      >
        Export
      </button>
    </>
  );
}
```

## Vue 3

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { cropToBlob } from 'canvas-viewport-cropper';
import { attachCropView } from './crop-view';

const props = defineProps<{ src: string }>();
const emit = defineEmits<{ export: [blob: Blob] }>();
const canvas = ref<HTMLCanvasElement>();
const view = shallowRef<ReturnType<typeof attachCropView>>();
const image = new Image();
let disposed = false;

onMounted(async () => {
  image.src = props.src;
  try {
    await image.decode();
  } catch (error) {
    if (!disposed) console.error(error);
    return;
  }
  if (!disposed && canvas.value) view.value = attachCropView(canvas.value, image);
});
onBeforeUnmount(() => {
  disposed = true;
  view.value?.destroy();
});

async function exportCrop() {
  if (view.value) emit('export', await cropToBlob(image, view.value.cropper.getState()));
}
</script>

<template>
  <canvas ref="canvas" style="width: 100%; height: 480px" />
  <button :disabled="!view" @click="view?.cropper.toggleFlipX()">Flip</button>
  <button :disabled="!view" @click="exportCrop">Export</button>
</template>
```

Keep controllers in `shallowRef`, not `ref`: `CropperController` has private fields that do not work through a deep reactive proxy. The component reads `src` once; use `:key="src"` to switch images.

## Svelte 5

```svelte
<script lang="ts">
  import { cropToBlob } from 'canvas-viewport-cropper';
  import { attachCropView } from './crop-view';

  let { src, onexport }: { src: string; onexport: (blob: Blob) => void } = $props();
  let canvas: HTMLCanvasElement;
  let editor = $state.raw<{ view: ReturnType<typeof attachCropView>; image: HTMLImageElement }>();

  $effect(() => {
    let cancelled = false;
    let view: ReturnType<typeof attachCropView> | undefined;
    const image = new Image();
    image.src = src;
    void image.decode().then(() => {
      if (cancelled) return;
      view = attachCropView(canvas, image);
      editor = { view, image };
    }).catch((error) => {
      if (!cancelled) console.error(error);
    });
    return () => {
      cancelled = true;
      view?.destroy();
      editor = undefined;
    };
  });

  async function exportCrop() {
    if (editor) onexport(await cropToBlob(editor.image, editor.view.cropper.getState()));
  }
</script>

<canvas bind:this={canvas} style="width: 100%; height: 480px"></canvas>
<button disabled={!editor} onclick={() => editor?.view.cropper.setAspectRatio(1)}>1:1</button>
<button disabled={!editor} onclick={exportCrop}>Export</button>
```

## Web Worker (OffscreenCanvas)

Send the crop state to a worker and encode off the main thread.

```ts
// crop.worker.ts
import { cropToBlob } from 'canvas-viewport-cropper';
import type { CropState } from 'canvas-viewport-cropper';

self.onmessage = async (event: MessageEvent<{ bitmap: ImageBitmap; state: CropState }>) => {
  const { bitmap, state } = event.data;
  try {
    // No document in a worker, so an OffscreenCanvas is created automatically.
    const blob = await cropToBlob(bitmap, state, { type: 'image/webp', quality: 0.9 });
    self.postMessage({ blob });
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    bitmap.close();
  }
};
```

```ts
// main.ts
import type { CropState } from 'canvas-viewport-cropper';

export async function cropInWorker(image: HTMLImageElement, state: CropState): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  const worker = new Worker(new URL('./crop.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Blob>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<{ blob?: Blob; error?: string }>) => {
      worker.terminate();
      if (event.data.blob) resolve(event.data.blob);
      else reject(new Error(event.data.error));
    };
    worker.onerror = event => {
      worker.terminate();
      reject(new Error(event.message));
    };
    worker.postMessage({ bitmap, state }, [bitmap]);
  });
}
```

The `new URL(..., import.meta.url)` form relies on bundler support for module workers.

## Preset Specs

This project supports declarative YAML/JSON cropper preset specs defined by `CropperPresetSpec`. Presets can be passed to `CropperController` options or resolved via the utility functions.

### `CropperPresetSpec` interface

```ts
interface CropperPresetSpec {
  version?: 1;            // preset schema version, always 1
  name?: string;          // optional display name
  viewport?: ViewportOptions;    // zoom limits, initial state
  fit?: FitRectOptions;        // padding for fitRect
  aspectRatio?: number | string; // positive number or ratio string (e.g. "16:9")
  export?: CropperExportPresetSpec; // format, quality, width, height
}
```

### `aspectRatio` string parsing

- Accepts a positive number: `aspectRatio: 1.78`
- Accepts a ratio string: `aspectRatio: "16:9"` or `aspectRatio: "3:2"`
- Invalid strings (e.g. `"foo"`, `"1:0"`, negative numbers) are rejected by `validateCropperPresetSpec`
- Use `parseAspectRatioValue()` to convert a string to a numeric ratio

### Resolving a preset

```ts
import { resolveCropperPresetFromSpec, validateCropperPresetSpec } from 'canvas-viewport-cropper';

// Validate and throw CropperSpecError on failure
const spec: CropperPresetSpec = { aspectRatio: "16:9", viewport: { minZoom: 0.1, maxZoom: 10 } };
const resolved = resolveCropperPresetFromSpec(spec);
// resolved: { version: 1, aspectRatio: 1.7777..., viewport: { minZoom: 0.1, maxZoom: 10, ... } }
```

### YAML/JSON preset example

```yaml
# preset.yaml
version: 1
name: "16:9 Crop"
viewport:
  minZoom: 0.1
  maxZoom: 10
aspectRatio: "16:9"
export:
  format: "image/png"
  quality: 1
```

```json
// preset.json
{
  "version": 1,
  "name": "16:9 Crop",
  "viewport": {
    "minZoom": 0.1,
    "maxZoom": 10
  },
  "aspectRatio": "16:9",
  "export": {
    "format": "image/png",
    "quality": 1
  }
}
```

### Usage

```ts
import { CropperController, resolveCropperPresetFromSpec } from 'canvas-viewport-cropper';

// From a raw spec object
const spec = { aspectRatio: "4:3" };
const resolved = resolveCropperPresetFromSpec(spec);
const cropper = new CropperController({ width: 1920, height: 1080 }, {
  aspectRatio: resolved.aspectRatio,
  // ... other options
});
```
