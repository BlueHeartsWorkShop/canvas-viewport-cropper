# 선언형 YAML 프리셋 스펙

[English](./yaml-spec.md) | 한국어 · [README](../README.ko.md)

`canvas-viewport-cropper/spec`을 사용하면 뷰포트, fit, 종횡비, 내보내기 프리셋을 순수 JSON 또는 YAML 객체로 정의·검증·해석할 수 있습니다.

> **추가 의존성 없음:** `canvas-viewport-cropper/spec`은 무의존성 YAML 파서(`parseCropperPresetYaml`)를 기본 내장합니다.
>
> 1. `src/cropper.yaml` 저장
> 2. `resolveCropperPresetFromSpec(cropperYaml)` (추가 의존성 0개)

[API 레퍼런스](./api.ko.md) · [레시피](./recipes.ko.md) · [JSON Schema](https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json)

## IDE 자동완성 (JSON Schema)

JSON Schema 공개 URL:

```text
https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json
```

npm 패키지 내부(`node_modules/canvas-viewport-cropper/schema/cropper-preset.schema.json`)에도 함께 포함되어 있습니다.

VS Code YAML 확장(yaml-language-server)에서 자동완성과 검증을 활성화하려면 YAML 파일 상단에 아래 한 줄을 추가하세요.

```yaml
# yaml-language-server: $schema=https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json
version: 1
name: social-banner
viewport:
  minZoom: 0.05
  maxZoom: 16
  initialState:
    x: 0
    y: 0
    zoom: 1
fit:
  padding: 24
aspectRatio: "16:9"
export:
  format: image/webp
  quality: 0.9
  width: 1200
  height: 675
```

## 빠른 시작

1. 코드 옆에 `src/cropper.yaml`을 저장합니다.
2. 원시 문자열로 불러와 `resolveCropperPresetFromSpec(cropperYaml)`에 바로 전달하세요 — 추가 패키지 설치가 필요 없습니다:

```sh
pnpm add canvas-viewport-cropper
```

```ts
import cropperYaml from './cropper.yaml?raw';
import {
  CropperController,
  ViewportController,
  cropToBlob,
} from 'canvas-viewport-cropper';
import {
  CropperSpecError,
  resolveCropperPresetFromSpec,
} from 'canvas-viewport-cropper/spec';

try {
  const preset = resolveCropperPresetFromSpec(cropperYaml);

  const camera = new ViewportController(preset.viewport);
  const cropper = new CropperController(
    { width: image.naturalWidth, height: image.naturalHeight },
    { aspectRatio: preset.aspectRatio ?? null },
  );

  camera.fitRect(
    { x: 0, y: 0, ...cropper.getRotatedBounds() },
    viewportSize,
    preset.fit,
  );

  const blob = await cropToBlob(image, cropper.getState(), {
    type: preset.export.format,
    quality: preset.export.quality,
  });
} catch (error) {
  if (error instanceof CropperSpecError) {
    for (const issue of error.issues) {
      console.error(`${issue.path || '<root>'} (${issue.code}): ${issue.message}`);
    }
  } else {
    throw error;
  }
}
```

미리 파싱·검증해 재사용하려면 `parseCropperPresetYaml(cropperYaml)` 또는 `validateCropperPresetSpec(cropperYaml)`을 호출하세요(둘 다 추가 의존성 없이 원시 YAML 문자열을 받습니다).

## Export API (`canvas-viewport-cropper/spec`)

### 함수

| 함수 | 시그니처 | 설명 |
| --- | --- | --- |
| `parseCropperPresetYaml` | `(yaml: string) => CropperPresetSpec` | 내장 무의존성 파서로 원시 YAML 문자열을 파싱하고 검증합니다. 구문/스키마 오류 시 `CropperSpecError`를 throw합니다. |
| `validateCropperPresetSpec` | `(input: unknown) => CropperPresetSpec` | `input`(일반 객체 또는 원시 YAML 문자열)을 엄격하게 검증하고 허용된 정의 속성만 담은 새 객체를 반환합니다. 실패 시 모든 이슈를 포함한 `CropperSpecError`를 throw합니다. |
| `resolveCropperPresetFromSpec` | `(spec: CropperPresetSpec \| string \| unknown) => ResolvedCropperPreset` | `spec`(객체 또는 원시 YAML 문자열)을 검증하고 누락된 `version`은 `1`, `viewport`/`fit`/`export`는 `{}`로 채우며, `"16:9"` 같은 문자열 `aspectRatio`를 양의 숫자로 변환합니다. |

> **참고:** `parseAspectRatioValue`는 내부 검증기 헬퍼이며 `canvas-viewport-cropper/spec`에서 export되지 **않습니다**. 숫자형 `aspectRatio`는 `resolveCropperPresetFromSpec`으로 얻으세요.

### 에러 클래스

