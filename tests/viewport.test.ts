import { describe, expect, it, vi } from 'vitest';
import { computePinch, normalizeWheel, ViewportController } from '../src';

describe('wheel and pinch', () => {
  it('normalizes delta modes and both pinch modifiers', () => {
    expect(normalizeWheel({ deltaX: 2, deltaY: -3, deltaMode: 1, ctrlKey: true }, { lineHeight: 10 }))
      .toEqual({ deltaX: 20, deltaY: -30, isPinch: true, zoomFactor: Math.exp(0.06) });
    expect(normalizeWheel({ deltaX: 1, deltaY: 2, deltaMode: 2, metaKey: true }, { pageHeight: 500 }))
      .toEqual({ deltaX: 500, deltaY: 1000, isPinch: true, zoomFactor: Math.exp(-2) });
    expect(normalizeWheel({ deltaX: 5, deltaY: 0 })).toEqual({
      deltaX: 5, deltaY: 0, isPinch: false, zoomFactor: 1,
    });
  });

  it('computes center, distance and relative scale with coincident-point handling', () => {
    const first = computePinch({ x: 0, y: 0 }, { x: 3, y: 4 });
    expect(first).toEqual({ center: { x: 1.5, y: 2 }, distance: 5, scale: 1 });
    expect(computePinch({ x: 4, y: 4 }, { x: 10, y: 12 }, first))
      .toEqual({ center: { x: 7, y: 8 }, distance: 10, scale: 2 });
    expect(computePinch({ x: 1, y: 2 }, { x: 1, y: 2 }, 0).scale).toBe(1);
    expect(computePinch({ x: 1, y: 2 }, { x: 1, y: 2 }, 5).scale).toBe(0);
  });

  it('guards against numeric overflow in normalizeWheel and computePinch', () => {
    expect(() => normalizeWheel({ deltaX: 1e308, deltaY: 0, deltaMode: 2 })).toThrow(RangeError);
    expect(() => normalizeWheel({ deltaX: 0, deltaY: 1e308, deltaMode: 1 })).toThrow(RangeError);

    // Coincident extreme coordinates avoid midpoint overflow
    const pinch = computePinch({ x: 1e308, y: -1e308 }, { x: 1e308, y: -1e308 });
    expect(pinch.center).toEqual({ x: 1e308, y: -1e308 });
    expect(pinch.distance).toBe(0);
    expect(pinch.scale).toBe(1);

    // Opposite-sign extreme coordinates overflow distance/scale
    expect(() => computePinch({ x: -1e308, y: 0 }, { x: 1e308, y: 0 })).toThrow(RangeError);
    expect(() => computePinch({ x: 0, y: 0 }, { x: 1e300, y: 0 }, 1e-100)).toThrow(RangeError);
  });
});

class MockDOMSize {
  get width() { return 80; }
  get height() { return 80; }
}

class MockDOMRect {
  get x() { return 10; }
  get y() { return 20; }
  get width() { return 40; }
  get height() { return 20; }
}

class MockDOMPoint {
  constructor(private readonly px: number, private readonly py: number) {}
  get x() { return this.px; }
  get y() { return this.py; }
}

