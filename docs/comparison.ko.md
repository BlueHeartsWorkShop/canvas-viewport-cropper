# 비교

[English](./comparison.md) | 한국어 · [README](../README.ko.md)

이 문서는 canvas-viewport-cropper v0.1.1과 이미지 편집에 자주 사용하는 대안을 비교합니다. Cropper.js와 각 React 패키지는 독립적으로 변경될 수 있으므로 선택 전에 해당 릴리스의 문서를 확인하세요.

## 기능 및 아키텍처 비교표

| 제품 / 방식 | 아키텍처 | 프레임워크 지원 | 무한 팬 / 줌 / 핀치 | 8개 핸들 리사이즈 / 종횡비 고정 | 임의 회전 / 내접 사각형 클램프 | 좌우 / 상하 뒤집기 | OffscreenCanvas / Worker 내보내기 | 런타임 의존성 | 번들 크기 |
|---|---|---|---|---|---|---|---|---|---|
| canvas-viewport-cropper v0.1.1 | DOM 위젯 없는 헤드리스 상태 및 지오메트리 | 프레임워크 독립 TypeScript / JavaScript; DOM이 필요 없는 API는 브라우저 또는 Node/SSR에서도 사용 가능 | 예: `ViewportController`, `zoomAt`, `zoomBy`, `panBy`, `applyWheel`, `computePinch`; 설정한 줌 범위 내에서 무한 카메라 | 예: `CropperController.resizeByHandle`, `setAspectRatio` | 예: `setRotation` / `rotateBy`; `getMaxInscribedRect`, `clampRectToRotatedImage`가 회전 이미지 내부를 유지 | 예: `setFlip`, `toggleFlipX`, `toggleFlipY` | 예: `cropToCanvas`, `cropToBlob`, `cropToDataURL`가 `HTMLCanvasElement` 또는 `OffscreenCanvas` 지원 | 런타임 의존성 0개 | `dist/index.js`: 압축 전 25.4 kB / gzip 6.3 kB; `sideEffects: false` |
| Cropper.js v1 | DOM/CSS 이미지 위젯; UI와 크롭 상태가 결합 | JavaScript 라이브러리이며 프레임워크 wrapper로 사용 가능 | 위젯/API를 통한 팬·줌을 보통 제공하며, 핀치 지원은 연동 방식에 따라 다름 | 위젯의 핵심 기능으로 8개 핸들과 종횡비 옵션 제공 | 회전과 크롭 동작은 v1 API 및 이미지 구현에 따름; 독립적인 headless 2D 지오메트리 계약은 없음 | 일반적으로 API/plugin 또는 CSS transform 연동으로 구현 | 일반적으로 브라우저 위젯 API로 캔버스 내보내기; 별도 구현 가능 | 별도 패키지 및 생태계 의존 | 해당 릴리스의 번들별로 별도 비교 필요 |
| Cropper.js v2 | DOM/CSS 기반 크롭퍼 재설계; 위젯 지향 | JavaScript 라이브러리이며 프레임워크 wrapper로 사용 가능 | DOM 컴포넌트 모델을 통해 viewport 팬/줌 제공 | UI 개념으로 8방향 리사이즈와 종횡비 컨트롤 제공 | 회전 크롭 처리는 이 패키지의 독립 지오메트리 API가 아닌 컴포넌트/API에 속함 | 컴포넌트/API의 해당 릴리스 지원에 따라 다름 | 브라우저 캔버스 내보내기; Worker/OffscreenCanvas는 연동 방식에 따라 다름 | 별도 패키지 및 생태계 의존 | 해당 릴리스의 번들별로 별도 비교 필요 |
| react-easy-crop | DOM/CSS 프레젠테이션을 가진 React 컴포넌트/위젯 | React | 컴포넌트 기능으로 viewport 팬, 줌 및 핀치 지원 | React UI 동작으로 리사이즈 가능한 크롭 영역과 종횡비 제약 제공 | 컴포넌트가 임의 회전을 제공; 회전 이미지 내 크롭 의미는 옵션과 연동에 따라 다름 | 통합 방식의 컴포넌트 상태/옵션으로 뒤집기 표현 가능 | 일반적으로 별도 캔버스 구현이나 유틸리티로 내보내기; OffscreenCanvas/Worker는 애플리케이션 코드가 결정 | React와 패키지 런타임 필요 | React/애플리케이션 의존성을 포함해 별도 비교 필요 |
| react-image-crop | DOM/CSS 선택 영역을 가진 React 크롭 UI | React | 일반적인 무한 viewport 팬/줌 카메라가 아니라 주로 선택/크롭 인터랙션 | 핸들과 종횡비가 핵심 UI 기능 | 회전 지원은 주변 이미지 transform과 패키지 릴리스에 따라 다름; 이 패키지의 독립 회전 bounds API는 없음 | 애플리케이션/이미지 transform이 필요; 별도 viewport/flip 계약 없음 | 브라우저 캔버스 내보내기는 애플리케이션 구현 필요; OffscreenCanvas/Worker는 선택 사항 | React와 패키지 런타임 필요 | React/애플리케이션 의존성을 포함해 별도 비교 필요 |
| @panzoom/panzoom | DOM 요소의 팬/줌 transform 컨트롤러 | 프레임워크 독립 JavaScript; DOM 결합형 | DOM 요소 팬·줌 및 핀치형 입력을 위해 설계 | 크롭 상태나 8개 핸들 리사이즈 없음 | 크롭/회전 내접 지오메트리 없음 | 크롭 뒤집기 상태 없음 | 크롭 내보내기 API 없음 | 별도 패키지 런타임 필요 | 해당 릴리스의 번들별로 별도 비교 필요 |
| Custom Canvas 코드 | 애플리케이션 소유의 그리기 및 상태 | 모든 프레임워크 또는 프레임워크 없음 | 선택한 방식으로 무한 world 좌표 구현 | 모든 리사이즈/제약 직접 구현 | transform과 내접 사각형 수학 직접 구현 | transform/내보내기 직접 구현 | Worker와 OffscreenCanvas를 포함해 완전한 제어 | 패키지 의존성은 없으나 애플리케이션 코드가 의존 대상 | 애플리케이션 코드와 bundler에 따라 다름 |

