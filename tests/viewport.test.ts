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
});

describe('ViewportController', () => {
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
});
