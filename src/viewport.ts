import { clamp } from './math';
import type {
  FitRectOptions, NormalizedWheelEvent, PinchState, Point, Rect, Size, Unsubscribe,
  ViewportOptions, ViewportState, WheelApplyOptions, WheelLikeEvent, WheelNormalizeOptions,
} from './types';

export function normalizeWheel(event: WheelLikeEvent, options: WheelNormalizeOptions = {}): NormalizedWheelEvent {
  const lineHeight = options.lineHeight ?? 16;
  const pageHeight = options.pageHeight ?? 800;
  const zoomSensitivity = options.zoomSensitivity ?? 0.002;
  if (![event.deltaX, event.deltaY, lineHeight, pageHeight, zoomSensitivity].every(Number.isFinite)
    || lineHeight < 0 || pageHeight < 0 || zoomSensitivity < 0) {
    throw new RangeError('Wheel deltas and normalization options must be finite and nonnegative');
  }
  const unit = event.deltaMode === 1 ? lineHeight : event.deltaMode === 2 ? pageHeight : 1;
  const deltaX = event.deltaX * unit || 0;
  const deltaY = event.deltaY * unit || 0;
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) {
    throw new RangeError('Normalized wheel deltas overflow finite numeric bounds');
  }
  return {
    deltaX,
    deltaY,
    isPinch: Boolean(event.ctrlKey || event.metaKey),
    zoomFactor: Math.exp(clamp(-deltaY * zoomSensitivity, -50, 50)),
  };
}

export function computePinch(a: Point, b: Point, previous?: number | PinchState): PinchState {
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) {
    throw new RangeError('Pinch points must be finite');
  }
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  const baseline = typeof previous === 'number' ? previous : previous?.distance;
  if (baseline !== undefined && (!Number.isFinite(baseline) || baseline < 0)) {
    throw new RangeError('Previous pinch distance must be finite and nonnegative');
  }
  const scale = baseline !== undefined && baseline > 0 ? distance / baseline : 1;
  if (!Number.isFinite(distance) || !Number.isFinite(scale)) {
    throw new RangeError('Pinch distance or scale overflowed finite numeric bounds');
  }
  return {
    center: { x: a.x / 2 + b.x / 2, y: a.y / 2 + b.y / 2 },
    distance,
    scale,
  };
}

export class ViewportController {
  readonly minZoom: number;
  readonly maxZoom: number;
  private readonly initial: ViewportState;
  private state: ViewportState;
  private readonly listeners = new Set<(state: ViewportState) => void>();
  private revision = 0;

  constructor(options: ViewportOptions = {}) {
    this.minZoom = options.minZoom ?? 0.0001;
    this.maxZoom = options.maxZoom ?? 10000;
    if (!Number.isFinite(this.minZoom) || !Number.isFinite(this.maxZoom)
      || this.minZoom <= 0 || this.maxZoom < this.minZoom) {
      throw new RangeError('Expected finite zoom limits with 0 < minZoom <= maxZoom');
    }
    const { x = 0, y = 0, zoom = 1 } = options.initialState ?? {};
    if (![x, y, zoom].every(Number.isFinite)) throw new RangeError('Initial viewport must be finite');
    this.initial = { x, y, zoom: clamp(zoom, this.minZoom, this.maxZoom) };
    this.state = this.initial;
  }

  getState(): ViewportState {
    return { ...this.state };
  }

  panBy(dx: number, dy: number): void {
    this.update({ ...this.state, x: this.state.x + dx, y: this.state.y + dy });
  }

  /** Set an absolute zoom around a point in screen coordinates. */
  zoomAt(point: Point, zoom: number): void {
    if (![point.x, point.y].every(Number.isFinite) || Number.isNaN(zoom)) {
      throw new RangeError('Zoom target point must be finite and zoom must not be NaN');
    }
    const next = clamp(zoom, this.minZoom, this.maxZoom);
    if (next === this.state.zoom) return;
    const world = this.screenToWorld(point);
    this.update({ x: point.x - world.x * next, y: point.y - world.y * next, zoom: next });
  }

  zoomBy(factor: number, point: Point = { x: 0, y: 0 }): void {
    if (factor < 0 || Number.isNaN(factor)) throw new RangeError('Zoom factor must be nonnegative');
    this.zoomAt(point, this.state.zoom * factor);
  }

  applyWheel(event: WheelLikeEvent, point: Point, options: WheelApplyOptions = {}): void {
    const wheel = normalizeWheel(event, options);
    const mode = options.mode ?? 'auto';
    if (mode === 'zoom' || (mode === 'auto' && wheel.isPinch)) this.zoomBy(wheel.zoomFactor, point);
    else this.panBy(-wheel.deltaX, -wheel.deltaY);
  }

  fitRect(rect: Rect, viewport: Size, options: FitRectOptions = {}): void {
    const padding = options.padding ?? 0;
    if (![rect.x, rect.y, rect.width, rect.height, viewport.width, viewport.height, padding].every(Number.isFinite)
      || Math.min(rect.width, rect.height, viewport.width, viewport.height, padding) < 0) {
      throw new RangeError('Rectangle, viewport, and padding dimensions must be finite and nonnegative');
    }
    const scaleX = rect.width > 0 ? Math.max(0, viewport.width - 2 * padding) / rect.width : Infinity;
    const scaleY = rect.height > 0 ? Math.max(0, viewport.height - 2 * padding) / rect.height : Infinity;
    const zoom = clamp(Math.min(scaleX, scaleY), this.minZoom, this.maxZoom);
    this.update({
      x: viewport.width / 2 - (rect.x + rect.width / 2) * zoom,
      y: viewport.height / 2 - (rect.y + rect.height / 2) * zoom,
      zoom,
    });
  }

  reset(): void {
    this.update(this.initial);
  }

  screenToWorld(point: Point): Point {
    const { x, y, zoom } = this.state;
    return { x: (point.x - x) / zoom, y: (point.y - y) / zoom };
  }

  worldToScreen(point: Point): Point {
    const { x, y, zoom } = this.state;
    return { x: point.x * zoom + x, y: point.y * zoom + y };
  }

  subscribe(listener: (state: ViewportState) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private update(state: ViewportState): void {
    const { x, y, zoom } = state;
    if (![x, y, zoom].every(Number.isFinite)) throw new RangeError('Viewport state must be finite');
    if (x === this.state.x && y === this.state.y && zoom === this.state.zoom) return;
    this.state = state;
    const revision = ++this.revision;
    for (const listener of [...this.listeners]) {
      if (this.listeners.has(listener)) listener({ ...state });
      // A re-entrant update has already delivered newer state to everyone.
      if (revision !== this.revision) break;
    }
  }
}
