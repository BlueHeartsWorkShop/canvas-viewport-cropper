import { describe, expect, it } from 'vitest';
import {
  CropperSpecError,
  parseCropperPresetYaml,
  resolveCropperPresetFromSpec,
  validateCropperPresetSpec,
} from '../src';
import type { CropperPresetSpec, ResolvedCropperPreset } from '../src';
import {
  parseCropperPresetYaml as parseFromSubpath,
  resolveCropperPresetFromSpec as resolveFromSubpath,
  validateCropperPresetSpec as validateFromSubpath,
} from '../src/spec';

const ratioCases: Array<[string, number]> = [
  ['16:9', 16 / 9],
  ['1:1', 1],
  ['4:3', 4 / 3],
  [' 3 : 2 ', 1.5],
];

function expectSpecIssues(
  run: () => unknown,
  expected: { path?: string; code?: string } = {},
): readonly { path: string; code: string; message: string }[] {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(CropperSpecError);
    const specError = error as CropperSpecError;
    expect(specError.name).toBe('CropperSpecError');
    expect(specError.issues.length).toBeGreaterThan(0);
    for (const issue of specError.issues) {
      expect(typeof issue.path).toBe('string');
      expect(typeof issue.code).toBe('string');
      expect(typeof issue.message).toBe('string');
    }
    if (expected.path !== undefined) {
      expect(specError.issues.some(issue => issue.path === expected.path)).toBe(true);
    }
    if (expected.code !== undefined) {
      expect(specError.issues.some(issue => issue.code === expected.code)).toBe(true);
    }
    return specError.issues;
  }
  throw new Error('Expected spec validation to throw');
}

