# API 레퍼런스

[English](./api.md) | 한국어 · [README](../README.ko.md)

아래 항목은 모두 `canvas-viewport-cropper`에서 export됩니다.

- [타입](#타입)
- [ViewportController](#viewportcontroller)
- [입력 헬퍼](#입력-헬퍼)
- [CropperController](#croppercontroller)
- [내보내기 함수](#내보내기-함수)
- [기하·수학 함수](#기하수학-함수)

## 타입

```ts
export interface Point { x: number; y: number; }
export interface Size { width: number; height: number; }
export interface Rect extends Point, Size {}

export interface ViewportState extends Point { zoom: number; }
export interface ViewportOptions {
  minZoom?: number;                        // 기본값 0.0001
  maxZoom?: number;                        // 기본값 10000
  initialState?: Partial<ViewportState>;   // 기본값 { x: 0, y: 0, zoom: 1 }
}
export interface FitRectOptions { padding?: number; } // 기본값 0

export interface WheelLikeEvent {
  deltaX: number;
  deltaY: number;
  deltaMode?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
}
export interface WheelNormalizeOptions {
  lineHeight?: number;       // 기본값 16
  pageHeight?: number;       // 기본값 800
  zoomSensitivity?: number;  // 기본값 0.002
}
export interface NormalizedWheelEvent {
  deltaX: number;
  deltaY: number;
  isPinch: boolean;
  zoomFactor: number;
}
export interface WheelApplyOptions extends WheelNormalizeOptions {
  mode?: 'auto' | 'zoom' | 'pan'; // 기본값 'auto'
}
export interface PinchState { center: Point; distance: number; scale: number; }

export type CropHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
export interface CropState {
  rect: Rect;
  aspectRatio: number | null; // width / height
  rotation: number;           // 도, 시계 방향, (-180, 180]
  flipX: boolean;
  flipY: boolean;
}
export interface CropperOptions {
  minSize?: number | Size;    // 기본값 1
  rect?: Rect;                // 기본값: 최대 내접 사각형
  aspectRatio?: number | null; // 기본값 null
  rotation?: number;          // 기본값 0
  flipX?: boolean;            // 기본값 false
  flipY?: boolean;            // 기본값 false
}
export interface CropExportOptions {
  canvas?: HTMLCanvasElement | OffscreenCanvas;
  imageSize?: Size;   // 기본값: 원본의 고유 크기
  scale?: number;     // 기본값 1
  type?: string;      // 기본값 'image/png'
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

2D 카메라: `screen = world * zoom + (x, y)`.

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

| 멤버 | 동작 |
| --- | --- |
| `constructor` | 줌 한계가 유한하고 `0 < minZoom <= maxZoom`이며 초기 상태가 유한해야 합니다. 아니면 `RangeError`. 초기 줌은 한계 안으로 제한됩니다. |
| `getState` | 복사본을 반환합니다. |
| `panBy` | 콘텐츠를 화면 픽셀만큼 이동합니다. |
| `zoomAt` | `point` 아래의 월드 좌표를 고정한 채 **절대** 줌 값을 설정합니다(한계 적용). |
| `zoomBy` | 줌에 배율을 곱합니다. `point` 기본값은 `{ x: 0, y: 0 }`. 음수·`NaN` 배율은 `RangeError`. |
| `applyWheel` | `'auto'`는 Ctrl 또는 Meta가 눌리면 줌, 아니면 델타의 반대 방향으로 팬합니다. |
| `fitRect` | `padding` 안에 들어가는 최대 줌(한계 적용)으로 월드 사각형을 뷰포트 중앙에 배치합니다. 비유한 입력이거나 `rect`·`viewport`의 너비·높이 또는 `padding`이 음수이면 `RangeError`를 던집니다(0 크기와 음수 좌표는 허용됨). |
| `reset` | 초기 상태로 돌아갑니다. |
| `subscribe` | 실제로 상태가 바뀔 때마다 복사본을 전달합니다. 등록 시점에는 호출되지 않습니다. 리스너가 컨트롤러 상태를 재진입 방식으로 변경하면 대체된 emission을 중단하여 이후 리스너가 오래된 상태를 순서가 어긋나게 받지 않도록 합니다. |

비유한 상태가 만들어지는 호출은 `RangeError`를 던집니다. 음수 또는 0인 좌표(델타와 점 포함)와 0 크기는 명시적으로 양수가 요구되는 경우를 제외하고 허용됩니다(`CropperController`는 양수의 `imageSize`와 `null`이 아닐 때 양수의 `aspectRatio`를 요구하며, 내보내기 함수는 양수의 소스·크롭 치수와 `scale`을 요구합니다). 비유한 값과 음수 치수는 `RangeError`를 던지며, 이는 `Size`, `Rect`, `Point`로 전달되는 DOM 스타일 객체에도 적용됩니다. 회전된 크기 계산 결과가 유한 범위를 넘치면 `getRotatedBounds`, `getMaxInscribedRect`, `clampRectToRotatedImage`에서 `RangeError`가 발생합니다.

`HTMLImageElement`, `ImageBitmap`, `HTMLCanvasElement`, `DOMRect`, `DOMPoint`처럼 프로토타입 getter를 사용하는 DOM 객체는 `Size`, `Rect`, `Point`가 필요한 곳에서 안전하게 사용할 수 있습니다. 필요한 필드를 명시적으로 복사하므로 프로토타입 getter도 안전하게 읽습니다.

## 입력 헬퍼

```ts
function normalizeWheel(event: WheelLikeEvent, options?: WheelNormalizeOptions): NormalizedWheelEvent;
function computePinch(a: Point, b: Point, previous?: number | PinchState): PinchState;
```

- `normalizeWheel`은 줄(`deltaMode === 1`)·페이지(`2`) 단위를 픽셀로 변환합니다. `zoomFactor = exp(-deltaY * zoomSensitivity)`이며 Ctrl 또는 Meta가 있으면 `isPinch`가 true입니다.
- `computePinch`는 두 점의 중점과 거리를 반환합니다. `scale`은 `distance / 이전 거리`이며 양수 기준값이 없으면 `1`입니다. `previous`는 거리 값 또는 이전 `PinchState`입니다.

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

좌표는 회전된 경계 상자의 왼쪽 위 기준입니다. [기하](./geometry.ko.md)를 참고하세요.

| 멤버 | 동작 |
| --- | --- |
| `constructor` | 양수가 아닌 이미지 크기, 음수·비유한 최소 크기, 양수가 아닌 비율, 비유한 회전각은 `RangeError`. `imageSize`는 양수의 유한 차원이어야 하며, `minSize`는 `0`을 허용합니다. |
| `getState` / `getImageSize` | 복사본을 반환합니다. |
| `getRotatedBounds` | 현재 회전각에서 이미지의 경계 상자. |
| `setImageSize` | 비율·회전·반전을 유지하고 새 크기의 최대 내접 사각형을 선택합니다. 같은 크기면 아무것도 하지 않습니다. `imageSize`는 양수의 유한 차원이어야 합니다. |
| `setRect` | 최소 크기와 비율을 적용한 뒤 이미지 안에 맞춥니다. `setRect`(및 `options.rect`)는 `0` 치수와 음수 좌표를 허용합니다(비유한 값이나 음수 치수는 `RangeError`). |
| `moveBy` | 이동 후 이미지 안으로 제한합니다. |
| `resizeByHandle` | 8개 핸들 중 하나를 현재 사각형 기준 이동량만큼 끕니다. |
| `setAspectRatio` | `width / height`를 고정합니다. `null`은 고정 해제(현재 사각형 유지). |
| `setRotation` | 각도를 설정합니다. 가능한 한 이미지 중심 대비 선택 영역 위치를 유지하며, 영역이 줄어들 수 있습니다. |
| `rotateBy` | 현재 각도에 더합니다. |
| `setFlip`, `toggleFlipX`, `toggleFlipY` | 이미지 자체 축으로 반전합니다. 사각형은 바뀌지 않습니다. |
| `reset` | 현재 이미지 크기에 생성자의 회전·비율·반전·사각형을 복원합니다. |
| `subscribe` | 실제로 상태가 바뀔 때마다 복사본을 전달합니다. |

## 내보내기 함수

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

- 출력 크기는 `rect * scale`을 반올림한 값이며 최소 1 × 1입니다. 출력 캔버스는 크기가 재설정되어 내용이 지워집니다.
- `options.canvas`가 없으면 `document`가 있을 때 DOM 캔버스를, 없으면 `OffscreenCanvas`를 만듭니다.
- 크로퍼가 원본의 고유 크기와 다른 크기를 쓰면 `options.imageSize`를 지정하세요.
- 잘못된 숫자나 출력 캔버스 치수가 2³¹ 이상이면 `RangeError`, 원본과 출력 캔버스가 같거나 2D 컨텍스트를 얻지 못하거나 캔버스를 만들 수 없으면 `Error`입니다. 비동기 함수는 reject되며 인코딩 실패도 reject됩니다.
- `options.canvas`로 캔버스를 재사용할 때는 `save()`/`restore()`로 호출자의 2D 컨텍스트 상태를 보존합니다.
- 캔버스 인코더가 `data:,` 또는 빈 문자열을 반환하면 `cropToDataURL`은 `Error('Canvas encoding failed')`를 던집니다.
- 지원하는 `type`·`quality`는 런타임의 캔버스 인코더에 따라 다릅니다.

## 기하·수학 함수

```ts
function clamp(value: number, min: number, max: number): number;
function degToRad(degrees: number): number;
function radToDeg(radians: number): number;
function normalizeAngle(degrees: number): number; // 결과 범위 (-180, 180]
function getRotatedBounds(size: Size, rotation: number): Size;
function isPointInsideRotatedImage(point: Point, size: Size, rotation: number): boolean;
function isRectInsideRotatedImage(rect: Rect, size: Size, rotation: number): boolean;
function clampRectToRotatedImage(rect: Rect, size: Size, rotation: number): Rect;
function getMaxInscribedRect(size: Size, rotation: number, aspectRatio?: number | null): Rect;
```

- `size`는 항상 회전 전 이미지 크기이며, 점과 사각형은 회전된 경계 상자 좌표입니다.
- 포함 검사는 작은 부동소수점 허용 오차를 두고 경계를 포함합니다.
- `clampRectToRotatedImage`는 새 사각형을 반환합니다. 필요하면 균일하게 축소한 뒤 안쪽으로 옮깁니다.
- `getMaxInscribedRect`는 면적이 가장 큰 중앙 사각형을 반환하며, 양수가 아니거나 비유한 비율은 `RangeError`입니다.
- `clamp`, `degToRad`, `radToDeg`는 스칼라 헬퍼이며 입력을 검증하지 않습니다.
- `normalizeAngle`, `getRotatedBounds`, `clampRectToRotatedImage`, `getMaxInscribedRect`는 입력을 검증하며, 비유한 값, 음수 치수, 양수가 아닌 `aspectRatio`, 또는 유한 수치 범위를 초과하는 회전 치수에 대해 `RangeError`를 던집니다(0 치수와 음수 좌표는 허용됩니다).
- `isPointInsideRotatedImage`와 `isRectInsideRotatedImage`는 입력을 검증하며, 비유한 값, 음수 치수, 또는 유한 범위를 초과하는 회전 경계에 대해 예외를 던지지 않고 `false`를 반환합니다.
