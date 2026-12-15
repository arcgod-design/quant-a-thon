import { makeDataset, VQC, ClassicalLinear, RBFKernelClassifier, lossLandscape, plateauStudy, runBenchmark, summarizeBenchmark } from './quantum.js';
import { parseCsv, makeCustomDataset } from './data.js';
import { createExperimentSnapshot, createQiskitNotebook, serializeNotebook } from './exporters.js';
import { canvasContext, drawBloch, drawBenchmarkChart } from './visuals.js';

const $ = id => document.getElementById(id);
let COLORS = {};
let datasetName = 'moons';
let customDataset = null;
let customDatasetName = '';
let dataset = makeDataset('moons');
let model = new VQC(2, 7);
let linear = new ClassicalLinear();
let rbf = new RBFKernelClassifier().fit(dataset.train);
let encoding = 1;
let epoch = 0;
let running = false;
let timer;
let history = [];
let classicalHistory = [];
let probe = { x: [0, 0], y: 0 };
let plateauSeed = 0x5ca1e;
let benchmarkRuns = [];
let benchmarkSummary = null;
let benchmarkBaselines = null;
let benchmarking = false;
let benchmarkRunId = 0;
let toastTimer;
let activeLesson = 0;
let completedLessons = new Set();

const lessons = [
  {
    outcome: 'MENTAL MODEL / REPRESENTATION', title: 'A straight line has a hard limit.',
    body: 'Logistic regression separates raw x₁ and x₂ with one line. Curved classes need a different representation. The quantum circuit and the RBF model both transform the input before making a decision.',
    task: 'Train on Two moons for 60 epochs. Compare all three held-out scores and boundary shapes. Notice that a useful nonlinear control already exists classically.', button: 'Run the comparison',
    action() { selectBuiltIn('moons'); startTraining(); }
  },
  {
    outcome: 'MENTAL MODEL / FEATURE MAPS', title: 'Encoding changes the geometry.',
    body: 'RY rotations upload each feature. An RZ rotation driven by x₁x₂ adds an interaction, while re-uploading lets the circuit reuse the data at every depth. More depth adds parameters, not a guarantee of better generalization.',
    task: 'Use depth 3 and encoding 1.6×, then retrain. Compare the result with depth 2 and try a different initialization seed.', button: 'Try depth + encoding',
    action() { selectBuiltIn('moons'); $('depth').value = '3'; $('encoding').value = '1.6'; updateControlLabels(); resetExperiment(); startTraining(); }
  },
  {
    outcome: 'MENTAL MODEL / QUANTUM STATES', title: 'A prediction begins with amplitudes.',
    body: 'The classifier measures ⟨Z₀⟩ from a four-amplitude statevector. Reduced Bloch vectors show what each qubit looks like alone. Entanglement can shorten both vectors even though the joint state stays pure.',
    task: 'Probe several coordinates inside and outside the decision regions. Watch the joint probabilities, phases, Bloch vectors, and purities change.', button: 'Inspect a quantum state',
    action() { setProbe(0.4, 0.6); $('state').scrollIntoView({ behavior: 'smooth' }); }
  },
  {
    outcome: 'MENTAL MODEL / TRAINABILITY', title: 'Expressiveness can make learning harder.',
    body: 'A loss landscape shows local geometry. The separate random-circuit study samples how gradient variance changes with qubit count. Neither plot proves that every quantum model has a barren plateau.',
    task: 'Draw a new random sample, increase circuit depth, and inspect the error bars. Then resample the current VQC loss landscape after training.', button: 'Open trainability study',
    action() { plateauSeed++; drawPlateauStudy(); $('trainability').scrollIntoView({ behavior: 'smooth' }); }
  }
];

