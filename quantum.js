const PI = Math.PI;

function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function makeDataset(kind = 'moons', perClass = 36) {
  if (!['moons', 'circles', 'xor'].includes(kind)) throw new RangeError(`Unknown dataset: ${kind}`);
  if (!Number.isInteger(perClass) || perClass < 1) throw new RangeError('perClass must be a positive integer');

  const random = prng(0xb0 ^ perClass);
  const classes = [[], []];
  for (let y = 0; y < 2; y++) {
    for (let i = 0; i < perClass; i++) {
      let x0, x1;
      if (kind === 'moons') {
        const t = PI * (i + random()) / perClass;
        const a = y === 0 ? Math.cos(t) : 1 - Math.cos(t);
        const b = y === 0 ? Math.sin(t) : 0.5 - Math.sin(t);
        x0 = 0.85 * (a - 0.5) + 0.08 * (random() - 0.5);
        x1 = 1.15 * (b - 0.25) + 0.08 * (random() - 0.5);
      } else if (kind === 'circles') {
        const t = 2 * PI * (i + random()) / perClass;
        const r = y === 0 ? 0.42 + 0.06 * random() : 1.02 + 0.08 * random();
        x0 = r * Math.cos(t);
        x1 = r * Math.sin(t);
      } else {
        const signs = y === 0 ? [[-1, 1], [1, -1]] : [[-1, -1], [1, 1]];
        const s = signs[i % 2];
        x0 = s[0] * (0.2 + random());
        x1 = s[1] * (0.2 + random());
      }
      classes[y].push({ x: [x0, x1], y });
    }
    shuffle(classes[y], random);
  }

  const split = Math.floor(perClass * 2 / 3);
  return {
    train: [...classes[0].slice(0, split), ...classes[1].slice(0, split)],
    test: [...classes[0].slice(split), ...classes[1].slice(split)],
  };
}

function ry(state, qubit, angle) {
  const { re, im } = state;
  const stride = 1 << qubit;
  const step = stride << 1;
  const c = Math.cos(angle / 2), s = Math.sin(angle / 2);
  for (let base = 0; base < re.length; base += step) {
    for (let j = 0; j < stride; j++) {
      const i = base + j, k = i + stride;
      const ar = re[i], ai = im[i], br = re[k], bi = im[k];
      re[i] = c * ar - s * br;
      im[i] = c * ai - s * bi;
      re[k] = s * ar + c * br;
      im[k] = s * ai + c * bi;
    }
  }
}

function rz(state, qubit, angle) {
  const { re, im } = state;
  const stride = 1 << qubit;
  const step = stride << 1;
  const c = Math.cos(angle / 2), s = Math.sin(angle / 2);
  for (let base = 0; base < re.length; base += step) {
    for (let j = 0; j < stride; j++) {
      const i = base + j, k = i + stride;
      const ar = re[i], ai = im[i], br = re[k], bi = im[k];
      re[i] = c * ar + s * ai;
      im[i] = c * ai - s * ar;
      re[k] = c * br - s * bi;
      im[k] = c * bi + s * br;
    }
  }
}

