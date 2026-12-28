const WIDTH = 1200;
const HEIGHT = 800;

/** A deterministic, fully offline test card: every orientation and crop edge is identifiable. */
export function createSampleImage(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not acquire a 2D canvas context');

  drawSky(context);
  drawSun(context, 900, 205);
  drawMountains(context);
  drawGrid(context);
  drawRings(context, WIDTH / 2, HEIGHT / 2);
  drawLabels(context);
  drawCorners(context);
  return canvas;
}

function drawSky(context: CanvasRenderingContext2D): void {
  const sky = context.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, '#14284b');
  sky.addColorStop(0.45, '#356f9a');
  sky.addColorStop(0.72, '#e9a986');
  sky.addColorStop(1, '#f6d9a8');
  context.fillStyle = sky;
  context.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawSun(context: CanvasRenderingContext2D, x: number, y: number): void {
  const glow = context.createRadialGradient(x, y, 40, x, y, 210);
  glow.addColorStop(0, 'rgba(255, 224, 150, 0.85)');
  glow.addColorStop(1, 'rgba(255, 224, 150, 0)');
  context.fillStyle = glow;
  context.fillRect(x - 210, y - 210, 420, 420);
  context.fillStyle = '#ffdc80';
  context.beginPath();
  context.arc(x, y, 68, 0, 2 * Math.PI);
  context.fill();
}

function drawRidge(context: CanvasRenderingContext2D, color: string, points: [number, number][]): void {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, HEIGHT);
  for (const [x, y] of points) context.lineTo(x, y);
  context.lineTo(WIDTH, HEIGHT);
  context.closePath();
  context.fill();
}

function drawMountains(context: CanvasRenderingContext2D): void {
  drawRidge(context, '#7d86a6', [[0, 540], [150, 420], [290, 500], [470, 330], [640, 490], [820, 380], [1010, 510], [1200, 400]]);
  drawRidge(context, '#465a7a', [[0, 600], [220, 390], [400, 590], [560, 500], [760, 640], [980, 450], [1200, 610]]);
  // Snow cap on the left peak adds another cue that is not mirror-symmetric.
  context.fillStyle = '#eef2f5';
  context.beginPath();
  context.moveTo(220, 390);
  context.lineTo(270, 440);
  context.lineTo(235, 430);
  context.lineTo(210, 452);
  context.lineTo(172, 436);
  context.closePath();
  context.fill();
  drawRidge(context, '#1d3b3f', [[0, 690], [180, 630], [420, 720], [650, 660], [900, 735], [1200, 640]]);
}

function drawGrid(context: CanvasRenderingContext2D): void {
  context.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 100; x < WIDTH; x += 100) {
    context.moveTo(x + 0.5, 0);
    context.lineTo(x + 0.5, HEIGHT);
  }
  for (let y = 100; y < HEIGHT; y += 100) {
    context.moveTo(0, y + 0.5);
    context.lineTo(WIDTH, y + 0.5);
  }
  context.stroke();

  context.fillStyle = 'rgba(255, 255, 255, 0.75)';
  context.font = '600 14px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'top';
  for (let x = 200; x < WIDTH - 100; x += 100) context.fillText(String(x), x, 8);
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  for (let y = 200; y < HEIGHT - 100; y += 100) context.fillText(String(y), 8, y);
}

function drawRings(context: CanvasRenderingContext2D, x: number, y: number): void {
  context.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  context.lineWidth = 2;
  for (const radius of [50, 100, 200, 300]) {
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(x - 330, y);
  context.lineTo(x + 330, y);
  context.moveTo(x, y - 330);
  context.lineTo(x, y + 330);
  context.stroke();
}

function drawLabels(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  context.beginPath();
  context.moveTo(600, 30);
  context.lineTo(628, 68);
  context.lineTo(611, 68);
  context.lineTo(611, 94);
  context.lineTo(589, 94);
  context.lineTo(589, 68);
  context.lineTo(572, 68);
  context.closePath();
  context.fill();
  context.font = '800 24px system-ui, sans-serif';
  context.fillText('TOP', 600, 116);

  context.font = '800 36px system-ui, sans-serif';
  context.fillText('CROP STUDIO →', 600, 745);
  context.font = '600 18px system-ui, sans-serif';
  context.fillText('1200 × 800', 600, 778);
}

function drawCorners(context: CanvasRenderingContext2D): void {
  const corners = [
    { label: 'TL', color: '#e5484d', x: 0, y: 0, dx: 1, dy: 1 },
    { label: 'TR', color: '#f5a524', x: WIDTH, y: 0, dx: -1, dy: 1 },
    { label: 'BL', color: '#30a46c', x: 0, y: HEIGHT, dx: 1, dy: -1 },
    { label: 'BR', color: '#8e4ec6', x: WIDTH, y: HEIGHT, dx: -1, dy: -1 },
  ];
  context.font = '800 34px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const { label, color, x, y, dx, dy } of corners) {
    context.fillStyle = color;
    context.fillRect(x, y, dx * 130, dy * 18);
    context.fillRect(x, y, dx * 18, dy * 130);
    context.fillRect(x + dx * 30, y + dy * 30, dx * 70, dy * 52);
    context.fillStyle = '#fff';
    context.fillText(label, x + dx * 65, y + dy * 56);
  }
}
