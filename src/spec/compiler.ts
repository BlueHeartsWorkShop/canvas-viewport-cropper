import type { CropperPresetSpec, ResolvedCropperPreset } from './types';
import { parseAspectRatioValue, validateCropperPresetSpec } from './validator';

export function resolveCropperPresetFromSpec(spec: CropperPresetSpec | string | unknown): ResolvedCropperPreset {
  const validated = validateCropperPresetSpec(spec);
  const resolved: ResolvedCropperPreset = {
    version: 1,
    viewport: validated.viewport ?? {},
    fit: validated.fit ?? {},
    export: validated.export ?? {},
  };
  if (validated.name !== undefined) resolved.name = validated.name;
  if (validated.aspectRatio !== undefined) {
    const aspectRatio = parseAspectRatioValue(validated.aspectRatio);
    if (aspectRatio === undefined) {
      throw new RangeError('Validated aspectRatio could not be resolved to a positive number');
    }
    resolved.aspectRatio = aspectRatio;
  }
  return resolved;
}
