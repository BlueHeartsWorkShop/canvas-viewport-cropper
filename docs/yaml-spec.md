# Declarative YAML Preset Spec

English | [한국어](./yaml-spec.ko.md) · [README](../README.md)

`canvas-viewport-cropper/spec` lets you define, validate, and resolve viewport, fit, aspect-ratio, and export presets as plain JSON or YAML objects.

> **Zero-dependency note:** This package does **not** bundle a YAML parser. Bring your own parser (such as `yaml` or `js-yaml`) to parse YAML text into a plain object, then pass it to `validateCropperPresetSpec` or `resolveCropperPresetFromSpec`.

[API reference](./api.md) · [Recipes](./recipes.md) · [JSON Schema](https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json)

## IDE Autocomplete (JSON Schema)

The JSON Schema is published at:

```text
https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json
```

It is also included in the npm package at `node_modules/canvas-viewport-cropper/schema/cropper-preset.schema.json`.

In YAML files with the VS Code YAML extension (yaml-language-server), add this modeline at the top:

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

## Quick Start

Install the package and a YAML parser of your choice:

```sh
pnpm add canvas-viewport-cropper yaml
```

```ts
import { parse } from 'yaml';
import {
  CropperController,
  ViewportController,
  cropToBlob,
} from 'canvas-viewport-cropper';
import {
  CropperSpecError,
  resolveCropperPresetFromSpec,
} from 'canvas-viewport-cropper/spec';

const yamlText = `
version: 1
name: avatar-square
viewport:
  minZoom: 0.02
  maxZoom: 20
fit:
  padding: 32
aspectRatio: "1:1"
export:
  format: image/png
  quality: 1
`;

try {
  const preset = resolveCropperPresetFromSpec(parse(yamlText));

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

## Exported API (`canvas-viewport-cropper/spec`)

### Functions

| Function | Signature | Description |
| --- | --- | --- |
| `validateCropperPresetSpec` | `(input: unknown) => CropperPresetSpec` | Strictly validates `input` and returns a clean copy containing only recognized defined keys. Throws `CropperSpecError` with all issues on failure. |
| `resolveCropperPresetFromSpec` | `(spec: CropperPresetSpec \| unknown) => ResolvedCropperPreset` | Validates `spec`, defaults missing `version` to `1` and missing `viewport`/`fit`/`export` to `{}`, and converts string `aspectRatio` values (such as `"16:9"`) to a positive number. |

> **Note:** `parseAspectRatioValue` is an internal validator helper and is **not** exported from `canvas-viewport-cropper/spec`. Use `resolveCropperPresetFromSpec` to obtain the numeric `aspectRatio`.

### Error Class

`CropperSpecError` extends `Error` (`name === 'CropperSpecError'`) and exposes:

```ts
readonly issues: readonly SpecValidationIssue[];
```

Where:

```ts
export interface SpecValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}
```

### Types

- `CropperExportFormat` — `'image/png' | 'image/jpeg' | 'image/webp'`
- `CropperExportPresetSpec` — `{ format?: CropperExportFormat; quality?: number; width?: number; height?: number }`
- `CropperPresetSpec` — input spec type (`aspectRatio?: number | string`)
- `ResolvedCropperPreset` — resolved spec type (`version: 1`, `viewport`, `fit`, `export` always present, `aspectRatio?: number`)
- `SpecValidationIssue`

## Schema Reference

All objects use `additionalProperties: false`. There are **no required top-level fields** (`{}` is valid and resolves to `{ version: 1, viewport: {}, fit: {}, export: {} }`).

### Top-Level Fields

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `version` | `1` | No | Preset schema version (`const: 1`). Defaults to `1` when resolved. |
| `name` | `string` | No | Optional display name for the preset. |
| `viewport` | `ViewportOptions` | No | Options for `ViewportController`. |
| `fit` | `FitRectOptions` | No | Options for `camera.fitRect(...)`. |
| `aspectRatio` | `number \| string` | No | Positive finite number or positive ratio string such as `"16:9"`. |
| `export` | `CropperExportPresetSpec` | No | Export format, quality, and target dimensions. |

### `viewport`

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `minZoom` | `number` | `> 0`, finite | Validated against `maxZoom` (defaults to `0.0001` for comparison when omitted). |
| `maxZoom` | `number` | `> 0`, finite | Validated against `minZoom` (defaults to `10000` for comparison when omitted). |
| `initialState` | `object` | `{ x?, y?, zoom? }` | `x`, `y` finite numbers; `zoom` positive finite number. |

If the effective `minZoom` exceeds the effective `maxZoom`, validation fails with `min_zoom_greater_than_max_zoom`.

### `fit`

| Field | Type | Constraints |
| --- | --- | --- |
| `padding` | `number` | `>= 0`, finite |

### `aspectRatio`

Accepts either:
- A positive finite `number` (e.g. `1`, `1.5`, `1.7777778`), or
- A positive ratio `string` in `"W:H"` format (optional surrounding whitespace allowed, e.g. `"16:9"`, `"4:3"`, `"1:1"`).

`resolveCropperPresetFromSpec` converts ratio strings into a positive numeric ratio (`width / height`).

### `export`

| Field | Type | Constraints |
| --- | --- | --- |
| `format` | `'image/png' \| 'image/jpeg' \| 'image/webp'` | enum |
| `quality` | `number` | `0..1`, finite |
| `width` | `number` | `> 0`, finite |
| `height` | `number` | `> 0`, finite |

## Runtime Validation & Error Codes

`validateCropperPresetSpec` accepts plain objects only (`Object.prototype` or `null` prototype), rejects unknown keys, and blocks prototype-pollution keys (`__proto__`, `constructor`, `prototype`).

All validation issue codes emitted by `validateCropperPresetSpec`:

| Code | When emitted |
| --- | --- |
| `forbidden_key` | Key is `__proto__`, `constructor`, or `prototype`. |
| `unknown_key` | Property is not a recognized option for that object. |
| `invalid_type` | Value has the wrong JS type. |
| `non_finite_number` | Numeric value is `NaN`, `Infinity`, or `-Infinity`. |
| `out_of_range` | Numeric value violates positivity, non-negativity, or `0..1` bounds. |
| `min_zoom_greater_than_max_zoom` | Effective `minZoom` is greater than effective `maxZoom`. |
| `invalid_version` | `version` is a finite number other than `1`. |
| `invalid_ratio` | String `aspectRatio` cannot be parsed as a positive `"W:H"` ratio. |
| `invalid_format` | `export.format` is not `image/png`, `image/jpeg`, or `image/webp`. |
