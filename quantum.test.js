import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeDataset, VQC, ClassicalLinear, RBFKernelClassifier, lossLandscape,
  plateauStudy, runBenchmark, summarizeBenchmark,
} from './quantum.js';

const close = (actual, expected, tolerance = 1e-12) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
};

test('two-qubit gates preserve normalization and Z0 expectations', () => {
  const model = new VQC(1);
  model.params.fill(0);
  const point = { x: [0, 0] };
  close(model.expectation(point), 1);
  close(model.expectation(point), 1);
  model.params[0] = Math.PI;
  close(model.expectation(point), -1);
});

test('datasets are deterministic, bounded, and split per class', () => {
  for (const kind of ['moons', 'circles', 'xor']) {
    assert.deepEqual(makeDataset(kind), makeDataset(kind));
  }
  const { train, test: heldOut } = makeDataset();
  assert.equal(train.length, 48);
  assert.equal(heldOut.length, 24);
  for (const [points, perClass] of [[train, 24], [heldOut, 12]]) {
    for (const y of [0, 1]) assert.equal(points.filter(point => point.y === y).length, perClass);
    for (const point of points) {
      assert.equal(point.x.length, 2);
      assert.ok(point.x.every(value => Number.isFinite(value) && Math.abs(value) <= 1.4));
    }
  }
});

test('linear baseline cannot fit XOR well', () => {
  const { train } = makeDataset('xor');
  const model = new ClassicalLinear();
  let result;
  for (let epoch = 0; epoch < 200; epoch++) result = model.trainEpoch(train, 0.2);
  assert.equal(model.weights.length, 3);
  assert.ok(result.loss > 0.6);
  assert.ok(result.accuracy <= 0.75);
  assert.equal(result.probabilities.length, train.length);
});

test('VQC parameter-shift training learns moons', () => {
  const { train } = makeDataset('moons');
  const model = new VQC(2, 7);
  const initial = model.evaluate(train);
  let result;
  for (let epoch = 0; epoch < 60; epoch++) result = model.trainEpoch(train);
  assert.equal(model.params.length, 8);
  assert.ok(result.loss < initial.loss, `${result.loss} !< ${initial.loss}`);
  assert.ok(result.accuracy > 0.75, `accuracy=${result.accuracy}`);
  assert.equal(result.expectations.length, train.length);
});

test('loss landscape has grid dimensions and restores parameters', () => {
  const model = new VQC();
  const before = Array.from(model.params);
  const { train } = makeDataset('circles', 6);
  const landscape = lossLandscape(model, train, 0, 1, 5);
  assert.deepEqual(Array.from(model.params), before);
  assert.equal(landscape.x.length, 5);
  assert.equal(landscape.y.length, 5);
  close(landscape.x[0], -Math.PI);
  close(landscape.x[4], Math.PI);
  assert.equal(landscape.z.length, 5);
  for (const row of landscape.z) {
    assert.equal(row.length, 5);
    assert.ok(row.every(Number.isFinite));
  }
});

test('plateau study returns finite nonnegative Monte-Carlo variances', () => {
  const results = plateauStudy();
  assert.deepEqual(results.map(result => result.qubits), [2, 4, 6, 8]);
  for (const result of results) {
    assert.ok(Number.isFinite(result.variance));
    assert.ok(result.variance >= 0);
  }
});

test('VQC states are normalized, fresh, and use q0 as the low bit', () => {
  const model = new VQC(2, 11);
  const point = { x: [0.4, -0.7] };
  const encoding = 1.3;
  const expectedZ = model.expectation(point, encoding);
  const state = model.state(point, encoding);
  assert.ok(state.re instanceof Float64Array);
  assert.ok(state.im instanceof Float64Array);
  assert.equal(state.re.length, 4);
  assert.equal(state.im.length, 4);

  const probabilities = Array.from(state.re, (_, i) => state.re[i] ** 2 + state.im[i] ** 2);
  close(probabilities.reduce((sum, probability) => sum + probability, 0), 1);
  const z0 = probabilities[0] - probabilities[1] + probabilities[2] - probabilities[3];
  const z1 = probabilities[0] + probabilities[1] - probabilities[2] - probabilities[3];
  close(z0, expectedZ);

  const fresh = model.state(point, encoding);
  assert.notStrictEqual(fresh, state);
  assert.notStrictEqual(fresh.re, state.re);
  assert.notStrictEqual(fresh.im, state.im);
  assert.deepEqual(fresh, state);
  state.re[0] += 1;
  state.im[0] += 0.5;
  assert.deepEqual(model.state(point, encoding), fresh);
  close(model.expectation(point, encoding), expectedZ);

  const bloch0 = model.bloch(point, encoding, 0);
  const bloch1 = model.bloch(point, encoding, 1);
  close(bloch0.z, z0);
  close(bloch1.z, z1);
  for (const bloch of [bloch0, bloch1]) {
    assert.ok(Object.values(bloch).every(Number.isFinite));
    assert.ok(bloch.x ** 2 + bloch.y ** 2 + bloch.z ** 2 <= 1 + 1e-12);
  }
  assert.throws(() => model.bloch(point, encoding, 2), /qubit/);
});

