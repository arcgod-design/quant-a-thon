import { mkdir, writeFile } from 'node:fs/promises';
import { makeDataset, VQC, ClassicalLinear, RBFKernelClassifier } from '../quantum.js';
import { createExperimentSnapshot, createQiskitNotebook, serializeNotebook } from '../exporters.js';

const { train, test } = makeDataset('moons');
const model = new VQC(2, 7);
const linear = new ClassicalLinear();
const rbf = new RBFKernelClassifier().fit(train);
const snapshot = createExperimentSnapshot({
  datasetName: 'moons', depth: 2, encoding: 1, learningRate: 0.15,
  model, linear, rbf, train, test, history: [], epoch: 0,
});
const notebook = createQiskitNotebook(snapshot);
await mkdir(new URL('../tools/', import.meta.url), { recursive: true });
await writeFile(new URL('../tools/qboundary-verification.ipynb', import.meta.url), serializeNotebook(notebook));
console.log('Generated default untrained Qiskit notebook for execution verification.');
