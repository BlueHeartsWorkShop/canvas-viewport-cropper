import type { FitRectOptions, ViewportOptions, ViewportState } from '../types';
import type {
  CropperExportFormat, CropperExportPresetSpec, CropperPresetSpec, SpecValidationIssue,
} from './types';
import { CropperSpecError } from './types';
import { parseCropperPresetYaml } from './yaml';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ROOT_KEYS = new Set(['version', 'name', 'viewport', 'fit', 'aspectRatio', 'export']);
const VIEWPORT_KEYS = new Set(['minZoom', 'maxZoom', 'initialState']);
const INITIAL_STATE_KEYS = new Set(['x', 'y', 'zoom']);
const FIT_KEYS = new Set(['padding']);
const EXPORT_KEYS = new Set(['format', 'quality', 'width', 'height']);
const EXPORT_FORMATS = new Set<CropperExportFormat>(['image/png', 'image/jpeg', 'image/webp']);

const DEFAULT_MIN_ZOOM = 0.0001;
const DEFAULT_MAX_ZOOM = 10000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

function joinPath(base: string, key: string): string {
  return base ? `${base}.${key}` : key;
}

function hasDefinedKey(object: Record<string, unknown>, key: string): boolean {
  return Object.hasOwn(object, key) && object[key] !== undefined;
}

function checkKeys(
  object: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  path: string,
  issues: SpecValidationIssue[],
): void {
  for (const key of Object.getOwnPropertyNames(object)) {
    const keyPath = joinPath(path, key);
    if (FORBIDDEN_KEYS.has(key)) {
      issues.push({ path: keyPath, code: 'forbidden_key', message: `${key} is not allowed` });
    } else if (!allowed.has(key)) {
      issues.push({ path: keyPath, code: 'unknown_key', message: `${key} is not a recognized option` });
    }
  }
}

function readFiniteNumber(
  object: Record<string, unknown>,
  key: string,
  path: string,
  issues: SpecValidationIssue[],
): number | undefined {
  if (!hasDefinedKey(object, key)) return undefined;
  const value = object[key];
  if (typeof value !== 'number') {
    issues.push({ path, code: 'invalid_type', message: `${path} must be a number` });
    return undefined;
  }
  if (!Number.isFinite(value)) {
    issues.push({ path, code: 'non_finite_number', message: `${path} must be a finite number` });
    return undefined;
  }
  return value;
}

export function parseAspectRatioValue(value: number | string): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : undefined;
  }
  const match = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*:\s*(\d+(?:\.\d+)?|\.\d+)\s*$/.exec(value);
  const widthText = match?.[1];
  const heightText = match?.[2];
  if (widthText === undefined || heightText === undefined) return undefined;
  const width = Number(widthText);
  const height = Number(heightText);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return undefined;
  const ratio = width / height;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : undefined;
}

function validateViewport(
  input: unknown,
  path: string,
  issues: SpecValidationIssue[],
): ViewportOptions | undefined {
  if (!isPlainObject(input)) {
    issues.push({ path, code: 'invalid_type', message: `${path} must be an object` });
    return undefined;
  }
  checkKeys(input, VIEWPORT_KEYS, path, issues);
  const result: ViewportOptions = {};

  const minPath = joinPath(path, 'minZoom');
  const maxPath = joinPath(path, 'maxZoom');
  const minZoom = readFiniteNumber(input, 'minZoom', minPath, issues);
  const maxZoom = readFiniteNumber(input, 'maxZoom', maxPath, issues);

  if (minZoom !== undefined) {
    if (minZoom <= 0) {
      issues.push({ path: minPath, code: 'out_of_range', message: 'minZoom must be positive' });
    } else {
      result.minZoom = minZoom;
    }
  }
  if (maxZoom !== undefined) {
    if (maxZoom <= 0) {
      issues.push({ path: maxPath, code: 'out_of_range', message: 'maxZoom must be positive' });
    } else {
      result.maxZoom = maxZoom;
    }
  }

  const effectiveMin = minZoom !== undefined && minZoom > 0 ? minZoom : DEFAULT_MIN_ZOOM;
  const effectiveMax = maxZoom !== undefined && maxZoom > 0 ? maxZoom : DEFAULT_MAX_ZOOM;
  if (effectiveMin > effectiveMax) {
    issues.push({
      path: minPath,
      code: 'min_zoom_greater_than_max_zoom',
      message: 'minZoom must be less than or equal to maxZoom',
    });
  }

  if (hasDefinedKey(input, 'initialState')) {
    const initialState = validateInitialState(
      input.initialState,
      joinPath(path, 'initialState'),
      issues,
    );
    if (initialState !== undefined) result.initialState = initialState;
  }
  return result;
}