test('VQC Bloch vectors handle basis order and Bell-state reductions', () => {
  const model = new VQC(1);
  model.params.fill(0);
  model.params[0] = Math.PI / 2;
  const point = { x: [0, 0] };
  const bell = model.state(point);
  close(bell.re[0], Math.SQRT1_2);
  close(bell.re[3], Math.SQRT1_2);
  for (const i of [1, 2]) {
    close(bell.re[i], 0);
    close(bell.im[i], 0);
  }
  close(model.expectation(point), 0);
  for (const qubit of [0, 1]) {
    const bloch = model.bloch(point, 1, qubit);
    close(bloch.x, 0);
    close(bloch.y, 0);
    close(bloch.z, 0);
  }

  model.params[0] = Math.PI;
  const flipped = model.state(point);
  close(flipped.re[3], 1);
  close(model.expectation(point), -1);
  for (const qubit of [0, 1]) close(model.bloch(point, 1, qubit).z, -1);
});

test('RBF kernel ridge learns circles deterministically with mean squared loss', () => {
  const { train, test: heldOut } = makeDataset('circles');
  const model = new RBFKernelClassifier();
  assert.equal(model.gamma, 2);
  assert.equal(model.lambda, 0.1);
  assert.strictEqual(model.fit(train), model);
  const training = model.evaluate(train);
  const heldOutResult = model.evaluate(heldOut);
  assert.equal(training.scores.length, train.length);
  assert.ok(training.accuracy > 0.95);
  assert.ok(heldOutResult.accuracy > 0.9);

  let loss = 0;
  for (let i = 0; i < train.length; i++) {
    const target = train[i].y ? 1 : -1;
    close(training.scores[i], model.decisionFunction(train[i]));
    loss += (training.scores[i] - target) ** 2;
  }
  close(training.loss, loss / train.length);

  const twin = new RBFKernelClassifier().fit(train);
  assert.deepEqual(twin.alpha, model.alpha);
  for (let i = 0; i < train.length; i++) {
    let solved = model.lambda * model.alpha[i];
    for (let j = 0; j < train.length; j++) {
      const dx = train[i].x[0] - train[j].x[0];
      const dy = train[i].x[1] - train[j].x[1];
      solved += Math.exp(-model.gamma * (dx * dx + dy * dy)) * model.alpha[j];
    }
    close(solved, train[i].y ? 1 : -1, 1e-9);
  }
});

test('plateau study preserves default variances and honors seeds and standard errors', () => {
  const defaults = plateauStudy();
  assert.deepEqual(defaults, plateauStudy({ seed: 0x5ca1e }));
  const expectedVariances = [0.11608427058532292, 0.01672541852162022, 0.014603815069504715, 0.0007114080114402328];
  for (let i = 0; i < defaults.length; i++) {
    close(defaults[i].variance, expectedVariances[i]);
    close(defaults[i].standardError, Math.sqrt(defaults[i].variance / 16));
  }

  const options = { maxQubits: 2, samples: 5, depth: 2, seed: 123 };
  assert.deepEqual(plateauStudy(options), plateauStudy(options));
  assert.notDeepEqual(plateauStudy(options), plateauStudy({ ...options, seed: 124 }));
  const single = plateauStudy({ ...options, samples: 1 })[0];
  close(single.variance, 0);
  close(single.standardError, 0);
});

test('default benchmark is deterministic across ten 60-epoch moons runs', () => {
  const runs = runBenchmark();
  const explicit = runBenchmark({
    kind: 'moons', seedStart: 1, count: 10, epochs: 60,
    depth: 2, encoding: 1, learningRate: 0.15,
  });
  assert.deepEqual(runs, explicit);
  assert.deepEqual(runs.map(run => run.seed), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const run of runs) {
    assert.ok(Number.isFinite(run.trainLoss) && run.trainLoss >= 0);
    assert.ok(Number.isFinite(run.testAccuracy));
    assert.ok(run.testAccuracy >= 0 && run.testAccuracy <= 1);
  }
  const summary = summarizeBenchmark(runs);
  assert.deepEqual(summary, summarizeBenchmark(explicit));
  assert.equal(summary.count, 10);
  assert.ok(summary.accuracyMean > 0.8);
  assert.ok(summary.lossMean < 0.6);
});

test('benchmark summary uses population statistics and validates nonempty runs', () => {
  const runs = [
    { seed: 20, trainLoss: 1, testAccuracy: 0 },
    { seed: 21, trainLoss: 3, testAccuracy: 1 },
  ];
  assert.deepEqual(summarizeBenchmark(runs), {
    count: 2, accuracyMean: 0.5, accuracyStd: 0.5, lossMean: 2, lossStd: 1,
  });
  assert.deepEqual(summarizeBenchmark([{ seed: 1, trainLoss: 2, testAccuracy: 0.25 }]), {
    count: 1, accuracyMean: 0.25, accuracyStd: 0, lossMean: 2, lossStd: 0,
  });
  assert.throws(() => summarizeBenchmark([]), /nonempty/);
});
