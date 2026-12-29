# API reference

English | [한국어](./api.ko.md) · [README](../README.md)

Everything below is exported from `canvas-viewport-cropper`.

- [Types](#types)
- [ViewportController](#viewportcontroller)
- [Input helpers](#input-helpers)
- [CropperController](#croppercontroller)
- [Export functions](#export-functions)
- [Geometry and math functions](#geometry-and-math-functions)

## Types

```ts
export interface Point { x: number; y: number; }
export interface Size { width: number; height: number; }
export interface Rect extends Point, Size {}

export interface ViewportState extends Point { zoom: number; }
export interface ViewportOptions {
  minZoom?: number;                        // default 0.0001
  maxZoom?: number;                        // default 10000
  initialState?: Partial<ViewportState>;   // default { x: 0, y: 0, zoom: 1 }
}
export interface FitRectOptions { padding?: number; } // default 0

export interface WheelLikeEvent {
  deltaX: number;
  deltaY: number;
  deltaMode?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
}
export interface WheelNormalizeOptions {
  lineHeight?: number;       // default 16
  pageHeight?: number;       // default 800
  zoomSensitivity?: number;  // default 0.002
}
export interface NormalizedWheelEvent {
  deltaX: number;
  deltaY: number;
  isPinch: boolean;
  zoomFactor: number;
}
export interface WheelApplyOptions extends WheelNormalizeOptions {
  mode?: 'auto' | 'zoom' | 'pan'; // default 'auto'
}
export interface PinchState { center: Point; distance: number; scale: number; }

export type CropHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
export interface CropState {
  rect: Rect;
  aspectRatio: number | null; // width / height
  rotation: number;           // degrees, clockwise, in (-180, 180]
  flipX: boolean;
  flipY: boolean;
}
export interface CropperOptions {
  minSize?: number | Size;    // default 1
  rect?: Rect;                // default: largest inscribed rectangle
  aspectRatio?: number | null; // default null
  rotation?: number;          // default 0
  flipX?: boolean;            // default false
  flipY?: boolean;            // default false
}
export interface CropExportOptions {
  canvas?: HTMLCanvasElement | OffscreenCanvas;
  imageSize?: Size;   // default: intrinsic size of the source
  scale?: number;     // default 1
  type?: string;      // default 'image/png'
  quality?: number;
}

export type Unsubscribe = () => void;

export interface CropperPresetSpec {
  version?: 1;
  name?: string;
  viewport?: ViewportOptions;
  fit?: FitRectOptions;
  aspectRatio?: number | string;
  export?: CropperExportPresetSpec;
}

export interface ResolvedCropperPreset {
  version: 1;
  name?: string;
  viewport: ViewportOptions;
  fit: FitRectOptions;
  aspectRatio?: number;
  export: CropperExportPresetSpec;
}

export class CropperSpecError extends Error {
  readonly issues: readonly SpecValidationIssue[];

  constructor(issues: readonly SpecValidationIssue[]) {
    super(`Invalid cropper preset spec: ${issues.map(issue => `${issue.path || '<root>'}: ${issue.message}`).join('; ')}`);
    this.name = 'CropperSpecError';
    this.issues = issues.map(issue => ({ ...issue }));
  }
}

export function validateCropperPresetSpec(input: unknown): CropperPresetSpec;
export function resolveCropperPresetFromSpec(spec: CropperPresetSpec | unknown): ResolvedCropperPreset;
export function parseAspectRatioValue(value: number | string): number | undefined;
```

## ViewportController

A 2D camera: `screen = world * zoom + (x, y)`.

```ts
class ViewportController {
  readonly minZoom: number;
  readonly maxZoom: number;
  constructor(options?: ViewportOptions);
  getState(): ViewportState;
  panBy(dx: number, dy: number): void;
  zoomAt(point: Point, zoom: number): void;
  zoomBy(factor: number, point?: Point): void;
  applyWheel(event: WheelLikeEvent, point: Point, options?: WheelApplyOptions): void;
  fitRect(rect: Rect, viewport: Size, options?: FitRectOptions): void;
  reset(): void;
  screenToWorld(point: Point): Point;
  worldToScreen(point: Point): Point;
  subscribe(listener: (state: ViewportState) => void): Unsubscribe;
}
```

| Member | Behavior |
| --- | --- |
| `constructor` | Throws `RangeError` unless zoom limits are finite with `0 < minZoom <= maxZoom` and the initial state is finite. The initial zoom is clamped. |
| `getState` | Returns a copy. |
| `panBy` | Moves the content by screen pixels. |
| `zoomAt` | Sets an **absolute** zoom (clamped), keeping the world point under `point` fixed. |
| `zoomBy` | Multiplies the zoom. `point` defaults to `{ x: 0, y: 0 }`. Throws `RangeError` for a negative or `NaN` factor. |
| `applyWheel` | `'auto'` zooms when Ctrl or Meta is held and otherwise pans by the negated deltas. |
| `fitRect` | Centers the world rectangle in the viewport at the largest zoom that fits inside `padding`, within the zoom limits. Throws `RangeError` for non-finite inputs or negative `rect` width/height, `viewport` width/height, or `padding`; zero sizes and negative `rect` x/y coordinates are permitted. |
| `reset` | Returns to the initial state. |
| `subscribe` | Called with a copy of the state after every actual change; not called on registration. If a listener mutates controller state re-entrantly, the superseded emission stops so later listeners never receive stale state out of order. |

Methods that would produce a non-finite state throw `RangeError`. Negative or zero coordinates (including deltas and points) and zero sizes are permitted except where explicitly required: `CropperController` requires positive `imageSize` and positive `aspectRatio` when non-null; export functions require positive source/crop dimensions and scale. Non-finite values and negative dimensions throw `RangeError`; this includes DOM-style objects passed for `Size`, `Rect`, or `Point`. Extreme rotated dimensions that overflow finite bounds throw `RangeError` in `getRotatedBounds`, `getMaxInscribedRect`, and `clampRectToRotatedImage`.

Prototype-getter DOM objects such as `HTMLImageElement`, `ImageBitmap`, `HTMLCanvasElement`, `DOMRect`, and `DOMPoint` are accepted wherever `Size`, `Rect`, or `Point` is expected. Required fields are copied explicitly, so prototype getters are read safely.

## Input helpers

```ts
function normalizeWheel(event: WheelLikeEvent, options?: WheelNormalizeOptions): NormalizedWheelEvent;
function computePinch(a: Point, b: Point, previous?: number | PinchState): PinchState;
```

- `normalizeWheel` converts line (`deltaMode === 1`) and page (`2`) units to pixels. `zoomFactor = exp(-deltaY * zoomSensitivity)`; `isPinch` is true when Ctrl or Meta is set.
- `computePinch` returns the midpoint and distance of two points. `scale` is `distance / previousDistance`; it is `1` without a positive baseline. `previous` is a distance or an earlier `PinchState`.

## CropperController

```ts
class CropperController {
  constructor(imageSize: Size, options?: CropperOptions);
  getState(): CropState;
  getImageSize(): Size;
  getRotatedBounds(): Size;
  setImageSize(size: Size): void;
  setRect(rect: Rect): void;
  moveBy(dx: number, dy: number): void;
  resizeByHandle(handle: CropHandle, dx: number, dy: number): void;
  setAspectRatio(aspectRatio: number | null): void;
  setRotation(degrees: number): void;
  rotateBy(degrees: number): void;
  setFlip(flipX: boolean, flipY: boolean): void;
  toggleFlipX(): void;
  toggleFlipY(): void;
  reset(): void;
  subscribe(listener: (state: CropState) => void): Unsubscribe;
}
```

Coordinates are relative to the top-left of the rotated bounding box. See [Geometry](./geometry.md).

| Member | Behavior |
| --- | --- |
| `constructor` | Throws `RangeError` for non-positive image dimensions, a negative or non-finite minimum size, a non-positive ratio, or a non-finite rotation. `imageSize` requires positive finite dimensions; `minSize` permits `0`. |
| `getState` / `getImageSize` | Return copies. |
| `getRotatedBounds` | Bounding box of the image at the current rotation. |
| `setImageSize` | Selects the largest inscribed rectangle for the new size, keeping ratio, rotation, and flip. No-op for the same size. `imageSize` requires positive finite dimensions. |
| `setRect` | Applies minimum size and ratio, then fits the rectangle inside the image. `setRect` (and `options.rect`) permits `0` dimensions and negative coordinates (throws `RangeError` for non-finite values or negative dimensions). |
| `moveBy` | Translates and clamps to the image. |
| `resizeByHandle` | Drags one of 8 handles by a delta from the current rectangle. |
| `setAspectRatio` | Locks `width / height`; `null` unlocks and keeps the current rectangle. |
| `setRotation` | Sets the angle, keeping the selection's offset from the image center where possible. It may shrink the selection. |
| `rotateBy` | Adds to the current angle. |
| `setFlip`, `toggleFlipX`, `toggleFlipY` | Mirror the image along its own axes; the rectangle is unchanged. |
| `reset` | Restores the constructor's rotation, ratio, flip, and rectangle for the current image size. |
| `subscribe` | Called with a copy of the state after every actual change. |

## Export functions

```ts
function cropToCanvas<T extends HTMLCanvasElement | OffscreenCanvas>(
  source: CanvasImageSource,
  state: Pick<CropState, 'rect' | 'rotation' | 'flipX' | 'flipY'>,
  options: CropExportOptions & { canvas: T },
): T;
function cropToCanvas(
  source: CanvasImageSource,
  state: Pick<CropState, 'rect' | 'rotation' | 'flipX' | 'flipY'>,
  options?: CropExportOptions,
): HTMLCanvasElement | OffscreenCanvas;

function cropToBlob(
  source: CanvasImageSource,
  state: Pick<CropState, 'rect' | 'rotation' | 'flipX' | 'flipY'>,
  options?: CropExportOptions,
): Promise<Blob>;

function cropToDataURL(
  source: CanvasImageSource,
  state: Pick<CropState, 'rect' | 'rotation' | 'flipX' | 'flipY'>,
  options?: CropExportOptions,
): Promise<string>;
```

- Output size is `rect * scale`, rounded, at least 1 × 1. The output canvas is resized and therefore cleared.
- Without `options.canvas`, a DOM canvas is created when `document` exists, otherwise an `OffscreenCanvas`.
- Set `options.imageSize` if the cropper uses a size different from the source's intrinsic size.
- Throws `RangeError` for invalid numbers or dimensions where an output canvas dimension is 2³¹ or more, and `Error` when the source is the output canvas, no 2D context is available, or no canvas can be created. The async functions reject instead. Encoding failures also reject.
- When `options.canvas` reuses a canvas, rendering preserves the caller's 2D context state via `save()`/`restore()`.
- `cropToDataURL` throws `Error('Canvas encoding failed')` if the canvas encoder returns `data:,` or an empty string.
- Supported `type` and `quality` values depend on the runtime's canvas encoder.

## Geometry and math functions

```ts
function clamp(value: number, min: number, max: number): number;
function degToRad(degrees: number): number;
function radToDeg(radians: number): number;
function normalizeAngle(degrees: number): number; // result in (-180, 180]
function getRotatedBounds(size: Size, rotation: number): Size;
function isPointInsideRotatedImage(point: Point, size: Size, rotation: number): boolean;
function isRectInsideRotatedImage(rect: Rect, size: Size, rotation: number): boolean;
function clampRectToRotatedImage(rect: Rect, size: Size, rotation: number): Rect;
function getMaxInscribedRect(size: Size, rotation: number, aspectRatio?: number | null): Rect;
```

- `size` is always the unrotated image size; points and rectangles are in rotated-bounding-box coordinates.
- Containment tests include the boundary, with a small floating-point tolerance.
- `clampRectToRotatedImage` returns a new rectangle: shrunk uniformly if needed, then moved inside.
- `getMaxInscribedRect` returns the maximum-area centered rectangle and throws `RangeError` for a non-positive or non-finite ratio.
- `clamp`, `degToRad`, and `radToDeg` are scalar helpers and do not validate inputs.
- `normalizeAngle`, `getRotatedBounds`, `clampRectToRotatedImage`, and `getMaxInscribedRect` validate inputs and throw `RangeError` on non-finite values, negative dimensions, non-positive `aspectRatio`, or rotated dimensions that overflow finite numeric bounds (zero dimensions and negative coordinates are permitted).
- `isPointInsideRotatedImage` and `isRectInsideRotatedImage` validate inputs and return `false` (never throw) for non-finite values, negative dimensions, or overflowing rotated bounds.
