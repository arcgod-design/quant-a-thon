# QBoundary

**Learn quantum machine learning by doing it.**

QBoundary is a free, local-first quantum ML workbench for students, educators, and researchers who want to inspect a variational quantum classifier instead of treating it as a black box. Train circuits, bring your own data, compare meaningful classical controls, inspect quantum states, and continue the same experiment in Qiskit.

- **Live workbench:** https://arcgod-design.github.io/quant-a-thon/
- **Video tour:** [Watch the 3:40 narrated project demonstration](media/qboundary-demo.mp4)
- **Educator guide:** [GUIDE.md](GUIDE.md)
- **Source:** https://github.com/arcgod-design/quant-a-thon
- **License:** MIT · No runtime dependencies · No account required

![QBoundary workbench comparing linear, RBF kernel, and quantum classifiers](media/workbench-desktop.png)

## Why people use it

| Workflow | What QBoundary provides |
|---|---|
| Learn quantum ML | Four guided lessons covering linear limits, feature maps, quantum states, and trainability |
| Experiment | Built-in moons, circles, and XOR datasets with configurable circuit and optimizer settings |
| Use your own data | Local CSV import, validation, normalization, and deterministic train/test splitting |
| Compare honestly | Logistic regression, nonlinear RBF kernel ridge, and a two-qubit VQC on the same split |
| Understand the state | Joint amplitudes, probabilities, phases, reduced Bloch vectors, expectation values, and purity |
| Reproduce results | Multi-seed benchmarks, exported run CSVs, configuration URLs, and JSON snapshots |
| Continue elsewhere | A runnable Qiskit Jupyter notebook containing the current data, circuit, parameters, and training loop |
| Teach anywhere | Offline operation, light/dark themes, keyboard controls, and an educator-ready lesson plan |

## Quick start

### Use it now

