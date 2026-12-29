import {
  CropperController, ViewportController, computePinch, cropToBlob, cropToCanvas, degToRad,
} from '../src';
import type { CropHandle, CropState, PinchState, Point, Rect, Size } from '../src';
import { createSampleImage } from './sample-image';

const HANDLE_SIZE = 10;
const PREVIEW_MAX = 640;
const FIT_PADDING = 32;

function element<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing demo element: ${selector}`);
  return found;
}

const canvas = element<HTMLCanvasElement>('#viewport-canvas');
const context = canvas.getContext('2d')!;
const preview = element<HTMLCanvasElement>('#preview-canvas');
const fileInput = element<HTMLInputElement>('#file-input');
const slider = element<HTMLInputElement>('#rotation-slider');
const rotationValue = element<HTMLOutputElement>('#rotation-value');
const zoomValue = element<HTMLOutputElement>('#zoom');
const outputSize = element<HTMLOutputElement>('#output-size');
const status = element<HTMLOutputElement>('#status');
const yamlPreview = element<HTMLElement>('#yaml-preview');
const yamlStatus = element<HTMLOutputElement>('#yaml-status');
const copyYamlButton = element<HTMLButtonElement>('#copy-yaml');
const flipXButton = element<HTMLButtonElement>('#flip-x');
const flipYButton = element<HTMLButtonElement>('#flip-y');
const ratioButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-ratio]')];

const camera = new ViewportController({ minZoom: 0.02, maxZoom: 32 });
let source: HTMLCanvasElement | HTMLImageElement;
let imageSize: Size;
let cropper: CropperController;
let unsubscribe: (() => void) | undefined;
let view: Size = { width: 0, height: 0 };
let loadToken = 0;

// Rendering ------------------------------------------------------------------

let frame = 0;
let previewDirty = true;

function requestRender(updatePreview = false) {
  previewDirty ||= updatePreview;
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    draw();
    if (previewDirty) {
      previewDirty = false;
      drawPreview();
    }
  });
}

function createChecker(): CanvasPattern {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 16;
  const paint = tile.getContext('2d')!;
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, 16, 16);
  paint.fillStyle = '#c9ccc9';
  paint.fillRect(0, 0, 8, 8);
  paint.fillRect(8, 8, 8, 8);
  return context.createPattern(tile, 'repeat')!;
}
const checker = createChecker();

function screenRect(rect: Rect): Rect {
  const { x, y } = camera.worldToScreen(rect);
  const { zoom } = camera.getState();
  return { x, y, width: rect.width * zoom, height: rect.height * zoom };
}

function handlePoints({ x, y, width, height }: Rect): [CropHandle, Point][] {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const right = x + width;
  const bottom = y + height;
  return [
    ['nw', { x, y }], ['ne', { x: right, y }], ['se', { x: right, y: bottom }], ['sw', { x, y: bottom }],
    ['n', { x: cx, y }], ['e', { x: right, y: cy }], ['s', { x: cx, y: bottom }], ['w', { x, y: cy }],
  ];
}

function draw() {
  const dpr = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(view.width * dpr);
  const pixelHeight = Math.round(view.height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, view.width, view.height);

  const { x, y, zoom } = camera.getState();
  const { rotation, flipX, flipY, rect } = cropper.getState();
  const bounds = cropper.getRotatedBounds();
  const { width, height } = imageSize;

  context.save();
  context.translate(x, y);
  context.scale(zoom, zoom);
  context.translate(bounds.width / 2, bounds.height / 2);
  context.rotate(degToRad(rotation));
  // Undo the zoom for the pattern so that checker tiles keep a constant screen size.
  checker.setTransform(new DOMMatrix().scale(1 / zoom));
  context.fillStyle = checker;
  context.fillRect(-width / 2, -height / 2, width, height);
  context.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  context.drawImage(source, -width / 2, -height / 2, width, height);
  context.restore();

  // The overlay is drawn in screen coordinates, so line and handle sizes ignore zoom.
  const crop = screenRect(rect);
  context.fillStyle = 'rgba(8, 12, 10, 0.58)';
  context.beginPath();
  context.rect(0, 0, view.width, view.height);
  context.rect(crop.x, crop.y, crop.width, crop.height);
  context.fill('evenodd');

  context.beginPath();
  for (const third of [1 / 3, 2 / 3]) {
    context.moveTo(crop.x + crop.width * third, crop.y);
    context.lineTo(crop.x + crop.width * third, crop.y + crop.height);
    context.moveTo(crop.x, crop.y + crop.height * third);
    context.lineTo(crop.x + crop.width, crop.y + crop.height * third);
  }
  context.lineWidth = 1;
  context.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  context.stroke();

  context.lineWidth = 3;
  context.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  context.strokeRect(crop.x, crop.y, crop.width, crop.height);
  context.lineWidth = 1.5;
  context.strokeStyle = '#fff';
  context.strokeRect(crop.x, crop.y, crop.width, crop.height);

  context.fillStyle = '#fff';
  context.strokeStyle = '#17211c';
  context.lineWidth = 1;
  for (const [, point] of handlePoints(crop)) {
    const left = point.x - HANDLE_SIZE / 2;
    const top = point.y - HANDLE_SIZE / 2;
    context.fillRect(left, top, HANDLE_SIZE, HANDLE_SIZE);
    context.strokeRect(left, top, HANDLE_SIZE, HANDLE_SIZE);
  }
}

function outputDimensions(rect: Rect): string {
  return `${Math.max(1, Math.round(rect.width))} × ${Math.max(1, Math.round(rect.height))}`;
}

function drawPreview() {
  const state = cropper.getState();
  const scale = Math.min(1, PREVIEW_MAX / state.rect.width, PREVIEW_MAX / state.rect.height);
  try {
    cropToCanvas(source, state, { canvas: preview, imageSize, scale });
    outputSize.textContent = `${outputDimensions(state.rect)} px`;
  } catch (error) {
    report(error, 'Preview failed.');
  }
}

/** A resolution query matches one ratio only, so re-arm it after every change. */
function watchDpr() {
  if (typeof window.matchMedia !== 'function') return;
  window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
    requestRender();
    watchDpr();
  }, { once: true });
}

// State synchronisation ------------------------------------------------------

function report(error: unknown, fallback: string) {
  status.textContent = error instanceof Error ? error.message : fallback;
}

function syncRotation(rotation: number) {
  // -180° and 180° are the same angle; do not make the thumb jump across the track.
  const shown = rotation === 180 && slider.value === '-180' ? -180 : rotation;
  slider.style.setProperty('--attr-min', slider.min);
  slider.style.setProperty('--attr-max', slider.max);
  slider.style.setProperty('--control-value', String(shown));
  slider.value = String(shown);
  rotationValue.textContent = `${shown}°`;
  slider.setAttribute('aria-valuetext', `${shown} degrees`);
}

function formatAspectRatioYaml(ratio: number | null): string | undefined {
  if (ratio === null) return undefined;
  if (Math.abs(ratio - 1) < 1e-6) return '"1:1"';
  if (Math.abs(ratio - 4 / 3) < 1e-6) return '"4:3"';
  if (Math.abs(ratio - 16 / 9) < 1e-6) return '"16:9"';
  return Number(ratio.toFixed(4)).toString();
}

function buildPresetYaml(state: CropState): string {
  const ratioLine = formatAspectRatioYaml(state.aspectRatio);
  return [
    '# yaml-language-server: $schema=https://blueheartsworkshop.github.io/canvas-viewport-cropper/schema/cropper-preset.schema.json',
    'version: 1',
    'name: studio-preset',
    'viewport:',
    '  minZoom: 0.02',
    '  maxZoom: 32',
    'fit:',
    `  padding: ${FIT_PADDING}`,
    ...(ratioLine ? [`aspectRatio: ${ratioLine}`] : []),
    'export:',
    '  format: image/png',
  ].join('\n');
}

function syncYaml(state: CropState) {
  yamlPreview.textContent = buildPresetYaml(state);
}

function syncControls(state: CropState) {
  const { rotation, aspectRatio, flipX, flipY } = state;
  syncRotation(rotation);
  for (const button of ratioButtons) {
    const ratio = button.dataset.ratio === 'free' ? null : Number(button.dataset.ratio);
    button.setAttribute('aria-pressed', String(ratio === aspectRatio));
  }
  flipXButton.setAttribute('aria-pressed', String(flipX));
  flipYButton.setAttribute('aria-pressed', String(flipY));
  syncYaml(state);
}

function syncZoom() {
  zoomValue.textContent = `${Math.round(camera.getState().zoom * 100)}%`;
}

function fit() {
  if (view.width === 0 || view.height === 0) return;
  camera.fitRect({ x: 0, y: 0, ...cropper.getRotatedBounds() }, view, {
    padding: Math.min(FIT_PADDING, view.width / 10, view.height / 10),
  });
}

function setRotation(degrees: number) {
  const before = cropper.getRotatedBounds();
  cropper.setRotation(degrees);
  const after = cropper.getRotatedBounds();
  const { zoom } = camera.getState();
  // Keep the image center fixed on screen while its bounding box changes.
  camera.panBy((before.width - after.width) * zoom / 2, (before.height - after.height) * zoom / 2);
}

function setSource(next: HTMLCanvasElement | HTMLImageElement) {
  const size = next instanceof HTMLImageElement
    ? { width: next.naturalWidth, height: next.naturalHeight }
    : { width: next.width, height: next.height };
  const nextCropper = new CropperController(size, {
    minSize: Math.min(16, size.width, size.height),
    rect: { x: size.width * 0.1, y: size.height * 0.1, width: size.width * 0.8, height: size.height * 0.8 },
  });
  endGestures();
  unsubscribe?.();
  source = next;
  imageSize = size;
  cropper = nextCropper;
  unsubscribe = cropper.subscribe(state => {
    syncControls(state);
    status.textContent = '';
    requestRender(true);
  });
  slider.value = '0';
  syncControls(cropper.getState());
  status.textContent = '';
  fit();
  requestRender(true);
}

// Pointer, touch and wheel ---------------------------------------------------

type Target = CropHandle | 'move' | 'pan';
interface Drag {
  id: number;
  target: Target;
  last: Point;
  start: Point;
  rect: Rect;
}

const cursors: Record<Target, string> = {
  n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize',
  nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize',
  move: 'move', pan: 'grab',
};
const pointers = new Map<number, Point>();
let drag: Drag | undefined;
let pinch: PinchState | undefined;

function pointerPosition(event: MouseEvent): Point {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: event.clientX - bounds.left - canvas.clientLeft,
    y: event.clientY - bounds.top - canvas.clientTop,
  };
}

function hitTest(point: Point, pointerType: string): Target {
  const crop = screenRect(cropper.getState().rect);
  let nearest: CropHandle | undefined;
  let distance = Infinity;
  const reach = pointerType === 'touch' ? 22 : HANDLE_SIZE;
  const inside = point.x >= crop.x && point.x <= crop.x + crop.width
    && point.y >= crop.y && point.y <= crop.y + crop.height;
  // Inside the box, shrink the handles so small crops keep a central area for moving.
  const reachX = inside ? Math.min(reach, crop.width / 4) : reach;
  const reachY = inside ? Math.min(reach, crop.height / 4) : reach;
  for (const [handle, position] of handlePoints(crop)) {
    const dx = Math.abs(point.x - position.x);
    const dy = Math.abs(point.y - position.y);
    if (dx <= reachX && dy <= reachY && Math.hypot(dx, dy) < distance) {
      nearest = handle;
      distance = Math.hypot(dx, dy);
    }
  }
  return nearest ?? (inside ? 'move' : 'pan');
}

function startDrag(id: number, point: Point, target: Target) {
  drag = { id, target, last: point, start: camera.screenToWorld(point), rect: cropper.getState().rect };
  canvas.style.cursor = target === 'pan' ? 'grabbing' : cursors[target];
}

function endGestures() {
  drag = undefined;
  pinch = undefined;
  pointers.clear();
  canvas.style.cursor = 'grab';
}

function currentPinch(previous?: PinchState): PinchState | undefined {
  const [a, b] = [...pointers.values()];
  return a && b ? computePinch(a, b, previous) : undefined;
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || pointers.size >= 2) return;
  const point = pointerPosition(event);
  pointers.set(event.pointerId, point);
  canvas.setPointerCapture(event.pointerId);
  if (pointers.size === 1) {
    startDrag(event.pointerId, point, hitTest(point, event.pointerType));
    return;
  }
  // A second finger turns the gesture into a pinch: undo any accidental crop edit.
  if (drag && drag.target !== 'pan') cropper.setRect(drag.rect);
  drag = undefined;
  pinch = currentPinch();
});

canvas.addEventListener('pointermove', event => {
  const point = pointerPosition(event);
  if (!pointers.has(event.pointerId)) {
    if (pointers.size === 0) canvas.style.cursor = cursors[hitTest(point, event.pointerType)];
    return;
  }
  pointers.set(event.pointerId, point);
  if (pinch) {
    const next = currentPinch(pinch);
    if (!next) return;
    camera.panBy(next.center.x - pinch.center.x, next.center.y - pinch.center.y);
    if (next.scale > 0) camera.zoomBy(next.scale, next.center);
    pinch = next;
    return;
  }
  if (!drag || drag.id !== event.pointerId) return;
  if (drag.target === 'pan') {
    camera.panBy(point.x - drag.last.x, point.y - drag.last.y);
  } else {
    // Apply the total offset to the starting rect, so clamping never accumulates drift.
    const world = camera.screenToWorld(point);
    const dx = world.x - drag.start.x;
    const dy = world.y - drag.start.y;
    if (drag.target === 'move') {
      cropper.setRect({ ...drag.rect, x: drag.rect.x + dx, y: drag.rect.y + dy });
    } else {
      cropper.setRect(drag.rect);
      cropper.resizeByHandle(drag.target, dx, dy);
    }
  }
  drag.last = point;
});

function release(event: PointerEvent) {
  if (!pointers.delete(event.pointerId)) return;
  if (pinch) {
    pinch = undefined;
    const remaining = [...pointers][0];
    if (remaining) startDrag(remaining[0], remaining[1], 'pan');
  } else if (drag?.id === event.pointerId) {
    drag = undefined;
  }
  if (pointers.size === 0) canvas.style.cursor = cursors[hitTest(pointerPosition(event), event.pointerType)];
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('lostpointercapture', release);

canvas.addEventListener('wheel', event => {
  event.preventDefault();
  // Trackpad pinches arrive as small Ctrl+wheel pixel deltas and need a stronger response:
  // 0.01 per pixel up to 20px, then the default 0.002, so the zoom curve stays continuous.
  const delta = Math.abs(event.deltaY);
  const boost = event.ctrlKey && event.deltaMode === 0 && delta > 0;
  camera.applyWheel(event, pointerPosition(event), {
    mode: 'auto',
    ...(boost ? { zoomSensitivity: 0.002 + 0.008 * Math.min(delta, 20) / delta } : {}),
  });
}, { passive: false });

// Controls -------------------------------------------------------------------

function onClick(selector: string, handler: () => void) {
  element<HTMLButtonElement>(selector).addEventListener('click', handler);
}

function zoomFromCenter(factor: number) {
  camera.zoomBy(factor, { x: view.width / 2, y: view.height / 2 });
}

function loadSample() {
  loadToken += 1;
  setSource(createSampleImage());
}

onClick('#sample', loadSample);
onClick('#zoom-in', () => zoomFromCenter(1.25));
onClick('#zoom-out', () => zoomFromCenter(0.8));
onClick('#fit', fit);
onClick('#reset', () => { cropper.reset(); fit(); });
onClick('#rotate-left', () => { cropper.rotateBy(-90); fit(); });
onClick('#rotate-right', () => { cropper.rotateBy(90); fit(); });
onClick('#flip-x', () => cropper.toggleFlipX());
onClick('#flip-y', () => cropper.toggleFlipY());
copyYamlButton.addEventListener('click', async () => {
  const text = yamlPreview.textContent ?? '';
  try {
    await navigator.clipboard.writeText(text);
    yamlStatus.textContent = 'Copied YAML preset to clipboard.';
  } catch {
    yamlStatus.textContent = 'Clipboard unavailable — select and copy from the snippet above.';
  }
});

slider.addEventListener('input', () => {
  const degrees = Number(slider.value);
  setRotation(degrees);
  // Also covers input that leaves the cropper unchanged (-180° versus 180°).
  syncRotation(cropper.getState().rotation);
});

for (const button of ratioButtons) {
  button.addEventListener('click', () => {
    const { ratio } = button.dataset;
    cropper.setAspectRatio(ratio === 'free' ? null : Number(ratio));
  });
}

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  fileInput.value = ''; // Allow choosing the same file again.
  if (!file) return;
  const token = ++loadToken;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    if (token !== loadToken) return;
    try {
      setSource(image);
      status.textContent = `Loaded ${file.name}`;
    } catch (error) {
      report(error, `Could not use ${file.name}.`);
    }
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    if (token === loadToken) status.textContent = `Could not read ${file.name} as an image.`;
  };
  status.textContent = `Loading ${file.name}…`;
  image.src = url;
});

const downloadButton = element<HTMLButtonElement>('#download');
let downloading = false;

downloadButton.addEventListener('click', async () => {
  if (downloading) return;
  downloading = true;
  downloadButton.setAttribute('aria-disabled', 'true'); // `disabled` would drop focus.
  const state = cropper.getState();
  status.textContent = 'Preparing PNG…';
  try {
    const blob = await cropToBlob(source, state, { imageSize });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'crop.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `Downloading crop.png (${outputDimensions(state.rect)} px)`;
  } catch (error) {
    report(error, 'Crop export failed.');
  } finally {
    downloading = false;
    downloadButton.removeAttribute('aria-disabled');
  }
});

/** Grow from one edge; if the image boundary blocks it, try the opposite edge, then the corners. */
function grow(handle: 'e' | 's', opposite: 'w' | 'n', step: number) {
  const horizontal = handle === 'e';
  const size = () => cropper.getState().rect[horizontal ? 'width' : 'height'];
  const before = size();
  cropper.resizeByHandle(handle, horizontal ? step : 0, horizontal ? 0 : step);
  // The tolerance ignores floating-point noise from a fully clamped resize.
  if (size() - before < 1e-6) {
    cropper.resizeByHandle(opposite, horizontal ? -step : 0, horizontal ? 0 : -step);
  }
  const { aspectRatio } = cropper.getState();
  if (aspectRatio === null) return;
  // With a locked ratio an edge grows both axes around its center; a corner may still have room.
  const dx = horizontal ? step : step * aspectRatio;
  const dy = horizontal ? step / aspectRatio : step;
  for (const [corner, sx, sy] of [['se', 1, 1], ['sw', -1, 1], ['ne', 1, -1], ['nw', -1, -1]] as const) {
    if (size() - before >= 1e-6) return;
    cropper.resizeByHandle(corner, sx * dx, sy * dy);
  }
}

canvas.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return; // Leave browser shortcuts alone.
  const step = event.shiftKey ? 10 : 1;
  switch (event.code) {
    case 'KeyD': event.preventDefault(); grow('e', 'w', step); return;
    case 'KeyA': event.preventDefault(); cropper.resizeByHandle('e', -step, 0); return;
    case 'KeyS': event.preventDefault(); grow('s', 'n', step); return;
    case 'KeyW': event.preventDefault(); cropper.resizeByHandle('s', 0, -step); return;
  }
  switch (event.key) {
    case 'ArrowLeft': event.preventDefault(); cropper.moveBy(-step, 0); break;
    case 'ArrowRight': event.preventDefault(); cropper.moveBy(step, 0); break;
    case 'ArrowUp': event.preventDefault(); cropper.moveBy(0, -step); break;
    case 'ArrowDown': event.preventDefault(); cropper.moveBy(0, step); break;
    case '+': case '=': event.preventDefault(); zoomFromCenter(1.25); break;
    case '-': event.preventDefault(); zoomFromCenter(0.8); break;
    case '0': event.preventDefault(); fit(); break;
  }
});

// Startup --------------------------------------------------------------------

camera.subscribe(() => {
  syncZoom();
  requestRender();
});
loadSample();
syncZoom();
watchDpr();

new ResizeObserver(() => {
  const previous = view;
  view = { width: canvas.clientWidth, height: canvas.clientHeight };
  if (previous.width === 0 || previous.height === 0) fit();
  else camera.panBy((view.width - previous.width) / 2, (view.height - previous.height) / 2);
  requestRender();
}).observe(canvas);