function validateInitialState(
  input: unknown,
  path: string,
  issues: SpecValidationIssue[],
): Partial<ViewportState> | undefined {
  if (!isPlainObject(input)) {
    issues.push({ path, code: 'invalid_type', message: `${path} must be an object` });
    return undefined;
  }
  checkKeys(input, INITIAL_STATE_KEYS, path, issues);
  const result: Partial<ViewportState> = {};
  const x = readFiniteNumber(input, 'x', joinPath(path, 'x'), issues);
  const y = readFiniteNumber(input, 'y', joinPath(path, 'y'), issues);
  const zoomPath = joinPath(path, 'zoom');
  const zoom = readFiniteNumber(input, 'zoom', zoomPath, issues);
  if (x !== undefined) result.x = x;
  if (y !== undefined) result.y = y;
  if (zoom !== undefined) {
    if (zoom <= 0) {
      issues.push({ path: zoomPath, code: 'out_of_range', message: 'zoom must be positive' });
    } else {
      result.zoom = zoom;
    }
  }
  return result;
}

function validateFit(
  input: unknown,
  path: string,
  issues: SpecValidationIssue[],
): FitRectOptions | undefined {
  if (!isPlainObject(input)) {
    issues.push({ path, code: 'invalid_type', message: `${path} must be an object` });
    return undefined;
  }
  checkKeys(input, FIT_KEYS, path, issues);
  const result: FitRectOptions = {};
  const paddingPath = joinPath(path, 'padding');
  const padding = readFiniteNumber(input, 'padding', paddingPath, issues);
  if (padding !== undefined) {
    if (padding < 0) {
      issues.push({ path: paddingPath, code: 'out_of_range', message: 'padding must be nonnegative' });
    } else {
      result.padding = padding;
    }
  }
  return result;
}

function validateExport(
  input: unknown,
  path: string,
  issues: SpecValidationIssue[],
): CropperExportPresetSpec | undefined {
  if (!isPlainObject(input)) {
    issues.push({ path, code: 'invalid_type', message: `${path} must be an object` });
    return undefined;
  }
  checkKeys(input, EXPORT_KEYS, path, issues);
  const result: CropperExportPresetSpec = {};

  if (hasDefinedKey(input, 'format')) {
    const formatPath = joinPath(path, 'format');
    const value = input.format;
    if (typeof value !== 'string') {
      issues.push({ path: formatPath, code: 'invalid_type', message: 'format must be a string' });
    } else if (!EXPORT_FORMATS.has(value as CropperExportFormat)) {
      issues.push({
        path: formatPath,
        code: 'invalid_format',
        message: 'format must be image/png, image/jpeg, or image/webp',
      });
    } else {
      result.format = value as CropperExportFormat;
    }
  }

  const qualityPath = joinPath(path, 'quality');
  const quality = readFiniteNumber(input, 'quality', qualityPath, issues);
  if (quality !== undefined) {
    if (quality < 0 || quality > 1) {
      issues.push({ path: qualityPath, code: 'out_of_range', message: 'quality must be between 0 and 1' });
    } else {
      result.quality = quality;
    }
  }

  for (const key of ['width', 'height'] as const) {
    const dimensionPath = joinPath(path, key);
    const dimension = readFiniteNumber(input, key, dimensionPath, issues);
    if (dimension !== undefined) {
      if (dimension <= 0) {
        issues.push({ path: dimensionPath, code: 'out_of_range', message: `${key} must be positive` });
      } else if (key === 'width') {
        result.width = dimension;
      } else {
        result.height = dimension;
      }
    }
  }
  return result;
}

