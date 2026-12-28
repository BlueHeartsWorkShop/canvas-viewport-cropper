export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Point, Size {}

export interface ViewportState extends Point {
  zoom: number;
}

export interface ViewportOptions {
  minZoom?: number;
  maxZoom?: number;
  initialState?: Partial<ViewportState>;
}

export interface FitRectOptions {
  padding?: number;
}

export interface WheelLikeEvent {
  deltaX: number;
  deltaY: number;
  deltaMode?: number;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

export interface WheelNormalizeOptions {
  lineHeight?: number;
  pageHeight?: number;
  zoomSensitivity?: number;
}

export interface NormalizedWheelEvent {
  deltaX: number;
  deltaY: number;
  isPinch: boolean;
  zoomFactor: number;
}

export interface WheelApplyOptions extends WheelNormalizeOptions {
  mode?: 'auto' | 'zoom' | 'pan';
}

export interface PinchState {
  center: Point;
  distance: number;
  scale: number;
}

export type CropHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export interface CropState {
  rect: Rect;
  aspectRatio: number | null;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
}

export interface CropperOptions {
  minSize?: number | Size;
  rect?: Rect;
  aspectRatio?: number | null;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
}

export interface CropExportOptions {
  canvas?: HTMLCanvasElement | OffscreenCanvas;
  imageSize?: Size;
  scale?: number;
  type?: string;
  quality?: number;
}

export type Unsubscribe = () => void;
