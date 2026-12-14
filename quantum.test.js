import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDataset, VQC, ClassicalLinear, lossLandscape, plateauStudy } from './quantum.js';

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