function cnot(state, control, target) {
  const { re, im } = state;
  const controlBit = 1 << control, targetBit = 1 << target;
  for (let i = 0; i < re.length; i++) {
    if ((i & controlBit) && !(i & targetBit)) {
      const j = i | targetBit;
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
}

function z0(state) {
  let value = 0;
  for (let i = 0; i < state.re.length; i++) {
    const probability = state.re[i] ** 2 + state.im[i] ** 2;
    value += (i & 1) ? -probability : probability;
  }
  return value;
}

function classifierState(point, params, depth, encoding) {
  const state = { re: new Float64Array(4), im: new Float64Array(4) };
  state.re[0] = 1;
  const x0 = point.x[0], x1 = point.x[1];
  for (let layer = 0; layer < depth; layer++) {
    ry(state, 0, x0 * encoding);
    ry(state, 1, x1 * encoding);
    rz(state, 0, x0 * x1 * encoding);
    rz(state, 1, x0 * x1 * encoding);

    const p = layer * 4;
    ry(state, 0, params[p]);
    rz(state, 0, params[p + 1]);
    ry(state, 1, params[p + 2]);
    rz(state, 1, params[p + 3]);
    cnot(state, 1, 0);
    cnot(state, 0, 1);
  }
  return z0(state);
}

export class VQC {
  constructor(depth = 2, seed = 7) {
    this.depth = depth;
    this.reset(depth, seed);
  }

  reset(depth = this.depth, seed = 7) {
    if (!Number.isInteger(depth) || depth < 0) throw new RangeError('depth must be a nonnegative integer');
    this.depth = depth;
    this.params = new Float64Array(depth * 4);
    const random = prng(seed);
    for (let i = 0; i < this.params.length; i++) this.params[i] = (2 * random() - 1) * 0.6;
    return this;
  }

  expectation(point, encoding = 1) {
    return classifierState(point, this.params, this.depth, encoding);
  }

  evaluate(points, encoding = 1) {
    const expectations = new Array(points.length);
    let loss = 0, correct = 0;
    for (let i = 0; i < points.length; i++) {
      const expectation = this.expectation(points[i], encoding);
      const target = points[i].y ? 1 : -1;
      expectations[i] = expectation;
      loss += (expectation - target) ** 2;
      correct += (expectation >= 0 ? 1 : 0) === points[i].y;
    }
    const n = points.length || 1;
    return { loss: loss / n, accuracy: correct / n, expectations };
  }

  trainEpoch(points, learningRate = 0.15, encoding = 1) {
    if (!points.length || !this.params.length) return this.evaluate(points, encoding);
    const base = this.evaluate(points, encoding).expectations;
    const gradients = new Float64Array(this.params.length);
    const plus = new Array(points.length), minus = new Array(points.length);

    for (let k = 0; k < this.params.length; k++) {
      const original = this.params[k];
      this.params[k] = original + PI / 2;
      for (let i = 0; i < points.length; i++) plus[i] = this.expectation(points[i], encoding);
      this.params[k] = original - PI / 2;
      for (let i = 0; i < points.length; i++) minus[i] = this.expectation(points[i], encoding);
      this.params[k] = original;
      let gradient = 0;
      for (let i = 0; i < points.length; i++) {
        const target = points[i].y ? 1 : -1;
        gradient += (base[i] - target) * (plus[i] - minus[i]);
      }
      gradients[k] = gradient / points.length;
    }
    for (let k = 0; k < this.params.length; k++) this.params[k] -= learningRate * gradients[k];
    return this.evaluate(points, encoding);
  }
}

export class ClassicalLinear {
  constructor() {
    this.weights = [0, 0, 0];
  }

  evaluate(points) {
    const probabilities = new Array(points.length);
    let loss = 0, correct = 0;
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const z = this.weights[0] * point.x[0] + this.weights[1] * point.x[1] + this.weights[2];
      const probability = z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
      probabilities[i] = probability;
      loss += Math.max(z, 0) - z * point.y + Math.log1p(Math.exp(-Math.abs(z)));
      correct += (probability >= 0.5 ? 1 : 0) === point.y;
    }
    const n = points.length || 1;
    return { loss: loss / n, accuracy: correct / n, probabilities };
  }

  trainEpoch(points, learningRate = 0.15) {
    if (!points.length) return this.evaluate(points);
    const probabilities = this.evaluate(points).probabilities;
    const gradient = [0, 0, 0];
    for (let i = 0; i < points.length; i++) {
      const error = probabilities[i] - points[i].y;
      gradient[0] += error * points[i].x[0];
      gradient[1] += error * points[i].x[1];
      gradient[2] += error;
    }
    for (let k = 0; k < 3; k++) this.weights[k] -= learningRate * gradient[k] / points.length;
    return this.evaluate(points);
  }
}

export function lossLandscape(model, points, p0 = 0, p1 = 1, resolution = 17, encoding = 1) {
  const original0 = model.params[p0], original1 = model.params[p1];
  const x = new Array(resolution), y = new Array(resolution), z = new Array(resolution);
  for (let i = 0; i < resolution; i++) x[i] = y[i] = -PI + 2 * PI * i / (resolution - 1);
  try {
    for (let j = 0; j < resolution; j++) {
      z[j] = new Array(resolution);
      model.params[p1] = y[j];
      for (let i = 0; i < resolution; i++) {
        model.params[p0] = x[i];
        z[j][i] = model.evaluate(points, encoding).loss;
      }
    }
  } finally {
    model.params[p0] = original0;
    model.params[p1] = original1;
  }
  return { x, y, z };
}

function globalCircuit(qubits, depth, params) {
  const size = 1 << qubits;
  const state = { re: new Float64Array(size), im: new Float64Array(size) };
  state.re[0] = 1;
  let p = 0;
  for (let layer = 0; layer < depth; layer++) {
    for (let q = 0; q < qubits; q++) {
      ry(state, q, params[p++]);
      rz(state, q, params[p++]);
    }
    for (let q = 0; q < qubits; q++) cnot(state, q, (q + 1) % qubits);
  }
  return z0(state);
}

// Separate from the two-qubit classifier: this samples fixed, input-independent
// global circuits. The lab UI shows samples and depth with the resulting variances.
export function plateauStudy({ maxQubits = 8, samples = 16, depth = 8 } = {}) {
  if (!Number.isInteger(samples) || samples < 1 || !Number.isInteger(depth) || depth < 1) {
    throw new RangeError('samples and depth must be positive integers');
  }
  const random = prng(0x5ca1e);
  const results = [];
  for (const qubits of [2, 4, 6, 8]) {
    if (qubits > maxQubits) continue;
    const gradients = new Float64Array(samples);
    const parameterCount = depth * qubits * 2;
    for (let sample = 0; sample < samples; sample++) {
      const params = new Float64Array(parameterCount);
      for (let i = 0; i < params.length; i++) params[i] = (2 * random() - 1) * PI;
      const selected = Math.floor(random() * params.length);
      params[selected] += PI / 2;
      const plus = globalCircuit(qubits, depth, params);
      params[selected] -= PI;
      const minus = globalCircuit(qubits, depth, params);
      gradients[sample] = (plus - minus) / 2;
    }
    let mean = 0;
    for (const gradient of gradients) mean += gradient;
    mean /= samples;
    let variance = 0;
    for (const gradient of gradients) variance += (gradient - mean) ** 2;
    results.push({ qubits, variance: variance / samples });
  }
  return results;
}
