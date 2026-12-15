import test from 'node:test';
import assert from 'node:assert/strict';
import { VQC, ClassicalLinear } from './quantum.js';
import { createExperimentSnapshot, createQiskitNotebook, serializeNotebook } from './exporters.js';

function fixture() {
  const train = [
    { x: [-1, -0.5], y: 0 }, { x: [-0.5, 0], y: 0 },
    { x: [0.5, 0], y: 1 }, { x: [1, 0.5], y: 1 },
  ];
  const testPoints = [{ x: [-0.75, 0.25], y: 0 }, { x: [0.75, -0.25], y: 1 }];
  const model = new VQC(1, 7);
  const linear = new ClassicalLinear();
  const rbf = {
    evaluate(points) {
      const scores = Float64Array.from(points, point => point.x[0] + point.x[1]);
      const correct = points.filter((point, i) => Number(scores[i] >= 0) === point.y).length;
      return { loss: 0.25, accuracy: correct / points.length, scores };
    },
  };
  const snapshot = createExperimentSnapshot({
    datasetName: 'custom', depth: 1, encoding: 1.4, learningRate: 0.15,
    model, linear, rbf, train, test: testPoints,
    history: { quantum: Float64Array.from([1, 0.8]), linear: [0.7, 0.6], rbf: [0.4] },
    epoch: 2,
  });
  return { snapshot, train, model };
}

test('experiment snapshots are JSON-safe and contain real metrics and model state', () => {
  const { snapshot, train, model } = fixture();
  assert.equal(snapshot.schema, 'qboundary.experiment.v1');
  assert.equal(new Date(snapshot.createdAt).toISOString(), snapshot.createdAt);
  assert.deepEqual(snapshot.config, {
    datasetName: 'custom', depth: 1, encoding: 1.4, learningRate: 0.15, epoch: 2, seed: 7, gamma: 2,
  });
  assert.ok(Array.isArray(snapshot.model.params));
  assert.deepEqual(snapshot.model.params, Array.from(model.params));
  assert.equal(snapshot.metrics.quantum.train.expectations.length, 4);
  assert.equal(snapshot.metrics.quantum.test.expectations.length, 2);
  assert.equal(snapshot.metrics.linear.test.probabilities.length, 2);
  assert.ok(Array.isArray(snapshot.metrics.rbf.test.scores));
  assert.equal(snapshot.metrics.rbf.test.scores.length, 2);
  assert.deepEqual(snapshot.history.quantum, [1, 0.8]);
  assert.notEqual(snapshot.train[0].x, train[0].x);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), snapshot);
});

test('Qiskit notebook has nbformat4 schema, complete circuit/data/training, and no outputs', () => {
  const { snapshot, train } = fixture();
  const notebook = createQiskitNotebook(snapshot);
  assert.equal(notebook.nbformat, 4);
  assert.equal(notebook.nbformat_minor, 0);
  assert.equal(notebook.metadata.kernelspec.name, 'python3');
  assert.equal(notebook.metadata.kernelspec.language, 'python');
  assert.ok(notebook.cells.length >= 3);

  const markdown = notebook.cells.filter(cell => cell.cell_type === 'markdown')
    .flatMap(cell => cell.source).join('');
  assert.match(markdown, /QBoundary v2/);
  assert.match(markdown, /custom/);
  assert.match(markdown, /Depth: \*\*1\*\*/);
  assert.match(markdown, /noiseless/i);
  assert.match(markdown, /cannot demonstrate quantum advantage/i);

  const codeCells = notebook.cells.filter(cell => cell.cell_type === 'code');
  for (const cell of notebook.cells) assert.ok(Array.isArray(cell.source));
  for (const cell of codeCells) {
    assert.equal(cell.execution_count, null);
    assert.deepEqual(cell.outputs, []);
  }
  const code = codeCells.flatMap(cell => cell.source).join('');
  assert.match(code, /# %pip install qiskit/);
  assert.match(code, /from qiskit import QuantumCircuit/);
  assert.match(code, /from qiskit\.quantum_info import Statevector/);
  assert.match(code, /Statevector\.from_instruction\(qc\)/);
  assert.ok(code.includes(`TRAIN = ${JSON.stringify(train.map(point => [point.x[0], point.x[1], point.y]))}`));
  assert.ok(code.includes('EPOCHS = 2'));

  for (const gate of [
    'qc.ry(ENCODING * x0, 0)', 'qc.ry(ENCODING * x1, 1)',
    'qc.rz(ENCODING * x0 * x1, 0)', 'qc.rz(ENCODING * x0 * x1, 1)',
    'qc.ry(parameters[p], 0)', 'qc.rz(parameters[p + 1], 0)',
    'qc.ry(parameters[p + 2], 1)', 'qc.rz(parameters[p + 3], 1)',
    'qc.cx(1, 0)', 'qc.cx(0, 1)',
  ]) assert.ok(code.includes(gate), `missing ${gate}`);

  assert.match(code, /probabilities = np\.abs\(state\.data\) \*\* 2/);
  assert.match(code, /np\.arange\(len\(probabilities\)\) & 1/);
  assert.match(code, /np\.pi \/ 2/);
  assert.match(code, /gradients\[k\] = np\.sum/);
  assert.match(code, /for epoch in range\(EPOCHS\)/);
  assert.match(code, /Final train loss:/);
  assert.match(code, /Test accuracy:/);
  assert.doesNotMatch(code, /qiskit_aer/);

  const serialized = serializeNotebook(notebook);
  assert.match(serialized, /^\{\n  "nbformat": 4,/);
  assert.deepEqual(JSON.parse(serialized), notebook);
});

test('notebook defaults to 60 epochs for an untrained snapshot', () => {
  const { snapshot } = fixture();
  const notebook = createQiskitNotebook({ ...snapshot, config: { ...snapshot.config, epoch: 0 } });
  const code = notebook.cells.filter(cell => cell.cell_type === 'code')
    .flatMap(cell => cell.source).join('');
  assert.match(code, /EPOCHS = 60/);
  assert.ok(notebook.cells.every(cell => cell.cell_type !== 'code' || cell.outputs.length === 0));
});
