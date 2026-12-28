# 변경 이력

이 프로젝트의 주요 변경 사항을 기록합니다.

형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따르며, 버전은 [Semantic Versioning](https://semver.org/lang/ko/)을 따릅니다.

[English](./CHANGELOG.md)

## [Unreleased]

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

[Unreleased]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/BlueHeartsWorkShop/canvas-viewport-cropper/releases/tag/v0.1.0
