import type { Point, Rect, Size } from './types';

export function rotationComponents(degrees: number) {
  const angle = degrees % 360;
  // Preserve exact right angles, including for very slender images.
  if (angle === 0) return { cos: 1, sin: 0 };
  if (angle === 90 || angle === -270) return { cos: 0, sin: 1 };
  if (angle === 180 || angle === -180) return { cos: -1, sin: 0 };
  if (angle === 270 || angle === -90) return { cos: 0, sin: -1 };
  const radians = angle * (Math.PI / 180);
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
}

export function imageFrame(size: Size, rotation: number) {
  const { cos, sin } = rotationComponents(rotation);
  const width = Math.abs(cos) * size.width + Math.abs(sin) * size.height;
  const height = Math.abs(sin) * size.width + Math.abs(cos) * size.height;
  return { cos, sin, width, height };
}

export function rectCenter(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

export function centeredRect(center: Point, size: Size): Rect {
  return {
    x: center.x - size.width / 2,
    y: center.y - size.height / 2,
    width: size.width,
    height: size.height,
  };
}

export function imageCoordinates(point: Point, frame: ReturnType<typeof imageFrame>): Point {
  const x = point.x - frame.width / 2;
  const y = point.y - frame.height / 2;
  return { x: frame.cos * x + frame.sin * y, y: -frame.sin * x + frame.cos * y };
}

export function tolerance(...values: number[]): number {
  return 16 * Number.EPSILON * Math.max(...values.map(Math.abs));
}
