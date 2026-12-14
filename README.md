# QBoundary

**See the boundary. Understand the circuit.**

QBoundary is an interactive, inspectable quantum-classification lab built for **Quantum-Learn-A-Thon · Track 01: Quantum AI** by **team quant**.

- **Live app:** https://arcgod-design.github.io/quant-a-thon/
- **Narrated demo:** [Watch the 182-second (3:02) walkthrough](media/qboundary-demo.mp4)
- **Source:** https://github.com/arcgod-design/quant-a-thon
- **Submission writeup:** [KAGGLE.md](KAGGLE.md)

![QBoundary demo: live feature map, model comparison, loss landscape, and method](media/qboundary-preview.png)

## Why QBoundary

Train a **real two-qubit variational quantum classifier (VQC)** in the browser, compare it with classical logistic regression on the same held-out data, and inspect the optimization physics behind the decision boundary. The site combines an interactive sandbox, a live loss landscape, and a separate barren-plateau experiment. All VQC inference and training run locally through an exact statevector simulator—there is no precomputed decision boundary or black-box quantum API.

## Quick tour

1. Open the [live app](https://arcgod-design.github.io/quant-a-thon/) or watch the [3:02 narrated simulation](media/qboundary-demo.mp4).
2. In **Decision Lab**, keep the defaults—Two moons, depth 2, encoding 1.0, learning rate 0.15—and select **Start training**.
3. Watch 60 epochs of training. Filled points are training data; open points are the untouched test set.
4. Compare the quantum nonlinear boundary and held-out score with raw-feature logistic regression.
5. Try circles or XOR, resample the two-parameter loss surface, and run the random-circuit gradient-variance study.

## Measured moons result

A direct Node ES module run of `quantum.js` used **60 epochs, depth 2, encoding 1, learning rate 0.15, and VQC seed 7**. Both models performed full-batch updates on the same 48 training points. Losses below are training losses before epoch 1 and after epoch 60; accuracy is on the 24 held-out points after epoch 60.

| Model | Training objective | Initial loss | Final loss | Held-out accuracy |
|---|---|---:|---:|---:|
| VQC | Mean squared error | 1.103575 | 0.429329 | **91.6667% (22/24)** |
| Logistic regression | Binary cross-entropy | 0.693147 | 0.386666 | **79.1667% (19/24)** |

These are measured values from **one deterministic run**, rounded for display—not averages or claims of general quantum superiority. The two loss functions are different and should not be compared numerically with each other.

## What it teaches

- **Quantum feature encoding:** repeated rotation-based data uploading and an explicit feature-product term.
- **Variational learning:** trainable rotations, entanglement, expectation-value readout, and gradient descent.
- **Honest evaluation:** a fixed, class-balanced train/test split and a classical linear baseline.
- **Optimization geometry:** loss landscapes and finite-sample barren-plateau behavior are separate, inspectable experiments.

## Exact model and circuit

For input `x = (x₁, x₂)`, encoding scale `s`, and depth `L`, the simulator starts at `|00⟩` and applies `L` data-re-uploading layers:

```text
|ψ(x, θ)⟩ = U_L(x, θ) ··· U_1(x, θ)|00⟩
fθ(x) = ⟨ψ(x, θ)| Z₀ |ψ(x, θ)⟩ ∈ [-1, 1]
prediction ŷ = 1 when fθ(x) ≥ 0, otherwise 0
target t = 2y - 1
MSE L(θ) = (1/N) Σᵢ (fθ(xᵢ) - tᵢ)²
```

In layer `ℓ = 0, …, L-1`, the code applies, in order:

1. `RY(s·x₁)` on qubit 0 and `RY(s·x₂)` on qubit 1.
2. `RZ(s·x₁x₂)` on **both** qubits.
3. `RY(θ₄ℓ)`, then `RZ(θ₄ℓ₊₁)` on qubit 0; `RY(θ₄ℓ₊₂)`, then `RZ(θ₄ℓ₊₃)` on qubit 1.
4. `CNOT(q₁ → q₀)`, then `CNOT(q₀ → q₁)`.

There are exactly `4L` trainable parameters (eight at the default depth of two). The statevector uses explicit complex amplitudes; `Z₀` is measured analytically from their probabilities.

The classical baseline is logistic regression on only `x₁`, `x₂`, and a bias: `p(y=1|x) = σ(w₁x₁ + w₂x₂ + b)`, trained with binary cross-entropy and full-batch gradient descent.

### Exact parameter-shift gradients

For each trainable parameter, define `fᵢᵏ± = f(xᵢ; θ ± (π/2)eₖ)`. Because every trainable gate is a Pauli rotation:

```text
∂fᵢ/∂θₖ = [fᵢᵏ⁺ - fᵢᵏ⁻] / 2

∂L/∂θₖ = (2/N) Σᵢ (fᵢ - tᵢ) ∂fᵢ/∂θₖ
       = (1/N)  Σᵢ (fᵢ - tᵢ)(fᵢᵏ⁺ - fᵢᵏ⁻)

θₖ ← θₖ - η ∂L/∂θₖ
```

All gradients use the same pre-update parameters and exact shifted statevector evaluations—no finite differences and no measurement-shot approximation.

## Datasets and reproducibility

The app procedurally generates **Two moons**, **Concentric circles**, and **XOR quadrants**. At the UI default, each dataset has 36 points per class (72 total), generated and shuffled deterministically. The first 24 points per class form the training set and the remaining 12 per class form the test set:

| Split | Class 0 | Class 1 | Total | Use |
|---|---:|---:|---:|---|
| Training | 24 | 24 | **48** | Every full-batch update |
| Held-out test | 12 | 12 | **24** | Evaluation only |

The split is fixed across resets and model comparisons. VQC parameters are seeded with 7; the UI defaults are depth 2, encoding scale 1.0, learning rate 0.15, and 60 epochs.

## Optimization studies

- **Loss landscape:** a `23 × 23` grid over the first two trainable parameters, each varied from `−π` to `+π`; all other parameters stay at their current values. Every cell is a full training-set MSE evaluation.
- **Barren plateaus:** a separate, input-independent global-circuit study over **2, 4, 6, and 8 qubits**, with **depth 8** and **16 random circuits per qubit count**. Each layer applies `RY` and `RZ` to every qubit followed by a CNOT ring. Angles are sampled uniformly from `[-π, π)` using seed `0x5ca1e`. One parameter per circuit is selected randomly, and its local `⟨Z₀⟩` gradient is evaluated by parameter shift. The study reports population variance over 16 gradients per count: **64 random circuits / 128 shifted statevector evaluations** in total. Finite samples illustrate a trend; they do not prove a universal plateau law.

## Limitations

This is a **noiseless, exact statevector simulator**, not quantum hardware. It includes neither device noise nor sampling noise, and the classifier uses only two qubits. One deterministic split and one small linear baseline cannot establish quantum advantage, speedup, or statistical generalization. QBoundary is an educational and reproducibility tool, not a claim that quantum models outperform classical ML.

## Run locally

**Double-click `index.html` to run offline.** The committed `qboundary.bundle.js` works through `file://`; no install, server, or browser runtime dependency is required.

Alternatively, serve the folder with `python -m http.server 8000` and open **http://localhost:8000/**. After editing `app.js` or `quantum.js`, regenerate the offline bundle with `npm run build`.

## Tests

With the package test script configured as `node --test quantum.test.js`, run:

```sh
npm test
```

The direct equivalent is `node --test quantum.test.js`. The six tests cover deterministic datasets and splits, gate/readout behavior, the classical XOR limitation, VQC learning, loss-landscape parameter restoration, and finite plateau-study outputs. The direct command passed **6/6 tests** during documentation preparation.

## Record the browser demo

From PowerShell in the project root:

```powershell
npm install
npx playwright install ffmpeg
node scripts/record-demo.mjs
```

The recorder uses installed Google Chrome, Playwright's video helper, Windows narration, and FFmpeg. Its source is `scripts/record-demo.mjs`; the narrated deliverable is `media/qboundary-demo.mp4`. Run `node scripts/smoke-test.mjs` to verify offline training in Chrome.

## Project structure

```text
.
├── index.html                  # Accessible single-page laboratory
├── styles.css                  # Responsive visual design
├── app.js                      # Canvas rendering, controls, training loop, demo hooks
├── quantum.js                  # Statevector gates, VQC, baseline, datasets, studies
├── quantum.test.js             # Node test suite
├── scripts/
│   └── record-demo.mjs          # Playwright browser-recording workflow
├── media/
│   └── qboundary-demo.mp4       # 182-second narrated demo
├── package.json / package-lock.json
├── README.md / KAGGLE.md
├── SUBMISSION_CHECKLIST.md
└── .gitignore
```

## Deploy with GitHub Pages

1. Publish the source and demo to the `main` branch of https://github.com/arcgod-design/quant-a-thon.
2. In **Settings → Pages**, choose **Deploy from a branch**, then **main** and **/(root)**. No build command is needed.
3. Open and verify **https://arcgod-design.github.io/quant-a-thon/**, including the relative video link and all interactive experiments.
