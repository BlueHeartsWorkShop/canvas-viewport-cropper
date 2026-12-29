# 변경 이력

이 프로젝트의 주요 변경 사항을 기록합니다.

형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따르며, 버전은 [Semantic Versioning](https://semver.org/lang/ko/)을 따릅니다.

[English](https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/blob/main/CHANGELOG.md)

## [0.3.0] - 2026-12-29

### Added

- **내장 무의존성 YAML 파서 (`src/spec/yaml.ts`)**: `./spec` 및 루트에서 export되는 `parseCropperPresetYaml(yaml: string): CropperPresetSpec`를 추가했습니다. 별도 `yaml` 패키지 설치가 필요 없습니다.
- **원시 YAML 문자열 직접 입력**: `validateCropperPresetSpec`과 `resolveCropperPresetFromSpec`이 원시 YAML 문자열을 직접 받습니다(`resolveCropperPresetFromSpec(cropperYaml)`).
- **단위 테스트 (`tests/spec.test.ts`)**: `parseCropperPresetYaml`, 원시 YAML 문자열 해석, `Object.create(null)` 객체, 프로토타입 오염 키, 중복 키, 탭 들여쓰기, 빈 문서, 구문 오류 테스트를 추가했습니다.

### Changed

- **문서 및 데모 (`docs/yaml-spec.md`, `docs/yaml-spec.ko.md`, `README.md`, `README.ko.md`, `demo/index.html`)**: 외부 `yaml` 파서 설치 안내를 모두 제거하고 2단계 무의존성 워크플로우를 전면 배치했습니다.

## [0.2.0] - 2026-12-29

### 추가

- 선언적 YAML/JSON 크롭터 프리셋 스펙 (`src/spec/`)
- `validateCropperPresetSpec`
- `resolveCropperPresetFromSpec`
- `CropperSpecError`
- aspectRatio 문자열/숫자 파싱
- JSON Schema Draft 2020-12 (`schema/cropper-preset.schema.json`)
- `./spec` export + 루트 재수출

## [Unreleased]

## [0.1.3] - 2026-12-28

### Fixed

- **회전 기하 오버플로우 가드 (`src/math.ts`)**: `isRectInsideRotatedImage`·`isPointInsideRotatedImage`에서 회전 프레임·외접 크기·중심 좌표 중 하나라도 비유한으로 오버플로우되면 즉시 `false`를 반환하고, `clampRectToRotatedImage`는 `rectCenter` 또는 회전 좌표가 오버플로우될 때 `NaN` 전파 대신 `RangeError('Dimensions overflow finite numeric bounds')`를 던지도록 수정했습니다.
- **뷰포트·핀치 오버플로우 가드 (`src/viewport.ts`)**: `normalizeWheel`에서 스케일된 `deltaX`/`deltaY` 오버플로우 시 `RangeError`를 발생시키고, `computePinch`는 중점을 `a/2 + b/2`로 안전하게 계산하며 `distance`/`scale` 오버플로우 시 `RangeError`를 발생시킵니다.
- **내보내기 원자성 및 MIME 폴백 (`src/export.ts`)**: `cropToCanvas`가 캔버스 생성·리사이즈 전에 `getRotatedBounds(size, rotation)`를 검증해 실패 시 재사용 캔버스가 변경되지 않도록 보장하고, `cropToDataURL`의 `OffscreenCanvas` 경로에서 `blob.type`이 비어 있을 때 요청된 `type`으로 폴백하도록 수정했습니다.
- **변경 이력 링크 (`CHANGELOG.md`, `CHANGELOG.ko.md`)**: 상단 언어 전환 링크를 절대 GitHub URL로 전환했습니다.
- **테스트 (`tests/`)**: `tests/math.test.ts`, `tests/viewport.test.ts`, `tests/export.test.ts`에 회귀 테스트를 추가했습니다.

## [0.1.2] - 2026-12-28

### Fixed

- **문서 및 예제 (`README.ko.md`, `docs/`)**: README와 `attachCropView` 레시피에 `next.scale > 0` 핀치 가드 및 `lostpointercapture` 정리를 추가하고, 프레임워크 레시피의 `image.decode()` 실패 시 `.catch()` 및 조기 `return`을 보완했으며, `docs/troubleshooting.ko.md`의 `touchmove` 핀치 예제(캔버스 기준 좌표, `noUncheckedIndexedAccess` 가드, `next.scale > 0`, `touchend`/`touchcancel` 초기화)를 수정하고 `docs/api.ko.md`의 `RangeError` 설명을 구현과 일치시켰습니다(영/한 동기화).
- **테스트 (`tests/`)**: `tests/cropper.test.ts`, `tests/math.test.ts`, `tests/viewport.test.ts`에 회귀 테스트를 추가했습니다.

## [0.1.1] - 2026-12-28

다회차 레드팀 감사에서 도출된 안정성·엣지 케이스·접근성·릴리스 워크플로 결함을 수정했습니다.

### Fixed

- **기하·수치 안전성 (`src/math.ts`)**: 유한·양수 크기/좌표 검증 강화, `isRectInsideRotatedImage`의 음수 사각형 오판 수정, `getRotatedBounds`·`getMaxInscribedRect`·`clampRectToRotatedImage`의 부동소수점 오버플로우(`NaN`/`Infinity`) 시 `RangeError` 가드 추가, `DOMRect`/`DOMPoint` 등 prototype getter 객체를 안전하게 처리하도록 필드 명시 복사 적용.
- **컨트롤러 견고성 (`src/viewport.ts`, `src/cropper.ts`)**: 핀치 `scale === 0` 및 비유한 입력 방어, 리스너 재진입 상태 변경 시 이전 상태가 역순 전달되지 않도록 revision 기반 알림 가드 추가, `HTMLImageElement`·`ImageBitmap`·`DOMRect` 등 prototype getter 기반 입력 보존.
- **내보내기 파이프라인 (`src/export.ts`)**: `targetCanvas` 재사용 시 2D 컨텍스트 `save`/`restore`로 상태 오염 방지, 캔버스 크기 상한 `>= 2 ** 31` 거부, `cropToDataURL`이 `"data:,"` 또는 빈 문자열을 반환할 때 `Error('Canvas encoding failed')` 발생.
- **인터랙티브 데모 및 접근성 (`demo/`)**: `Ctrl`/`Meta`/`Alt` 조합 시 브라우저 단축키 가로채기 방지, `WASD` 키보드 크롭 리사이즈(비율 고정 모서리 대체 경로 포함) 추가, 작은 크롭 박스의 내부 `move` 영역 보장, `deltaY = 50` 경계 불연속 없는 단조 휠/핀치 줌 적용, `devicePixelRatio` 변경 감지 재렌더, 다운로드 중 `aria-disabled`로 키보드 포커스 유지 및 중복 다운로드 방지, ARIA `role`(`group`, `application`, `img`) 보완.
- **릴리스 워크플로 (`.github/workflows/release.yml`)**: 수동 `workflow_dispatch` 배포 전 원격 태그 커밋 SHA와 `GITHUB_SHA` 일치 검증 추가.

## [0.1.0] - 2026-12-28

최초 릴리스입니다.

### Added

- `ViewportController`: 팬, 기준점 줌(한계값 포함), 휠 처리, 사각형 맞춤, 초기화, 화면/월드 좌표 변환, 변경 구독을 제공하는 2D 카메라.
- 입력 헬퍼 `normalizeWheel`, `computePinch`.
- `CropperController`: 8개 리사이즈 핸들, 종횡비 고정, 임의 각도 회전, 좌우·상하 반전, 회전된 이미지 내부 경계 제한을 지원하는 비파괴 크롭 선택.
- 기하 헬퍼 `clamp`, `degToRad`, `radToDeg`, `normalizeAngle`, `getRotatedBounds`, `isPointInsideRotatedImage`, `isRectInsideRotatedImage`, `clampRectToRotatedImage`, `getMaxInscribedRect`.
- HTML 캔버스와 `OffscreenCanvas`용 내보내기 함수 `cropToCanvas`, `cropToBlob`, `cropToDataURL`.
- TypeScript 타입 선언을 포함한 ESM·CommonJS 빌드, 런타임 의존성 없음.
- 인터랙티브 Vite 데모.

[0.2.0]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.3...v0.2.0
[Unreleased]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.2.0...HEAD
[0.1.3]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/releases/tag/v0.1.0
