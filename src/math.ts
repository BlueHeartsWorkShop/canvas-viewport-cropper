import { centeredRect, imageCoordinates, imageFrame, rectCenter, tolerance } from './geometry';
import type { Point, Rect, Size } from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function degToRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

export function radToDeg(radians: number): number {
  return radians * (180 / Math.PI);
}

export function normalizeAngle(degrees: number): number {
  if (!Number.isFinite(degrees)) throw new RangeError('Rotation must be finite');
  const angle = degrees % 360;
  if (angle <= -180) return angle + 360;
  if (angle > 180) return angle - 360;
  return angle === 0 ? 0 : angle;
}

function finiteFrame(size: Size, rotation: number) {
  const frame = imageFrame(size, rotation);
  if (!Number.isFinite(frame.width) || !Number.isFinite(frame.height)) {
    throw new RangeError('Dimensions overflow finite numeric bounds');
  }
  return frame;
}

/** The bounding box starts at (0, 0), with the image rotated around its center. */
export function getRotatedBounds(size: Size, rotation: number): Size {
  if (![size.width, size.height, rotation].every(Number.isFinite) || size.width < 0 || size.height < 0) {
    throw new RangeError('Size must be finite and nonnegative, and rotation must be finite');
  }
  const { width, height } = finiteFrame(size, rotation);
  return { width, height };
}

export function isPointInsideRotatedImage(point: Point, size: Size, rotation: number): boolean {
  return isRectInsideRotatedImage({ x: point.x, y: point.y, width: 0, height: 0 }, size, rotation);
}

export function isRectInsideRotatedImage(rect: Rect, size: Size, rotation: number): boolean {
  if (![rect.x, rect.y, rect.width, rect.height, size.width, size.height, rotation].every(Number.isFinite)
    || rect.width < 0 || rect.height < 0 || size.width < 0 || size.height < 0) {
    return false;
  }
  const frame = imageFrame(size, rotation);
  const center = imageCoordinates(rectCenter(rect), frame);
  // Not getRotatedBounds: this predicate returns false for an oversized rect instead of throwing.
  const extents = imageFrame(rect, rotation);
  if (![frame.width, frame.height, extents.width, extents.height, center.x, center.y].every(Number.isFinite)) {
    return false;
  }
  const epsilon = tolerance(frame.width, frame.height);
  return Math.abs(center.x) + extents.width / 2 <= size.width / 2 + epsilon
    && Math.abs(center.y) + extents.height / 2 <= size.height / 2 + epsilon;
}

/** Shrink uniformly as needed, then clamp the center in the image's local axes. */
export function clampRectToRotatedImage(rect: Rect, size: Size, rotation: number): Rect {
  if (![rect.x, rect.y, rect.width, rect.height, size.width, size.height, rotation].every(Number.isFinite)
    || rect.width < 0 || rect.height < 0 || size.width < 0 || size.height < 0) {
    throw new RangeError('Rectangle, size, and rotation must be finite with nonnegative dimensions');
  }
  const frame = finiteFrame(size, rotation);
  const rc = rectCenter(rect);
  if (!Number.isFinite(rc.x) || !Number.isFinite(rc.y)) {
    throw new RangeError('Dimensions overflow finite numeric bounds');
  }
  const center = imageCoordinates(rc, frame);
  if (!Number.isFinite(center.x) || !Number.isFinite(center.y)) {
    throw new RangeError('Dimensions overflow finite numeric bounds');
  }
  const extents = getRotatedBounds(rect, rotation);
  const scale = Math.min(
    1,
    extents.width > 0 ? size.width / extents.width : 1,
    extents.height > 0 ? size.height / extents.height : 1,
  );
  const limitX = Math.max(0, (size.width - extents.width * scale) / 2);
  const limitY = Math.max(0, (size.height - extents.height * scale) / 2);
  const x = clamp(center.x, -limitX, limitX);
  const y = clamp(center.y, -limitY, limitY);
  if (scale === 1 && x === center.x && y === center.y) return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  return centeredRect(
    {
      x: frame.cos * x - frame.sin * y + frame.width / 2,
      y: frame.sin * x + frame.cos * y + frame.height / 2,
    },
    { width: rect.width * scale, height: rect.height * scale },
  );
}

/** Find the maximum-area centered axis-aligned rectangle, optionally with a fixed ratio. */
export function getMaxInscribedRect(size: Size, rotation: number, aspectRatio?: number | null): Rect {
  if (![size.width, size.height, rotation].every(Number.isFinite) || size.width < 0 || size.height < 0) {
    throw new RangeError('Size must be finite and nonnegative, and rotation must be finite');
  }
  if (aspectRatio != null && (!Number.isFinite(aspectRatio) || aspectRatio <= 0)) {
    throw new RangeError('Aspect ratio must be positive and finite');
  }
  const frame = finiteFrame(size, rotation);
  const center = { x: frame.width / 2, y: frame.height / 2 };
  if (size.width === 0 || size.height === 0) return centeredRect(center, { width: 0, height: 0 });
  const a = Math.abs(frame.cos);
  const b = Math.abs(frame.sin);
  if (aspectRatio != null) {
    const unit = aspectRatio >= 1
      ? { width: 1, height: 1 / aspectRatio }
      : { width: aspectRatio, height: 1 };
    const extents = getRotatedBounds(unit, rotation);
    const scale = Math.min(size.width / extents.width, size.height / extents.height);
    return centeredRect(center, { width: unit.width * scale, height: unit.height * scale });
  }
  if (a === 0 || b === 0) return { x: 0, y: 0, width: frame.width, height: frame.height };

  // Along each constraint line the area is quadratic. Its maximum is either
  // the stationary point on that line or the intersection of the two lines.
  const candidates = [
    { width: size.width / (2 * a), height: size.width / (2 * b) },
    { width: size.height / (2 * b), height: size.height / (2 * a) },
  ];
  if (a !== b) {
    const determinant = (a - b) * (a + b);
    candidates.push({
      width: (a * size.width - b * size.height) / determinant,
      height: (a * size.height - b * size.width) / determinant,
    });
  }
  let best = { width: 0, height: 0 };
  for (const { width: w, height: h } of candidates) {
    if (!(w > 0 && h > 0 && Number.isFinite(w) && Number.isFinite(h))) continue;
    const scale = Math.min(1, size.width / (a * w + b * h), size.height / (b * w + a * h));
    const width = w * scale;
    const height = h * scale;
    if (width * height > best.width * best.height) best = { width, height };
  }
  return centeredRect(center, best);
}