Open the [live workbench](https://arcgod-design.github.io/quant-a-thon/) or **double-click `index.html`**. The committed offline bundle works through `file://`; there is nothing to install.

For a local HTTP server:

```sh
python -m http.server 8000
```

Open **http://localhost:8000/**.

### Your first experiment

1. Select **Start guided lab** or open **Workbench** directly.
2. Keep Two moons, depth 2, encoding 1.0, learning rate 0.15, seed 7, and 60 epochs.
3. Select **Start training** and compare all three held-out scores.
4. Click the quantum decision field or use its arrow keys to probe a coordinate.
5. Open **State lab** to inspect amplitudes, Bloch vectors, and purity.
6. Run a 10-seed benchmark before drawing conclusions.
7. Download the Qiskit notebook to continue in Jupyter, Kaggle, or Colab.

## Guided learning

The 25-minute path contains four modules:

1. **Why lines fail:** compare linear and nonlinear decision boundaries.
2. **Feature maps:** change data re-uploading depth and encoding scale.
3. **Inside the state:** connect amplitudes, reduced states, measurement, and purity.
4. **When learning stalls:** inspect loss geometry and random-circuit gradient variance.

Completion is stored in browser `localStorage` only. See [GUIDE.md](GUIDE.md) for learning objectives, a 60-minute extension, discussion prompts, and common misconceptions.

## Bring your own CSV

Accepted forms:

```csv
x1,x2,y
-0.8,0.4,0
0.7,-0.3,1
```

or `x0,x1,label`, or exactly three numeric columns without a header.

- Quoted fields, escaped quotes, CRLF, and blank lines are supported.
- Labels must be `0` or `1`; every feature must be finite.
- Each class needs at least four points.
- Imports are capped at **300 rows** so exact RBF fitting remains responsive.
- Each feature is independently normalized to `[-1.2, 1.2]`.
- Splitting is deterministic and stratified: approximately two-thirds train, one-third held-out, with at least one test point per class.
- **Files never leave your device.** Custom data is not embedded in share URLs; export JSON to preserve it.

## Models and mathematics

### Two-qubit VQC

Starting from `|00⟩`, each data-re-uploading layer applies:

1. `RY(s·x₁)` on qubit 0 and `RY(s·x₂)` on qubit 1.
2. `RZ(s·x₁x₂)` on both qubits.
3. Trainable `RY` and `RZ` rotations on each qubit.
4. `CNOT(q₁→q₀)`, then `CNOT(q₀→q₁)`.

Depth `L` creates exactly `4L` trainable angles. Prediction is the sign of `⟨Z₀⟩`; training minimizes mean squared error with exact full-batch parameter-shift gradients:

```text
∂L/∂θₖ = (1/N) Σᵢ (fθ(xᵢ) − tᵢ)
                  [f(xᵢ; θ + πeₖ/2) − f(xᵢ; θ − πeₖ/2)]
```

### Classical controls

- **Logistic regression:** raw `x₁`, `x₂`, and bias, optimized with binary cross-entropy.
- **RBF kernel ridge:** `K(x,x′)=exp(−γ‖x−x′‖²)`, fitted exactly with ridge regularization `λ=0.1`.

The RBF model is deliberately included. A small VQC losing to a strong classical nonlinear model is useful information, not a result to hide.

## State inspector

![Reduced Bloch vectors and joint state amplitudes](media/state-lab.png)

For any coordinate, QBoundary computes the actual final four-amplitude state in `|00⟩, |01⟩, |10⟩, |11⟩` order, with qubit 0 as the least-significant bit. It displays:

- basis probabilities and phases;
- reduced Bloch coordinates for both qubits;
- `⟨Z₀⟩` and the predicted class;
- reduced-state purity `(1 + |r|²)/2`.

A product state has unit-length reduced Bloch vectors. Entanglement can make reduced states mixed even while the joint two-qubit state remains pure.

## Reproducibility, not cherry-picking

The benchmark trains independent VQC initializations asynchronously on the same split and exports every run. Population standard deviation is shown explicitly.

Measured defaults on Two moons with 60 epochs, depth 2, encoding 1, learning rate 0.15, and seed 7:

| Result | Value |
|---|---:|
| Single-seed VQC held-out accuracy | **22/24 · 91.67%** |
| Single-seed VQC final training MSE | **0.4293285268** |
| Linear held-out accuracy | **19/24 · 79.17%** |
| RBF held-out accuracy | **24/24 · 100%** |
| Ten-seed VQC mean held-out accuracy | **85.8% ± 3.8 percentage points** |
| Ten-seed VQC final training MSE | **0.463 ± 0.070** |

These are deterministic runs on one small synthetic split, not broad benchmarks or evidence of quantum advantage. MSE and binary cross-entropy are different objectives and should not be compared numerically.

## Export and share

- **Copy share link:** captures `dataset`, `depth`, `encoding`, `lr`, `gamma`, `seed`, and `epochs` for built-in datasets.
- **Export experiment:** downloads a `qboundary.experiment.v1` JSON snapshot containing configuration, current parameters, data, metrics, and loss history.
- **Export runs CSV:** preserves every benchmark seed, held-out accuracy, and final training loss.
- **Download Qiskit notebook:** creates a valid nbformat 4 notebook with no fabricated outputs.

The notebook uses `QuantumCircuit` and `Statevector.from_instruction`, embeds the actual data and parameters, and implements the same circuit and parameter-shift training. The default untrained export was executed with **Qiskit 2.6.3** and matched JavaScript to a final MSE of **0.4293285267977063** and test accuracy **22/24**.

## Optimization and trainability

- **Loss landscape:** a `23×23` slice through the first two trainable parameters. Every pixel is a full training-set evaluation; all other parameters remain fixed.
- **Random-circuit study:** 2, 4, 6, and 8 qubits with adjustable depth and 16/32/64 samples per count. New seeds resample the experiment.
- **Measured uncertainty:** variance is plotted on a logarithmic axis with standard-error bars. Every sample measures one randomly selected parameter using parameter shift.

This is an educational finite-sample study, not a theorem that every variational circuit has a barren plateau.

## Development

Requires Node.js 22+ for tooling. The website itself has no runtime dependencies.

```sh
npm ci
npm test                 # 22 unit tests
npm run build            # regenerate offline bundle
npm run test:browser     # offline workflows + mobile + screenshots
npm run test:a11y        # dark/light, desktop/mobile WCAG A/AA checks
```

Run browser tests locally with Google Chrome installed. In CI, install Playwright Chromium first:

```sh
npx playwright install chromium
```

Verify the Qiskit export with Python and Qiskit installed:

```sh
python -m venv .venv
# Windows: .venv\Scripts\python -m pip install qiskit
# Unix:    .venv/bin/python -m pip install qiskit
node scripts/verify-qiskit.mjs
# Windows: .venv\Scripts\python scripts\verify_notebook.py
# Unix:    .venv/bin/python scripts/verify_notebook.py
```

After editing `app.js`, `quantum.js`, `data.js`, `exporters.js`, or `visuals.js`, run `npm run build`. Do not edit the generated bundle directly.

### Project structure

```text
index.html                 Product and learning surfaces
styles.css                 Responsive dark/light design system
app.js                     Workbench state, workflows, controls, and plots
quantum.js                 Statevector VQC, baselines, landscapes, benchmarks
quantum.test.js            Quantum and classical engine tests
data.js / data.test.js     CSV validation, normalization, deterministic splits
exporters.js               JSON snapshots and Qiskit notebook generation
exporters.test.js          Export integrity tests
visuals.js                 Bloch spheres and benchmark rendering
qboundary.bundle.js        Generated offline browser bundle
scripts/                   Build, browser, accessibility, Qiskit, and video checks
media/                     Video and real application screenshots
.github/workflows/         Unit, build, browser, accessibility, Qiskit CI
GUIDE.md                   Educator lesson plans
CONTRIBUTING.md            Development and contribution guide
```

## Record the video

With Google Chrome, FFmpeg, and Windows System.Speech available:

```powershell
npm ci
npx playwright install ffmpeg
npm run demo
```

The recorder drives the real application, captures its canvas visualizations and downloads, adds narration, and writes `media/qboundary-demo.mp4`.

## Limitations

QBoundary is a **noiseless statevector simulator**, not quantum hardware. It does not model device noise or finite-shot sampling. Two qubits, small datasets, and a few train/test splits cannot demonstrate computational speedup, statistical generalization, or quantum advantage. The RBF baseline is exact and may outperform the VQC. That honesty is part of the product.

## Contribute and deploy

Read [CONTRIBUTING.md](CONTRIBUTING.md). GitHub Pages serves the `main` branch root without a build command. The offline bundle is committed so direct file downloads remain useful.

Released under the [MIT License](LICENSE).
