# 문제 해결

[English](./troubleshooting.md) | 한국어 · [README](../README.ko.md)

- [오염된 캔버스와 크롭 내보내기](#오염된-캔버스와-크롭-내보내기)
- [HiDPI, DPR 변경, 포인터 좌표 오프셋](#hidpi-dpr-변경-포인터-좌표-오프셋)
- [핸들 드래그 중 크롭 박스 이탈](#핸들-드래그-중-크롭-박스-이탈)
- [회전 후 예상과 다른 좌표](#회전-후-예상과-다른-좌표)
- [잘못된 크기와 숫자 제한](#잘못된-크기와-숫자-제한)
- [캔버스 인코딩 실패](#캔버스-인코딩-실패)
- [DOM 객체와 프로토타입 getter](#dom-객체와-프로토타입-getter)
- [wheel 및 터치의 페이지 스크롤 또는 확대 방지](#wheel-및-터치의-페이지-스크롤-또는-확대-방지)
- [Node.js, SSR, Vitest](#nodejs-ssr-vitest)

## 오염된 캔버스와 크롭 내보내기

`crossOrigin = 'anonymous'`는 내보내기와 별개로 이미지 요청에 적용됩니다. `img.src`를 먼저 지정한 뒤 설정하면 늦을 수 있으므로, 소스 URL을 지정하기 전에 설정하고 이미지 응답에 `Access-Control-Allow-Origin`을 포함하세요.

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
  // 오염된 캔버스에서는 toBlob/toDataURL이 실패하거나 SecurityError가 발생할 수 있습니다.
  console.error(error);
}
```

서버가 해당 origin을 허용해야 합니다. 브라우저 캐시와 CDN 규칙도 재사용되는 CORS 응답에 영향을 줄 수 있습니다. `cropToCanvas`에는 `CanvasImageSource`가 필요하고, `cropToDataURL`은 data URL을 반환합니다. OffscreenCanvas를 사용할 때는 `Blob` 변환 경로가 적용됩니다.

## HiDPI, DPR 변경, 포인터 좌표 오프셋

`ViewportController` 좌표와 포인터 지오메트리는 CSS 픽셀을 사용하고, 캔버스 bitmap은 backing-store 픽셀로 유지하세요. `width = cssWidth * dpr`, `height = cssHeight * dpr`로 backing store를 설정한 뒤 drawing context를 scale합니다. `worldToScreen`과 `screenToWorld`는 유지 중인 컨트롤러 state를 사용하며, 포인터 좌표를 캔버스 기준으로 변환하는 책임은 애플리케이션에 있습니다.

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

// 변경 후에는 다시 matchMedia를 호출하면 이후 모니터 변경도 감지할 수 있습니다.
const world = viewport.screenToWorld(pointerPoint(new PointerEvent('pointermove')));
```

`PointerEvent.clientX` 또는 `clientY`에 DPR을 곱하지 마세요. 이는 CSS 픽셀 위치입니다. 컨트롤러 state나 크롭 사각형에 DPR을 더해서도 안 됩니다.

## 핸들 드래그 중 크롭 박스 이탈

`resizeByHandle(handle, dx, dy)`의 `dx`와 `dy`는 `setRect(rectAtDragStart)`로 설정한 사각형에서의 누적 드래그 델타로 해석됩니다. 라이브러리는 드래그 시작 지점을 암묵적으로 보관하지 않습니다. 모든 이벤트마다 현재 사각형을 `setRect`에 전달하면 anchor가 바뀌어 이탈할 수 있습니다.

```ts
import { CropperController, type CropHandle, type Rect } from 'canvas-viewport-cropper';

const cropper = new CropperController({ width: 1600, height: 900 });
let handle: CropHandle | null = null;
let rectAtDragStart: Rect;
let pointerAtDragStart = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (event) => {
  handle = 'se'; // 실제 핸들 히트 테스트 결과로 교체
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

각 이동 전에 같은 드래그 시작 사각형을 복원한 다음 누적 포인터 델타를 전달하세요.

## 회전 후 예상과 다른 좌표

`CropState.rect`는 회전된 이미지의 bounding-box 좌표계에서 axis-aligned입니다. bounding box의 원점은 `(0, 0)`이며, `CropperController.setRotation` / `rotateBy`가 그 박스 기준으로 selection을 제한합니다.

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
// rect의 원점은 (0,0) 기준 회전된 bounding-box 공간입니다.
// 원본 회전 전 이미지의 top-left 픽셀 변환 원점이 아닙니다.
```

`getRotatedBounds(imageSize, rotation)`으로 좌표 공간 크기를 얻고, 그 공간에서 그리기/내보내기에 `getState().rect`를 사용하세요. 회전 transform을 적용하지 않은 채 `rect.x + rect.width / 2`를 원본 회전 전 이미지 좌표로 해석하지 마세요.

## 잘못된 크기와 숫자 제한

math와 controller API는 non-finite 값과 잘못된 크기를 거부합니다. `cropToCanvas`는 finite한 양수 좌표/크기와 scale을 요구하며, 출력 너비 또는 높이가 `2 ** 31`보다 크거나 같으면 거부합니다. `getRotatedBounds`는 finite 수치 범위를 넘으면 throw합니다.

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
  if (error instanceof RangeError) console.error('잘못된 크기/오버플로:', error.message);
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

내보내기 전에 소스 크기와 scale을 검증하고 출력 크기를 `2 ** 31` 미만으로 제한하세요. 브라우저별로 허용하는 픽셀 면적 제한은 더 낮을 수 있습니다.

## 캔버스 인코딩 실패

`cropToDataURL`은 URL이 빈 문자열 또는 `data:,`이면 `Error('Canvas encoding failed')`를 throw합니다. `cropToBlob`은 `HTMLCanvasElement.toBlob`이 `null`을 전달하면 `Error('Canvas encoding failed')`로 reject하거나 throw합니다. OffscreenCanvas는 `convertToBlob`을 사용하며, 지원하지 않는 MIME 또는 브라우저 제한으로 인코딩이 실패할 수 있습니다.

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

브라우저가 지원한다고 문서화한 MIME과 `image/png`를 우선 사용하세요. `quality`는 `0`부터 `1` 사이의 finite number여야 합니다. 매우 큰 내보내기는 `scale`을 줄이거나 분할하세요. `cropToCanvas`가 `2 ** 31` 미만의 크기로 할당되더라도 브라우저는 실패할 수 있습니다.

## DOM 객체와 프로토타입 getter

이전의 프로토타입 getter 복사 위험은 제거되었습니다. 라이브러리는 임의 객체를 spread하지 않고 구체적인 field를 복사합니다. `HTMLImageElement`, `ImageBitmap`, `HTMLCanvasElement`, `DOMRect`, `DOMPoint`는 해당 형태를 받는 API에 전달할 수 있습니다. 소스의 고유 크기 field를 사용하세요: `HTMLImageElement`는 `naturalWidth` / `naturalHeight`, canvas 또는 bitmap은 `width` / `height`입니다. 명시적으로 `imageSize`를 전달하지 않는 한 렌더링된 CSS 크기로 대체하지 마세요.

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

`sourceSize`는 구체적인 field를 기준으로 합니다: 이미지의 `naturalWidth`를 먼저 확인하고, 이어서 video/display field, 마지막으로 `width`와 `height`를 확인합니다. 소스에 명확한 intrinsic size가 없을 때, 특히 SVG나 custom canvas-source wrapper에서는 `options.imageSize`를 전달하세요.

## wheel 및 터치의 페이지 스크롤 또는 확대 방지

Canvas 에디터에서는 브라우저의 줌/팬 동작이 허용될 때만 passive wheel/pointer/touch listener를 사용하세요. `preventDefault()`를 호출하는 wheel listener는 `{ passive: false }`로 등록해야 합니다. 사용자 정의 핀치 처리를 위해 `canvas.style.touchAction = 'none'`을 설정하고 gesture 처리 시 `preventDefault()`를 호출하세요. `WheelApplyOptions.mode`는 `'auto'`, `'zoom'`, `'pan'`을 지원하며, `'auto'`에서는 Ctrl/Meta wheel 입력을 pinch/zoom으로 인식합니다.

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
  // 애플리케이션 키는 이곳에서 처리합니다.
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

키보드 단축키를 처리할 때는 브라우저 단축키를 유지하도록 `Ctrl`, `Meta`, `Alt`를 무시하세요. 패키지는 listener를 자동으로 등록하지 않으며, 애플리케이션이 취소 동작과 이벤트 처리를 선택해야 합니다.

## Node.js, SSR, Vitest

`ViewportController`, `CropperController`, `normalizeWheel`, `computePinch`, 모든 math helper는 DOM 전역을 요구하지 않습니다. `cropToCanvas`, `cropToBlob`, `cropToDataURL`은 브라우저 `CanvasImageSource`와 canvas context 또는 `OffscreenCanvas`가 필요합니다. Node/SSR/Vitest에서는 DOM 없이 state와 지오메트리를 테스트할 수 있습니다.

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

describe('DOM 없이 지오메트리 테스트', () => {
  it('viewport, crop, wheel, pinch state를 테스트합니다', () => {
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

브라우저나 호환 `OffscreenCanvas` 구현을 제공하지 않은 Node 전용 테스트에서는 export API를 호출하지 마세요. 테스트가 JSDOM 또는 다른 DOM shim을 사용할 경우 canvas 2D 동작을 구현했는지 확인하세요. DOM 요소만 있다고 작동하는 export canvas가 되는 것은 아닙니다.
