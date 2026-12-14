# QBoundary — See a Quantum Model Learn

**Event:** Quantum-Learn-A-Thon

**Track:** Track 01 — Quantum AI

**Team:** quant

- **Interactive sandbox:** https://arcgod-design.github.io/quant-a-thon/
- **182-second (3:02) narrated demo:** https://arcgod-design.github.io/quant-a-thon/media/qboundary-demo.mp4
- **Source and tests:** https://github.com/arcgod-design/quant-a-thon

## Short submission description (under 100 words)

QBoundary is an interactive quantum-AI laboratory that makes a real two-qubit variational quantum classifier visible. Users train on moons, circles, or XOR data, compare held-out results with logistic regression, inspect a live loss landscape, and explore barren plateaus. The browser computes statevectors and exact parameter-shift gradients locally; the project claims no quantum advantage. A fixed 48/24 split, deterministic seed, classical baseline, tests, and a 3:02 narrated demo make the experiment reproducible, inspectable, and suitable for learning quantum classification concepts.

## Problem alignment

Track 01 asks for a Quantum AI project; QBoundary makes the complete learning loop tangible rather than presenting a static circuit diagram. A real variational quantum circuit encodes two-dimensional data, evolves explicit complex statevector amplitudes, reads out `⟨Z₀⟩`, and trains with exact parameter-shift gradients. Logistic regression receives the same raw features and fixed data split, making the decision-boundary comparison understandable and fair at this small scale.

The project teaches four connected ideas:

1. **Encode:** re-upload `x₁`, `x₂`, and the nonlinear product `x₁x₂` through `RY`/`RZ` rotations.
2. **Transform and measure:** trainable rotations and two CNOTs per layer produce an expectation-value classifier.
3. **Optimize honestly:** full-batch MSE and exact parameter-shift gradients update all parameters; test points remain held out.
4. **Question trainability:** a loss-surface view and a separate random-global-circuit study expose optimization geometry and barren-plateau scaling.

## What is actually implemented

At depth `L`, the two-qubit circuit has `4L` trainable parameters. Every layer applies data-encoding rotations, an `x₁x₂` phase interaction on both qubits, trainable `RY`–`RZ` rotations, `CNOT(q₁→q₀)`, and `CNOT(q₀→q₁)`. With target `t = 2y−1` and expectation `fθ(x)`, the VQC minimizes:

```text
L(θ) = (1/N) Σᵢ (fθ(xᵢ) − tᵢ)²
∂L/∂θₖ = (1/N) Σᵢ (fθ(xᵢ) − tᵢ)
                  [f(xᵢ; θ + πeₖ/2) − f(xᵢ; θ − πeₖ/2)]
```

The gradient expression is the exact parameter-shift rule for the implemented Pauli rotations, not a finite-difference approximation. The classical baseline is bias-enabled logistic regression on raw `x₁` and `x₂`, trained with binary cross-entropy.

Each dataset contains 36 points per class. A deterministic shuffle places 24 points per class in training and 12 per class in the held-out set: **48 training / 24 test**, with no test-point updates.

## Demo steps

### Watch

The [3:02 narrated simulation](https://arcgod-design.github.io/quant-a-thon/media/qboundary-demo.mp4) walks through the circuit, live training, decision boundaries, held-out evaluation, and trainability experiments.

### Interact

1. Open the [QBoundary sandbox](https://arcgod-design.github.io/quant-a-thon/).
2. In **Decision Lab**, retain the defaults: **Two moons**, **depth 2**, **encoding 1.0×**, and **learning rate 0.15**.
3. Select **Start training** and let all **60 epochs** finish. The chart reports quantum training loss; the two score cards report held-out accuracy. Filled markers are training points and open markers are test points.
4. Compare the VQC’s nonlinear boundary with the baseline’s linear boundary. Pause, resume, or reset to inspect the process.
5. Switch to **Concentric circles** or **XOR quadrants** to explore other geometries on the same fixed 48/24 protocol.
6. In **Loss landscape**, resample the current `23 × 23` slice over two parameters from `−π` to `+π`.
7. In **Barren plateaus**, recompute the separate depth-8 random-circuit study. It uses 16 samples at each of 2, 4, 6, and 8 qubits, one randomly selected parameter per circuit, and exact parameter-shift evaluation of a local `⟨Z₀⟩` cost.

## Measured results — Two moons

I measured these values by running a Node ES module one-liner directly against `quantum.js`; they are not illustrative targets. The run used **60 full-batch epochs, depth 2, encoding 1, learning rate 0.15, VQC seed 7**, and the unchanged default moons split. Initial loss is before any update; final loss is after epoch 60. Accuracy is evaluated only on the 24 held-out points.

| Model | Training loss | Initial | Final after 60 epochs | Final held-out accuracy |
|---|---|---:|---:|---:|
| Two-qubit VQC | MSE | **1.1035753368739942** | **0.4293285267977063** | **0.9166666666666666 — 22/24 (91.6667%)** |
| Logistic regression | Binary cross-entropy | **0.6931471805599445** | **0.38666647819885164** | **0.7916666666666666 — 19/24 (79.1667%)** |

This is **one deterministic run**, not a multi-seed average, confidence interval, or broad benchmark. MSE and cross-entropy are different objectives, so their numerical loss values are not directly comparable. The higher VQC score on this particular split is an observation, not evidence of general quantum advantage.

To reproduce the training path in Node, import `makeDataset`, `VQC`, and `ClassicalLinear` from `quantum.js`; initialize `makeDataset('moons')`, `new VQC(2, 7)`, and `new ClassicalLinear()`; then call `trainEpoch(train, 0.15, 1)` for the VQC and `trainEpoch(train, 0.15)` for the baseline 60 times each. Evaluate `test` only afterward. The repository also includes `quantum.test.js`; with the package script configured as `node --test quantum.test.js`, run `npm test`.

## Trainability experiment and limitations

The barren-plateau panel is deliberately separate from the classifier. It samples fixed, input-independent global RY–RZ circuits with a CNOT ring at depth 8. For 2, 4, 6, and 8 qubits, 16 circuits are sampled and one parameter per circuit is shifted. This produces 64 random circuits and 128 shifted statevector evaluations; the chart reports finite-sample gradient variance, not a universal theorem.

QBoundary runs on a **noiseless statevector simulator** with analytic expectation values. It does not model hardware noise or finite measurement shots. Two qubits, three synthetic datasets, one fixed split, and a linear classical baseline cannot demonstrate computational speedup or quantum advantage. Its purpose is transparent Quantum AI education and reproducible experimentation.

## Source and local use

The repository contains the static site, simulator, baseline, tests, recording script, and narrated media. **Open `index.html` directly for the offline-ready version**, or run `python -m http.server 8000` and visit `http://localhost:8000/`. Source: https://github.com/arcgod-design/quant-a-thon
