# Contributing to QBoundary

Thanks for improving a free quantum ML learning tool. Favor clear pedagogy, reproducible computations, and small inspectable changes over new dependencies or unsupported quantum-advantage claims.

## Set up

```sh
git clone https://github.com/arcgod-design/quant-a-thon.git
cd quant-a-thon
npm ci
npm test
npm run build
```

Open `index.html` directly or run `python -m http.server 8000`.

## Before submitting a change

Run the relevant checks:

```sh
npm test
npm run test:browser
npm run test:a11y
npm run build
git diff --exit-code qboundary.bundle.js
```

Browser tests use installed Google Chrome locally. In CI, Playwright Chromium is installed automatically. If you change the exported notebook, also run the Qiskit execution verification described in `README.md`.

Add or update tests for changed logic. Keep default metrics stable unless a deliberate scientific correction requires changing them; explain that correction and update every affected documented value and the video.

## Architecture

- `quantum.js`: statevector gates, VQC, classical controls, landscapes, plateau studies, and benchmarks.
- `data.js`: CSV parsing, validation, normalization, and deterministic custom splits.
- `exporters.js`: JSON-safe snapshots and Qiskit notebook generation.
- `visuals.js`: Bloch-sphere and benchmark canvas renderers.
- `app.js`: UI state, interactions, training loop, downloads, and other canvas plots.
- `styles.css`: semantic dark/light tokens and responsive layout.
- `qboundary.bundle.js`: generated offline artifact, never edited by hand.

The site has **no runtime dependencies**. Development dependencies are for testing and recording only. Do not add a framework, telemetry, account system, or backend unless the project explicitly chooses a new architecture.

## Scientific and UX expectations

- Keep test data out of every training update.
- Do not substitute finite differences while calling them exact parameter-shift gradients.
- Include meaningful classical controls when making model comparisons.
- Label finite-sample studies and uncertainty honestly.
- Never claim quantum advantage from these experiments.
- Preserve keyboard operation, readable contrast, mobile layout, and reduced-motion support.
- Keep CSV and experiment computation local. Exported JSON intentionally includes data; make that visible to users.

## Bug reports

Include the browser, operating system, online/offline mode, dataset/configuration, exact error text, and a minimal reproduction. Do not attach private datasets. A small synthetic CSV is ideal.

## Pull requests

Keep the change focused, describe user value and verification, and include screenshots for visual changes. Update `README.md`, `GUIDE.md`, `KAGGLE.md`, or recording scripts when behavior they document changes. Do not commit `.venv`, `node_modules`, `tools`, OAuth credentials, local archives, or intermediate recordings.

By contributing, you agree that your work is released under the MIT License.
