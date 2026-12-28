import { describe, expect, it } from 'vitest';
import {
  clamp, clampRectToRotatedImage, degToRad, getMaxInscribedRect, getRotatedBounds,
  isPointInsideRotatedImage, isRectInsideRotatedImage, normalizeAngle, radToDeg,
} from '../src';
import type { Rect, Size } from '../src';

function expectCornersInside(rect: Rect, image: Size, angle: number) {
  const radians = degToRad(angle);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  const boundWidth = Math.abs(c) * image.width + Math.abs(s) * image.height;
  const boundHeight = Math.abs(s) * image.width + Math.abs(c) * image.height;
  for (const x of [rect.x, rect.x + rect.width]) {
    for (const y of [rect.y, rect.y + rect.height]) {
      const dx = x - boundWidth / 2;
      const dy = y - boundHeight / 2;
      expect(Math.abs(c * dx + s * dy)).toBeLessThanOrEqual(image.width / 2 + 1e-10);
      expect(Math.abs(-s * dx + c * dy)).toBeLessThanOrEqual(image.height / 2 + 1e-10);
    }
  }
}

describe('rotation geometry', () => {
  it('clamps scalars and converts degrees and radians', () => {
    expect([-10, 2, 10].map(value => clamp(value, 0, 4))).toEqual([0, 2, 4]);
    expect(degToRad(180)).toBe(Math.PI);
    expect(radToDeg(Math.PI / 2)).toBe(90);
  });

  it.each([[-540, 180], [-180, 180], [180, 180], [181, -179], [-181, 179], [-360, 0], [-0, 0]])(
    'normalizes %s degrees to %s', (angle, result) => {
      expect(normalizeAngle(angle)).toBe(result);
    },
  );

  it('handles right angles exactly and distinguishes the image from its bounds', () => {
    const size = { width: 100, height: 40 };
    expect(getRotatedBounds(size, -270)).toEqual({ width: 40, height: 100 });
    expect(getRotatedBounds(size, 180)).toEqual(size);
    expect(isPointInsideRotatedImage({ x: 0, y: 0 }, size, 45)).toBe(false);
    expect(isPointInsideRotatedImage({ x: 0, y: 0 }, size, 90)).toBe(true);
    expect(isRectInsideRotatedImage({ x: 0, y: 0, width: 40, height: 100 }, size, 90)).toBe(true);
    expect(isRectInsideRotatedImage({ x: 0, y: 0, width: 41, height: 100 }, size, 90)).toBe(false);
  });

  it('clamps only the center when the original dimensions fit', () => {
    const rect = { x: -22, y: 90, width: 25, height: 10 };
    expect(clampRectToRotatedImage(rect, { width: 100, height: 50 }, 0))
      .toEqual({ x: 0, y: 40, width: 25, height: 10 });
  });

  it.each([-137, -90, -23, 0, 30, 45, 89.9, 180])('clamps all corners at %s degrees', angle => {
    const image = { width: 125, height: 32 };
    const original = { x: 900, y: -300, width: 140, height: 50 };
    const rect = clampRectToRotatedImage(original, image, angle);
    expectCornersInside(rect, image, angle);
    expect(rect.width / rect.height).toBeCloseTo(original.width / original.height);
    const expanded = {
      x: rect.x - 0.001 * rect.width / 2, y: rect.y - 0.001 * rect.height / 2,
      width: rect.width * 1.001, height: rect.height * 1.001,
    };
    expect(isRectInsideRotatedImage(expanded, image, angle)).toBe(false);
  });

  it('finds the maximal fixed-ratio rect and the unconstrained maximum', () => {
    const image = { width: 200, height: 100 };
    const square = getMaxInscribedRect(image, 45);
    expect(square.width).toBeCloseTo(100 / Math.SQRT2);
    expect(square.height).toBeCloseTo(square.width);
    const wide = getMaxInscribedRect(image, 45, 3);
    expect(wide.width / wide.height).toBeCloseTo(3);
    expect(wide.width + wide.height).toBeCloseTo(100 * Math.SQRT2);
    expectCornersInside(wide, image, 45);
    expect(getMaxInscribedRect(image, 90)).toEqual({ x: 0, y: 0, width: 100, height: 200 });
    expect(() => getMaxInscribedRect(image, 45, 0)).toThrow(RangeError);
  });

  it('does not lose a dimension through cancellation near zero degrees', () => {
    const rect = getMaxInscribedRect({ width: 200, height: 100 }, 1e-15);
    expect(rect.width).toBeCloseTo(200);
    expect(rect.height).toBeCloseTo(100);
  });

  it.each([15, 30, 44, 45, 46, 75])('matches a sampled area bound at %s degrees', angle => {
    const image = { width: 160, height: 100 };
    const best = getMaxInscribedRect(image, angle);
    expectCornersInside(best, image, angle);
    for (let i = 1; i < 100; i++) {
      const candidate = getMaxInscribedRect(image, angle, i / 10);
      expect(candidate.width * candidate.height).toBeLessThanOrEqual(best.width * best.height + 1e-8);
    }
  });
});
