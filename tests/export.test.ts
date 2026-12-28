import { afterEach, describe, expect, it, vi } from 'vitest';
import { cropToBlob, cropToCanvas, cropToDataURL } from '../src';

const source = { width: 100, height: 60 } as HTMLCanvasElement;
const state = { rect: { x: 3, y: 7, width: 20, height: 10 }, rotation: 90, flipX: true, flipY: false };

function target() {
  const calls: unknown[][] = [];
  const record = (method: string) => (...args: unknown[]) => { calls.push([method, ...args]); };
  return {
    calls,
    width: 0,
    height: 0,
    getContext: vi.fn(() => ({
      scale: record('scale'), translate: record('translate'), rotate: record('rotate'),
      drawImage: record('drawImage'),
    })),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('crop export', () => {
  it('performs the exact transform sequence and leaves the source untouched', () => {
    const output = target();
    const canvas = output as unknown as HTMLCanvasElement;
    expect(cropToCanvas(source, state, { canvas, scale: 2 })).toBe(canvas);
    expect([canvas.width, canvas.height]).toEqual([40, 20]);
    expect(output.getContext).toHaveBeenCalledWith('2d');
    expect(output.calls).toEqual([
      ['scale', 2, 2],
      ['translate', -3, -7],
      ['translate', 30, 50],
      ['rotate', Math.PI / 2],
      ['scale', -1, 1],
      ['drawImage', source, -50, -30, 100, 60],
    ]);
    expect(source).toEqual({ width: 100, height: 60 });
  });

  it('allocates a DOM canvas and maps the fractional crop onto rounded dimensions', () => {
    const output = target();
    const createElement = vi.fn(() => output);
    vi.stubGlobal('document', { createElement });
    const crop = { ...state, rect: { ...state.rect, width: 0.4, height: 4.4 } };
    expect(cropToCanvas(source, crop)).toBe(output);
    expect(createElement).toHaveBeenCalledWith('canvas');
    expect([output.width, output.height]).toEqual([1, 4]);
    expect(output.calls[0]).toEqual(['scale', 1 / 0.4, 4 / 4.4]);
  });

  it('uses intrinsic image dimensions and honors a logical size override', () => {
    const image = { width: 30, height: 20, naturalWidth: 300, naturalHeight: 200 } as HTMLImageElement;
    const output = target();
    const canvas = output as unknown as OffscreenCanvas;
    cropToCanvas(image, state, { canvas });
    expect(output.calls.at(-1)).toEqual(['drawImage', image, -150, -100, 300, 200]);
    cropToCanvas(image, state, { canvas, imageSize: { width: 60, height: 80 } });
    expect(output.calls.at(-1)).toEqual(['drawImage', image, -30, -40, 60, 80]);
  });

  it('passes type and quality to HTML canvas encoders', async () => {
    const blob = new Blob(['hello'], { type: 'image/webp' });
    const toBlob = vi.fn((callback: BlobCallback) => callback(blob));
    const toDataURL = vi.fn(() => 'data:image/webp;base64,aGVsbG8=');
    const canvas = { ...target(), toBlob, toDataURL } as unknown as HTMLCanvasElement;
    const options = { canvas, type: 'image/webp', quality: 0.7 };
    await expect(cropToBlob(source, state, options)).resolves.toBe(blob);
    await expect(cropToDataURL(source, state, options)).resolves.toBe('data:image/webp;base64,aGVsbG8=');
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.7);
    expect(toDataURL).toHaveBeenCalledWith('image/webp', 0.7);
  });

  it('allocates an offscreen canvas and uses its encoded blob and MIME type', async () => {
    const blob = new Blob([new Uint8Array([0, 127, 128, 255])], { type: 'image/png' });
    const convertToBlob = vi.fn(async () => blob);
    const output = { ...target(), convertToBlob };
    const Offscreen = vi.fn(function () { return output; });
    vi.stubGlobal('document', undefined);
    vi.stubGlobal('OffscreenCanvas', Offscreen);
    await expect(cropToBlob(source, state)).resolves.toBe(blob);
    await expect(cropToDataURL(source, state, { type: 'image/webp', quality: 0.8 }))
      .resolves.toBe('data:image/png;base64,AH+A/w==');
    expect(Offscreen).toHaveBeenCalledWith(20, 10);
    expect(convertToBlob).toHaveBeenCalledWith({ type: 'image/png' });
    expect(convertToBlob).toHaveBeenCalledWith({ type: 'image/webp', quality: 0.8 });
  });

  it('rejects invalid dimensions, source aliasing, missing contexts and failed encodes', async () => {
    expect(() => cropToCanvas(source, state, { canvas: source })).toThrow(/different/);
    expect(() => cropToCanvas(source, state, { scale: 0 })).toThrow(RangeError);
    const noContext = { getContext: () => null } as unknown as HTMLCanvasElement;
    expect(() => cropToCanvas(source, state, { canvas: noContext })).toThrow(/2D canvas context/);
    const failed = { ...target(), toBlob: (callback: BlobCallback) => callback(null) } as unknown as HTMLCanvasElement;
    await expect(cropToBlob(source, state, { canvas: failed })).rejects.toThrow(/encoding failed/);
    await expect(cropToBlob(source, state, { quality: 1.5 })).rejects.toThrow(RangeError);
    await expect(cropToDataURL(source, state, { quality: -0.1 })).rejects.toThrow(RangeError);
    expect(() => cropToCanvas({} as HTMLCanvasElement, state)).toThrow(RangeError);

    // Reused canvas with save/restore should always restore even when drawImage throws.
    const restore = vi.fn();
    const save = vi.fn();
    const setTransform = vi.fn();
    const clearRect = vi.fn();
    const throwingCanvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        save, restore, setTransform, clearRect,
        scale: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
        drawImage: () => { throw new Error('tainted'); },
      }),
    } as unknown as HTMLCanvasElement;
    expect(() => cropToCanvas(source, state, { canvas: throwingCanvas })).toThrow(/tainted/);
    expect(save).toHaveBeenCalledTimes(1);
    expect(setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0);
    expect(clearRect).toHaveBeenCalledWith(0, 0, 20, 10);
    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('rejects dimensions of 2 ** 31 and above but allows 2 ** 31 - 1', () => {
    const canvas = target() as unknown as HTMLCanvasElement;
    const sized = (width: number, height: number) => ({ ...state, rect: { x: 0, y: 0, width, height } });
    expect(() => cropToCanvas(source, sized(2 ** 31, 1), { canvas })).toThrow(/canvas range/);
    expect(() => cropToCanvas(source, sized(1, 2 ** 31), { canvas })).toThrow(/canvas range/);
    expect(() => cropToCanvas(source, sized(2 ** 31 - 1, 1), { canvas })).not.toThrow();
  });

  it.each(['data:,', ''])('rejects the failed data URL %j', async url => {
    const canvas = { ...target(), toDataURL: () => url } as unknown as HTMLCanvasElement;
    await expect(cropToDataURL(source, state, { canvas })).rejects.toThrow('Canvas encoding failed');
  });

  it('validates rotated bounds before resizing a reused canvas', () => {
    const canvas = { ...target(), width: 123, height: 456 };
    const oversizedSource = { width: 1.5e308, height: 1.5e308 } as HTMLCanvasElement;
    expect(() => cropToCanvas(oversizedSource, { ...state, rotation: 45 }, { canvas: canvas as unknown as HTMLCanvasElement }))
      .toThrow('Dimensions overflow finite numeric bounds');
    expect([canvas.width, canvas.height]).toEqual([123, 456]);
    expect(canvas.getContext).not.toHaveBeenCalled();
  });

  it('falls back to requested MIME type when offscreen blob.type is empty', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: '' });
    const convertToBlob = vi.fn(async () => blob);
    const output = { ...target(), convertToBlob };
    vi.stubGlobal('document', undefined);
    vi.stubGlobal('OffscreenCanvas', vi.fn(function () { return output; }));
    await expect(cropToDataURL(source, state, { type: 'image/webp' }))
      .resolves.toBe('data:image/webp;base64,AQID');
  });
});