function validateRoot(input: unknown, issues: SpecValidationIssue[]): CropperPresetSpec {
  if (!isPlainObject(input)) {
    issues.push({ path: '', code: 'invalid_type', message: 'Cropper preset spec must be an object' });
    return {};
  }
  checkKeys(input, ROOT_KEYS, '', issues);
  const result: CropperPresetSpec = {};

  if (hasDefinedKey(input, 'version')) {
    const value = input.version;
    if (typeof value !== 'number') {
      issues.push({ path: 'version', code: 'invalid_type', message: 'version must be the number 1' });
    } else if (!Number.isFinite(value)) {
      issues.push({ path: 'version', code: 'non_finite_number', message: 'version must be the finite number 1' });
    } else if (value !== 1) {
      issues.push({ path: 'version', code: 'invalid_version', message: 'version must be 1' });
    } else {
      result.version = 1;
    }
  }

  if (hasDefinedKey(input, 'name')) {
    const value = input.name;
    if (typeof value !== 'string') {
      issues.push({ path: 'name', code: 'invalid_type', message: 'name must be a string' });
    } else {
      result.name = value;
    }
  }

  if (hasDefinedKey(input, 'viewport')) {
    const viewport = validateViewport(input.viewport, 'viewport', issues);
    if (viewport !== undefined) result.viewport = viewport;
  }

  if (hasDefinedKey(input, 'fit')) {
    const fit = validateFit(input.fit, 'fit', issues);
    if (fit !== undefined) result.fit = fit;
  }

  if (hasDefinedKey(input, 'aspectRatio')) {
    const value = input.aspectRatio;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        issues.push({ path: 'aspectRatio', code: 'non_finite_number', message: 'aspectRatio must be finite' });
      } else if (value <= 0) {
        issues.push({ path: 'aspectRatio', code: 'out_of_range', message: 'aspectRatio must be positive' });
      } else {
        result.aspectRatio = value;
      }
    } else if (typeof value === 'string') {
      if (parseAspectRatioValue(value) === undefined) {
        issues.push({
          path: 'aspectRatio',
          code: 'invalid_ratio',
          message: 'aspectRatio must be a positive ratio string such as "16:9"',
        });
      } else {
        result.aspectRatio = value;
      }
    } else {
      issues.push({
        path: 'aspectRatio',
        code: 'invalid_type',
        message: 'aspectRatio must be a positive number or ratio string',
      });
    }
  }

  if (hasDefinedKey(input, 'export')) {
    const exportSpec = validateExport(input.export, 'export', issues);
    if (exportSpec !== undefined) result.export = exportSpec;
  }

  return result;
}

/** @internal */
export function validateCropperPresetSpecObject(input: unknown): CropperPresetSpec {
  const issues: SpecValidationIssue[] = [];
  const result = validateRoot(input, issues);
  if (issues.length > 0) throw new CropperSpecError(issues);
  return result;
}

/**
 * Validates an unknown value (or a raw YAML string) as a `CropperPresetSpec`.
 *
 * When given a string, parses it with the built-in zero-dependency YAML parser
 * before validating. Throws `CropperSpecError` with all validation issues on failure.
 */
export function validateCropperPresetSpec(input: unknown): CropperPresetSpec {
  if (typeof input === 'string') {
    return parseCropperPresetYaml(input);
  }
  return validateCropperPresetSpecObject(input);
}
