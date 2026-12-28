import { describe, expect, it, vi } from 'vitest';
import { CropperController, isRectInsideRotatedImage } from '../src';
import type { CropHandle, Rect } from '../src';

const image = { width: 240, height: 180 };
const initial = { x: 80, y: 65, width: 80, height: 50 };
const handles: CropHandle[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

function directions(handle: CropHandle) {
  return {
    x: handle.includes('w') ? -1 : handle.includes('e') ? 1 : 0,
    y: handle.includes('n') ? -1 : handle.includes('s') ? 1 : 0,
  };
}

function anchor(rect: Rect, handle: CropHandle) {
  const { x, y } = directions(handle);
  return { x: rect.x + (1 - x) * rect.width / 2, y: rect.y + (1 - y) * rect.height / 2 };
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

describe('CropperController', () => {
  it('copies prototype getters from constructor inputs', () => {
    const cropper = new CropperController(new MockDOMSize(240, 180), {
      rect: new MockDOMRect(initial), minSize: new MockDOMSize(30, 25),
    });
    expect(cropper.getImageSize()).toEqual(image);
    expect(cropper.getState().rect).toEqual(initial);
    cropper.resizeByHandle('se', -1e4, -1e4);
    expect(cropper.getState().rect).toMatchObject({ width: 30, height: 25 });
    cropper.reset();
    expect(cropper.getState().rect).toEqual(initial);
  });

  it('copies prototype getters in setImageSize and setRect', () => {
    const cropper = new CropperController(image);
    cropper.setImageSize(new MockDOMSize(120, 90));
    expect(cropper.getImageSize()).toEqual({ width: 120, height: 90 });
    expect(cropper.getState().rect).toEqual({ x: 0, y: 0, width: 120, height: 90 });
    cropper.setRect(new MockDOMRect({ x: 10, y: 20, width: 30, height: 40 }));
    expect(cropper.getState().rect).toEqual({ x: 10, y: 20, width: 30, height: 40 });
  });

  it.each(handles)('resizes %s and preserves its opposite anchor', handle => {
    const cropper = new CropperController(image, { rect: initial, minSize: 20 });
    const { x, y } = directions(handle);
    cropper.resizeByHandle(handle, x * 14, y * 10);
    const { rect } = cropper.getState();
    expect(rect.width).toBe(initial.width + Math.abs(x) * 14);
    expect(rect.height).toBe(initial.height + Math.abs(y) * 10);
    expect(anchor(rect, handle)).toEqual(anchor(initial, handle));
    cropper.resizeByHandle(handle, -x * 1e4, -y * 1e4);
    const shrunk = cropper.getState().rect;
    expect(shrunk.width).toBe(x === 0 ? initial.width : 20);
    expect(shrunk.height).toBe(y === 0 ? initial.height : 20);
    expect(anchor(shrunk, handle)).toEqual(anchor(initial, handle));
  });

  it.each(handles)('clamps %s against a rotated image with and without a fixed ratio', handle => {
    for (const aspectRatio of [null, 1.6]) {
      const cropper = new CropperController(image, { rect: initial, aspectRatio, rotation: 29, minSize: 15 });
      const fixed = anchor(cropper.getState().rect, handle);
      const { x, y } = directions(handle);
      cropper.resizeByHandle(handle, x * 1e4, y * 1e4);
      const { rect, rotation } = cropper.getState();
      expect(anchor(rect, handle).x).toBeCloseTo(fixed.x, 10);
      expect(anchor(rect, handle).y).toBeCloseTo(fixed.y, 10);
      expect(isRectInsideRotatedImage(rect, image, rotation)).toBe(true);
      if (aspectRatio) expect(rect.width / rect.height).toBeCloseTo(aspectRatio);
      cropper.resizeByHandle(handle, -x * 1e4, -y * 1e4);
      const small = cropper.getState().rect;
      expect(small.width).toBeGreaterThanOrEqual(15 - 1e-10);
      expect(small.height).toBeGreaterThanOrEqual(15 - 1e-10);
      expect(isRectInsideRotatedImage(small, image, rotation)).toBe(true);
      if (aspectRatio) expect(small.width / small.height).toBeCloseTo(aspectRatio);
    }
  });

  it('continues shrinking the other dimension when growth hits a boundary', () => {
    const cropper = new CropperController({ width: 100, height: 100 });
    cropper.resizeByHandle('se', 100, -20);
    expect(cropper.getState().rect).toEqual({ x: 0, y: 0, width: 100, height: 80 });
  });

  it('enforces feasible minimums when setting an oversized rectangle', () => {
    const cropper = new CropperController(image, { minSize: { width: 30, height: 25 } });
    cropper.setRect({ x: -100, y: 70, width: 1e5, height: 5 });
    expect(cropper.getState().rect).toEqual({ x: 0, y: 60, width: 240, height: 25 });
  });

  it('keeps a finite selection when an extreme aspect ratio makes the minimum impossible', () => {
    const cropper = new CropperController(image, { rect: initial, minSize: 20, aspectRatio: 1e308 });
    const { rect } = cropper.getState();
    expect(rect.width).toBeCloseTo(image.width);
    expect(rect.height).toBeGreaterThan(0);
    expect(isRectInsideRotatedImage(rect, image, 0)).toBe(true);
    cropper.resizeByHandle('se', 1e308, 1e308);
    expect(isRectInsideRotatedImage(cropper.getState().rect, image, 0)).toBe(true);
  });

  it('keeps a selection inside after movement, rotation, and changing image size', () => {
    const cropper = new CropperController(image, { rect: initial });
    cropper.setRotation(390);
    cropper.rotateBy(-10);
    expect(cropper.getState().rotation).toBe(20);
    const before = cropper.getState().rect;
    cropper.moveBy(1000, -1000);
    expect(cropper.getState().rect.width).toBeCloseTo(before.width);
    expect(isRectInsideRotatedImage(cropper.getState().rect, image, 20)).toBe(true);
    cropper.setAspectRatio(2);
    expect(cropper.getState().rect.width / cropper.getState().rect.height).toBeCloseTo(2);
    const size = { width: 12, height: 9 };
    cropper.setImageSize(size);
    expect(cropper.getImageSize()).toEqual(size);
    expect(isRectInsideRotatedImage(cropper.getState().rect, size, 20)).toBe(true);
    cropper.setAspectRatio(null);
    expect(cropper.getState().aspectRatio).toBeNull();
  });

  it('keeps flips non-destructive and resets to its initial settings', () => {
    const cropper = new CropperController(image, { rect: initial, flipY: true });
    const listener = vi.fn(state => { state.rect.width = 0; });
    const off = cropper.subscribe(listener);
    cropper.toggleFlipX();
    cropper.toggleFlipY();
    expect(cropper.getState()).toEqual({ rect: initial, aspectRatio: null, rotation: 0, flipX: true, flipY: false });
    cropper.setFlip(true, false);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    cropper.reset();
    expect(cropper.getState()).toEqual({ rect: initial, aspectRatio: null, rotation: 0, flipX: false, flipY: true });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid sizes and keeps the previous state', () => {
    const cropper = new CropperController(image);
    const before = cropper.getState();
    expect(() => cropper.setImageSize({ width: 0, height: 10 })).toThrow(RangeError);
    expect(() => cropper.setAspectRatio(Infinity)).toThrow(RangeError);
    expect(() => cropper.setRect({ x: 0, y: 0, width: -1, height: 1 })).toThrow(RangeError);
    expect(cropper.getImageSize()).toEqual(image);
    expect(cropper.getState()).toEqual(before);
  });

  it('permits minSize: 0 in constructor', () => {
    const cropper = new CropperController(image, { minSize: 0 });
    expect(cropper.getState().rect.width).toBeGreaterThan(0);
    expect(cropper.getState().rect.height).toBeGreaterThan(0);
  });

  it('setRect permits 0 width/height and negative x/y', () => {
    const cropper = new CropperController(image, { minSize: 0 });
    // 0 width and height
    cropper.setRect({ x: 0, y: 0, width: 0, height: 0 });
    expect(cropper.getState().rect).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    // negative x and y are permitted and clamped inside image bounds
    cropper.setRect({ x: -5, y: -10, width: 100, height: 100 });
    expect(cropper.getState().rect).toEqual({ x: 0, y: 0, width: 100, height: 100 });
  });

  it('rejects invalid runtime handles and non-finite deltas, and snapshots listeners safely', () => {
    const cropper = new CropperController(image, { rect: initial });
    expect(() => cropper.resizeByHandle('invalid' as CropHandle, 10, 10)).toThrow(RangeError);
    expect(() => cropper.moveBy(NaN, 0)).toThrow(RangeError);

    const second = vi.fn();
    let offSecond = () => {};
    cropper.subscribe(() => { offSecond(); });
    offSecond = cropper.subscribe(second);
    cropper.toggleFlipX();
    expect(second).not.toHaveBeenCalled();
  });

  it('never delivers stale state after a re-entrant update', () => {
    const cropper = new CropperController(image, { rect: initial });
    const second = vi.fn();
    cropper.subscribe(state => { if (!state.flipY) cropper.toggleFlipY(); });
    cropper.subscribe(second);
    cropper.toggleFlipX();
    expect(second.mock.calls).toEqual([[cropper.getState()]]);
    expect(cropper.getState()).toMatchObject({ flipX: true, flipY: true });
  });
});
