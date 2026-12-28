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

class MockDOMSize {
  constructor(private readonly w: number, private readonly h: number) {}
  get width() { return this.w; }
  get height() { return this.h; }
}

class MockDOMRect {
  constructor(private readonly r: Rect) {}
  get x() { return this.r.x; }
  get y() { return this.r.y; }
  get width() { return this.r.width; }
  get height() { return this.r.height; }
}

class MockDOMPoint {
  constructor(private readonly px: number, private readonly py: number) {}
  get x() { return this.px; }
  get y() { return this.py; }
}

describe('rotation geometry', () => {
  it('accepts objects whose properties are prototype getters', () => {
    const size = new MockDOMSize(100, 50);
    expect(isPointInsideRotatedImage(new MockDOMPoint(50, 25), size, 0)).toBe(true);
    expect(isPointInsideRotatedImage(new MockDOMPoint(101, 25), size, 0)).toBe(false);
    // Already inside: the unchanged-rect path must still return a plain copy.
    const inside = { x: 10, y: 10, width: 20, height: 20 };
    expect(clampRectToRotatedImage(new MockDOMRect(inside), size, 0)).toEqual(inside);
    expect(clampRectToRotatedImage(new MockDOMRect({ ...inside, x: -5 }), size, 0))
      .toEqual({ ...inside, x: 0 });
  });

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

  it('rejects negative or non-finite inputs and never reports negative rects as inside', () => {
    expect(isRectInsideRotatedImage({ x: 1000, y: 1000, width: -5000, height: -5000 }, { width: 100, height: 100 }, 0)).toBe(false);
    expect(isRectInsideRotatedImage({ x: NaN, y: 0, width: 10, height: 10 }, { width: 100, height: 100 }, 0)).toBe(false);
    expect(isPointInsideRotatedImage({ x: Infinity, y: 0 }, { width: 100, height: 100 }, 0)).toBe(false);
    expect(() => normalizeAngle(Infinity)).toThrow(RangeError);
    expect(() => getRotatedBounds({ width: -1, height: 10 }, 0)).toThrow(RangeError);
    expect(() => clampRectToRotatedImage({ x: 0, y: 0, width: -5, height: 10 }, { width: 100, height: 100 }, 0)).toThrow(RangeError);
    expect(() => getMaxInscribedRect({ width: 100, height: NaN }, 0)).toThrow(RangeError);
    const degenerate = getMaxInscribedRect({ width: 0, height: 100 }, 30);
    expect(degenerate.width).toBe(0);
    expect(degenerate.height).toBe(0);
    expect(degenerate.x).toBeCloseTo(25);
    expect(degenerate.y).toBeCloseTo(50 * Math.cos(degToRad(30)));
  });

  it('getRotatedBounds permits 0 dimensions', () => {
    expect(getRotatedBounds({ width: 0, height: 100 }, 0)).toEqual({ width: 0, height: 100 });
    expect(getRotatedBounds({ width: 100, height: 0 }, 0)).toEqual({ width: 100, height: 0 });
    expect(getRotatedBounds({ width: 0, height: 0 }, 0)).toEqual({ width: 0, height: 0 });
  });

  it('clampRectToRotatedImage permits 0 dimensions and negative coordinates', () => {
    // 0 dimensions
    expect(clampRectToRotatedImage({ x: 0, y: 0, width: 0, height: 10 }, { width: 100, height: 100 }, 0))
      .toEqual({ x: 0, y: 0, width: 0, height: 10 });
    // negative x/y with positive dimensions
    expect(clampRectToRotatedImage({ x: -10, y: -20, width: 50, height: 50 }, { width: 100, height: 100 }, 0))
      .toEqual({ x: 0, y: 0, width: 50, height: 50 });
  });

  it('isRectInsideRotatedImage permits 0 dimensions and negative coordinates', () => {
    // 0 width/height rect inside bounds
    expect(isRectInsideRotatedImage({ x: 0, y: 0, width: 0, height: 0 }, { width: 100, height: 100 }, 0)).toBe(true);
    // negative x/y does not throw; returns false when outside image bounds
    expect(isRectInsideRotatedImage({ x: -10, y: -20, width: 50, height: 50 }, { width: 100, height: 100 }, 0)).toBe(false);
  });

  it('throws instead of returning non-finite geometry when dimensions overflow', () => {
    const huge = { width: 1.5e308, height: 1.5e308 };
    const image = { width: 100, height: 100 };
    const unit = { x: 0, y: 0, width: 1, height: 1 };
    const oversized = { x: 0, y: 0, ...huge };
    const message = 'Dimensions overflow finite numeric bounds';
    expect(() => getRotatedBounds(huge, 45)).toThrow(message);
    expect(() => getMaxInscribedRect(huge, 45)).toThrow(message);
    expect(() => getMaxInscribedRect(huge, 45, 1)).toThrow(message);
    expect(() => clampRectToRotatedImage(unit, huge, 45)).toThrow(message);
    expect(() => clampRectToRotatedImage(oversized, image, 45)).toThrow(message);
    expect(isRectInsideRotatedImage(oversized, image, 45)).toBe(false);

    // Partial-axis overflow where one frame dimension overflows to Infinity
    const partialOverflow = { width: 1.7e308, height: 1e308 };
    expect(isPointInsideRotatedImage({ x: 0, y: 0 }, partialOverflow, 20)).toBe(false);
    expect(isRectInsideRotatedImage({ x: 0, y: 0, width: 10, height: 10 }, partialOverflow, 20)).toBe(false);

    // Overflowing rect center / rotated coordinates must throw instead of returning NaN
    expect(() => clampRectToRotatedImage(
      { x: 1.5e308, y: 1.5e308, width: 1e308, height: 1e308 },
      image,
      10,
    )).toThrow(message);
  });
});
