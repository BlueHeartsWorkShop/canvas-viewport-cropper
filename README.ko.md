# canvas-viewport-cropper

[![CI](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/actions/workflows/ci.yml/badge.svg)](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/canvas-viewport-cropper?label=npm)](https://www.npmjs.com/package/canvas-viewport-cropper)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/LICENSE)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg)

[English](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/README.md) | 한국어 · **[라이브 데모](https://blueheartsworkshop.github.io/canvas-viewport-cropper/)**

무한 2D Canvas 카메라와 비파괴 이미지 크롭을 위한 런타임 의존성 없는 TypeScript 라이브러리입니다. 상태와 기하 계산은 라이브러리가 맡고, 렌더링과 입력 처리는 사용자가 완전히 제어합니다.

**가이드:** [API 레퍼런스](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/api.ko.md) · [YAML 프리셋 스펙](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/yaml-spec.ko.md) · [기하](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/geometry.ko.md) · [레시피](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/recipes.ko.md) · [릴리스](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/releasing.ko.md) · [비교](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/comparison.ko.md) · [트러블슈팅](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/troubleshooting.ko.md) · [변경 이력](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/CHANGELOG.ko.md)

## 기능

- 무한 팬과 기준점 줌, 줌 한계값 설정
- 휠·두 손가락 핀치 헬퍼
- 8개 핸들 크롭 선택과 선택적 종횡비 고정
- 임의 각도 회전과 좌우·상하 반전
- 선택 영역은 항상 회전된 이미지 내부에 유지
- HTML 캔버스, `OffscreenCanvas`, `Blob`, data URL 내보내기
- `canvas-viewport-cropper/spec`을 통한 선언형 JSON/YAML 프리셋 검증·해석([YAML 프리셋 스펙](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/yaml-spec.ko.md), [JSON Schema](https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json))
- 프레임워크 무관, ESM·CommonJS 빌드와 타입 선언 제공

## 빠른 시작

```sh
pnpm add canvas-viewport-cropper
# 또는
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

## 사용법

### 1. 휠·핀치를 지원하는 무한 줌/팬 뷰포트

카메라는 `screen = world * zoom + (x, y)`로 변환합니다. 모든 입력 좌표는 캔버스 기준 CSS 픽셀입니다. 이 예제는 캔버스가 `width`/`height` 크기 그대로 표시된다고 가정합니다. HiDPI 렌더링은 [레시피](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/recipes.ko.md)를 참고하세요.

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
  context.fillRect(0, 0, 100, 100); // 여기에 월드를 그립니다
});

canvas.style.touchAction = 'none';

canvas.addEventListener('wheel', event => {
  event.preventDefault();
  // Ctrl/Meta(트랙패드 핀치 포함)는 줌, 일반 휠은 팬입니다.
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
// 뷰를 해제할 때 unsubscribe()를 호출하세요.
```

### 2. 비파괴 크로퍼: 8개 핸들, 회전, 반전

크롭 사각형은 좌표축에 평행하며 단위는 이미지 픽셀, 원점은 **회전된 경계 상자**의 왼쪽 위입니다. 원본 이미지는 변경되지 않습니다.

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

`resizeByHandle`의 이동량은 현재 사각형 기준 상대값입니다. 드래그할 때는 `setRect(드래그 시작 시 rect)` 후 누적 이동량을 적용해야 경계 제한에 의한 오차가 쌓이지 않습니다.

### 3. Canvas·OffscreenCanvas 내보내기

```ts
import { CropperController, cropToBlob, cropToCanvas, cropToDataURL } from 'canvas-viewport-cropper';

async function exportAll(image: HTMLImageElement) {
  await image.decode();
  const imageSize = { width: image.naturalWidth, height: image.naturalHeight };
  const state = new CropperController(imageSize).getState();

  // 직접 만든 캔버스를 재사용합니다(예: 실시간 미리보기).
  const preview = cropToCanvas(image, state, { canvas: document.createElement('canvas'), scale: 0.25 });

  // OffscreenCanvas도 동일합니다.
  const offscreen = cropToCanvas(image, state, { canvas: new OffscreenCanvas(1, 1) });

  const jpeg = await cropToBlob(image, state, { type: 'image/jpeg', quality: 0.9 });
  const dataUrl = await cropToDataURL(image, state);
  return { preview, offscreen, jpeg, dataUrl };
}
```

### 4. 선언형 YAML/JSON 프리셋

1. `src/cropper.yaml` 저장
2. `resolveCropperPresetFromSpec(cropperYaml)` (추가 의존성 0개)

프리셋은 내장 무의존성 YAML 파서로 추가 설치 없이 바로 파싱·검증됩니다(일반 JS/JSON 객체도 허용). `canvas-viewport-cropper` 또는 `canvas-viewport-cropper/spec`에서 `resolveCropperPresetFromSpec`을 바로 호출하세요. JSON Schema는 `schema/cropper-preset.schema.json`에 있습니다.

```yaml
version: 1
name: 정사각형 아바타
viewport:
  minZoom: 0.1
  maxZoom: 8
  initialState: { x: 0, y: 0, zoom: 1 }
fit:
  padding: 24
aspectRatio: "1:1"   # 양수 숫자 또는 비율 문자열; "16:9"는 16 / 9로 변환됩니다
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

// 원시 YAML 문자열을 바로 전달(추가 의존성 0개):
const preset = resolveCropperPresetFromSpec(cropperYaml);

// 또는 해석 전 스펙을 먼저 파싱·검증:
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

알 수 없는 키, 프로토타입 오염 키, 비유한 숫자, 잘못된 비율·내보내기 설정 등 유효하지 않은 스펙은 필드별 `issues`를 담은 `CropperSpecError`를 던집니다. `validateCropperPresetSpec`은 비율을 변환하지 않고 정제된 스펙만 반환합니다.

## API 요약

| Export | 종류 | 용도 |
| --- | --- | --- |
| `ViewportController` | 클래스 | `getState`, `panBy`, `zoomAt`, `zoomBy`, `applyWheel`, `fitRect`, `reset`, `screenToWorld`, `worldToScreen`, `subscribe` |
| `normalizeWheel` | 함수 | 휠 이벤트를 픽셀 델타와 줌 배율로 변환 |
| `computePinch` | 함수 | 두 포인터의 중심·거리·배율 계산 |
| `CropperController` | 클래스 | `getState`, `getImageSize`, `getRotatedBounds`, `setImageSize`, `setRect`, `moveBy`, `resizeByHandle`, `setAspectRatio`, `setRotation`, `rotateBy`, `setFlip`, `toggleFlipX`, `toggleFlipY`, `reset`, `subscribe` |
| `cropToCanvas` | 함수 | 선택 영역을 캔버스에 렌더링(동기) |
| `cropToBlob` | 함수 | 선택 영역을 `Blob`으로 인코딩 |
| `cropToDataURL` | 함수 | 선택 영역을 data URL로 인코딩 |
| `getRotatedBounds` | 함수 | 회전된 크기의 경계 상자 |
| `getMaxInscribedRect` | 함수 | 회전된 이미지 내부의 최대 중앙 크롭 |
| `clampRectToRotatedImage` | 함수 | 사각형을 회전된 이미지 내부로 맞춤 |
| `isPointInsideRotatedImage`, `isRectInsideRotatedImage` | 함수 | 포함 여부 검사 |
| `validateCropperPresetSpec`, `resolveCropperPresetFromSpec` | 함수 | 선언형 YAML/JSON 프리셋 검증·해석 |
| `CropperSpecError` | 클래스 | `issues`를 노출하는 프리셋 검증 오류 |
| `clamp`, `degToRad`, `radToDeg`, `normalizeAngle` | 함수 | 수학 헬퍼 |
| `Point`, `Size`, `Rect`, `ViewportState`, `CropState`, `CropHandle`, … | 타입 | [전체 API 레퍼런스](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/docs/api.ko.md) 참고 |

## 인터랙티브 데모

[라이브 데모](https://blueheartsworkshop.github.io/canvas-viewport-cropper/)에서 이미지 업로드 또는 샘플 사용, 핸들 드래그, 비율 선택, 회전, 반전, 미리보기, PNG 다운로드를 해볼 수 있습니다. 로컬에서는 `pnpm install && pnpm dev`로 실행합니다.

## 테스트와 빌드

Node.js 20 이상이 필요합니다.

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm build:demo
```

## 엔지니어링 노트

설계 배경과 핵심 아키텍처 트레이드오프는 기술 블로그에서 자세히 다룹니다:

- [앵커 줌과 회전 내접 사각형 크로퍼 기하학](https://blueheartsworkshop.github.io/notes/canvas-viewport-cropper-geometry.html)

## 라이선스

[MIT](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/LICENSE)