describe('ViewportController', () => {
  it('accepts objects whose properties are prototype getters', () => {
    const camera = new ViewportController();
    camera.fitRect(new MockDOMRect(), new MockDOMSize());
    expect(camera.getState()).toEqual({ x: -20, y: -20, zoom: 2 });
    const point = new MockDOMPoint(40, 40);
    camera.zoomAt(point, 4);
    expect(camera.getState()).toEqual({ x: -80, y: -80, zoom: 4 });
    expect(camera.screenToWorld(point)).toEqual({ x: 30, y: 30 });
    expect(camera.worldToScreen(new MockDOMPoint(30, 30))).toEqual({ x: 40, y: 40 });
    expect(computePinch(new MockDOMPoint(0, 0), new MockDOMPoint(3, 4)).distance).toBe(5);
  });

  it('pans freely and keeps the world coordinate under the cursor fixed at zoom limits', () => {
    const camera = new ViewportController({ minZoom: 0.5, maxZoom: 4 });
    camera.panBy(-25, 100);
    const cursor = { x: 250, y: 20 };
    const world = camera.screenToWorld(cursor);
    camera.zoomAt(cursor, 20);
    expect(camera.getState().zoom).toBe(4);
    expect(camera.worldToScreen(world)).toEqual(cursor);
    camera.zoomBy(0.01, cursor);
    expect(camera.getState().zoom).toBe(0.5);
    expect(camera.screenToWorld(cursor)).toEqual(world);
  });

  it('handles auto, pan and zoom wheel modes', () => {
    const camera = new ViewportController();
    const point = { x: 40, y: 30 };
    const wheel = { deltaX: 12, deltaY: -20 };
    camera.applyWheel(wheel, point);
    expect(camera.getState()).toEqual({ x: -12, y: 20, zoom: 1 });
    camera.applyWheel({ ...wheel, ctrlKey: true }, point, { mode: 'pan' });
    expect(camera.getState()).toEqual({ x: -24, y: 40, zoom: 1 });
    const world = camera.screenToWorld(point);
    camera.applyWheel(wheel, point, { mode: 'zoom', zoomSensitivity: 0.05 });
    expect(camera.getState().zoom).toBeCloseTo(Math.E);
    camera.applyWheel({ ...wheel, metaKey: true }, point);
    expect(camera.getState().zoom).toBeCloseTo(Math.exp(1.04));
    expect(camera.worldToScreen(world).x).toBeCloseTo(point.x);
    expect(camera.worldToScreen(world).y).toBeCloseTo(point.y);
  });

  it('fits with padding, including degenerate targets and tight viewports', () => {
    const camera = new ViewportController({ minZoom: 0.2, maxZoom: 4 });
    camera.fitRect({ x: 10, y: 20, width: 40, height: 20 }, { width: 100, height: 100 }, { padding: 10 });
    expect(camera.getState()).toEqual({ x: -10, y: -10, zoom: 2 });
    camera.fitRect({ x: 10, y: 20, width: 0, height: 0 }, { width: 100, height: 100 });
    expect(camera.getState().zoom).toBe(4);
    camera.fitRect({ x: 0, y: 0, width: 40, height: 20 }, { width: 10, height: 10 }, { padding: 10 });
    expect(camera.getState().zoom).toBe(0.2);
  });

  it('restores initial state and emits detached snapshots on changes', () => {
    const camera = new ViewportController({ initialState: { x: 5, zoom: 2 } });
    const listener = vi.fn(state => { state.x = 999; });
    const off = camera.subscribe(listener);
    camera.panBy(10, 0);
    expect(camera.getState().x).toBe(15);
    camera.panBy(0, 0);
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    camera.reset();
    expect(camera.getState()).toEqual({ x: 5, y: 0, zoom: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(() => new ViewportController({ minZoom: 0 })).toThrow(RangeError);
  });

  it('validates non-finite wheel, pinch, zoomAt, and fitRect inputs and snapshots listeners', () => {
    expect(() => normalizeWheel({ deltaX: NaN, deltaY: 0 })).toThrow(RangeError);
    expect(() => normalizeWheel({ deltaX: 0, deltaY: 1 }, { zoomSensitivity: -1 })).toThrow(RangeError);
    expect(Number.isFinite(normalizeWheel({ deltaX: 0, deltaY: -1e9 }).zoomFactor)).toBe(true);
    expect(() => computePinch({ x: NaN, y: 0 }, { x: 1, y: 1 })).toThrow(RangeError);
    expect(() => computePinch({ x: 0, y: 0 }, { x: 1, y: 1 }, -1)).toThrow(RangeError);

    const camera = new ViewportController();
    expect(() => camera.zoomAt({ x: NaN, y: 0 }, 1)).toThrow(RangeError);
    expect(() => camera.fitRect({ x: NaN, y: 0, width: 10, height: 10 }, { width: 100, height: 100 })).toThrow(RangeError);

    const second = vi.fn();
    let offSecond = () => {};
    camera.subscribe(() => { offSecond(); });
    offSecond = camera.subscribe(second);
    camera.panBy(5, 5);
    expect(second).not.toHaveBeenCalled();
  });

  it('fitRect accepts negative rect.x/rect.y and 0 viewport dimensions', () => {
    const camera = new ViewportController({ minZoom: 0.1, maxZoom: 10 });
    // Negative rect.x/rect.y are permitted (only finite check)
    camera.fitRect({ x: -10, y: -20, width: 40, height: 20 }, { width: 100, height: 100 });
    expect(camera.getState()).toEqual({ x: 25, y: 75, zoom: 2.5 });
    // 0 viewport dimensions are permitted
    camera.fitRect({ x: 0, y: 0, width: 40, height: 20 }, { width: 0, height: 0 });
    expect(camera.getState()).toEqual({ x: -2, y: -1, zoom: 0.1 });
  });

  it('zoomAt and zoomBy accept negative/zero point coordinates', () => {
    const camera = new ViewportController({ minZoom: 0.1, maxZoom: 10 });
    // zoomAt accepts negative point coordinates
    camera.zoomAt({ x: -50, y: -30 }, 2);
    expect(camera.getState().zoom).toBe(2);
    // zoomBy accepts negative point coordinates (factor must be non-negative)
    camera.zoomBy(2, { x: -10, y: 0 });
    expect(camera.getState().zoom).toBe(4);
  });

  it('never delivers stale state after a re-entrant update', () => {
    const camera = new ViewportController();
    const second = vi.fn();
    camera.subscribe(state => { if (state.y === 0) camera.panBy(0, 7); });
    camera.subscribe(second);
    camera.panBy(5, 0);
    expect(second.mock.calls).toEqual([[{ x: 5, y: 7, zoom: 1 }]]);
  });
});