`CropperSpecError`는 `Error`를 상속하며(`name === 'CropperSpecError'`) 아래 속성을 제공합니다.

```ts
readonly issues: readonly SpecValidationIssue[];
```

`SpecValidationIssue` 구조:

```ts
export interface SpecValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}
```

### 타입

- `CropperExportFormat` — `'image/png' | 'image/jpeg' | 'image/webp'`
- `CropperExportPresetSpec` — `{ format?: CropperExportFormat; quality?: number; width?: number; height?: number }`
- `CropperPresetSpec` — 입력 스펙 타입(`aspectRatio?: number | string`)
- `ResolvedCropperPreset` — 해석된 스펙 타입(`version: 1`, `viewport`, `fit`, `export` 필수 포함, `aspectRatio?: number`)
- `SpecValidationIssue`

## 스키마 레퍼런스

모든 객체는 `additionalProperties: false`로 검증됩니다. **필수 최상위 필드는 없습니다**(`{}`도 유효하며 `{ version: 1, viewport: {}, fit: {}, export: {} }`로 해석됩니다).

### 최상위 필드

| 필드 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `version` | `1` | 아니요 | 프리셋 스키마 버전(`const: 1`). 해석 시 기본값 `1`. |
| `name` | `string` | 아니요 | 선택적 프리셋 표시 이름. |
| `viewport` | `ViewportOptions` | 아니요 | `ViewportController` 옵션. |
| `fit` | `FitRectOptions` | 아니요 | `camera.fitRect(...)` 옵션. |
| `aspectRatio` | `number \| string` | 아니요 | 양의 유한수 또는 `"16:9"` 같은 양수 비율 문자열. |
| `export` | `CropperExportPresetSpec` | 아니요 | 내보내기 포맷, 품질, 출력 크기 설정. |

### `viewport`

| 필드 | 타입 | 제약 | 비고 |
| --- | --- | --- | --- |
| `minZoom` | `number` | `> 0`, 유한수 | `maxZoom`과 비교 검증(누락 시 비교 기본값 `0.0001`). |
| `maxZoom` | `number` | `> 0`, 유한수 | `minZoom`과 비교 검증(누락 시 비교 기본값 `10000`). |
| `initialState` | `object` | `{ x?, y?, zoom? }` | `x`, `y`는 유한수, `zoom`은 양의 유한수. |

유효 `minZoom`이 유효 `maxZoom`보다 크면 `min_zoom_greater_than_max_zoom` 에러가 발생합니다.

### `fit`

| 필드 | 타입 | 제약 |
| --- | --- | --- |
| `padding` | `number` | `>= 0`, 유한수 |

### `aspectRatio`

아래 두 형식을 허용합니다.
- 양의 유한수 `number`(예: `1`, `1.5`, `1.7777778`)
- 앞뒤 공백이 허용되는 `"W:H"` 형식의 양수 비율 `string`(예: `"16:9"`, `"4:3"`, `"1:1"`)

`resolveCropperPresetFromSpec`은 비율 문자열을 양의 숫자 비율(`width / height`)로 변환합니다.

### `export`

| 필드 | 타입 | 제약 |
| --- | --- | --- |
| `format` | `'image/png' \| 'image/jpeg' \| 'image/webp'` | enum |
| `quality` | `number` | `0..1`, 유한수 |
| `width` | `number` | `> 0`, 유한수 |
| `height` | `number` | `> 0`, 유한수 |

## 런타임 검증 및 에러 코드

`validateCropperPresetSpec`은 일반 객체(`Object.prototype` 또는 `null` 프로토타입)만 허용하며, 알 수 없는 키를 거부하고 프로토타입 오염 키(`__proto__`, `constructor`, `prototype`)를 차단합니다.

`validateCropperPresetSpec`이 발생시키는 모든 이슈 코드:

| 코드 | 발생 조건 |
| --- | --- |
| `forbidden_key` | 키가 `__proto__`, `constructor`, `prototype`인 경우. |
| `unknown_key` | 해당 객체에서 허용되지 않은 속성인 경우. |
| `invalid_type` | 값의 JavaScript 타입이 잘못된 경우. |
| `non_finite_number` | 숫자가 `NaN`, `Infinity`, `-Infinity`인 경우. |
| `out_of_range` | 숫자가 양수, 음수 불가 또는 `0..1` 범위를 벗어난 경우. |
| `min_zoom_greater_than_max_zoom` | 유효 `minZoom`이 유효 `maxZoom`보다 큰 경우. |
| `invalid_version` | `version`이 `1`이 아닌 유한수인 경우. |
| `invalid_ratio` | 문자열 `aspectRatio`를 양수 `"W:H"` 비율로 파싱할 수 없는 경우. |
| `invalid_format` | `export.format`이 `image/png`, `image/jpeg`, `image/webp`가 아닌 경우. |
