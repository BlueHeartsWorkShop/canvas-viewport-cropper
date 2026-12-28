# Geometry

English | [한국어](./geometry.ko.md) · [README](../README.md)

## Coordinate spaces

| Space | Origin | Units | Used by |
| --- | --- | --- | --- |
| Screen | Top-left of your canvas | CSS pixels | Pointer and wheel input |
| World | Top-left of the rotated bounding box | Image pixels | `CropState.rect` |
| Image local | Center of the image, axes rotate with it | Image pixels | Boundary math |

`ViewportController` converts between world and screen:

```text
screen = world * zoom + (x, y)
world  = (screen - (x, y)) / zoom
```

The camera has no knowledge of the cropper. Treating cropper coordinates as camera world coordinates is the recommended setup. Scale by `devicePixelRatio` only when drawing.

## Rotated bounding box

For an image `W × H` rotated by `θ` degrees (clockwise on screen, around its center), with `a = |cos θ|` and `b = |sin θ|`:

```text
Bw = a·W + b·H
Bh = b·W + a·H
```

Multiples of 90° use exact values 0 and ±1. Changing the angle changes the box and therefore moves the world origin relative to the image. `setRotation` shifts the selection by half the size change to compensate. To keep the image center still on screen as well, pan the camera:

```ts
import { CropperController, ViewportController } from 'canvas-viewport-cropper';

function rotateInPlace(cropper: CropperController, camera: ViewportController, degrees: number) {
  const before = cropper.getRotatedBounds();
  cropper.setRotation(degrees);
  const after = cropper.getRotatedBounds();
  const { zoom } = camera.getState();
  camera.panBy((before.width - after.width) * zoom / 2, (before.height - after.height) * zoom / 2);
}
```

Drawing order, matching the export: translate to `(Bw/2, Bh/2)`, rotate by `θ`, apply flip scale, draw the image centered. Flip therefore mirrors along the image's own axes.

## Boundary clamping

The crop rectangle stays axis-aligned while the image rotates. It is inside the image exactly when all four corners are.

**1. Center in image-local axes**

```text
dx = cx - Bw/2          u =  cos θ · dx + sin θ · dy
dy = cy - Bh/2          v = -sin θ · dx + cos θ · dy
```

**2. Extents of the `w × h` crop along those axes**

```text
ex = a·w + b·h
ey = b·w + a·h
```

**3. Containment**

```text
|u| + ex/2 <= W/2   and   |v| + ey/2 <= H/2
```

A tolerance of `16 · ε · max(Bw, Bh)` absorbs rounding.

**4. Clamping** (`clampRectToRotatedImage`)

```text
s  = min(1, W/ex, H/ey)                 // uniform shrink, only if needed
Lu = max(0, (W - s·ex) / 2)
Lv = max(0, (H - s·ey) / 2)
u' = clamp(u, -Lu, Lu)
v' = clamp(v, -Lv, Lv)
cx' = cos θ · u' - sin θ · v' + Bw/2
cy' = sin θ · u' + cos θ · v' + Bh/2
```

The result has size `(s·w, s·h)` centered at `(cx', cy')`. Because clamping happens in image-local axes, dragging against a tilted edge slides along it.

## Largest inscribed rectangle

`getMaxInscribedRect` returns a centered rectangle.

- **Fixed ratio:** take a unit rectangle with that ratio, compute its extents `(ex, ey)`, and scale by `min(W/ex, H/ey)`.
- **Free ratio:** maximize `w·h` subject to `a·w + b·h <= W` and `b·w + a·h <= H`. The maximum is at `(W/2a, W/2b)`, at `(H/2b, H/2a)`, or where both constraints meet; the largest feasible candidate wins. At multiples of 90° it is the whole bounding box.

## Handles and anchoring

```text
nw ── n ── ne
│           │
w           e
│           │
sw ── s ── se
```

| Handle | Fixed anchor | Uses |
| --- | --- | --- |
| Corner (`nw`, `ne`, `se`, `sw`) | Opposite corner | `dx` and `dy` |
| `e`, `w` | Midpoint of the opposite side | `dx` only |
| `n`, `s` | Midpoint of the opposite side | `dy` only |

Dragging is clamped against the image with the anchor held in place. Dragging past the anchor does not invert the rectangle.

## Aspect ratio rules

- The ratio is `width / height`.
- With a locked ratio, `e`/`w` derive height from width and `n`/`s` derive width from height; the derived dimension grows symmetrically around the anchor.
- Corner handles project the dragged point onto the ratio line, so both axes contribute.
- `setRect` and `setAspectRatio` fit the ratio *within* the requested rectangle where possible (`width = min(w, h·r)`), then apply minimum size and boundary.

## Minimum size priority

`minSize` is honored whenever it fits. When the image cannot contain it, **the image boundary wins**. During a handle drag, a rectangle already smaller than `minSize` is not forced to grow.