function refreshColors() {
  const style = getComputedStyle(document.documentElement);
  const read = name => style.getPropertyValue(name).trim();
  COLORS = {
    bg: read('--canvas-bg'), surface: read('--canvas-surface'), grid: read('--line'),
    text: read('--muted'), accent: read('--class-a'), coral: read('--class-b'),
    white: read('--text'), primary: read('--accent')
  };
}
function hexToRgb(hex) { return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16)); }
function mix(a, b, t) {
  const aa = hexToRgb(a), bb = hexToRgb(b);
  return `rgb(${aa.map((value, index) => Math.round(value + (bb[index] - value) * t)).join(',')})`;
}
function maxEpochs() { return Number($('epochTarget').value); }
function clamp(value, min = -1.5, max = 1.5) { return Math.max(min, Math.min(max, value)); }
function pointPosition(x, width, height, pad = 26) {
  return [pad + ((x[0] + 1.5) / 3) * (width - 2 * pad), height - pad - ((x[1] + 1.5) / 3) * (height - 2 * pad)];
}
function drawAxes(ctx, width, height, pad = 26) {
  ctx.strokeStyle = COLORS.grid; ctx.fillStyle = COLORS.text; ctx.lineWidth = 1; ctx.font = '9px Consolas, monospace';
  ctx.beginPath(); ctx.moveTo(pad, height - pad); ctx.lineTo(width - pad + 8, height - pad); ctx.moveTo(pad, height - pad); ctx.lineTo(pad, pad - 8); ctx.stroke();
  for (const tick of [-1, 0, 1]) {
    const [x, y] = pointPosition([tick, tick], width, height, pad);
    ctx.fillText(String(tick), x - 4, height - pad + 15); ctx.fillText(String(tick), 4, y + 3);
  }
  ctx.fillText('x₁', width - 18, height - 7); ctx.fillText('x₂', 5, 12);
}
function drawDecision(canvas, kind = 'quantum', hero = false) {
  const { ctx, width, height } = canvasContext(canvas);
  const pad = hero ? 14 : 26, columns = hero ? 48 : 52, rows = hero ? 34 : 38;
  const cw = (width - 2 * pad) / columns, ch = (height - 2 * pad) / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const point = { x: [-1.5 + (col + 0.5) / columns * 3, 1.5 - (row + 0.5) / rows * 3], y: 0 };
      let probability;
      if (kind === 'quantum') probability = (model.expectation(point, encoding) + 1) / 2;
      else if (kind === 'rbf') probability = 0.5 + 0.5 * Math.tanh(rbf.decisionFunction(point));
      else probability = linear.evaluate([point]).probabilities[0];
      const strength = Math.min(0.84, Math.abs(probability - 0.5) * 1.45 + 0.06);
      ctx.fillStyle = mix(COLORS.bg, probability >= 0.5 ? COLORS.accent : COLORS.coral, strength);
      ctx.fillRect(pad + col * cw, pad + row * ch, cw + 0.5, ch + 0.5);
    }
  }
  if (!hero) drawAxes(ctx, width, height, pad);
  if (kind === 'linear') {
    const [w0, w1, bias] = linear.weights;
    if (Math.abs(w1) > 1e-5) {
      ctx.strokeStyle = COLORS.white; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]); ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const x0 = -1.5 + i / 40 * 3, x1 = -(w0 * x0 + bias) / w1;
        const [x, y] = pointPosition([x0, x1], width, height, pad);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  const points = hero ? dataset.train : [...dataset.train.map(point => ({ ...point, heldOut: false })), ...dataset.test.map(point => ({ ...point, heldOut: true }))];
  for (const point of points) {
    const [x, y] = pointPosition(point.x, width, height, pad), color = point.y ? COLORS.accent : COLORS.coral;
    ctx.beginPath(); ctx.arc(x, y, hero ? 2 : 3.4, 0, Math.PI * 2);
    if (point.heldOut) { ctx.fillStyle = COLORS.bg; ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.fill(); ctx.stroke(); }
    else { ctx.fillStyle = color; ctx.fill(); }
  }
  if (kind === 'quantum') {
    const [x, y] = pointPosition(probe.x, width, height, pad);
    ctx.beginPath(); ctx.arc(x, y, hero ? 6 : 8, 0, Math.PI * 2); ctx.strokeStyle = COLORS.white; ctx.lineWidth = 1.2; ctx.stroke();
    if (!hero) { ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 12); ctx.lineTo(x, y + 12); ctx.stroke(); }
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
  ctx.fillText('0', pad.l - 3, height - 4); ctx.fillText(String(maxEpochs()), width - 24, height - 4);
  if (!history.length) return;
  ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2; ctx.beginPath();
  history.forEach((loss, index) => {
    const x = pad.l + index / maxEpochs() * w, y = pad.t + (1 - loss / maximum) * h;
    index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
  const index = history.length - 1, x = pad.l + index / maxEpochs() * w, y = pad.t + (1 - history[index] / maximum) * h;
  ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fillStyle = COLORS.accent; ctx.fill();
}
function renderCircuit() {
  let content = `<style>text{font-family:Consolas,monospace;fill:${COLORS.text};font-size:9px}.wire{stroke:${COLORS.grid};stroke-width:1}.gate{fill:${COLORS.surface};stroke:${COLORS.accent};stroke-width:1}.gateText{fill:${COLORS.white};font-size:8px}.ent{stroke:${COLORS.coral};stroke-width:1.2;fill:none}</style>`;
  content += '<text x="2" y="34">q₀ |0⟩</text><text x="2" y="87">q₁ |0⟩</text><path class="wire" d="M48 30H645M48 83H645"/>';
  for (let layer = 0; layer < model.depth; layer++) {
    const x = 60 + layer * 145;
    content += `<rect class="gate" x="${x}" y="16" width="38" height="27" rx="2"/><rect class="gate" x="${x}" y="69" width="38" height="27" rx="2"/><text class="gateText" x="${x + 5}" y="33">ENC₁</text><text class="gateText" x="${x + 5}" y="86">ENC₂</text>`;
    content += `<rect class="gate" x="${x + 46}" y="16" width="38" height="27" rx="2"/><rect class="gate" x="${x + 46}" y="69" width="38" height="27" rx="2"/><text class="gateText" x="${x + 51}" y="33">RY·RZ</text><text class="gateText" x="${x + 51}" y="86">RY·RZ</text>`;
    content += `<path class="ent" d="M${x + 105} 30V83"/><circle cx="${x + 105}" cy="30" r="3" fill="${COLORS.coral}"/><circle cx="${x + 105}" cy="83" r="7" class="ent"/><path class="ent" d="M${x + 99} 83h12M${x + 105} 77v12"/><text x="${x + 30}" y="115">L${String(layer + 1).padStart(2, '0')} / RE-UPLOAD</text>`;
  }
  content += `<path d="M635 22v16M630 27h10" stroke="${COLORS.accent}"/><text x="618" y="55">⟨Z₀⟩</text>`;
  $('circuit').innerHTML = content;
}
function renderLandscape() {
  const second = Math.min(1, model.params.length - 1);
  const landscape = lossLandscape(model, dataset.train, 0, second, 23, encoding);
  const { ctx, width, height } = canvasContext($('landscapeCanvas'));
  const pad = { l: 46, r: 20, t: 20, b: 36 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b;
  let min = Infinity, max = -Infinity, minX = 0, minY = 0;
  landscape.z.forEach((row, j) => row.forEach((value, i) => { if (value < min) { min = value; minX = i; minY = j; } max = Math.max(max, value); }));
  const resolution = landscape.x.length, cw = w / resolution, ch = h / resolution;
  landscape.z.forEach((row, j) => row.forEach((value, i) => {
    ctx.fillStyle = mix(COLORS.accent, COLORS.surface, Math.pow((value - min) / Math.max(1e-9, max - min), 0.55));
    ctx.fillRect(pad.l + i * cw, pad.t + (resolution - 1 - j) * ch, cw + 0.5, ch + 0.5);
  }));
  ctx.strokeStyle = COLORS.grid; ctx.strokeRect(pad.l, pad.t, w, h); ctx.font = '10px Consolas, monospace'; ctx.fillStyle = COLORS.text;
  ctx.fillText('−π', pad.l, height - 12); ctx.fillText('+π', width - 35, height - 12); ctx.fillText('θ₁', width / 2, height - 12);
  ctx.fillText('+π', 15, pad.t + 8); ctx.fillText('−π', 15, height - pad.b); ctx.fillText('θ₂', 8, height / 2);
  const marker = (i, j, color, radius) => {
    const x = pad.l + (i + 0.5) * cw, y = pad.t + (resolution - 1 - j + 0.5) * ch;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
  };
  marker(minX, minY, COLORS.accent, 7);
  const wrap = value => ((value + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  marker((wrap(model.params[0]) + Math.PI) / (2 * Math.PI) * (resolution - 1), (wrap(model.params[second]) + Math.PI) / (2 * Math.PI) * (resolution - 1), COLORS.white, 5);
  $('landscapeRange').textContent = `MSE ${min.toFixed(3)}–${max.toFixed(3)} · −π to +π`;
}
function drawPlateauStudy() {
  const samples = Number($('plateauSamples').value), depth = Number($('plateauDepth').value);
  const results = plateauStudy({ samples, depth, seed: plateauSeed });
  const { ctx, width, height } = canvasContext($('plateauChart'));
  const pad = { l: 58, r: 24, t: 28, b: 42 }, w = width - pad.l - pad.r, h = height - pad.t - pad.b;
  const logs = results.map(result => Math.log10(Math.max(result.variance, 1e-8)));
  const low = Math.floor(Math.min(...logs)) - 0.3, high = Math.max(0, Math.ceil(Math.max(...logs)) + 0.3);
  ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, width, height);
  ctx.font = '10px Consolas, monospace'; ctx.fillStyle = COLORS.text; ctx.strokeStyle = COLORS.grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + i / 4 * h;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(width - pad.r, y); ctx.stroke();
    ctx.fillText((high + (low - high) * i / 4).toFixed(1), 20, y + 3);
  }
  ctx.fillText('log₁₀ Var[∂C]', 4, 14); ctx.fillText('QUBITS', width / 2 - 20, height - 8);
  const positions = results.map((result, index) => [pad.l + index / (results.length - 1) * w, pad.t + (high - logs[index]) / (high - low) * h]);
  positions.forEach(([x, y], index) => {
    const variance = results[index].variance, error = results[index].standardError;
    const top = pad.t + (high - Math.log10(Math.max(variance + error, 1e-8))) / (high - low) * h;
    const bottom = pad.t + (high - Math.log10(Math.max(variance - error, 1e-8))) / (high - low) * h;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.moveTo(x - 5, top); ctx.lineTo(x + 5, top); ctx.moveTo(x - 5, bottom); ctx.lineTo(x + 5, bottom); ctx.strokeStyle = COLORS.coral; ctx.stroke();
  });
  ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2; ctx.beginPath(); positions.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
  positions.forEach(([x, y], index) => {
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = COLORS.bg; ctx.fill(); ctx.strokeStyle = COLORS.accent; ctx.stroke();
    ctx.fillStyle = COLORS.text; ctx.textAlign = 'center'; ctx.fillText(String(results[index].qubits), x, height - 22); ctx.fillText(results[index].variance.toExponential(1), x, y - 13); ctx.textAlign = 'start';
  });
  const ratio = results[0].variance / results.at(-1).variance;
  $('plateauRatio').textContent = Number.isFinite(ratio) ? `${ratio.toFixed(1)}× ${ratio >= 1 ? 'reduction' : 'increase'}` : 'Not resolved';
  $('plateauStudyLabel').textContent = `MONTE CARLO / ${samples} SAMPLES · SEED ${plateauSeed}`;
  $('plateauCaption').textContent = `${4 * samples} circuits / ${8 * samples} shifted evaluations · log variance ± standard error`;
}
function renderInspector() {
  const vector0 = model.bloch(probe, encoding, 0), vector1 = model.bloch(probe, encoding, 1);
  drawBloch($('bloch0'), vector0, COLORS); drawBloch($('bloch1'), vector1, COLORS);
  const format = vector => `(${vector.x.toFixed(2)}, ${vector.y.toFixed(2)}, ${vector.z.toFixed(2)})`;
  $('bloch0Coords').textContent = format(vector0); $('bloch1Coords').textContent = format(vector1);
  $('purity0').textContent = ((1 + vector0.x ** 2 + vector0.y ** 2 + vector0.z ** 2) / 2).toFixed(3);
  $('purity1').textContent = ((1 + vector1.x ** 2 + vector1.y ** 2 + vector1.z ** 2) / 2).toFixed(3);
  const expectation = model.expectation(probe, encoding);
  $('probeExpectation').textContent = `${expectation >= 0 ? '+' : ''}${expectation.toFixed(4)}`;
  $('probeClass').textContent = expectation >= 0 ? 'CLASS 1' : 'CLASS 0';
  $('heroExpectation').textContent = `${expectation >= 0 ? '+' : ''}${expectation.toFixed(3)}`;
  const state = model.state(probe, encoding), labels = ['00', '01', '10', '11'];
  $('amplitudeList').innerHTML = labels.map((label, index) => {
    const probability = state.re[index] ** 2 + state.im[index] ** 2;
    const phase = Math.atan2(state.im[index], state.re[index]) * 180 / Math.PI;
    return `<tr><td>|${label}⟩</td><td class="probability-cell">${(probability * 100).toFixed(2)}%<span class="probability-bar" style="width:${probability * 100}%"></span></td><td>${phase.toFixed(1)}°</td></tr>`;
  }).join('');
}
function setProbe(x0, x1) {
  probe = { x: [clamp(Number(x0)), clamp(Number(x1))], y: 0 };
  $('probeX').value = probe.x[0].toFixed(2); $('probeY').value = probe.x[1].toFixed(2);
  renderInspector(); drawDecision($('quantumPlot'), 'quantum'); drawDecision($('heroCanvas'), 'quantum', true);
}
function updateMetrics() {
  const quantumTest = model.evaluate(dataset.test, encoding), classicalTest = linear.evaluate(dataset.test), rbfTest = rbf.evaluate(dataset.test);
  $('quantumAccuracy').textContent = `${Math.round(quantumTest.accuracy * 100)}%`;
  $('classicalAccuracy').textContent = `${Math.round(classicalTest.accuracy * 100)}%`;
  $('rbfAccuracy').textContent = `${Math.round(rbfTest.accuracy * 100)}%`;
  $('lossValue').textContent = model.evaluate(dataset.train, encoding).loss.toFixed(4);
  $('epochValue').textContent = `${String(epoch).padStart(2, '0')} / ${maxEpochs()}`;
}
function renderAll(includeLandscape = false) {
  drawDecision($('classicalPlot'), 'linear'); drawDecision($('rbfPlot'), 'rbf'); drawDecision($('quantumPlot'), 'quantum');
  drawDecision($('heroCanvas'), 'quantum', true); drawLoss(); updateMetrics(); renderCircuit(); renderInspector();
  if (includeLandscape) renderLandscape();
}
function setRunning(value) {
  running = value;
  $('trainBtn').textContent = running ? 'Pause training' : epoch > 0 && epoch < maxEpochs() ? 'Resume training' : epoch >= maxEpochs() ? 'Train again' : 'Start training';
  $('runStatus').textContent = running ? `Training · exact parameter-shift gradients · epoch ${epoch + 1}` : epoch >= maxEpochs() ? `Finished · ${maxEpochs()} epochs · inspect held-out scores` : epoch ? `Paused at epoch ${epoch} · parameters unchanged` : `Ready · ${maxEpochs()} epochs · seed ${$('seed').value}`;
}
function pauseTraining() { clearTimeout(timer); if (running) setRunning(false); }
function trainTick() {
  if (!running) return;
  const metrics = model.trainEpoch(dataset.train, Number($('learningRate').value), encoding);
  const classicalMetrics = linear.trainEpoch(dataset.train, Number($('learningRate').value));
  history.push(metrics.loss); classicalHistory.push(classicalMetrics.loss); epoch++;
  renderAll(epoch % 15 === 0 || epoch === maxEpochs());
  if (epoch >= maxEpochs()) setRunning(false); else { setRunning(true); timer = setTimeout(trainTick, 85); }
}
function startTraining() {
  if (running) return;
  if (epoch >= maxEpochs()) resetExperiment();
  setRunning(true); trainTick();
}
function invalidateBenchmark() {
  benchmarkRunId++; benchmarking = false; benchmarkRuns = []; benchmarkSummary = null; benchmarkBaselines = null;
  $('benchmarkExportBtn').hidden = true; $('benchmarkBtn').disabled = false;
  renderBenchmarkPanel();
}
function resetExperiment() {
  pauseTraining(); epoch = 0; history = []; classicalHistory = [];
  const selected = $('dataset').value;
  if (selected === 'custom' && customDataset) { dataset = customDataset; datasetName = customDatasetName; }
  else { dataset = makeDataset(selected); datasetName = selected; }
  const seed = Math.max(1, Math.min(999, Math.round(Number($('seed').value) || 7)));
  $('seed').value = String(seed); model = new VQC(Number($('depth').value), seed); linear = new ClassicalLinear();
  encoding = Number($('encoding').value); rbf = new RBFKernelClassifier(Number($('rbfGamma').value), 0.1).fit(dataset.train);
  history.push(model.evaluate(dataset.train, encoding).loss); classicalHistory.push(linear.evaluate(dataset.train).loss);
  $('datasetMeta').textContent = selected === 'custom' ? `${datasetName} · ${dataset.train.length} train / ${dataset.test.length} test · normalized locally` : '48 train / 24 held-out points · deterministic split';
  setRunning(false); invalidateBenchmark(); renderAll(true);
}
function selectBuiltIn(kind) {
  $('dataset').value = kind; resetExperiment(); $('lab').scrollIntoView({ behavior: 'smooth' });
}
function updateControlLabels() {
  $('depthValue').textContent = `${$('depth').value} layer${$('depth').value === '1' ? '' : 's'}`;
  $('encodingValue').textContent = `${Number($('encoding').value).toFixed(1)}×`;
  $('learningRateValue').textContent = Number($('learningRate').value).toFixed(2);
  $('rbfGammaValue').textContent = Number($('rbfGamma').value).toFixed(1);
  $('plateauDepthValue').textContent = $('plateauDepth').value;
}
function notify(message, error = false) {
  clearTimeout(toastTimer); $('toast').textContent = message; $('toast').hidden = false;
  $('toast').style.background = error ? 'var(--danger)' : 'var(--text)';
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}
function showAction(message, error = false) {
  const target = error ? $('dataError') : $('actionStatus');
  $('dataError').hidden = true; $('actionStatus').hidden = true;
  target.textContent = message; target.hidden = false;
  if (!error) setTimeout(() => { target.hidden = true; }, 6000);
}
function downloadFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function currentSnapshot() {
  return createExperimentSnapshot({
    datasetName, depth: model.depth, encoding, learningRate: Number($('learningRate').value),
    seed: Number($('seed').value), gamma: rbf.gamma, model, linear, rbf,
    train: dataset.train, test: dataset.test, history: { quantum: history, linear: classicalHistory }, epoch
  });
}
async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const area = document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0'; document.body.append(area); area.select();
  const copied = document.execCommand('copy'); area.remove(); if (!copied) throw new Error('Clipboard unavailable');
}
function renderBenchmarkPanel() {
  drawBenchmarkChart($('benchmarkChart'), benchmarkRuns, benchmarkSummary, benchmarkBaselines || { linear: 0, rbf: 0 }, COLORS);
  if (!benchmarkSummary) {
    for (const id of ['benchmarkVqc', 'benchmarkLoss', 'benchmarkLinear', 'benchmarkRbf']) $(id).textContent = '—';
    $('benchmarkInterpretation').textContent = 'Run the experiment before drawing conclusions. A nonlinear classical baseline may outperform this small VQC.';
    if (!benchmarking) $('benchmarkBtn').textContent = `Run ${$('benchmarkCount').value}-seed benchmark`;
    return;
  }
  const percent = value => `${(value * 100).toFixed(1)}%`;
  $('benchmarkVqc').textContent = `${percent(benchmarkSummary.accuracyMean)} ± ${(benchmarkSummary.accuracyStd * 100).toFixed(1)} pp`;
  $('benchmarkLoss').textContent = `${benchmarkSummary.lossMean.toFixed(3)} ± ${benchmarkSummary.lossStd.toFixed(3)}`;
  $('benchmarkLinear').textContent = percent(benchmarkBaselines.linear); $('benchmarkRbf').textContent = percent(benchmarkBaselines.rbf);
  const difference = (benchmarkSummary.accuracyMean - benchmarkBaselines.rbf) * 100;
  $('benchmarkInterpretation').textContent = difference >= 0
    ? `The mean VQC score is ${difference.toFixed(1)} percentage points above RBF on this split. This single benchmark still does not establish general quantum advantage.`
    : `RBF outperforms the mean VQC by ${Math.abs(difference).toFixed(1)} percentage points on this split. That is a useful classical-control result, not a failure to hide.`;
}
async function runBenchmarkSuite() {
  if (benchmarking) return;
  pauseTraining(); invalidateBenchmark();
  const id = ++benchmarkRunId, count = Number($('benchmarkCount').value), runs = [];
  benchmarking = true; $('benchmarkBtn').disabled = true; $('benchmarkBtn').textContent = 'Benchmark running…';
  try {
    for (let index = 0; index < count; index++) {
      if (id !== benchmarkRunId) return;
      $('benchmarkStatus').textContent = `Training initialization ${index + 1} of ${count}…`;
      const options = {
        kind: $('dataset').value === 'custom' ? 'moons' : $('dataset').value,
        seedStart: index + 1, count: 1, epochs: maxEpochs(), depth: model.depth,
        encoding, learningRate: Number($('learningRate').value)
      };
      if ($('dataset').value === 'custom') { options.train = dataset.train; options.test = dataset.test; }
      runs.push(...runBenchmark(options));
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (id !== benchmarkRunId) return;
    const baseline = new ClassicalLinear();
    for (let i = 0; i < maxEpochs(); i++) baseline.trainEpoch(dataset.train, Number($('learningRate').value));
    benchmarkRuns = runs; benchmarkSummary = summarizeBenchmark(runs);
    benchmarkBaselines = { linear: baseline.evaluate(dataset.test).accuracy, rbf: rbf.evaluate(dataset.test).accuracy };
    $('benchmarkStatus').textContent = `Completed ${count} independent initializations · ${maxEpochs()} epochs each.`;
    $('benchmarkExportBtn').hidden = false; renderBenchmarkPanel();
  } catch (error) { $('benchmarkStatus').textContent = `Benchmark failed: ${error.message}`; }
  finally {
    if (id === benchmarkRunId) { benchmarking = false; $('benchmarkBtn').disabled = false; $('benchmarkBtn').textContent = `Run ${count}-seed benchmark`; }
  }
}
function renderLesson(index = activeLesson) {
  activeLesson = index;
  const lesson = lessons[index];
  document.querySelectorAll('.lesson-tab').forEach((tab, tabIndex) => {
    tab.setAttribute('aria-selected', String(tabIndex === index)); tab.tabIndex = tabIndex === index ? 0 : -1;
    tab.classList.toggle('completed', completedLessons.has(tabIndex));
  });
  $('lessonPanel').setAttribute('aria-labelledby', `lesson-tab-${index}`);
  $('lessonOutcome').textContent = lesson.outcome; $('lessonTitle').textContent = lesson.title;
  $('lessonBody').textContent = lesson.body; $('lessonTask').textContent = lesson.task; $('lessonTryBtn').textContent = lesson.button;
  $('lessonCompleteBtn').textContent = completedLessons.has(index) ? 'Mark incomplete' : 'Mark complete';
  $('lessonProgress').value = completedLessons.size; $('lessonProgressText').textContent = `${completedLessons.size} / 4`;
}
function loadLessonProgress() {
  try { completedLessons = new Set(JSON.parse(localStorage.getItem('qboundary-lessons') || '[]').filter(index => index >= 0 && index < 4)); }
  catch { completedLessons = new Set(); }
}
function applySharedConfig() {
  const params = new URLSearchParams(location.search);
  if (['moons', 'circles', 'xor'].includes(params.get('dataset'))) $('dataset').value = params.get('dataset');
  const ranges = { depth: [1, 4], encoding: [0.5, 3], learningRate: [0.02, 0.5], rbfGamma: [0.2, 8], seed: [1, 999] };
  const keys = { learningRate: 'lr', rbfGamma: 'gamma' };
  for (const [id, [min, max]] of Object.entries(ranges)) {
    const value = Number(params.get(keys[id] || id));
    if (params.has(keys[id] || id) && Number.isFinite(value)) $(id).value = String(clamp(value, min, max));
  }
  if (['60', '120', '200'].includes(params.get('epochs'))) $('epochTarget').value = params.get('epochs');
  $('seed').value = String(Math.round(Number($('seed').value)));
  $('depth').value = String(Math.round(Number($('depth').value)));
  updateControlLabels();
}

$('trainBtn').addEventListener('click', () => running ? pauseTraining() : startTraining());
$('resetBtn').addEventListener('click', resetExperiment);
$('dataset').addEventListener('change', resetExperiment);
$('epochTarget').addEventListener('change', resetExperiment);
$('seed').addEventListener('change', resetExperiment);
for (const id of ['depth', 'encoding']) {
  $(id).addEventListener('input', updateControlLabels); $(id).addEventListener('change', resetExperiment);
}
$('learningRate').addEventListener('input', () => { updateControlLabels(); invalidateBenchmark(); });
$('rbfGamma').addEventListener('input', updateControlLabels);
$('rbfGamma').addEventListener('change', () => {
  rbf = new RBFKernelClassifier(Number($('rbfGamma').value), 0.1).fit(dataset.train);
  invalidateBenchmark(); renderAll(false);
});
$('quantumPlot').addEventListener('click', event => {
  const rect = $('quantumPlot').getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top;
  setProbe((x - 26) / (rect.width - 52) * 3 - 1.5, (rect.height - 26 - y) / (rect.height - 52) * 3 - 1.5);
});
$('quantumPlot').addEventListener('keydown', event => {
  const moves = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] };
  if (event.key === 'Home') { event.preventDefault(); setProbe(0, 0); }
  else if (moves[event.key]) { event.preventDefault(); setProbe(probe.x[0] + moves[event.key][0], probe.x[1] + moves[event.key][1]); }
});
$('probeForm').addEventListener('submit', event => { event.preventDefault(); setProbe($('probeX').value, $('probeY').value); });
$('landscapeBtn').addEventListener('click', renderLandscape);
$('plateauDepth').addEventListener('input', updateControlLabels); $('plateauDepth').addEventListener('change', drawPlateauStudy);
$('plateauSamples').addEventListener('change', drawPlateauStudy);
$('plateauBtn').addEventListener('click', () => { plateauSeed = (plateauSeed + 1) >>> 0; drawPlateauStudy(); });
$('benchmarkBtn').addEventListener('click', runBenchmarkSuite);
$('benchmarkCount').addEventListener('change', invalidateBenchmark);
$('benchmarkExportBtn').addEventListener('click', () => {
  const csv = ['seed,test_accuracy,train_loss', ...benchmarkRuns.map(run => `${run.seed},${run.testAccuracy},${run.trainLoss}`)].join('\n');
  downloadFile(`qboundary-${datasetName}-benchmark.csv`, csv, 'text/csv;charset=utf-8'); notify('Benchmark runs exported as CSV.');
});
$('exportJsonBtn').addEventListener('click', () => {
  downloadFile(`qboundary-${datasetName.replace(/[^a-z0-9_-]/gi, '-')}-epoch-${epoch}.json`, JSON.stringify(currentSnapshot(), null, 2), 'application/json');
  notify('Experiment snapshot exported with parameters, data, and metrics.');
});
$('notebookBtn').addEventListener('click', () => {
  const notebook = createQiskitNotebook(currentSnapshot());
  downloadFile(`qboundary-${datasetName.replace(/[^a-z0-9_-]/gi, '-')}.ipynb`, serializeNotebook(notebook), 'application/x-ipynb+json');
  notify('Qiskit notebook downloaded. Open it in Jupyter, Kaggle, or Colab.');
});
$('shareBtn').addEventListener('click', async () => {
  if ($('dataset').value === 'custom') { notify('Custom CSV stays local. Export the experiment JSON to share its data.', true); return; }
  const url = new URL(location.href); url.search = ''; url.hash = 'lab';
  for (const [key, value] of Object.entries({ dataset: $('dataset').value, depth: model.depth, encoding, lr: $('learningRate').value, gamma: rbf.gamma, seed: $('seed').value, epochs: maxEpochs() })) url.searchParams.set(key, value);
  try { await copyText(url.href); notify('Share link copied with the current configuration.'); }
  catch { showAction(`Copy this share URL: ${url.href}`); }
});
$('importBtn').addEventListener('click', () => $('csvInput').click());
$('csvInput').addEventListener('change', async () => {
  const file = $('csvInput').files[0]; if (!file) return;
  try {
    if (file.size > 1_000_000) throw new Error('Choose a CSV smaller than 1 MB.');
    const points = parseCsv(await file.text()); customDataset = makeCustomDataset(points); customDatasetName = file.name;
    let option = $('dataset').querySelector('option[value="custom"]');
    if (!option) { option = document.createElement('option'); option.value = 'custom'; $('dataset').append(option); }
    option.textContent = `Custom: ${file.name}`; $('dataset').value = 'custom'; resetExperiment();
    showAction(`Imported ${points.length} local points · ${dataset.train.length} train / ${dataset.test.length} test · features normalized.`);
  } catch (error) { showAction(`CSV import failed: ${error.message}`, true); }
  finally { $('csvInput').value = ''; }
});
$('themeBtn').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('qboundary-theme', next); } catch {}
  $('themeBtn').textContent = next === 'light' ? 'Dark mode' : 'Light mode'; $('themeBtn').setAttribute('aria-pressed', String(next === 'light'));
  document.querySelector('meta[name="theme-color"]').content = next === 'light' ? '#f1f3ed' : '#101311';
  refreshColors(); renderAll(true); drawPlateauStudy(); renderBenchmarkPanel();
});
document.querySelectorAll('.lesson-tab').forEach((tab, index) => {
  tab.addEventListener('click', () => renderLesson(index));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 3 : (index + (event.key === 'ArrowRight' ? 1 : -1) + 4) % 4;
    renderLesson(next); $(`lesson-tab-${next}`).focus();
  });
});
$('lessonTryBtn').addEventListener('click', () => lessons[activeLesson].action());
$('lessonCompleteBtn').addEventListener('click', () => {
  completedLessons.has(activeLesson) ? completedLessons.delete(activeLesson) : completedLessons.add(activeLesson);
  try { localStorage.setItem('qboundary-lessons', JSON.stringify([...completedLessons])); } catch {}
  renderLesson(); notify(completedLessons.has(activeLesson) ? `Lesson ${activeLesson + 1} complete.` : `Lesson ${activeLesson + 1} reopened.`);
});
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { renderAll(true); drawPlateauStudy(); renderBenchmarkPanel(); }, 140);
});

refreshColors(); loadLessonProgress(); applySharedConfig();
$('themeBtn').textContent = document.documentElement.dataset.theme === 'light' ? 'Dark mode' : 'Light mode';
$('themeBtn').setAttribute('aria-pressed', String(document.documentElement.dataset.theme === 'light'));
if (new URLSearchParams(location.search).has('demo')) $('demoOverlay').hidden = false;
window.qboundary = {
  caption(chapter, text) { $('demoChapter').textContent = chapter; $('demoText').textContent = text; },
  reset: resetExperiment, setProbe,
  get epoch() { return epoch; }, get running() { return running; },
  get metrics() { return { quantum: model.evaluate(dataset.test, encoding), classical: linear.evaluate(dataset.test), rbf: rbf.evaluate(dataset.test) }; },
  get benchmarkComplete() { return Boolean(benchmarkSummary); },
  get benchmarkRuns() { return benchmarkRuns.length; },
  get plateauSeed() { return plateauSeed; },
  get snapshot() { return currentSnapshot(); }
};
renderLesson(); resetExperiment(); setTimeout(drawPlateauStudy, 30);
