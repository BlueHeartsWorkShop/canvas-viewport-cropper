import { centeredRect, imageCoordinates, imageFrame, rectCenter } from './geometry';
import { clampRectToRotatedImage, getMaxInscribedRect, getRotatedBounds, normalizeAngle } from './math';
import type { CropHandle, CropperOptions, CropState, Point, Rect, Size, Unsubscribe } from './types';

const directions = {
  n: { x: 0, y: -1 },
  ne: { x: 1, y: -1 },
  e: { x: 1, y: 0 },
  se: { x: 1, y: 1 },
  s: { x: 0, y: 1 },
  sw: { x: -1, y: 1 },
  w: { x: -1, y: 0 },
  nw: { x: -1, y: -1 },
} satisfies Record<CropHandle, Point>;

interface SizeConstraint {
  w: number;
  h: number;
  limit: number;
}

function fitSize(target: Size, minimum: Size, constraints: SizeConstraint[], proportional = false): Size {
  let { width, height } = target;
  if (!proportional) {
    // Each axis can independently use the space left by the other's minimum.
    for (const { w, h, limit } of constraints) {
      if (w > 0) width = Math.min(width, (limit - h * minimum.height) / w);
      if (h > 0) height = Math.min(height, (limit - w * minimum.width) / h);
    }
  }
  const dw = Math.max(0, width - minimum.width);
  const dh = Math.max(0, height - minimum.height);
  let fraction = 1;
  for (const { w, h, limit } of constraints) {
    const growth = w * dw + h * dh;
    const available = limit - w * minimum.width - h * minimum.height;
    if (growth > 0) fraction = Math.min(fraction, Math.max(0, available / growth));
  }
  return { width: minimum.width + dw * fraction, height: minimum.height + dh * fraction };
}

function checkSize(size: Size, allowZero = false): void {
  if (![size.width, size.height].every(Number.isFinite)
    || Math.min(size.width, size.height) < 0
    || (!allowZero && Math.min(size.width, size.height) === 0)) {
    throw new RangeError('Invalid dimensions');
  }
}

function checkRatio(ratio: number | null): void {
  if (ratio !== null && (!Number.isFinite(ratio) || ratio <= 0)) {
    throw new RangeError('Aspect ratio must be positive and finite');
  }
}

function checkPoint(point: Point): void {
  if (![point.x, point.y].every(Number.isFinite)) throw new RangeError('Coordinates must be finite');
}

function checkRotation(rotation: number): void {
  if (!Number.isFinite(rotation)) throw new RangeError('Rotation must be finite');
}

export class CropperController {
  readonly #minSize: Size;
  private imageSize: Size;
  private state: CropState;
  private readonly initial: CropState;
  private readonly initialRect: Rect | undefined;
  private readonly listeners = new Set<(state: CropState) => void>();
  private revision = 0;

