import type { FitRectOptions, ViewportOptions } from '../types';

export type CropperExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface CropperExportPresetSpec {
  format?: CropperExportFormat;
  quality?: number;
  width?: number;
  height?: number;
}

export interface CropperPresetSpec {
  version?: 1;
  name?: string;
  viewport?: ViewportOptions;
  fit?: FitRectOptions;
  aspectRatio?: number | string;
  export?: CropperExportPresetSpec;
}

export interface ResolvedCropperPreset {
  version: 1;
  name?: string;
  viewport: ViewportOptions;
  fit: FitRectOptions;
  aspectRatio?: number;
  export: CropperExportPresetSpec;
}

export interface SpecValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export class CropperSpecError extends Error {
  readonly issues: readonly SpecValidationIssue[];

  constructor(issues: readonly SpecValidationIssue[]) {
    super(`Invalid cropper preset spec: ${issues.map(issue => `${issue.path || '<root>'}: ${issue.message}`).join('; ')}`);
    this.name = 'CropperSpecError';
    this.issues = issues.map(issue => ({ ...issue }));
  }
}
