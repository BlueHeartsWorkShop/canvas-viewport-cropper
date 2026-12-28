import { degToRad, getRotatedBounds, normalizeAngle } from './math';
import type { CropExportOptions, CropState, Size } from './types';

type OutputCanvas = HTMLCanvasElement | OffscreenCanvas;
type CropTransform = Pick<CropState, 'rect' | 'rotation' | 'flipX' | 'flipY'>;

function sourceSize(source: CanvasImageSource): Size {
  if (!source || typeof source !== 'object') {
    throw new RangeError('Export requires a valid canvas image source');
  }
  if ('naturalWidth' in source) return { width: source.naturalWidth, height: source.naturalHeight };
  if ('videoWidth' in source) return { width: source.videoWidth, height: source.videoHeight };
  if ('displayWidth' in source) return { width: source.displayWidth, height: source.displayHeight };
  if (typeof source.width === 'number' && typeof source.height === 'number') {
    return { width: source.width, height: source.height };
  }
  const svg = source as SVGImageElement;
  if (svg.width?.animVal && svg.height?.animVal) {
    return { width: svg.width.animVal.value, height: svg.height.animVal.value };
  }
  throw new RangeError('Could not determine image source dimensions; pass options.imageSize');
}

function checkQuality(quality: number | undefined): void {
  if (quality !== undefined && (!Number.isFinite(quality) || quality < 0 || quality > 1)) {
    throw new RangeError('Export quality must be a finite number between 0 and 1');
  }
}

function createCanvas(width: number, height: number): OutputCanvas {
  if (typeof document !== 'undefined') return document.createElement('canvas');
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  throw new Error('Canvas creation requires a DOM, OffscreenCanvas, or an output canvas');
}

export function cropToCanvas<T extends OutputCanvas>(
  source: CanvasImageSource, state: CropTransform, options: CropExportOptions & { canvas: T },
): T;
export function cropToCanvas(
  source: CanvasImageSource, state: CropTransform, options?: CropExportOptions,
): OutputCanvas;
export function cropToCanvas(
  source: CanvasImageSource, state: CropTransform, options: CropExportOptions = {},
): OutputCanvas {
  const { rect, rotation, flipX, flipY } = state;
  const scale = options.scale ?? 1;
  const size = options.imageSize ?? sourceSize(source);
  if (![rect.x, rect.y, rotation].every(Number.isFinite)
    || ![scale, size.width, size.height, rect.width, rect.height].every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Export requires finite coordinates, positive dimensions, and positive scale');
  }
  const width = Math.max(1, Math.round(rect.width * scale));
  const height = Math.max(1, Math.round(rect.height * scale));
  if (width >= 2 ** 31 || height >= 2 ** 31) throw new RangeError('Export dimensions exceed the canvas range');
  const bounds = getRotatedBounds(size, rotation);
  const canvas = options.canvas ?? createCanvas(width, height);
  if (canvas === source) throw new Error('Source and output canvases must be different');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not acquire a 2D canvas context');
  // Isolate transform state so reused canvases never leak context mutations.
  if (typeof context.save === 'function') context.save();
  try {
    if (typeof context.setTransform === 'function') context.setTransform(1, 0, 0, 1, 0, 0);
    if (typeof context.clearRect === 'function') context.clearRect(0, 0, width, height);
    // Use the realized pixel dimensions to map the full selection onto the canvas.
    context.scale(width / rect.width, height / rect.height);
    context.translate(-rect.x, -rect.y);
    context.translate(bounds.width / 2, bounds.height / 2);
    context.rotate(degToRad(normalizeAngle(rotation)));
    context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    context.drawImage(source, -size.width / 2, -size.height / 2, size.width, size.height);
  } finally {
    if (typeof context.restore === 'function') context.restore();
  }
  return canvas;
}

function toBlob(canvas: OutputCanvas, type: string, quality?: number): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob(quality === undefined ? { type } : { type, quality });
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas encoding failed'));
    }, type, quality);
  });
}

export async function cropToBlob(
  source: CanvasImageSource, state: CropTransform, options: CropExportOptions = {},
): Promise<Blob> {
  checkQuality(options.quality);
  return toBlob(cropToCanvas(source, state, options), options.type ?? 'image/png', options.quality);
}

export async function cropToDataURL(
  source: CanvasImageSource, state: CropTransform, options: CropExportOptions = {},
): Promise<string> {
  checkQuality(options.quality);
  const canvas = cropToCanvas(source, state, options);
  const type = options.type ?? 'image/png';
  if ('toDataURL' in canvas) {
    const url = canvas.toDataURL(type, options.quality);
    if (url === '' || url === 'data:,') throw new Error('Canvas encoding failed');
    return url;
  }
  const blob = await toBlob(canvas, type, options.quality);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 0x8000) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
  }
  return `data:${blob.type || type};base64,${btoa(chunks.join(''))}`;
}
