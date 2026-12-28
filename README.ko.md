# canvas-viewport-cropper

2D Canvas의 카메라와 비파괴 이미지 크롭을 위한 런타임 의존성 없는 TypeScript 라이브러리입니다. ESM과 CommonJS 빌드 및 타입 선언을 제공합니다. [English](./README.md)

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

## 카메라 좌표

`worldToScreen`은 `screen = world * zoom + translation`을 적용합니다. 카메라 상태의 `x`와 `y`는 화면 좌표의 오프셋입니다. `zoomAt(point, zoom)`, `zoomBy(factor, point)`, `applyWheel(event, point, options)`에는 캔버스 기준 화면 좌표를 전달합니다. 팬 모드에서 양수 휠 델타는 콘텐츠를 왼쪽이나 위쪽으로 움직입니다. 자동 모드는 Ctrl 또는 Meta가 눌렸을 때 확대·축소하고 일반 휠 입력에는 팬을 적용합니다. 두 컨트롤러 모두 상태가 바뀔 때 구독 콜백을 호출하며 구독 해제 함수를 반환합니다.

## 크롭 좌표와 내보내기

이미지는 중앙을 기준으로 시계 방향으로 회전하며 각도의 단위는 도입니다. 크롭 좌표의 원점은 회전된 이미지 경계 상자의 왼쪽 위이고, 크롭 사각형은 좌표축에 평행합니다. `resizeByHandle(handle, dx, dy)`의 이동량도 이 좌표계를 사용합니다. 모서리 핸들은 반대쪽 모서리를, 변 핸들은 반대쪽 변의 중앙을 고정합니다. 최소 크기를 확보할 수 없을 때는 이미지 경계를 우선합니다. `setAspectRatio(null)`로 종횡비 고정을 해제하고, `reset()`으로 현재 이미지 크기에 생성자 설정을 다시 적용할 수 있습니다.

`cropToCanvas`는 즉시 캔버스를 반환합니다. `cropToBlob`과 `cropToDataURL`은 비동기로 동작합니다. 기존 HTML 캔버스나 OffscreenCanvas를 출력 대상으로 쓰려면 `options.canvas`로 전달합니다. 출력 대상을 생략하면 페이지에서는 DOM 캔버스를, 워커에서는 OffscreenCanvas를 만듭니다. 출력 치수는 크롭 치수에 `options.scale`을 곱하고 최소 1픽셀의 정수로 반올림한 값입니다. 원본의 고유 크기와 크롭 좌표계가 사용하는 이미지 크기가 다르면 `options.imageSize`를 전달합니다.

## 개발

`pnpm install` 후 `pnpm dev`를 실행하면 데모를 열 수 있습니다. CI는 `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm build:demo`를 실행합니다.