  constructor(imageSize: Size, options: CropperOptions = {}) {
    this.imageSize = { width: imageSize.width, height: imageSize.height };
    const minimum = options.minSize ?? 1;
    this.#minSize = typeof minimum === 'number' ? { width: minimum, height: minimum } : { width: minimum.width, height: minimum.height };
    checkSize(imageSize);
    checkSize(this.#minSize, true);
    const { aspectRatio = null, rotation = 0, flipX = false, flipY = false } = options;
    checkRatio(aspectRatio);
    checkRotation(rotation);
    const angle = normalizeAngle(rotation);
    const { rect } = options;
    this.initialRect = rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    this.initial = {
      rect: this.selection(this.imageSize, angle, aspectRatio, this.initialRect),
      aspectRatio,
      rotation: angle,
      flipX,
      flipY,
    };
    this.state = this.initial;
  }

  getState(): CropState {
    return { ...this.state, rect: { ...this.state.rect } };
  }

  getImageSize(): Size {
    return { ...this.imageSize };
  }

  getRotatedBounds(): Size {
    return getRotatedBounds(this.imageSize, this.state.rotation);
  }

  setImageSize(size: Size): void {
    checkSize(size);
    if (size.width === this.imageSize.width && size.height === this.imageSize.height) return;
    const rect = this.selection(size, this.state.rotation, this.state.aspectRatio);
    this.imageSize = { width: size.width, height: size.height };
    this.update({ ...this.state, rect }, true);
  }

  setRect(rect: Rect): void {
    const { rotation, aspectRatio } = this.state;
    this.update({ ...this.state, rect: this.constrainRect(rect, rotation, aspectRatio) });
  }

  moveBy(dx: number, dy: number): void {
    checkPoint({ x: dx, y: dy });
    const { rect, rotation } = this.state;
    const moved = { ...rect, x: rect.x + dx, y: rect.y + dy };
    checkPoint(moved);
    this.update({ ...this.state, rect: clampRectToRotatedImage(moved, this.imageSize, rotation) });
  }

  resizeByHandle(handle: CropHandle, dx: number, dy: number): void {
    if (!Object.prototype.hasOwnProperty.call(directions, handle)) {
      throw new RangeError('Invalid crop handle');
    }
    checkPoint({ x: dx, y: dy });
    const { rect, rotation, aspectRatio } = this.state;
    const direction = directions[handle];
    if (direction.x * dx === 0 && direction.y * dy === 0) return;
    const center = rectCenter(rect);
    const anchor = {
      x: center.x - direction.x * rect.width / 2,
      y: center.y - direction.y * rect.height / 2,
    };
    const frame = imageFrame(this.imageSize, rotation);
    const local = imageCoordinates(anchor, frame);

    // In each image half-plane, the furthest crop corner from the anchor
    // contributes a nonnegative coefficient for each crop dimension.
    const planes = [
      { x: frame.cos, y: frame.sin, limit: this.imageSize.width / 2 - local.x },
      { x: -frame.cos, y: -frame.sin, limit: this.imageSize.width / 2 + local.x },
      { x: -frame.sin, y: frame.cos, limit: this.imageSize.height / 2 - local.y },
      { x: frame.sin, y: -frame.cos, limit: this.imageSize.height / 2 + local.y },
    ].map(({ x, y, limit }) => ({
      w: direction.x === 0 ? Math.abs(x) / 2 : Math.max(0, x * direction.x),
      h: direction.y === 0 ? Math.abs(y) / 2 : Math.max(0, y * direction.y),
      limit,
    }));

    let minWidth = Math.min(this.#minSize.width, rect.width);
    let minHeight = Math.min(this.#minSize.height, rect.height);
    let width = rect.width + direction.x * dx;
    let height = rect.height + direction.y * dy;
    if (aspectRatio !== null) {
      const maximum = getMaxInscribedRect(this.imageSize, rotation, aspectRatio);
      minWidth = Math.min(maximum.width, Math.max(minWidth, minHeight * aspectRatio));
      minHeight = minWidth / aspectRatio;
      if (direction.x === 0) {
        width = height * aspectRatio;
      } else if (direction.y !== 0) {
        // Project the dragged corner onto the aspect-ratio line.
        const unit = aspectRatio >= 1 ? 1 / aspectRatio : aspectRatio;
        width = aspectRatio >= 1
          ? (width + unit * height) / (1 + unit * unit)
          : unit * ((unit * width + height) / (1 + unit * unit));
      }
      width = Math.max(minWidth, Math.min(width, maximum.width));
      height = width / aspectRatio;
    } else {
      if (dx * direction.x === 0) minWidth = rect.width;
      if (dy * direction.y === 0) minHeight = rect.height;
    }

    ({ width, height } = fitSize({ width, height }, { width: minWidth, height: minHeight }, planes, aspectRatio !== null));
    const resized = centeredRect(
      { x: anchor.x + direction.x * width / 2, y: anchor.y + direction.y * height / 2 },
      { width, height },
    );
    this.update({ ...this.state, rect: resized });
  }

  setAspectRatio(aspectRatio: number | null): void {
    checkRatio(aspectRatio);
    if (aspectRatio === this.state.aspectRatio) return;
    const { rect, rotation } = this.state;
    this.update({
      ...this.state,
      aspectRatio,
      rect: aspectRatio === null ? rect : this.constrainRect(rect, rotation, aspectRatio),
    });
  }

  setRotation(degrees: number): void {
    checkRotation(degrees);
    const rotation = normalizeAngle(degrees);
    if (rotation === this.state.rotation) return;
    const previous = this.getRotatedBounds();
    const next = getRotatedBounds(this.imageSize, rotation);
    const { rect, aspectRatio } = this.state;
    const shifted = {
      ...rect,
      x: rect.x + (next.width - previous.width) / 2,
      y: rect.y + (next.height - previous.height) / 2,
    };
    this.update({ ...this.state, rotation, rect: this.constrainRect(shifted, rotation, aspectRatio) });
  }

  rotateBy(degrees: number): void {
    checkRotation(degrees);
    this.setRotation(this.state.rotation + normalizeAngle(degrees));
  }

  setFlip(flipX: boolean, flipY: boolean): void {
    this.update({ ...this.state, flipX, flipY });
  }

  toggleFlipX(): void {
    this.setFlip(!this.state.flipX, this.state.flipY);
  }

  toggleFlipY(): void {
    this.setFlip(this.state.flipX, !this.state.flipY);
  }

  reset(): void {
    const { rotation, aspectRatio } = this.initial;
    const rect = this.selection(this.imageSize, rotation, aspectRatio, this.initialRect);
    this.update({ ...this.initial, rect });
  }

  subscribe(listener: (state: CropState) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private selection(size: Size, rotation: number, aspectRatio: number | null, rect?: Rect): Rect {
    return this.constrainRect(rect ?? getMaxInscribedRect(size, rotation, aspectRatio), rotation, aspectRatio, size);
  }

  private constrainRect(rect: Rect, rotation: number, aspectRatio: number | null, size = this.imageSize): Rect {
    checkPoint(rect);
    checkSize(rect, true);
    let width = Math.max(rect.width, this.#minSize.width);
    let height = Math.max(rect.height, this.#minSize.height);
    if (aspectRatio !== null) {
      const maximum = getMaxInscribedRect(size, rotation, aspectRatio);
      width = Math.min(maximum.width,
        Math.max(Math.min(width, height * aspectRatio), this.#minSize.width, this.#minSize.height * aspectRatio));
      height = width / aspectRatio;
    } else {
      const center = rectCenter(rect);
      const frame = imageFrame(size, rotation);
      const minimum = clampRectToRotatedImage(centeredRect(center, this.#minSize), size, rotation);
      const a = Math.abs(frame.cos);
      const b = Math.abs(frame.sin);
      ({ width, height } = fitSize({ width, height }, minimum, [
        { w: a, h: b, limit: size.width },
        { w: b, h: a, limit: size.height },
      ]));
    }
    return clampRectToRotatedImage(centeredRect(rectCenter(rect), { width, height }), size, rotation);
  }

  private update(state: CropState, imageChanged = false): void {
    const prev = this.state;
    const { rect } = state;
    if (!imageChanged && state.rotation === prev.rotation && state.aspectRatio === prev.aspectRatio
      && state.flipX === prev.flipX && state.flipY === prev.flipY
      && rect.x === prev.rect.x && rect.y === prev.rect.y
      && rect.width === prev.rect.width && rect.height === prev.rect.height) return;
    this.state = state;
    const revision = ++this.revision;
    for (const listener of [...this.listeners]) {
      if (this.listeners.has(listener)) listener({ ...state, rect: { ...rect } });
      // A re-entrant update has already delivered newer state to everyone.
      if (revision !== this.revision) break;
    }
  }
}
