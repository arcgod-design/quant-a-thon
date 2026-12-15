export function canvasContext(canvas) {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(10, Math.round(rect.width));
  const height = Math.max(10, Math.round(rect.height));
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height };
}

export function drawBloch(canvas, vector, colors) {
  const { ctx, width, height } = canvasContext(canvas);
  const cx = width / 2, cy = height / 2 + 4, radius = Math.min(width, height) * 0.34;
  const yaw = -0.65, pitch = 0.42;
  const project = ({ x, y, z }) => {
    const px = Math.cos(yaw) * x - Math.sin(yaw) * y;
    const py = Math.sin(yaw) * x + Math.cos(yaw) * y;
    const screenY = Math.cos(pitch) * py - Math.sin(pitch) * z;
    const depth = Math.sin(pitch) * py + Math.cos(pitch) * z;
    return [cx + px * radius, cy - screenY * radius, depth];
  };
  ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, width, height);
  ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = colors.surface; ctx.fill(); ctx.strokeStyle = colors.grid; ctx.lineWidth = 1.2; ctx.stroke();
  for (const plane of ['xy', 'xz', 'yz']) {
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const angle = i / 96 * Math.PI * 2, a = Math.cos(angle), b = Math.sin(angle);
      const point = plane === 'xy' ? { x: a, y: b, z: 0 } : plane === 'xz' ? { x: a, y: 0, z: b } : { x: 0, y: a, z: b };
      const [x, y] = project(point);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.globalAlpha = 0.55; ctx.strokeStyle = colors.grid; ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.font = '11px Consolas, monospace'; ctx.fillStyle = colors.text;
  for (const [label, point] of Object.entries({ x: { x: 1.17, y: 0, z: 0 }, y: { x: 0, y: 1.17, z: 0 }, z: { x: 0, y: 0, z: 1.17 } })) {
    const [x, y] = project(point); ctx.fillText(label, x - 3, y + 4);
  }
  const [ox, oy] = project({ x: 0, y: 0, z: 0 });
  const [vx, vy] = project(vector);
  const angle = Math.atan2(vy - oy, vx - ox);
  ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(vx, vy); ctx.strokeStyle = colors.accent; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(vx - 11 * Math.cos(angle - 0.45), vy - 11 * Math.sin(angle - 0.45)); ctx.lineTo(vx - 11 * Math.cos(angle + 0.45), vy - 11 * Math.sin(angle + 0.45)); ctx.closePath(); ctx.fillStyle = colors.accent; ctx.fill();
  ctx.beginPath(); ctx.arc(ox, oy, 3, 0, Math.PI * 2); ctx.fillStyle = colors.white; ctx.fill();
  const length = Math.hypot(vector.x, vector.y, vector.z);
  ctx.fillStyle = colors.text; ctx.font = '10px Consolas, monospace';
  ctx.fillText(`|r| = ${length.toFixed(3)}`, 12, height - 12);
}

export function drawBenchmarkChart(canvas, runs, summary, baselines, colors) {
  const { ctx, width, height } = canvasContext(canvas);
  const pad = { l: 48, r: 18, t: 22, b: 40 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b;
  ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, width, height);
  ctx.font = '10px Consolas, monospace'; ctx.fillStyle = colors.text; ctx.strokeStyle = colors.grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const value = i / 4, y = pad.t + (1 - value) * h;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(width - pad.r, y); ctx.stroke();
    ctx.fillText(`${value * 100}%`, 8, y + 3);
  }
  if (!runs.length) {
    ctx.fillStyle = colors.text; ctx.font = '13px Segoe UI, sans-serif';
    ctx.fillText('Choose a seed count and run the benchmark to replace a single result with a distribution.', pad.l, pad.t + h / 2);
    return;
  }
  const xFor = index => pad.l + (runs.length === 1 ? w / 2 : index / (runs.length - 1) * w);
  const yFor = accuracy => pad.t + (1 - accuracy) * h;
  const reference = (value, color, dashed = true) => {
    ctx.beginPath(); ctx.moveTo(pad.l, yFor(value)); ctx.lineTo(width - pad.r, yFor(value));
    ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.setLineDash(dashed ? [5, 4] : []); ctx.stroke(); ctx.setLineDash([]);
  };
  reference(baselines.linear, colors.coral);
  reference(baselines.rbf, colors.white);
  reference(summary.accuracyMean, colors.accent);
  runs.forEach((run, index) => {
    const x = xFor(index), y = yFor(run.testAccuracy);
    ctx.beginPath(); ctx.moveTo(x, pad.t + h); ctx.lineTo(x, y); ctx.strokeStyle = colors.grid; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = colors.accent; ctx.fill();
    if (runs.length <= 25) { ctx.fillStyle = colors.text; ctx.textAlign = 'center'; ctx.fillText(String(run.seed), x, height - 18); ctx.textAlign = 'start'; }
  });
  ctx.fillStyle = colors.text; ctx.fillText('VQC INITIALIZATION SEED', pad.l, height - 6);
}
