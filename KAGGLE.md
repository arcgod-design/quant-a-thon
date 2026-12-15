# QBoundary 2.0 — A Reproducible Quantum ML Workbench

**Original event:** Quantum-Learn-A-Thon

**Track:** Track 01 — Quantum AI

**Team:** quant

**Current project:** Free, open-source, local-first educational workbench

- **Interactive workbench:** https://arcgod-design.github.io/quant-a-thon/
- **Updated 3:40 narrated video:** https://arcgod-design.github.io/quant-a-thon/media/qboundary-demo.mp4
- **Source, tests, and educator guide:** https://github.com/arcgod-design/quant-a-thon

## Short description

QBoundary makes quantum machine learning inspectable. Users train a two-qubit VQC, compare it with linear and nonlinear classical controls, import local CSV data, inspect Bloch vectors and amplitudes, benchmark initialization seeds, and export a real Qiskit notebook. The browser computes statevectors and exact parameter-shift gradients locally. Four guided lessons, reproducibility tools, and explicit limitations make it useful after the hackathon as a teaching and experimentation resource.

## What is implemented

### Three models, one split

- **Logistic regression:** raw two-dimensional features and binary cross-entropy.
- **RBF kernel ridge:** nonlinear classical features with exact regularized fitting.
- **Variational quantum classifier:** angle/data re-uploading, trainable rotations, ring CNOTs, analytic `⟨Z₀⟩` readout, and MSE optimization.

Each VQC layer has four trainable angles. Every parameter update uses exact full-batch parameter-shift gradients:

```text
L(θ) = (1/N) Σᵢ (fθ(xᵢ) − tᵢ)²
∂L/∂θₖ = (1/N) Σᵢ (fθ(xᵢ) − tᵢ)
                  [f(xᵢ; θ + πeₖ/2) − f(xᵢ; θ − πeₖ/2)]
```

Built-in datasets contain 36 points per class. A deterministic class-balanced split places 24 points per class in training and 12 per class in held-out testing: **48 training / 24 test**.

### Useful learning workflows

- Four guided lessons with local progress.
- Custom CSV import with quoted-field support, binary-label validation, local normalization, and deterministic stratified splitting.
- Configurable depth, encoding, learning rate, VQC seed, epoch budget, and RBF gamma.
- Quantum-state inspection with basis probabilities, phases, reduced Bloch vectors, `⟨Z₀⟩`, and reduced purity.
- Asynchronous 10/25/50-seed benchmarks with exported per-run CSVs.
- Configuration URLs for built-in datasets and JSON experiment snapshots for complete local state.
- Valid Qiskit Jupyter notebook export containing data, parameters, circuit, and training loop.
- Configurable loss landscape and random-global-circuit gradient-variance studies with standard-error bars.
- Dark/light themes, keyboard probing and tabs, responsive layouts, and direct offline use.

## Measured results — default Two moons protocol

Configuration: **60 full-batch epochs, depth 2, encoding 1, learning rate 0.15, RBF gamma 2**. The VQC single run uses **seed 7**. The ten-seed result uses seeds **1 through 10** on the same fixed split.

| Measurement | Result |
|---|---:|
| VQC seed-7 initial training MSE | 1.1035753369 |
| VQC seed-7 final training MSE | **0.4293285268** |
| VQC seed-7 held-out accuracy | **22/24 · 91.6667%** |
| Logistic regression final cross-entropy | 0.3866664782 |
| Logistic regression held-out accuracy | **19/24 · 79.1667%** |
| RBF held-out accuracy | **24/24 · 100%** |
| RBF held-out MSE | 0.0058825734 |
| Ten-seed VQC mean held-out accuracy | **85.8% ± 3.8 percentage points** |
| Ten-seed VQC final training MSE | **0.463 ± 0.070** |

The single VQC run is not cherry-picked as “the expected result”: the multi-seed distribution is shown beside it. The nonlinear RBF control outperforms the mean VQC on this split. That is an important result, not a weakness to conceal.

MSE and logistic cross-entropy are different objectives and are not directly comparable. These deterministic small-dataset measurements are not confidence intervals, broad benchmarks, statistical generalization guarantees, or evidence of quantum advantage.

## Reproduce in the workbench

1. Open the [interactive workbench](https://arcgod-design.github.io/quant-a-thon/).
2. Keep Two moons, depth 2, encoding 1.0, learning rate 0.15, seed 7, and 60 epochs.
3. Select **Start training** and compare all three held-out scores.
4. Click the quantum field to inspect a coordinate in **State lab**.
5. Run the **10-seed benchmark** and export the runs CSV.
6. Download the experiment JSON or Qiskit notebook.
7. Explore the loss landscape and draw new random-circuit plateau samples.

## Qiskit continuity

The exported notebook uses `QuantumCircuit` and `Statevector.from_instruction`, not a screenshot or pseudocode. It embeds the actual train/test points and current parameters and implements the same gate order, little-endian `Z₀` expectation, MSE, and parameter-shift training.

The default untrained export was executed with **Qiskit 2.6.3** and matched the browser computation exactly:

```text
Final train loss: 0.4293285267977063
Test accuracy:    0.9166666666666666 (22/24)
```

## Trainability experiment

The plateau panel is deliberately separate from the classifier. It samples input-independent global RY–RZ circuits with a CNOT ring at configurable depth. For 2, 4, 6, and 8 qubits, 16/32/64 circuits per count are sampled. One randomly selected parameter per circuit is measured with parameter shift. The chart reports finite-sample population variance and standard error on a logarithmic scale.

This illustrates a trend under a specific circuit family and sample protocol. It does not prove that every variational circuit has a barren plateau.

## Limitations

QBoundary is a **noiseless statevector simulator** with analytic expectations. It does not model hardware noise or finite measurement shots. Two qubits, three synthetic datasets, small custom CSVs, and fixed splits cannot demonstrate computational speedup or quantum advantage. The RBF baseline may outperform the VQC. The project’s purpose is transparent education, reproducible experimentation, and a practical bridge into Qiskit.

## Open-source resources

- `README.md`: setup, workflows, mathematics, exports, and development.
- `GUIDE.md`: 25-minute and 60-minute teaching plans, questions, and misconceptions.
- `quantum.test.js`, `data.test.js`, `exporters.test.js`: 22 unit tests.
- Browser, accessibility, and Qiskit execution checks.
- MIT license and contribution guide.
