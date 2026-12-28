# 기하

[English](./geometry.md) | 한국어 · [README](../README.ko.md)

## 좌표 공간

| 공간 | 원점 | 단위 | 사용처 |
| --- | --- | --- | --- |
| 화면(screen) | 캔버스의 왼쪽 위 | CSS 픽셀 | 포인터·휠 입력 |
| 월드(world) | 회전된 경계 상자의 왼쪽 위 | 이미지 픽셀 | `CropState.rect` |
| 이미지 로컬 | 이미지 중심, 축이 이미지와 함께 회전 | 이미지 픽셀 | 경계 계산 |

`ViewportController`는 월드와 화면 좌표를 변환합니다.

```text
screen = world * zoom + (x, y)
world  = (screen - (x, y)) / zoom
```

카메라는 크로퍼를 알지 못합니다. 크로퍼 좌표를 카메라의 월드 좌표로 사용하는 구성을 권장합니다. `devicePixelRatio`는 그릴 때만 곱하세요.

## 회전 경계 상자

`W × H` 이미지를 중심 기준으로 `θ`도(화면상 시계 방향) 회전하고 `a = |cos θ|`, `b = |sin θ|`라 하면:

```text
Bw = a·W + b·H
Bh = b·W + a·H
```

90°의 배수는 정확히 0과 ±1을 사용합니다. 각도가 바뀌면 상자가 바뀌므로 이미지 대비 월드 원점도 이동합니다. `setRotation`은 크기 변화의 절반만큼 선택 영역을 옮겨 보정합니다. 화면에서도 이미지 중심을 고정하려면 카메라를 팬하세요.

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

내보내기와 동일한 그리기 순서: `(Bw/2, Bh/2)`로 이동 → `θ` 회전 → 반전 scale → 이미지를 중앙 정렬해 그리기. 따라서 반전은 이미지 자체 축을 기준으로 합니다.

## 경계 제한

이미지가 회전해도 크롭 사각형은 좌표축에 평행합니다. 네 꼭짓점이 모두 이미지 안에 있을 때에만 내부로 판정됩니다.

**1. 이미지 로컬 축에서의 중심**

```text
dx = cx - Bw/2          u =  cos θ · dx + sin θ · dy
dy = cy - Bh/2          v = -sin θ · dx + cos θ · dy
```

**2. `w × h` 크롭의 해당 축 방향 폭**

```text
ex = a·w + b·h
ey = b·w + a·h
```

**3. 포함 조건**

```text
|u| + ex/2 <= W/2   그리고   |v| + ey/2 <= H/2
```

`16 · ε · max(Bw, Bh)`의 허용 오차로 반올림 오차를 흡수합니다.

**4. 제한** (`clampRectToRotatedImage`)

```text
s  = min(1, W/ex, H/ey)                 // 필요할 때만 균일 축소
Lu = max(0, (W - s·ex) / 2)
Lv = max(0, (H - s·ey) / 2)
u' = clamp(u, -Lu, Lu)
v' = clamp(v, -Lv, Lv)
cx' = cos θ · u' - sin θ · v' + Bw/2
cy' = sin θ · u' + cos θ · v' + Bh/2
```

결과는 크기 `(s·w, s·h)`, 중심 `(cx', cy')`입니다. 제한이 이미지 로컬 축에서 이뤄지므로 기울어진 변에 대고 드래그하면 변을 따라 미끄러집니다.

## 최대 내접 사각형

`getMaxInscribedRect`는 중앙 정렬된 사각형을 반환합니다.

- **고정 비율:** 해당 비율의 단위 사각형의 `(ex, ey)`를 구해 `min(W/ex, H/ey)`배 합니다.
- **자유 비율:** `a·w + b·h <= W`, `b·w + a·h <= H` 조건에서 `w·h`를 최대화합니다. 최댓값은 `(W/2a, W/2b)`, `(H/2b, H/2a)`, 두 제약의 교점 중 하나이며 실현 가능한 후보 중 가장 큰 것을 고릅니다. 90°의 배수에서는 경계 상자 전체입니다.

## 핸들과 고정점

```text
nw ── n ── ne
│           │
w           e
│           │
sw ── s ── se
```

| 핸들 | 고정점 | 사용하는 값 |
| --- | --- | --- |
| 모서리(`nw`, `ne`, `se`, `sw`) | 반대쪽 모서리 | `dx`, `dy` |
| `e`, `w` | 반대쪽 변의 중점 | `dx`만 |
| `n`, `s` | 반대쪽 변의 중점 | `dy`만 |

고정점을 유지한 채 이미지 경계 안으로 제한합니다. 고정점을 넘어 끌어도 사각형이 뒤집히지 않습니다.

## 종횡비 규칙

- 비율은 `width / height`입니다.
- 비율 고정 시 `e`/`w`는 너비에서 높이를, `n`/`s`는 높이에서 너비를 구하며, 파생된 치수는 고정점을 중심으로 대칭 확장됩니다.
- 모서리 핸들은 끌린 점을 비율 직선에 투영하므로 두 축이 모두 반영됩니다.
- `setRect`와 `setAspectRatio`는 가능하면 요청한 사각형 *안에* 비율을 맞춘 뒤(`width = min(w, h·r)`), 최소 크기와 경계를 적용합니다.

## 최소 크기 우선순위

`minSize`는 들어갈 수 있는 한 지켜집니다. 이미지가 담을 수 없으면 **이미지 경계가 우선**합니다. 핸들 드래그 중에는 이미 `minSize`보다 작은 사각형을 강제로 키우지 않습니다.
