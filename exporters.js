function jsonClone(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (Array.isArray(value) || ArrayBuffer.isView(value)) {
    return Array.from(value, item => jsonClone(item) ?? null);
  }
  if (typeof value === 'object') {
    const copy = {};
    for (const [key, item] of Object.entries(value)) {
      const cloned = jsonClone(item);
      if (cloned !== undefined) copy[key] = cloned;
    }
    return copy;
  }
  return undefined;
}

export function createExperimentSnapshot({
  datasetName, depth, encoding, learningRate, model, linear, rbf,
  train, test, history, epoch, seed = 7, gamma = 2,
}) {
  return {
    schema: 'qboundary.experiment.v1',
    createdAt: new Date().toISOString(),
    config: jsonClone({ datasetName, depth, encoding, learningRate, epoch, seed, gamma }),
    model: { params: jsonClone(model.params) },
    metrics: {
      quantum: {
        train: jsonClone(model.evaluate(train, encoding)),
        test: jsonClone(model.evaluate(test, encoding)),
      },
      linear: { test: jsonClone(linear.evaluate(test)) },
      rbf: { test: jsonClone(rbf.evaluate(test)) },
    },
    history: jsonClone(history ?? []),
    train: jsonClone(train),
    test: jsonClone(test),
  };
}

function sourceLines(source) {
  return source.trim().split('\n').map(line => `${line}\n`);
}

function markdownCell(source) {
  return { cell_type: 'markdown', metadata: {}, source: sourceLines(source) };
}

function codeCell(source) {
  return {
    cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: sourceLines(source),
  };
}

export function createQiskitNotebook(snapshot) {
  const { datasetName, depth, encoding, learningRate, epoch } = snapshot.config;
  const epochs = epoch > 0 ? epoch : 60;
  const pack = points => JSON.stringify(points.map(point => [point.x[0], point.x[1], point.y]));

  const introduction = `
# QBoundary v2 — ${datasetName}

This notebook continues the exported two-qubit variational quantum classifier with Qiskit Statevector and NumPy.

## Snapshot settings
- Dataset: **${datasetName}**
- Depth: **${depth}** layers (${depth * 4} trainable parameters)
- Encoding scale: **${encoding}**
- Learning rate: **${learningRate}**
- Exported epoch: **${epoch}**
- Training epochs below: **${epochs}** (60 when the exported epoch is 0)

The train/test points and initial parameters below are embedded from the snapshot. Parameter-shift gradients use the full training batch and the same MSE as QBoundary.

## Limits
This is a noiseless, analytic statevector simulation of two qubits, not a hardware or finite-shot experiment. A small fixed train/test split and classical baselines cannot demonstrate quantum advantage or computational speedup. Use the notebook to inspect and reproduce the model, not as evidence of practical quantum superiority.
`;

  const setup = `
# Prerequisite: uncomment this line in Jupyter if Qiskit is not installed.
# %pip install qiskit
import numpy as np
from qiskit import QuantumCircuit
from qiskit.quantum_info import Statevector

DEPTH = ${JSON.stringify(depth)}
ENCODING = ${JSON.stringify(encoding)}
LEARNING_RATE = ${JSON.stringify(learningRate)}
EPOCHS = ${JSON.stringify(epochs)}

# Rows are [x0, x1, label]. No test point is used for an update.
TRAIN = ${pack(snapshot.train)}
TEST = ${pack(snapshot.test)}
INITIAL_PARAMS = np.array(${JSON.stringify(snapshot.model.params)}, dtype=float)
params = INITIAL_PARAMS.copy()
`;

  const circuit = `
def expectations(data, parameters):
    return np.array([expectation(point, parameters) for point in data])


def expectation(point, parameters):
    x0, x1 = point[:2]
    qc = QuantumCircuit(2)
    for layer in range(DEPTH):
        # Data re-uploading and nonlinear feature interaction.
        qc.ry(ENCODING * x0, 0)
        qc.ry(ENCODING * x1, 1)
        qc.rz(ENCODING * x0 * x1, 0)
        qc.rz(ENCODING * x0 * x1, 1)

        # Parameter order exactly matches quantum.js: RY0, RZ0, RY1, RZ1.
        p = layer * 4
        qc.ry(parameters[p], 0)
        qc.rz(parameters[p + 1], 0)
        qc.ry(parameters[p + 2], 1)
        qc.rz(parameters[p + 3], 1)
        qc.cx(1, 0)
        qc.cx(0, 1)

    state = Statevector.from_instruction(qc)
    probabilities = np.abs(state.data) ** 2
    # Qiskit basis indices are little-endian: q0 is bit 0 of each index.
    z0_signs = 1 - 2 * (np.arange(len(probabilities)) & 1)
    return float(np.dot(probabilities, z0_signs))


def mse(data, parameters):
    values = expectations(data, parameters)
    targets = np.array([2 * point[2] - 1 for point in data], dtype=float)
    return float(np.mean((values - targets) ** 2))
`;

  const training = `
def parameter_shift_gradient(data, parameters):
    base = expectations(data, parameters)
    targets = np.array([2 * point[2] - 1 for point in data], dtype=float)
    gradients = np.zeros_like(parameters)
    for k in range(len(parameters)):
        original = parameters[k]
        parameters[k] = original + np.pi / 2
        plus = expectations(data, parameters)
        parameters[k] = original - np.pi / 2
        minus = expectations(data, parameters)
        parameters[k] = original
        # For MSE, 2 * error and the parameter-shift factor 1/2 cancel.
        gradients[k] = np.sum((base - targets) * (plus - minus)) / len(data)
    return gradients


for epoch in range(EPOCHS):
    gradients = parameter_shift_gradient(TRAIN, params)
    params -= LEARNING_RATE * gradients

final_train_loss = mse(TRAIN, params)
test_scores = expectations(TEST, params)
test_labels = np.array([point[2] for point in TEST])
test_predictions = (test_scores >= 0).astype(int)
test_accuracy = float(np.mean(test_predictions == test_labels))
print(f"Final train loss: {final_train_loss:.12f}")
print(f"Test accuracy: {test_accuracy:.6f}")
`;

  return {
    nbformat: 4,
    nbformat_minor: 0,
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python', version: '3' },
    },
    cells: [
      markdownCell(introduction),
      codeCell(setup),
      codeCell(circuit),
      codeCell(training),
    ],
  };
}

export function serializeNotebook(notebook) {
  return `${JSON.stringify(notebook, null, 2)}\n`;
}