describe('cropper preset spec', () => {
  it('accepts and normalizes a full valid preset', () => {
    const spec: CropperPresetSpec = {
      version: 1,
      name: 'Square avatar',
      viewport: { minZoom: 0.1, maxZoom: 8, initialState: { x: 12, y: -4, zoom: 1.5 } },
      fit: { padding: 24 },
      aspectRatio: '1:1',
      export: { format: 'image/webp', quality: 0.85, width: 1200, height: 1200 },
    };
    expect(validateCropperPresetSpec(spec)).toEqual(spec);
    expect(validateFromSubpath(spec)).toEqual(spec);
  });

  it('accepts an empty preset and resolves defaults', () => {
    expect(validateCropperPresetSpec({})).toEqual({});
    expect(resolveCropperPresetFromSpec({})).toEqual({
      version: 1,
      viewport: {},
      fit: {},
      export: {},
    });
  });

  it.each(ratioCases)('parses ratio string %s', (input, expected) => {
    const resolved = resolveCropperPresetFromSpec({ aspectRatio: input });
    expect(resolved.aspectRatio).toBeCloseTo(expected, 12);
  });

  it('accepts positive numeric aspect ratios', () => {
    expect(resolveCropperPresetFromSpec({ aspectRatio: 2.5 }).aspectRatio).toBe(2.5);
  });

  it.each([
    '0:9',
    '16:-9',
    'abc',
    '16:0',
    '0:0',
    '',
    '16:9:1',
  ])('rejects invalid ratio string %j', input => {
    expectSpecIssues(() => validateCropperPresetSpec({ aspectRatio: input }), {
      path: 'aspectRatio',
      code: 'invalid_ratio',
    });
  });

  it.each([0, -1])('rejects non-positive numeric aspect ratio %s', input => {
    expectSpecIssues(() => validateCropperPresetSpec({ aspectRatio: input }), {
      path: 'aspectRatio',
      code: 'out_of_range',
    });
  });

  it('rejects minZoom greater than maxZoom', () => {
    expectSpecIssues(
      () => validateCropperPresetSpec({ viewport: { minZoom: 4, maxZoom: 2 } }),
      { path: 'viewport.minZoom', code: 'min_zoom_greater_than_max_zoom' },
    );
    expectSpecIssues(
      () => validateCropperPresetSpec({ viewport: { minZoom: 20000 } }),
      { path: 'viewport.minZoom', code: 'min_zoom_greater_than_max_zoom' },
    );
  });

  it('rejects non-finite numbers throughout the preset', () => {
    expectSpecIssues(() => validateCropperPresetSpec({ viewport: { minZoom: Number.NaN } }), {
      path: 'viewport.minZoom',
      code: 'non_finite_number',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ viewport: { initialState: { x: Infinity } } }), {
      path: 'viewport.initialState.x',
      code: 'non_finite_number',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ fit: { padding: Infinity } }), {
      path: 'fit.padding',
      code: 'non_finite_number',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ aspectRatio: Number.NaN }), {
      path: 'aspectRatio',
      code: 'non_finite_number',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ export: { quality: -Infinity } }), {
      path: 'export.quality',
      code: 'non_finite_number',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ export: { width: Number.NaN } }), {
      path: 'export.width',
      code: 'non_finite_number',
    });
  });

  it('rejects invalid export options', () => {
    expectSpecIssues(() => validateCropperPresetSpec({ export: { format: 'image/gif' } }), {
      path: 'export.format',
      code: 'invalid_format',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ export: { quality: -0.1 } }), {
      path: 'export.quality',
      code: 'out_of_range',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ export: { quality: 1.1 } }), {
      path: 'export.quality',
      code: 'out_of_range',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ export: { width: 0 } }), {
      path: 'export.width',
      code: 'out_of_range',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ export: { height: -5 } }), {
      path: 'export.height',
      code: 'out_of_range',
    });
  });

  it('rejects unknown keys and invalid field types', () => {
    expectSpecIssues(() => validateCropperPresetSpec({ extra: true }), {
      path: 'extra',
      code: 'unknown_key',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ viewport: { extra: true } }), {
      path: 'viewport.extra',
      code: 'unknown_key',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ export: { scale: 2 } }), {
      path: 'export.scale',
      code: 'unknown_key',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ version: 2 }), {
      path: 'version',
      code: 'invalid_version',
    });
    expectSpecIssues(() => validateCropperPresetSpec({ name: 12 }), {
      path: 'name',
      code: 'invalid_type',
    });
    expectSpecIssues(() => validateCropperPresetSpec(null), { path: '', code: 'invalid_type' });
  });

  it('rejects prototype pollution keys at any depth', () => {
    const topLevel = JSON.parse('{"__proto__":{"polluted":true}}') as unknown;
    expectSpecIssues(() => validateCropperPresetSpec(topLevel), {
      path: '__proto__',
      code: 'forbidden_key',
    });
    expectSpecIssues(
      () => validateCropperPresetSpec(JSON.parse('{"constructor":{"prototype":{"x":1}}}')),
      { path: 'constructor', code: 'forbidden_key' },
    );
    expectSpecIssues(
      () => validateCropperPresetSpec({ export: JSON.parse('{"prototype":1}') as unknown }),
      { path: 'export.prototype', code: 'forbidden_key' },
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('resolves a normalized preset and shares implementations with the spec subpath', () => {
    const resolved: ResolvedCropperPreset = resolveCropperPresetFromSpec({
      version: 1,
      name: 'Hero',
      viewport: { minZoom: 0.5, maxZoom: 4 },
      fit: { padding: 12 },
      aspectRatio: '16:9',
      export: { format: 'image/jpeg', quality: 0.9, width: 1600, height: 900 },
    });
    expect(resolved).toEqual({
      version: 1,
      name: 'Hero',
      viewport: { minZoom: 0.5, maxZoom: 4 },
      fit: { padding: 12 },
      aspectRatio: 16 / 9,
      export: { format: 'image/jpeg', quality: 0.9, width: 1600, height: 900 },
    });
    expect(resolveFromSubpath).toBe(resolveCropperPresetFromSpec);
    expect(parseFromSubpath).toBe(parseCropperPresetYaml);
  });

  it('parses and resolves raw YAML preset strings with zero external dependencies', () => {
    const yaml = `
# yaml-language-server: $schema=https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json
version: 1
name: "Hero banner" # inline comment
viewport:
  minZoom: 0.5
  maxZoom: 4
  initialState: { x: 0, y: 10, zoom: 1.25 }
fit:
  padding: 16
aspectRatio: "16:9"
export:
  format: image/webp
  quality: 0.9
  width: 1200
  height: 675
`;
    const parsed = parseCropperPresetYaml(yaml);
    expect(parsed.name).toBe('Hero banner');
    expect(validateCropperPresetSpec(yaml)).toEqual(parsed);
    expect(resolveCropperPresetFromSpec(yaml)).toEqual({
      version: 1,
      name: 'Hero banner',
      viewport: { minZoom: 0.5, maxZoom: 4, initialState: { x: 0, y: 10, zoom: 1.25 } },
      fit: { padding: 16 },
      aspectRatio: 16 / 9,
      export: { format: 'image/webp', quality: 0.9, width: 1200, height: 675 },
    });
  });

  it('accepts Object.create(null) objects', () => {
    const root = Object.create(null) as Record<string, unknown>;
    const fit = Object.create(null) as Record<string, unknown>;
    fit.padding = 12;
    root.fit = fit;
    expect(validateCropperPresetSpec(root)).toEqual({ fit: { padding: 12 } });
  });

  it('rejects malformed YAML, empty documents, tabs, duplicate keys, and prototype pollution', () => {
    expectSpecIssues(() => parseCropperPresetYaml(''), { code: 'empty_document' });
    expectSpecIssues(() => parseCropperPresetYaml('# comment only\n---'), { code: 'empty_document' });
    expectSpecIssues(() => parseCropperPresetYaml('fit:\n\tpadding: 12'), { code: 'invalid_indentation' });
    expectSpecIssues(() => parseCropperPresetYaml('fit:\n  padding: 1\n  padding: 2'), { code: 'duplicate_key' });
    expectSpecIssues(() => parseCropperPresetYaml('fit: { padding: 1'), { code: 'invalid_syntax' });
    expectSpecIssues(() => parseCropperPresetYaml('__proto__:\n  polluted: true'), { code: 'prototype_pollution' });
    expectSpecIssues(() => parseCropperPresetYaml('viewport:\n  constructor: {}'), { code: 'prototype_pollution' });
    expectSpecIssues(() => parseCropperPresetYaml('export:\n  prototype: {}'), { code: 'prototype_pollution' });
    expectSpecIssues(() => parseCropperPresetYaml('name: "unterminated'), { code: 'invalid_scalar' });
    expectSpecIssues(() => parseCropperPresetYaml(123 as unknown as string), { code: 'invalid_type' });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
