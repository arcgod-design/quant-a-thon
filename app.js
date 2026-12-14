import { makeDataset, VQC, ClassicalLinear, lossLandscape, plateauStudy } from './quantum.js';

const $ = (id) => document.getElementById(id);
const COLORS = { bg: '#121612', grid: '#30372f', text: '#9ca69a', accent: '#d4f37a', coral: '#ff927d', white: '#edf1e9' };
const MAX_EPOCHS = 60;
let dataset = makeDataset($('dataset').value);
let model = new VQC(Number($('depth').value));
let linear = new ClassicalLinear();
let encoding = Number($('encoding').value);
let epoch = 0;
let running = false;
let timer;
let history = [];
let classicalHistory = [];
let landscape;

function canvasContext(canvas) {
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

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function mix(a, b, t) {
  const aa = hexToRgb(a), bb = hexToRgb(b);
  return `rgb(${aa.map((v, i) => Math.round(v + (bb[i] - v) * t)).join(',')})`;
}
function pointPosition(x, width, height, pad = 26) {
  return [pad + ((x[0] + 1.5) / 3) * (width - 2 * pad), height - pad - ((x[1] + 1.5) / 3) * (height - 2 * pad)];
}
function drawAxes(ctx, width, height, pad = 26) {
  ctx.strokeStyle = COLORS.grid;
  ctx.fillStyle = COLORS.text;
  ctx.lineWidth = 1;
  ctx.font = '9px Consolas, monospace';
  ctx.beginPath(); ctx.moveTo(pad, height - pad); ctx.lineTo(width - pad + 8, height - pad); ctx.moveTo(pad, height - pad); ctx.lineTo(pad, pad - 8); ctx.stroke();
  for (const tick of [-1, 0, 1]) {
    const [x] = pointPosition([tick, tick], width, height, pad);
    const [, y] = pointPosition([tick, tick], width, height, pad);
    ctx.fillText(String(tick), x - 4, height - pad + 15);
    ctx.fillText(String(tick), 4, y + 3);
  }
  ctx.fillText('x₁', width - 18, height - 7);
  ctx.fillText('x₂', 5, 12);
}
function drawDecision(canvas, quantum = false, hero = false) {
  const { ctx, width, height } = canvasContext(canvas);
  const pad = hero ? 14 : 26;
  const columns = hero ? 48 : 58, rows = hero ? 34 : 42;
  const plotW = width - 2 * pad, plotH = height - 2 * pad;
  const cw = plotW / columns, ch = plotH / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x0 = -1.5 + (col + 0.5) / columns * 3;
      const x1 = 1.5 - (row + 0.5) / rows * 3;
      const point = { x: [x0, x1], y: 0 };
      const probability = quantum ? (model.expectation(point, encoding) + 1) / 2 : linear.evaluate([point]).probabilities[0];
      const strength = Math.min(0.82, Math.abs(probability - 0.5) * 1.45 + 0.06);
      ctx.fillStyle = mix(COLORS.bg, probability >= 0.5 ? COLORS.accent : COLORS.coral, strength);
      ctx.fillRect(pad + col * cw, pad + row * ch, cw + 0.5, ch + 0.5);
    }
  }
  if (!hero) drawAxes(ctx, width, height, pad);
  if (!quantum) {
    const [w0, w1, b] = linear.weights;
    if (Math.abs(w1) > 1e-5) {
      ctx.strokeStyle = COLORS.white; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const x0 = -1.5 + i / 40 * 3, x1 = -(w0 * x0 + b) / w1;
        const [px, py] = pointPosition([x0, x1], width, height, pad);
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  const points = hero ? dataset.train : [...dataset.train.map(p => ({ ...p, heldOut: false })), ...dataset.test.map(p => ({ ...p, heldOut: true }))];
  for (const point of points) {
    const [x, y] = pointPosition(point.x, width, height, pad);
    ctx.beginPath(); ctx.arc(x, y, hero ? 2.1 : 3.6, 0, Math.PI * 2);
    const color = point.y ? COLORS.accent : COLORS.coral;
    if (point.heldOut) { ctx.fillStyle = COLORS.bg; ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.fill(); ctx.stroke(); }
    else { ctx.fillStyle = color; ctx.fill(); if (!hero) { ctx.strokeStyle = '#101311'; ctx.lineWidth = 1; ctx.stroke(); } }
  }
}

function drawLoss() {
  const { ctx, width, height } = canvasContext($('lossChart'));
  const pad = { l: 38, r: 10, t: 8, b: 20 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b;
  const maximum = Math.max(0.2, ...history) * 1.08;
  ctx.font = '9px Consolas, monospace'; ctx.fillStyle = COLORS.text; ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = pad.t + i / 3 * h;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(width - pad.r, y); ctx.stroke();
    ctx.fillText((maximum * (1 - i / 3)).toFixed(2), 2, y + 3);
  }
  ctx.fillText('0', pad.l - 3, height - 4); ctx.fillText(String(MAX_EPOCHS), width - 20, height - 4);
  if (!history.length) return;
  ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2; ctx.beginPath();
  history.forEach((loss, i) => {
    const x = pad.l + i / MAX_EPOCHS * w, y = pad.t + (1 - loss / maximum) * h;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
  const last = history.length - 1, x = pad.l + last / MAX_EPOCHS * w, y = pad.t + (1 - history[last] / maximum) * h;
  ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fillStyle = COLORS.accent; ctx.fill();
}

function renderCircuit() {
  let content = '<style>text{font-family:Consolas,monospace;fill:#9ca69a;font-size:9px}.wire{stroke:#596257;stroke-width:1}.gate{fill:#1d221e;stroke:#d4f37a;stroke-width:1}.gateText{fill:#edf1e9;font-size:8px}.ent{stroke:#ff927d;stroke-width:1.2;fill:none}</style>';
  content += '<text x="2" y="34">q₀ |0⟩</text><text x="2" y="87">q₁ |0⟩</text><path class="wire" d="M48 30H645M48 83H645"/>';
  for (let layer = 0; layer < model.depth; layer++) {
    const x = 60 + layer * 145;
    content += `<rect class="gate" x="${x}" y="16" width="38" height="27" rx="2"/><rect class="gate" x="${x}" y="69" width="38" height="27" rx="2"/><text class="gateText" x="${x + 5}" y="33">ENC₁</text><text class="gateText" x="${x + 5}" y="86">ENC₂</text>`;
    content += `<rect class="gate" x="${x + 46}" y="16" width="38" height="27" rx="2"/><rect class="gate" x="${x + 46}" y="69" width="38" height="27" rx="2"/><text class="gateText" x="${x + 51}" y="33">RY·RZ</text><text class="gateText" x="${x + 51}" y="86">RY·RZ</text>`;
    content += `<path class="ent" d="M${x + 105} 30V83"/><circle cx="${x + 105}" cy="30" r="3" fill="#ff927d"/><circle cx="${x + 105}" cy="83" r="7" class="ent"/><path class="ent" d="M${x + 99} 83h12M${x + 105} 77v12"/><text x="${x + 30}" y="115">L${String(layer + 1).padStart(2, '0')} / RE-UPLOAD</text>`;
  }
  content += '<path d="M635 22v16M630 27h10" stroke="#d4f37a"/><text x="618" y="55">⟨Z₀⟩</text>';
  $('circuit').innerHTML = content;
}

function renderLandscape() {
  const p1 = Math.min(1, model.params.length - 1);
  landscape = lossLandscape(model, dataset.train, 0, p1, 23, encoding);
  const { ctx, width, height } = canvasContext($('landscapeCanvas'));
  const pad = { l: 46, r: 20, t: 20, b: 36 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b;
  let min = Infinity, max = -Infinity, minX = 0, minY = 0;
  landscape.z.forEach((row, j) => row.forEach((value, i) => { if (value < min) { min = value; minX = i; minY = j; } max = Math.max(max, value); }));
  const resolution = landscape.x.length, cw = w / resolution, ch = h / resolution;
  landscape.z.forEach((row, j) => row.forEach((value, i) => {
    const t = (value - min) / Math.max(1e-9, max - min);
    ctx.fillStyle = mix(COLORS.accent, '#18202a', Math.pow(t, 0.55));
    ctx.fillRect(pad.l + i * cw, pad.t + (resolution - 1 - j) * ch, cw + 0.5, ch + 0.5);
  }));
  ctx.strokeStyle = COLORS.grid; ctx.strokeRect(pad.l, pad.t, w, h);
  ctx.font = '10px Consolas, monospace'; ctx.fillStyle = COLORS.text;
  ctx.fillText('−π', pad.l, height - 12); ctx.fillText('+π', width - 35, height - 12); ctx.fillText('θ₁', width / 2, height - 12);
  ctx.fillText('+π', 15, pad.t + 8); ctx.fillText('−π', 15, height - pad.b); ctx.fillText('θ₂', 8, height / 2);
  const marker = (i, j, color, radius) => { const x = pad.l + (i + 0.5) * cw, y = pad.t + (resolution - 1 - j + 0.5) * ch; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke(); };
  marker(minX, minY, COLORS.accent, 7);
  const wrap = value => ((value + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const currentI = (wrap(model.params[0]) + Math.PI) / (2 * Math.PI) * (resolution - 1);
  const currentJ = (wrap(model.params[p1]) + Math.PI) / (2 * Math.PI) * (resolution - 1);
  marker(currentI, currentJ, COLORS.white, 5);
  $('landscapeRange').textContent = `MSE ${min.toFixed(3)}–${max.toFixed(3)} · −π to +π`;
}

function drawPlateau() {
  const results = plateauStudy();
  const { ctx, width, height } = canvasContext($('plateauChart'));
  const pad = { l: 58, r: 24, t: 28, b: 42 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b;
  const logs = results.map(r => Math.log10(Math.max(r.variance, 1e-8)));
  const low = Math.floor(Math.min(...logs)) - 0.2, high = Math.max(0, Math.ceil(Math.max(...logs)) + 0.2);
  ctx.font = '10px Consolas, monospace'; ctx.fillStyle = COLORS.text; ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + i / 4 * h;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(width - pad.r, y); ctx.stroke();
    ctx.fillText((high + (low - high) * i / 4).toFixed(1), 20, y + 3);
  }
  ctx.fillText('log₁₀ Var[∂C]', 4, 14); ctx.fillText('QUBITS', width / 2 - 20, height - 8);
  const positions = results.map((result, i) => [pad.l + i / (results.length - 1) * w, pad.t + (high - logs[i]) / (high - low) * h]);
  ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2; ctx.beginPath(); positions.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
  positions.forEach(([x, y], i) => {
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = COLORS.bg; ctx.fill(); ctx.strokeStyle = COLORS.accent; ctx.stroke();
    ctx.fillStyle = COLORS.text; ctx.textAlign = 'center'; ctx.fillText(String(results[i].qubits), x, height - 22); ctx.fillText(results[i].variance.toExponential(1), x, y - 13); ctx.textAlign = 'start';
  });
  const ratio = results[0].variance / results.at(-1).variance;
  $('plateauRatio').textContent = Number.isFinite(ratio) ? `${ratio.toFixed(1)}× ${ratio >= 1 ? 'reduction' : 'increase'}` : 'Not resolved';
}

function updateMetrics() {
  const trainMetrics = model.evaluate(dataset.train, encoding);
  const quantumTest = model.evaluate(dataset.test, encoding);
  const classicalTest = linear.evaluate(dataset.test);
  $('quantumAccuracy').textContent = `${Math.round(quantumTest.accuracy * 100)}%`;
  $('classicalAccuracy').textContent = `${Math.round(classicalTest.accuracy * 100)}%`;
  $('lossValue').textContent = trainMetrics.loss.toFixed(4);
  $('epochValue').textContent = `${String(epoch).padStart(2, '0')} / ${MAX_EPOCHS}`;
  $('heroExpectation').textContent = `${model.expectation(dataset.train[0], encoding) >= 0 ? '+' : ''}${model.expectation(dataset.train[0], encoding).toFixed(3)}`;
}
function renderAll(includeLandscape = false) {
  drawDecision($('classicalPlot'));
  drawDecision($('quantumPlot'), true);
  drawDecision($('heroCanvas'), true, true);
  drawLoss(); updateMetrics(); renderCircuit();
  if (includeLandscape) renderLandscape();
}
function setRunning(value) {
  running = value;
  $('trainBtn').textContent = running ? 'Pause training' : epoch > 0 && epoch < MAX_EPOCHS ? 'Resume training' : epoch >= MAX_EPOCHS ? 'Train again' : 'Start training';
  $('runStatus').textContent = running ? `Training · exact parameter-shift gradients · epoch ${epoch + 1}` : epoch >= MAX_EPOCHS ? 'Finished · 60 epochs · inspect the held-out score' : epoch ? `Paused at epoch ${epoch} · no parameters are changing` : 'Ready · 48 training / 24 held-out points';
}
function trainTick() {
  if (!running) return;
  const metrics = model.trainEpoch(dataset.train, Number($('learningRate').value), encoding);
  const classicalMetrics = linear.trainEpoch(dataset.train, Number($('learningRate').value));
  history.push(metrics.loss); classicalHistory.push(classicalMetrics.loss); epoch++;
  renderAll(epoch % 15 === 0 || epoch === MAX_EPOCHS);
  if (epoch >= MAX_EPOCHS) setRunning(false); else { setRunning(true); timer = setTimeout(trainTick, 85); }
}
function resetExperiment() {
  clearTimeout(timer); running = false; epoch = 0; history = []; classicalHistory = [];
  dataset = makeDataset($('dataset').value);
  model = new VQC(Number($('depth').value));
  linear = new ClassicalLinear(); encoding = Number($('encoding').value);
  history.push(model.evaluate(dataset.train, encoding).loss);
  classicalHistory.push(linear.evaluate(dataset.train).loss);
  setRunning(false); renderAll(true);
}

$('trainBtn').addEventListener('click', () => {
  if (running) { clearTimeout(timer); setRunning(false); }
  else { if (epoch >= MAX_EPOCHS) resetExperiment(); setRunning(true); trainTick(); }
});
$('resetBtn').addEventListener('click', resetExperiment);
$('dataset').addEventListener('change', resetExperiment);
for (const id of ['depth', 'encoding']) {
  $(id).addEventListener('input', () => {
    if (id === 'depth') $('depthValue').textContent = `${$(id).value} layer${$(id).value === '1' ? '' : 's'}`;
    else $('encodingValue').textContent = `${Number($(id).value).toFixed(1)}×`;
  });
  $(id).addEventListener('change', resetExperiment);
}
$('learningRate').addEventListener('input', () => { $('learningRateValue').textContent = Number($('learningRate').value).toFixed(2); });
$('landscapeBtn').addEventListener('click', renderLandscape);
$('plateauBtn').addEventListener('click', drawPlateau);
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => renderAll(false), 120); });

const demoMode = new URLSearchParams(location.search).has('demo');
if (demoMode) $('demoOverlay').hidden = false;
window.qboundary = {
  caption(chapter, text) { $('demoChapter').textContent = chapter; $('demoText').textContent = text; },
  reset: resetExperiment,
  get epoch() { return epoch; },
  get running() { return running; },
  get metrics() { return { quantum: model.evaluate(dataset.test, encoding), classical: linear.evaluate(dataset.test) }; }
};
resetExperiment();
setTimeout(drawPlateau, 30);