## 에디터에서 중요한 차이

- **헤드리스 Canvas 제어 vs DOM/CSS 위젯:** canvas-viewport-cropper는 요소, 리스너 또는 위젯 마크업을 소유하지 않습니다. `ViewportController`와 `CropperController`는 복사된 state와 subscribe를 제공하고, 호스트 애플리케이션이 그리기와 pointer, wheel, keyboard 이벤트를 연결합니다. Cropper.js, React 크롭 컴포넌트, Panzoom은 DOM/CSS 프레젠테이션에 더 결합되어 있으며, Custom Canvas는 애플리케이션이 헤드리스를 얼마나 분리했는지에 따라 달라집니다.
- **회전 경계 상자의 좌표 공간:** 크롭 사각형은 회전 이미지 경계 상자 좌표 공간에서 axis-aligned이며 원점은 `(0, 0)`입니다. `getRotatedBounds(imageSize, rotation)`은 그 경계 상자의 크기를 반환합니다. 회전 후 선택과 내보내기는 같은 공간을 사용하며, 원본의 회전 전 방향을 기준으로 `rect`를 해석하지 않습니다.
- **비파괴적 내보내기:** `cropToCanvas`, `cropToBlob`, `cropToDataURL`은 원본을 수정하지 않고 결과 캔버스에 소스를 그립니다. 크롭 사각형, 회전, `flipX` / `flipY`를 적용하며 원본 소스를 변경하거나 덮어쓰지 않습니다. `cropToCanvas`는 전달된 `HTMLCanvasElement` 또는 `OffscreenCanvas`를 받아 브라우저 또는 Worker 흐름에 통합할 수 있습니다.
- **트리 쉐이킹과 의존성:** 패키지 export는 순수한 상태와 브라우저 내보내기 헬퍼이며 `package.json`의 `sideEffects`는 `false`입니다. 지원되는 bundler에서는 사용하지 않는 모듈을 제외할 수 있습니다. 패키지의 런타임 의존성은 0개입니다.

## 각각을 선택하는 경우

| 요구사항 | 적합한 선택 |
|---|---|
| Canvas 에디터를 위한 프레임워크 독립적이고 DOM 없는 viewport와 크롭 상태가 필요 | canvas-viewport-cropper 선택 |
| 검증된 Cropper.js 동작을 가진 즉시 사용 가능한 DOM/CSS 위젯이 필요 | 각각의 API와 빌드/런타임 요구사항을 비교한 뒤 Cropper.js v1 또는 v2 선택 |
| React UI를 만들며 headless 지오메트리보다 크롭 영역 UI 동작이 필요 | react-easy-crop 또는 react-image-crop 선택 |
| 기존 DOM 요소만 팬/줌하면 되고 크롭 지오메트리는 필요 없음 | @panzoom/panzoom 선택 |
| 커스텀 인터랙션 모델, 렌더링 파이프라인 또는 Worker 기반 구현이 필요 | Custom Canvas 코드 선택 |
| 프레임워크 독립 코드에서 임의 회전, 내접 사각형 보장 클램프, 비파괴적 Canvas 내보내기를 함께 필요 | canvas-viewport-cropper 선택 |
